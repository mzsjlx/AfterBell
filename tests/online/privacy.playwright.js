async page=>{
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview only');
  const contexts=[],issues=[];
  let step='确认登录须知';
  const check=(ok,label)=>{if (!ok) throw Error(label);};
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
  const field=(p,name)=>p.getByLabel(name,{exact:true});
  const toggle=p=>field(p,'学情同步');
  const show=(p,text)=>p.getByText(text,{exact:true}).first().waitFor();
  const shot=async (tab,width,label)=>{
    await tab.setViewportSize({width,height:width>=1024?900:790});
    await tab.locator('main > .message').waitFor({state:'hidden'});
    const fits=await tab.evaluate(async()=>{
      await document.fonts.ready;
      window.scrollTo(0,0);
      return document.documentElement.scrollWidth<=innerWidth &&
        [...document.querySelectorAll('button,select,textarea,input,summary')].filter(e=>e.offsetWidth).every(e=>{
          const box=e.getBoundingClientRect();
          return box.left>=-1 && box.right<=innerWidth+1;
        });
    });
    check(fits && !await tab.locator('[data-lesson-code],input[type=password],code').count(),'页面溢出或包含敏感内容');
    await tab.screenshot({path:'output/playwright/p11-privacy-'+label+'-'+width+'.png',fullPage:true,animations:'disabled'});
  };
  const read=async (tab,action,trigger)=>{
    const [response]=await Promise.all([tab.waitForResponse(r=>r.url()===origin+'/auth/privacy/'+action),trigger()]);
    check(response.ok() && response.headers()['cache-control']==='no-store','响应未通过检查');
    return response.json();
  };
  const launch=async(account,widths)=>{
    const inbox=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':account}});
    check(inbox.ok(),'未取得虚构身份');
    const proof=await inbox.text();
    const tabs=[];
    for (const width of widths) {
      const context=await page.context().browser().newContext({viewport:{width,height:820},reducedMotion:'reduce'});
      contexts.push(context);
      const tab=await context.newPage();
      tab.setDefaultTimeout(15000);
      tab.on('pageerror',()=>issues.push('页面脚本异常'));
      await tab.goto(origin);
      await click(tab,'密码登录');
      if (width>=1024) await click(tab,'切换外观');
      if (width===320) {
        await click(tab,'《体验须知》');
        const notice=tab.getByRole('dialog');
        await notice.getByText('隐私政策摘要',{exact:true}).click();
        await notice.getByText('服务协议摘要',{exact:true}).click();
        check(await notice.locator('details[open]').count()===2 && (await notice.innerText()).includes('trial-v2'),'须知内容不完整');
        await click(notice,'知道了');
        check(!await field(tab,'已阅读并同意体验须知').isChecked(),'浏览须知自动勾选');
      }
      await field(tab,'账号').fill(account);
      await field(tab,'密码').fill(proof);
      await field(tab,'已阅读并同意体验须知').check();
      await click(tab,'登录');
      await tab.locator('main[data-state="signed-in"][data-theme="'+(width>=1024?'studio':'sunny')+'"]').waitFor();
      if (width < 1024) await click(tab,'我的');
      await click(tab,width>=1024?'外观':'通用设置');
      tabs.push(tab);
    }
    return tabs;
  };
  try {
    const [phone,pc]=await launch('student01',[320,1440]);
    step='隐私与协议默认状态';
    const state=await read(phone,'status',()=>click(phone,'隐私与协议'));
    check(!state.enabled && state.available && !state.history.length &&
      state.accepted.length===1 && state.accepted[0].version==='trial-v2','版本或默认值不符');
    await show(phone,'隐私政策与服务协议 · trial-v2');
    await show(phone,'暂无选择记录 · 默认关闭');
    await shot(phone,320,'initial');
    step='开通与跨设备读取';
    const counts=await read(phone,'summary',()=>toggle(phone).click());
    check(counts.revision===1 && counts.lessons===0,'同步计数异常');
    await show(phone,'同意同步 · trial-v2');
    await read(pc,'summary',()=>click(pc,'隐私与协议'));
    await show(pc,'本人已到 0 / 0 次');
    check(await toggle(pc).isChecked(),'跨设备未同步');
    await shot(pc,1440,'on');
    step='跨设备撤回并验证停止';
    const withdrawn=await read(pc,'choice',()=>toggle(pc).click());
    check(!withdrawn.enabled && withdrawn.revision===2,'未成功撤回');
    await show(pc,'撤回同步 · trial-v2');
    await read(phone,'status',()=>click(phone,'重新读取'));
    await show(phone,'撤回同步 · trial-v2');
    check(!await toggle(phone).isChecked() && !await phone.getByText('本人已到 0 / 0 次').count(),'撤回后仍显示学情');
    await phone.getByText('隐私政策摘要',{exact:true}).click();
    await shot(phone,390,'withdrawn');
    step='教师默认值与服务协议';
    const [teacher]=await launch('teacher01',[1024]);
    await click(teacher,'隐私与协议');
    await show(teacher,'暂无选择记录 · 默认关闭');
    await teacher.getByText('服务协议摘要',{exact:true}).click();
    await shot(teacher,1024,'terms');
    check(!issues.length,'浏览器错误');
    return 'P11 隐私与协议通过。登录前查看摘要、版本记录、默认关闭、跨设备开启与撤回、身份隔离，覆盖晴日、光序与四种宽度。';
  } catch (error) {
    throw Error('P11 隐私验收'+(error?.name==='TimeoutError'?'超时':'失败')+' · '+step);
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
}
