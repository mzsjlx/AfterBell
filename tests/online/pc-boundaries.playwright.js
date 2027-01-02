async page => {
  // Real signed-in pages in a disposable school. One isolated browser context per role.
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const dir = 'output/playwright/pc-restoration/PC08-A/boundaries/';
  const contexts = [], shots = new Set(), issues = [];
  const dimensions = [
    [1440,900,'1440'], [1024,640,'1024-short'], [1536,864,'zoom125',1.25], [1280,720,'zoom150',1.5],
  ];
  const sizes = [[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const edges = [1199,1200,1399,1400,1799,1800,2209,2210];
  const btn = (root,name) => root.getByRole('button',{name,exact:true});
  const field = (root,name) => root.getByLabel(name,{exact:true});
  const nav = p => p.getByRole('navigation',{name:'主导航',exact:true});
  const side = p => p.locator('.pc-sidebar');
  const title = (p,name) => p.locator('.pc-head').getByRole('heading',{name,exact:true}).waitFor();
  let stage = '启动', action = '', measured = 0;
  const check = (ok,label) => { if (!ok) { action = label; throw Error(); } };
  const settle = p => p.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });

  function watch(p) {
    p.setDefaultTimeout(15000);
    p.on('pageerror', () => issues.push('页面异常'));
    p.on('response', r => {
      if (new URL(r.url()).pathname.startsWith('/assets/') && r.status() >= 400) issues.push('静态资源错误');
    });
    return p;
  }
  async function login(role) {
    stage = role+' 密码登录';
    const context = await page.context().browser().newContext({
      viewport:{width:1440,height:900}, reducedMotion:'reduce',
    });
    contexts.push(context);
    const p = watch(await context.newPage());
    const id = role+'01';
    const inbox = await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':id}});
    check(inbox.ok(),'隔离身份不可用');
    await p.goto(origin);
    await btn(p,'密码登录').click();
    await field(p,'账号').fill(id);
    await field(p,'密码').fill(await inbox.text());
    await field(p,'已阅读并同意体验须知').check();
    await field(p,'这是我的个人设备').check();
    await btn(p,'登录').click();
    return p;
  }

  async function home(p,role,theme) {
    action = '验证登录落点及身份';
    const teacher = role === 'teacher';
    await p.locator('.online-pc[data-theme="'+theme+'"][data-desktop-page="home"]').waitFor();
    await title(p,teacher?'教学工作台':'学习首页');
    await p.locator(teacher?'.pc-teach .pc-teach-action':'.pc-student-action').first().waitFor();
    if (teacher) {
      // Empty initials and a disabled classroom button also exist while loading.
      await p.locator('.pc-grading .pc-review').first().waitFor();
      await p.locator('.pc-teach .pc-teach-action:enabled').first().waitFor();
    } else {
      await p.locator('.pc-shelf [data-group]').first().waitFor();
    }
    await p.locator('.pc-agenda [role="status"]').waitFor({state:'hidden'});
    const to = name => btn(nav(p),name);
    check(await to('首页').getAttribute('aria-current')==='page' &&
      await to(teacher?'作业批阅':'我的作业').count()===1 &&
      !await to(teacher?'我的作业':'作业批阅').count() &&
      !await p.locator('.pcf-hero,.profile').count(),'主导航与角色不符或首页和个人中心混排');
    check(await p.locator('.online-pc').getAttribute('data-teacher')===String(teacher),'身份不符');
  }
  async function profile(p) {
    await title(p,'个人中心');
    await p.locator('.pcf-hero p').filter({hasText:'班'}).waitFor();
    await btn(p,'复制编号').waitFor();
    check(await btn(side(p),'账户菜单').getAttribute('aria-current')==='page' &&
      !await nav(p).locator('[aria-current]').count(),'个人中心高亮错误');
  }
  async function viewport(p,cdp,width,height,scale=1) {
    // Reproduce the effective CSS viewport and DPR of 1920×1080 Chrome at
    // 125% and 150%. This is metrics emulation, not browser chrome or OS zoom.
    await p.setViewportSize({width,height});
    await cdp.send('Emulation.setDeviceMetricsOverride',{
      width,height,screenWidth:width,screenHeight:height,deviceScaleFactor:scale,mobile:false,
    });
    await settle(p);
    check(await p.evaluate(([w,h,d])=>innerWidth===w && innerHeight===h && devicePixelRatio===d,
      [width,height,scale]),'CSS 视口或 DPR 未生效');
  }
  async function layout(p,cdp,width,height,scale=1) {
    action = '视口 '+width+'×'+height+' @'+scale;
    await viewport(p,cdp,width,height,scale);
    const compact = width<1400;
    const rail = p.locator('.pc-sidebar[data-rail="'+(compact?'small':'large')+'"]');
    await rail.waitFor();
    const expected = compact ? (width<1200?68:80) : width<1800?222:width<2210?255:272;
    const size = width<1200?15:width<1800?16:width<2210?18:20;
    const fail = await rail.evaluate((el,[expected,size])=>{
      const side = el.getBoundingClientRect();
      if (Math.abs(side.width-expected)>0.5 || parseFloat(getComputedStyle(el).fontSize)!==size) return '侧栏宽度或字体偏离定稿';
      const box = el.querySelector('.pc-account').getBoundingClientRect();
      if (box.bottom>innerHeight+1 || el.querySelector('nav').getBoundingClientRect().bottom>box.top+1) return '菜单遮挡';
      for (const node of el.querySelectorAll('.pc-account button')) {
        const r = node.getBoundingClientRect();
        if (r.top<box.top-1 || r.bottom>box.bottom+1 || r.left<0 || r.right>side.right+1) return '账户操作越界';
      }
      const body = document.querySelector('.account-body');
      const content = body.getBoundingClientRect();
      if (document.documentElement.scrollWidth>innerWidth+1 || content.left<side.right-1 || content.right>innerWidth+1)
        return '页面越界或菜单与正文重叠';
      if (body.scrollWidth>body.clientWidth+1) return '主内容横向溢出';
      return '';
    },[expected,size]);
    check(!fail,action+' '+fail);
    measured++;
  }
  async function capture(p,name) {
    action = '取证 '+name;
    await p.locator('main[data-state="signed-in"]').waitFor();
    await p.locator('main > .message').waitFor({state:'hidden'});
    await p.mouse.move(1,1);
    await settle(p);
    check(!await p.locator('input[type=password], input[autocomplete="one-time-code"], [data-lesson-code], .edu-code, code, canvas, .qr-match, .ls-qr').count(),'发现敏感字段');
    check(!shots.has(name),'重复截图');
    await p.evaluate(async () => {
      await Promise.all(Array.from(document.images, img=>img.decode()));
    });
    await p.screenshot({path:dir+name+'.png',scale:'css',animations:'disabled',caret:'hide'});
    shots.add(name);
  }
  async function mobile(p,cdp,theme,width,height) {
    action = '手机分流 '+width;
    await viewport(p,cdp,width,height);
    const dock = p.locator('nav.fusion-dock');
    await p.locator('main[data-state="signed-in"][data-theme="'+theme+'"]').waitFor();
    await dock.waitFor();
    await btn(p,'切换课程').waitFor();
    await p.locator('.edu-board .fs-cover .fs-title').waitFor();
    check(!await side(p).count() && await dock.getByRole('button').count()===4,'桌面导航残留或底栏缺失');
    for (const name of ['首页','消息','小铃','我的']) await btn(dock,name).waitFor();
    check(await btn(dock,'首页').getAttribute('aria-current')==='page','手机分流选中非首页');
    check(await dock.evaluate(el=>document.documentElement.scrollWidth<=innerWidth+1 &&
      [...el.querySelectorAll('button')].every(b=>{
        const r=b.getBoundingClientRect();
        return r.width>=40 && r.height>=40 && r.left>=-1 && r.right<=innerWidth+1 &&
          r.bottom<=innerHeight+1 && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      })),'手机底栏遮挡或页面越界');
  }

  async function focused(node,label) {
    action = label;
    await node.waitFor();
    await node.evaluate(el => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    check(await node.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return document.activeElement===el && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),label+' 未获得焦点或被遮挡');
  }
  async function tabTo(p,node,label) {
    action = 'Tab 导航至'+label;
    await node.waitFor();
    for(let i=0;i<45;i++){
      if(await node.evaluate(el=>el===document.activeElement)) return focused(node,action);
      await p.keyboard.press('Tab');
    }
    check(false,action+' 失败');
  }
  async function exercise(role) {
    const p = await login(role);
    const cdp = await p.context().newCDPSession(p);
    const press = key => p.keyboard.press(key);
    const button = name => btn(side(p),name);
    for(const theme of ['sunny','studio']) {
      const name = role+'-'+(theme==='sunny'?'sunny':'opal');
      if (theme==='studio') await btn(p.locator('.pc-head'),'切换外观').click();
      stage = name+' 首页和自动断点';
      await home(p,role,theme);
      for (const [w,h] of sizes) await layout(p,cdp,w,h);
      for (const w of [...edges,...edges.slice().reverse()]) await layout(p,cdp,w,860);
      await mobile(p,cdp,theme,1023,768);
      await layout(p,cdp,1024,768);
      await home(p,role,theme);
      await mobile(p,cdp,theme,390,844);
      await capture(p,name+'-mobile-390');
      for (const [w,h,key,dpr] of dimensions) {
        await layout(p,cdp,w,h,dpr);
        await home(p,role,theme);
        await capture(p,name+'-home-'+key);
      }
      await layout(p,cdp,1440,900);
      stage = name+' 键盘与焦点';
      await p.reload();
      await home(p,role,theme);
      await tabTo(p,button('首页'),'首页');
      await tabTo(p,button(role==='teacher'?'作业批阅':'我的作业'),'作业');
      await tabTo(p,button('账户菜单'),'账户菜单');
      await press('Enter');
      await focused(button('个人中心'),'打开账户菜单');
      await tabTo(p,button('设置'),'设置');
      await tabTo(p,button('个性化'),'个性化');
      await press('Enter');
      const dialog = p.getByRole('dialog',{name:'个性化'});
      await dialog.waitFor();
      await tabTo(p,btn(dialog,'查看大图'),'查看大图');
      await press('Enter');
      await btn(dialog,'收起大图').waitFor();
      await press('Escape');
      await focused(btn(dialog,'查看大图'),'收起大图');
      await press('Escape');
      await dialog.waitFor({state:'hidden'});
      await focused(button('账户菜单'),'退出外观预览返回头像');
      await press('Enter');
      await focused(button('个人中心'),'个人中心');
      await press('ArrowDown');
      await focused(button('身份管理'),'身份管理');
      await press('Escape');
      await focused(button('账户菜单'),'关闭账户菜单');
      await press('ArrowDown');
      await focused(button('个人中心'),'重新打开菜单');
      await press('Enter');
      stage = name+' 个人中心';
      await profile(p);
      for(const [w,h,key,dpr] of dimensions) {
        await layout(p,cdp,w,h,dpr);
        await profile(p);
        await capture(p,name+'-profile-'+key);
      }
      await layout(p,cdp,1024,640);
      await tabTo(p,btn(p.locator('.pcf-board'),'全部设置'),'矮屏全部设置');
      await press('Enter');
      await title(p,'设置');
      stage = name+' 浏览器返回';
      await p.goBack();
      await profile(p);
      const peer = watch(await p.context().newPage());
      await peer.goto(origin);
      await home(peer,role,theme);
      await peer.close();
      await p.bringToFront();
      await profile(p);
      await p.goBack();
      await home(p,role,theme);
      await layout(p,cdp,1440,900);
      await p.reload();
      await home(p,role,theme);
    }
    await cdp.detach();
  }
  try {
    for(const role of ['teacher','student']) await exercise(role);
    check(!issues.length,issues[0]);
    check(shots.size===36,'截图数量 '+shots.size);
    return 'PC08-A 师生正式登录、首页与个人中心分流、晴日和光序、六档宽度及双向断点、1024×640、手机四入口、1920×1080 下 125% 和 150% 等效 CSS 视口与 DPR、键盘焦点归还、新窗口、刷新与浏览器后退通过。共 '+measured+' 次桌面布局检查、36 张实拍。';
  } catch(error) {
    throw Error('PC08-A · '+stage+' · '+action+' · '+shots.size+' 张 · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
}
