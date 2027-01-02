async page => {
  const { origin } = new URL(page.url());
  if (origin !== 'http://127.0.0.1:5184') throw Error('Disposable local test only');
  const browser = page.context().browser();
  const contexts = [];
  const errors = [];
  const assert = (ok, reason) => { if (!ok) throw Error(reason); };
  const button = (p, name) => p.getByRole('button', {name, exact:true});
  const click = (p, name) => button(p, name).click();
  const field = (p, name) => p.getByLabel(name, {exact:true});
  const back = async p => assert(await p.evaluate(() => window.afterBellBack()), 'Android back action was not handled');
  const title = (p, name) => p.getByRole('heading', { name, exact:true }).waitFor();
  const screen = async width => {
    const context = await browser.newContext({
      viewport:{width, height:width === 320 ? 662 : 844}, isMobile:true, hasTouch:true,
      userAgent:'Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36 AfterBellTrial/0.12.5',
    });
    contexts.push(context);
    const p = await context.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', () => errors.push('page'));
    p.on('response', r => {
      const url = new URL(r.url());
      if (url.pathname.startsWith('/assets/') && r.status() !== 200) errors.push('asset');
    });
    return p;
  };
  const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  async function login(p, user, theme) {
    await p.goto(origin);
    await field(p, '账号').waitFor();
    assert(!await button(p,'验证码登录').count(), 'Wrong login channel');
    if (theme === 'studio') await p.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
    const res = await page.request.post(origin + '/__browser-inbox', {headers:{'x-test-inbox':user}});
    assert(res.ok(), 'Private fixture unavailable');
    await field(p,'账号').fill(user);
    await field(p,'密码').fill(await res.text());
    await field(p,'已阅读并同意体验须知').check();
    await click(p,'登录');
    await p.locator('main[data-state="signed-in"][data-theme="'+theme+'"]').waitFor();
    await button(p, '查看全部课程').waitFor();
    await button(p, '切换课程').waitFor();
    await button(p.locator('nav.fusion-dock'), '首页').waitFor();
    assert(await fits(p), 'Dashboard overflow');
    assert(!await p.evaluate(() => window.afterBellBack()), 'Home intercepted back');
  }
  const course = async p => {
    await click(p, '查看全部课程');
    await title(p,'全部课程');
    await click(p, '电路原理 · 电气 2401');
    await title(p,'课程详情');
  };
  try {
    const student = await screen(320);
    await student.goto(origin + '/connection.html');
    assert(await fits(student), 'Connection overflow');
    await student.screenshot({path:'output/playwright/u083/u083-connect-320.png', fullPage:true});
    const input = field(student, '电脑上的联调地址');
    await input.fill('8.8.8.8');
    await click(student,'进入铃后');
    await student.getByRole('alert').waitFor();
    await input.fill('http://192.168.137.1:5184/');
    await student.route('**/start/**', route => route.fulfill({contentType:'text/plain', body:'OK'}));
    await click(student,'进入铃后');
    await student.waitForURL(origin + '/start/192.168.137.1');
    await student.goto(origin + '/connection.html');
    assert(await input.inputValue() === '192.168.137.1', 'Last address persistence');
    await student.locator('summary').click();
    await click(student,'连接电脑 · USB');
    await student.waitForURL(origin + '/start/usb');

    await student.route('**/health/ready', route => route.abort(), {times:1});
    await student.goto(origin);
    await title(student,'暂时无法连接');
    await click(student,'应用信息与连接');
    const info = student.locator('dialog.trial-info[open]');
    await info.waitFor();
    assert((await info.innerText()).includes('0.12.5 (12005)'), 'Build missing');
    assert(await fits(student), 'Modal overflow');
    await student.screenshot({path:'output/playwright/u083/u083-retry-320.png', fullPage:true});
    await back(student);
    await info.waitFor({state:'hidden'});
    await click(student,'重试');
    await field(student,'账号').waitFor();

    const teacher = await screen(390);
    await login(teacher,'teacher02','studio');
    await login(student,'student01','sunny');
    await click(student, '我的');
    await click(student, '关于铃后');
    await student.getByText('Version 0.12.5', {exact:true}).waitFor();
    await click(student, '版本更新日志');
    await title(student, '版本更新日志');
    const log = student.locator('.acc-timeline article').first();
    assert((await log.innerText()).includes('安卓内测 v0.12.5'), 'Wrong release notes');
    assert((await log.innerText()).includes('教师快问与学生快答'), 'Classroom role labels missing');
    assert(await fits(student), 'Release notes overflow');
    await student.screenshot({path:'output/playwright/u083/u083-notes-320.png', fullPage:true});
    await back(student);
    await click(student, '检查新版本');
    await student.getByText(/暂未接入更新服务/).first().waitFor();
    await back(student);
    await click(student, '通用设置');
    await click(student, '隐私与协议');
    const toggle = field(student,'学情同步');
    await toggle.waitFor();
    assert(!await toggle.isChecked(), 'Unexpected opt-in');
    const summary = student.waitForResponse(r => r.url().endsWith('/auth/privacy/summary'));
    await toggle.click();
    assert((await summary).ok(), 'Privacy read failed');
    await toggle.click();
    await student.getByText('撤回同步 · trial-v2', {exact:true}).first().waitFor();
    await back(student);
    await button(student,'隐私与协议').waitFor();
    await back(student);
    await button(student,'账号与安全').waitFor();
    await back(student);
    await button(student,'查看全部课程').waitFor();

    await click(teacher, '我的资料');
    await click(teacher, '上传资料');
    const upload = teacher.getByRole('dialog', {name:'上传资料', exact:true});
    const file = field(upload,'选择本机文件');
    await field(upload,'资料名称').fill('本讲资料草稿');
    // The Android picker returns a bubbling cancel event from the file input.
    await file.dispatchEvent('cancel', {bubbles:true, cancelable:false});
    assert(await upload.isVisible(), 'Picker cancel closed the upload sheet');
    assert(await field(upload,'资料名称').inputValue() === '本讲资料草稿', 'Upload draft lost');
    await file.setInputFiles({name:'notes.txt', mimeType:'text/plain', buffer:Buffer.from('course notes')});
    await upload.getByText('notes.txt', {exact:true}).waitFor();
    await file.dispatchEvent('cancel', {bubbles:true, cancelable:false});
    await upload.getByText('notes.txt', {exact:true}).waitFor();
    let draftWarning = false;
    teacher.once('dialog', async prompt => {
      draftWarning = prompt.type() === 'confirm' && prompt.message().includes('放弃');
      await prompt.accept();
    });
    await back(teacher);
    await upload.waitFor({state:'hidden'});
    assert(draftWarning, 'Missing unsaved draft confirmation');
    await button(teacher,'上传资料').waitFor();
    await back(teacher);
    await button(teacher,'查看全部课程').waitFor();

    await course(teacher);
    await click(teacher,'开始上课');
    await click(teacher,'确认开课');
    const code = (await teacher.locator('[data-lesson-code]').innerText()).replace(/\s/g,'');
    assert(/^\d{4}$/.test(code), 'Check-in unavailable');
    await course(student);
    await click(student,'进入课堂');
    await field(student, '四位签到口令').fill(code);
    await click(student,'确认签到');
    await student.getByText('已签到',{exact:true}).first().waitFor();
    await teacher.locator('[data-present="1"]').first().waitFor();
    await student.reload();
    await student.locator('main[data-state="signed-in"][data-theme="sunny"]').waitFor();
    assert(!errors.length, 'Page or asset errors');
    return 'P12 APK 解包页面通过，320/390 宽度、地址限制、USB 入口、断线重试、构建号、关于与版本日志、两种外观、返回、授权与撤回、取消选文件保留资料和草稿、师生登录开课签到、刷新后会话。浏览器模拟，未操作真机。';
  } finally {
    for (const c of contexts) await c.close();
  }
}
