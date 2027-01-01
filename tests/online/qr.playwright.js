async page => {
  const {origin,hostname}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview only');
  const contexts=[],issues=[];
  let stage='创建独立浏览器会话';
  const check=(value,text)=>{if(!value){stage=text;throw Error();}};
  const tab=async(width,height)=>{
    const context=await page.context().browser().newContext({viewport:{width,height},reducedMotion:'reduce'});
    contexts.push(context);
    const p=await context.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror',()=>issues.push('浏览器脚本异常'));
    p.on('request',req=>{
      const url=new URL(req.url());
      if(url.origin!==origin || url.search.includes('qr=') || url.pathname.includes('#bell-qr=')) issues.push('请求地址异常');
    });
    p.on('response',res=>{
      if(res.url().includes('/auth/qr-') && res.headers()['cache-control']!=='no-store') issues.push('登录码响应被缓存');
    });
    await p.goto(origin);
    await p.locator('main[data-state=signed-out]').waitFor();
    return p;
  };
  const button=(p,name)=>p.getByRole('button',{name,exact:true});
  const click=async(p,name)=>button(p,name).click();
  const agree=p=>p.getByLabel('已阅读并同意体验须知',{exact:true}).check();
  const fits=async p=>check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth
    && [...document.querySelectorAll('dialog[open],button')].filter(e=>e.offsetWidth && (!e.closest('dialog')||e.closest('dialog').open))
      .every(b=>b.getBoundingClientRect().left>=-1 && b.getBoundingClientRect().right<=innerWidth+1)),'登录页横向溢出');
  try {
    const pc=await tab(1440,900), mobile=await tab(390,844);
    stage='手机端独立账号登录';
    const inbox=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':'student01'}});
    check(inbox.ok(),'无法获取联调身份');
    await click(mobile,'密码登录');
    await mobile.getByLabel('账号',{exact:true}).fill('student01');
    await mobile.getByLabel('密码',{exact:true}).fill(await inbox.text());
    await agree(mobile);
    await click(mobile,'登录');
    await mobile.locator('main[data-state=signed-in]').waitFor();
    stage='电脑同意与扫码';
    await click(pc,'切换外观');
    await click(pc,'扫码登录');
    check(await button(pc,'生成登录码').isDisabled(),'未同意即可生成登录码');
    await agree(pc);
    const scan=async()=>{
      const [response]=await Promise.all([pc.waitForResponse(r=>r.url()===origin+'/auth/qr-start'),click(pc,'生成登录码')]);
      check(response.ok(),'二维码请求失败');
      const ticket=await response.json();
      await pc.getByRole('img',{name:'电脑登录二维码'}).waitFor();
      await fits(pc);
      // Exercise the local scan hand-off without screenshots, clipboard, camera,
      // third-party image services or retaining a login URL in the report.
      await mobile.goto(origin+'/#bell-qr='+ticket.scan);
      await mobile.getByRole('dialog',{name:'确认电脑登录'}).waitFor();
      await button(mobile,'确认登录').waitFor();
      check(!new URL(mobile.url()).hash,'手机保留了扫码参数');
      const proof=await mobile.locator('dialog[open] .qr-match').textContent();
      check(proof===ticket.matchCode && proof===await pc.locator('.qr-match').textContent(),'核对码不一致');
      await fits(mobile);
      check(!await button(pc,'登录此电脑').count(),'扫码后未确认直接登录');
    };
    await scan();
    stage='手机拒绝登录';
    await click(mobile,'拒绝登录');
    await pc.getByText('扫码登录已取消。',{exact:true}).waitFor();
    check(!await pc.locator('main[data-state=signed-in]').count(),'拒绝后仍登录成功');
    stage='手机核对时断线，授权已送达但响应丢失';
    await mobile.route('**/auth/qr-scan',r=>r.abort(),{times:1});
    const [start]=await Promise.all([pc.waitForResponse(r=>r.url()===origin+'/auth/qr-start'),click(pc,'生成登录码')]);
    const retryTicket=await start.json();
    await mobile.goto(origin+'/#bell-qr='+retryTicket.scan);
    await click(mobile,'重新核对');
    await button(mobile,'确认登录').waitFor();
    check(await mobile.locator('dialog[open] .qr-match').textContent()===retryTicket.matchCode,'重查核对码不一致');
    let decisions=0;
    mobile.on('request',r=>{if(r.url()===origin+'/auth/qr-decide') decisions++;});
    await mobile.route('**/auth/qr-decide',async route=>{
      const response=await route.fetch({maxRetries:0});
      await response.dispose();
      await route.abort();
    },{times:1});
    await click(mobile,'确认登录');
    await click(mobile,'重新核对');
    await mobile.locator('dialog[open]').getByText(/已确认，请回到电脑/).waitFor();
    check(decisions===1&&!await button(mobile,'确认登录').count(),'核对时重复授权');
    await click(mobile,'关闭');
    await button(pc,'登录此电脑').waitFor();
    await click(pc,'取消扫码登录');
    await button(pc,'生成登录码').waitFor();
    stage='手机确认与电脑领取公共会话';
    await pc.setViewportSize({width:1024,height:768});
    await mobile.setViewportSize({width:320,height:660});
    await scan();
    await click(mobile,'确认登录');
    await click(pc,'登录此电脑');
    await pc.locator('main[data-state=signed-in]').waitFor();
    const me=p=>p.evaluate(async()=>{const data=await (await fetch('/auth/me')).json();return data.user;});
    const a=await me(mobile), b=await me(pc);
    check(a.id===b.id && a.sessionId!==b.sessionId && b.personal===false,'电脑会话未独立或默认不是公共设备');
    stage='扫码后进入当前学生的学习首页';
    await pc.getByRole('heading',{name:'学习首页',exact:true}).waitFor();
    const navigation=pc.getByRole('navigation',{name:'主导航',exact:true});
    check(b.active?.role==='student' && await button(navigation,'首页').getAttribute('aria-current')==='page' &&
      !await button(navigation,'作业批阅').count(),'扫码领取后的身份与首页不符');
    stage='手机远程撤销电脑会话';
    const success=await mobile.evaluate(async sessionId=>{
      const state=await (await fetch('/auth/me')).json();
      return (await fetch('/auth/revoke',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},
        body:JSON.stringify({sessionId})})).ok;
    },b.sessionId);
    check(success && !(await me(pc)) && !!(await me(mobile)),'撤销目标会话失败');
    await pc.reload();
    await pc.locator('main[data-state=signed-out]').waitFor();
    check(!await navigation.count(),'远程撤销后仍展示学生桌面');
    check(!issues.length,issues[0]);
    return 'P11 手机确认登录通过。两端独立浏览器使用二维码链接，核对码一致，拒绝后重新发起，断网重查且不重复授权，手机确认、电脑领取公共会话、远程撤销，四种宽度与两种主题。未用实体相机。';
  } catch(e) {
    throw Error('P11 手机确认登录'+(e?.name==='TimeoutError'?'超时':'失败')+' · '+stage);
  } finally { await Promise.all(contexts.map(c=>c.close())); }
}
