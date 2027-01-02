async page => {
  // Use only the disposable school seeded by prepareCourseScreens.
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview required');
  const shots = 'output/playwright/pc-restoration/PC08-A/run/PC02/shots/';
  const sizes = [[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const contexts = [], issues = [];
  let stage = '准备', action = '', total = 0;
  const check = (ok, label) => {
    if (!ok) { action = label; throw Error(); }
  };
  const button = (root, name) => root.getByRole('button', { name, exact: true });
  const click = (root, name) => {
    action = '点击 ' + name;
    return button(root, name).click();
  };
  const field = (p, name) => p.getByLabel(name, { exact:true });
  const focus = node => node.evaluate(el => el === document.activeElement);
  const major = (p, title) => {
    action = '等待 ' + title;
    return p.locator('.pc-head').getByRole('heading', {name:title, exact:true}).waitFor();
  };
  async function shot(p, name) {
    action = '复核 ' + name;
    await p.locator('main[data-state="signed-in"]').waitFor();
    await p.locator('main > .message').waitFor({state:'hidden'});
    check(!await p.locator('input[type=password],input[autocomplete="one-time-code"],.edu-code,code,canvas,.qr-match,.ls-qr').count(),
      '敏感字段存在，禁止截图');
    await p.mouse.move(1, 1);
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, image => image.decode()));
    });
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '页面横向溢出');
    await p.screenshot({ path:shots + name + '.png', animations:'disabled', caret:'hide' });
    total++;
  }
  async function login(role) {
    stage = role + ' · 密码登录';
    const context = await page.context().browser().newContext({
      viewport:{width:1440,height:900}, reducedMotion:'reduce',
    });
    contexts.push(context);
    const p = await context.newPage();
    p.setDefaultTimeout(14000);
    p.on('pageerror', () => issues.push('脚本异常'));
    p.on('response', r => {
      const path = new URL(r.url()).pathname;
      if (path.startsWith('/assets/') && r.status() >= 400) issues.push('静态资源失效');
    });
    p.on('request', r => {
      if (new URL(r.url()).pathname === '/agent/start') issues.push('转入小铃时自动发出提问');
    });
    await p.goto(origin);
    await click(p, '密码登录');
    const id = role + '01';
    const inbox = await page.request.post(origin + '/__browser-inbox', {headers:{'x-test-inbox':id}});
    check(inbox.ok(), '未创建测试身份');
    action = '登录表单';
    await field(p,'账号').fill(id);
    await field(p,'密码').fill(await inbox.text());
    await field(p,'已阅读并同意体验须知').check();
    await field(p,'这是我的个人设备').setChecked(role === 'teacher');
    await click(p,'登录');
    await p.locator('.online-pc[data-theme="sunny"]').waitFor();
    return p;
  }
  async function layout(p, width, height, collapsed = width < 1400) {
    action = '视口 ' + width + '×' + height + (collapsed ? ' 收起' : ' 展开');
    await p.setViewportSize({width,height});
    const sidebar = p.locator('.pc-sidebar[data-rail="' + (collapsed ? 'small' : 'large') + '"]');
    await sidebar.waitFor();
    const expected = collapsed ? (width < 1200 ? 68 : 80) :
      width < 1200 ? 184 : width < 1400 ? 198 : width < 1800 ? 222 : width < 2210 ? 255 : 272;
    const font = width < 1200 ? 15 : width < 1800 ? 16 : width < 2210 ? 18 : 20;
    const result = await sidebar.evaluate(el => {
      const rail=el.getBoundingClientRect();
      const nav=el.querySelector('nav').getBoundingClientRect();
      const bottom=el.querySelector('.pc-account').getBoundingClientRect();
      const fits=[...el.querySelectorAll('.pc-account button')].every(btn => {
        const r=btn.getBoundingClientRect();
        return r.width>0 && r.height>0 && r.left>=-1 && r.right<=rail.right+1 && r.bottom<=innerHeight+1;
      });
      return { width:rail.width, font:parseFloat(getComputedStyle(el).fontSize),
        fits:fits && nav.bottom<=bottom.top+1 && bottom.bottom<=innerHeight+1 &&
          document.documentElement.scrollWidth<=innerWidth+1 };
    });
    check(result.width === expected && result.font === font, action+' 侧栏宽度或字号不符');
    check(result.fits, action+' 底部菜单或页面溢出');
  }
  async function verify(role) {
    const p = await login(role);
    const teacher = role === 'teacher';
    const nav = p.getByRole('navigation', {name:'主导航',exact:true});
    const sidebar = p.locator('.pc-sidebar');
    const menu = sidebar.locator('.pc-identity .pc-pop');
    async function account(name) {
      await click(sidebar,'账户菜单');
      await click(menu,name);
      await menu.waitFor({state:'hidden'});
    }
    const header = p.locator('.pc-head');
    const search = field(p,'搜索课程、作业或资料');
    const result = p.getByRole('group', {name:'搜索结果',exact:true});
    const dialog = p.getByRole('dialog', {name:'个性化',exact:true});
    const destinations = [
      ['我的课程','courses','我的课程'],
      ...(teacher ? [['我的资料','materials','资料库'],['作业批阅','reviews','作业批阅']] :
        [['我的作业','papers','我的作业']]),
      [teacher?'课堂复盘':'往期小结','history','课堂记录'],
      [teacher?'平时分台账':'我的学情','ledger','成绩与学情'],
      [teacher?'同问答疑':'研学实践','research','实验与研学'],
      ['消息','messages','消息中心'], ['小铃','agent','小铃工作台'],
    ];
    const expected = ['首页', ...destinations.map(([name]) => name)];
    async function home() {
      await major(p, teacher ? '教学工作台' : '学习首页');
      await search.waitFor();
      check(await nav.locator('button').evaluateAll(nodes => nodes.map(el => el.getAttribute('aria-label')).join('/')) ===
        expected.join('/'), '主导航顺序或角色错误');
      check(await nav.locator('[aria-current="page"]').getAttribute('aria-label') === '首页' &&
        !await p.locator('.profile').count(), '首页仍挂在个人中心');
      check(await button(sidebar,'账户菜单').getAttribute('aria-expanded')==='false' &&
        !await button(sidebar,'设置').count() && !await button(sidebar,'个性化').count(),
        '头像菜单未收起或设置、个性化仍在侧栏常驻');
      action = '等待正式课表及课程入口';
      await p.locator(teacher ? '.pc-teach .pc-teach-action' : '.pc-student-action').first().waitFor();
      if (!teacher) await p.locator('.pc-shelf button[data-group]').first().waitFor();
      if (teacher) await sidebar.locator('.pc-count').waitFor();
    }
    for (const theme of ['sunny','studio']) {
      const key = role + '-' + theme + '-';
      stage = key + '首页';
      await p.locator('.online-pc[data-theme="' + theme + '"]').waitFor();
      await home();
      for (const [width,height] of sizes) {
        await layout(p,width,height);
        await shot(p,key+width);
      }
      for (const width of [1199,1200,1399,1400,1799,1800,2209,2210]) await layout(p,width,860);
      // Effective viewport of a 1920×1080 screen at 125% and 150% zoom.
      for (const scale of [1.25,1.5]) await layout(p,1920/scale,1080/scale);
      await layout(p,1024,640);
      await click(sidebar,'展开导航');
      await layout(p,1024,640,false);
      await click(sidebar,'折叠导航');
      await layout(p,1024,640,true);
      stage = key + '折叠导航的账户菜单';
      await account('设置');
      await major(p,'设置');
      await click(header,'返回');
      await home();
      await account('个性化');
      await dialog.waitFor();
      await p.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      check(await focus(button(sidebar,'账户菜单')), '折叠导航退出预览后未回到头像');
      const bell = await button(nav,'小铃').locator('svg').evaluate(icon=>icon.outerHTML);
      stage = key + '跨越手机分界';
      await p.setViewportSize({width:1023,height:768});
      const dock = p.locator('nav.fusion-dock');
      await dock.waitFor();
      check(await dock.getByRole('button').count() === 4 && !await sidebar.count(), '手机底栏或菜单分流错误');
      check(await button(dock,'小铃').locator('svg').evaluate(icon=>icon.outerHTML)===bell, '桌面与手机小铃图标不一致');
      await layout(p,1024,768);
      await layout(p,1440,900);
      await home();
      stage = key + '账户和返回';
      await click(sidebar,'账户菜单');
      for (const name of ['个人中心','身份管理','登录安全','设置','个性化','通用设置','退出登录']) await button(menu,name).waitFor();
      await shot(p,key+'account');
      await p.keyboard.press('Escape');
      await menu.waitFor({state:'hidden'});
      check(await focus(button(sidebar,'账户菜单')), '账户菜单关闭后焦点丢失');
      await account('个人中心');
      await major(p,'个人中心');
      await button(p,'复制编号').waitFor();
      check(await button(sidebar,'账户菜单').getAttribute('aria-current')==='page' &&
        !await nav.locator('[aria-current]').count(), '个人中心主导航误选');
      await shot(p,key+'profile');
      await click(p.locator('.acc-root'),'全部设置');
      await major(p,'设置');
      await click(header,'返回');
      await major(p,'个人中心');
      await click(p.locator('.acc-root'),'个人资料');
      await major(p,'个人资料');
      await click(header,'返回');
      await major(p,'个人中心');
      await click(header,'返回');
      await home();
      for (const [label, route, title] of destinations) {
        stage = key + '主导航 · ' + label;
        await click(nav,label);
        if (route==='messages') await p.locator('.pmi-list').waitFor();
        else if (route==='research') await p.locator(teacher?'.prf-list':'.prj-desk').waitFor();
        else if (route==='ledger') await p.locator(teacher?'.pgb':'.plb').waitFor();
        else if (route==='history') await p.locator(teacher?'.ptj-list':'.psj-list').waitFor();
        else await major(p,title);
        await p.locator('.online-pc[data-desktop-page="' + route + '"] .acc-root .edu-body').first().waitFor();
        check(await nav.locator('[aria-current="page"]').getAttribute('aria-label')===label,'高亮与落点不一致');
        if (route==='research') {
          check(await p.locator('.acc-root .prc').getAttribute('data-section')===(teacher?'questions':'projects'),'研学初始分区不符合身份');
          await p.locator('.prc-head').getByText(teacher?'课后同问':'实验与研学',{exact:true}).waitFor();
        }
      }
      await click(nav,'首页');
      await home();
      stage = key + '设置预览取消';
      await account('设置');
      await major(p,'设置');
      check(await button(sidebar,'账户菜单').getAttribute('aria-current')==='page' &&
        !await nav.locator('[aria-current]').count(),'设置页未高亮头像或主导航误选');
      await button(p.locator('.pc-settings'),'消息通知').getByText(/已开启|已关闭|仅保留课堂|\d+:\d+/).waitFor();
      await shot(p,key+'settings');
      await click(p.locator('.acc-root'),'个性化');
      await dialog.waitFor();
      await click(dialog,theme==='sunny'?'光序':'晴日');
      await p.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      await major(p,'设置');
      check(await p.locator('.online-pc').getAttribute('data-theme')===theme,'取消预览改变外观');
      await click(header,'返回');
      await home();
      stage = key + '按作业名查找';
      await search.fill('荷塘月色');
      const task = result.locator('button').filter({hasText:'散文阅读'}).filter({hasText:'作业'}).first();
      await task.click();
      await major(p,teacher?'发放详情':'练习详情');
      await p.locator('.acc-root').getByText(/荷塘月色/).first().waitFor();
      await click(header,'返回');
      await home();
      check(await search.inputValue()==='荷塘月色','作业返回丢失搜索词');
      stage = key + '课程与键盘';
      await search.fill('电路原理');
      const course = result.locator('button').filter({hasText:'电路原理'}).first();
      await course.waitFor();
      await result.getByText('正在查找…').waitFor({state:'hidden'});
      await shot(p,key+'search');
      // IME confirmation must not open the first matching course.
      action = '输入法候选确认';
      await search.evaluate(el => el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true})));
      await result.waitFor({state:'hidden'});
      await search.press('Enter');
      check(await focus(search) && !await result.count(),'合成中按 Enter 触发跳转或搜索');
      await search.evaluate(el => el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:el.value})));
      await course.waitFor();
      await search.press('ArrowDown');
      check(await focus(course), '方向键未选择课程');
      await p.keyboard.press('Escape');
      await result.waitFor({state:'hidden'});
      check(await focus(search), '搜索关闭未还原焦点');
      await search.press('Enter');
      await course.waitFor();
      await search.press('ArrowDown');
      await p.keyboard.press('Enter');
      await major(p,'课程详情');
      await p.locator('.edu-hero').getByText('电路原理',{exact:true}).waitFor();
      check(await button(nav,'我的课程').getAttribute('aria-current')==='page', '搜索跳转未选中课程');
      stage = key + '课详跨端保留班级';
      const sameClass = await p.locator('.edu-hero span').innerText();
      await p.setViewportSize({width:1023,height:768});
      await p.locator(teacher?'.fusion-mobile .fusion-pagebar':'.fusion-mobile [data-academic-page="detail"] .mc-facts')
        .getByText(teacher?sameClass:'教学班 · '+sameClass,{exact:true}).waitFor();
      await layout(p,1440,900);
      await major(p,'课程详情');
      check(await p.locator('.edu-hero span').innerText()===sameClass,'跨端后进入不同教学班');
      action = '浏览器后退';
      await p.goBack();
      await home();
      check(await search.inputValue()==='电路原理','返回未保留搜索词');
      await search.fill('');
      stage = key + '个性化';
      await account('个性化');
      await dialog.waitFor();
      check(await dialog.locator('.pc-mini > div:first-child > span').allTextContents().then(items=>items.join('/')===expected.join('/')),
        '个性化预览中的侧栏与当前身份不一致');
      await shot(p,key+'appearance');
      await click(dialog,'查看大图');
      await click(dialog,'收起大图');
      await click(dialog,theme==='sunny'?'光序':'晴日');
      check(await p.locator('.online-pc').getAttribute('data-theme')===theme,'预览阶段提前写入主题');
      await click(dialog,'完成');
      await dialog.waitFor({state:'hidden'});
      await p.locator('.online-pc[data-theme="' + (theme==='sunny'?'studio':'sunny') + '"]').waitFor();
    }
    stage = role + ' · 外观查看全部课程';
    await account('个性化');
    await click(dialog,'查看全部课程');
    await major(p,'我的课程');
    await click(header,'返回');
    await home();
    stage = role + ' · 双窗口外观';
    const peer=await p.context().newPage();
    peer.setDefaultTimeout(14000);
    await peer.goto(origin);
    const themed = (tab, name) => tab.locator('.online-pc[data-theme="'+name+'"]').waitFor();
    await themed(peer,'sunny');
    await p.bringToFront();
    await click(header,'切换外观');
    await themed(p,'studio');
    await themed(peer,teacher?'studio':'sunny');
    const preference = () => p.evaluate(() => localStorage.getItem('afterbell.mobile.appearance.v1'));
    check(await preference()===(teacher?'studio':null),'公共会话写入设备或个人设备未持久化');
    await peer.bringToFront();
    await click(peer.locator('.pc-head'),'切换外观');
    await themed(peer,teacher?'sunny':'studio');
    await themed(p,teacher?'sunny':'studio');
    check(await preference()===(teacher?'sunny':null),'另一窗口覆盖了公共设备偏好或个人设备未同步');
    await peer.close();
    await p.bringToFront();
    if (!teacher) {
      await click(header,'切换外观');
      await themed(p,'sunny');
    }
    stage = role + ' · 搜索转小铃';
    const prompt = field(p, '给小铃的要求');
    async function ask(term) {
      action = '等待授权范围内搜索完成';
      await search.fill(term);
      for (let i=0;i<8;i++) {
        await result.waitFor();
        await result.getByText('正在查找…').waitFor({state:'hidden'});
        if (!await button(result,'继续查找').isVisible()) break;
        await click(result,'继续查找');
      }
      await click(result,'带到小铃提问');
      await major(p,'小铃工作台');
      await prompt.waitFor();
    }
    await ask('未命中关键词甲');
    check(await prompt.inputValue()==='未命中关键词甲','关键词未带入');
    const draft='未发送的中文提问，请保留这段文字';
    await prompt.fill(draft);
    await click(sidebar,'折叠导航');
    await click(p,'小铃菜单');
    await click(p,'切换外观');
    await p.setViewportSize({width:1023,height:768});
    await sidebar.waitFor({state:'detached'});
    check(await prompt.inputValue()===draft,'缩到手机丢失提问');
    await layout(p,1024,768);
    check(await prompt.inputValue()===draft,'恢复桌面丢失提问');
    await click(header,'返回');
    await home();
    await ask('未命中关键词乙');
    check(await prompt.inputValue()===draft,'再次搜索覆盖了草稿');
    await click(p,'小铃菜单');
    await p.getByText('已保留本班未发送的提问',{exact:true}).waitFor();
    check(!issues.length,issues[0]);
  }
  try {
    for (const role of ['teacher','student']) await verify(role);
    check(total===44 && !issues.length,issues[0] || '取证未完成');
    return 'PC02 师生双主题、六档宽度、主导航逐项落点、设置与个人中心、双窗外观、中文合成、键盘搜索、课详跨端后退与小铃保稿通过，44 张联网实拍。';
  } catch (error) {
    throw Error('PC02 · ' + stage + ' · ' + action + ' · ' + error.name);
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
}
