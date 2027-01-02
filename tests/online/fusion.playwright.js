async page => {
  // Live API, isolated school and disposable browser contexts from check-online.mjs.
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Disposable local preview required');
  const contexts = [], issues = [];
  const key = 'afterbell.mobile.appearance.v1';
  const labels = ['首页', '消息', '小铃', '我的'];
  const circuit = '电路原理 · 电气 2401';
  let stage = '初始化', action = '';
  const check = (condition, reason) => {
    if (!condition) { action = reason; throw Error(); }
  };
  // A semester may begin halfway through a week, before the first scheduled Monday.
  const fullWeek=async tab=>{
    const week=tab.getByLabel('选择周次',{exact:true});
    await week.waitFor();
    await week.selectOption('2');
    await tab.locator('.tt-course').first().waitFor();
  };
  const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
  const field = (p, name) => p.getByLabel(name, { exact: true });
  const pane = (p, name) => p.getByRole('dialog', { name, exact: true });
  const dock = p => p.locator('nav.fusion-dock');
  const click = async (p, name) => {
    action = '点击 ' + name;
    await button(p, name).click();
    action = '点击后 ' + name;
  };
  const back = async p => {
    action = '安卓返回';
    check(await p.evaluate(() => window.afterBellBack() === true), '安卓返回未响应');
  };
  const theme = async (p, expected) => {
    action = '等待外观 ' + expected;
    await p.locator('main[data-state="signed-in"][data-theme="' + expected + '"]').waitFor();
  };
  const fits = async p => {
    action = '检查宽度与操作区域';
    await p.evaluate(() => document.fonts.ready);
    const ok = await p.evaluate(() => {
      const frame = document.querySelector('dialog[open]') || document;
      return document.documentElement.scrollWidth <= innerWidth + 1 &&
        [...frame.querySelectorAll('button, input, textarea, select')].every(el => {
          if (!el.offsetWidth) return true;
          const rect = el.getBoundingClientRect();
          return rect.left >= -1 && rect.right <= innerWidth + 1;
        });
    });
    check(ok, '控件超出视口宽度');
  };
  const shot = async (p, label) => {
    await fits(p);
    const panel = p.locator('dialog.ms-sheet[open]');
    if (await panel.count()) {
      check(await panel.evaluate(el => {
        const edge = el.getBoundingClientRect().right;
        const close = el.querySelector('button[aria-label="关闭"]').getBoundingClientRect();
        const heading = el.querySelector('h2');
        return edge-close.right < 26 && parseFloat(getComputedStyle(heading).fontSize)>=20;
      }), '弹层标题或关闭按钮偏离定稿');
    }
    check(!await p.locator('input[type=password], [data-lesson-code], .edu-code, code, .qr-match').count(),
      '拒绝在敏感操作中截图');
    await p.screenshot({ path: 'output/playwright/u03-nav-' + label + '.png', animations: 'disabled' });
  };
  const nav = async (p, active = '首页') => {
    action = '检查四个主入口';
    await dock(p).waitFor();
    const targets = dock(p).getByRole('button');
    check(await targets.count() === labels.length, '底栏入口数错误');
    for (const label of labels) await button(dock(p), label).waitFor();
    check(await dock(p).locator('[aria-current="page"]').getAttribute('aria-label') === active,
      '底栏当前页面标识错误');
    check(await dock(p).evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.bottom <= innerHeight + 1 && rect.top > innerHeight / 2 &&
        [...el.querySelectorAll('button')].every(item => {
          const b = item.getBoundingClientRect();
          return b.width >= 40 && b.height >= 40 && b.bottom <= innerHeight + 1;
        });
    }), '底栏触控尺寸或位置不正确');
  };
  const home = async p => {
    action = '等待课程首页';
    await button(p, '查看全部课程').waitFor();
    await button(p, '切换课程').waitFor();
    await p.locator('.fs-cover .fs-title').waitFor();
    check(!await p.locator('.fs-more,.fs-extra,.fs-teacher-tools').count(), '首页重复展示快捷操作');
    await nav(p, '首页');
  };
  const classThread = async p => {
    await button(p, '通讯录').waitFor();
    if (!await field(p,'筛选类型').count()) await click(p,'搜索会话');
    await field(p,'筛选类型').selectOption('class');
    check(await field(p,'筛选类型').inputValue() === 'class', '未选中班级群');
    const thread = p.locator('.msg-index .msg-preview[aria-label^="打开会话 ' + circuit + ' "]');
    await thread.waitFor();
    return thread;
  };
  const login = async (account, width, personal) => {
    stage = '临时学校登录';
    const context = await page.context().browser().newContext({
      viewport: { width, height: width === 320 ? 660 : 844 },
      isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce',
      userAgent: 'Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36 AfterBellTrial/0.12.5',
    });
    contexts.push(context);
    const p = await context.newPage();
    p.setDefaultTimeout(11000);
    p.on('pageerror', () => issues.push('脚本异常'));
    p.on('response', r => {
      if (new URL(r.url()).pathname.startsWith('/assets/') && r.status() >= 400) issues.push('静态资源失效');
    });
    await p.goto(origin);
    await p.locator('main[data-state="signed-out"][data-theme="sunny"]').waitFor();
    const inbox = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': account } });
    check(inbox.ok(), '临时身份不可用');
    await field(p, '账号').fill(account);
    await field(p, '密码').fill(await inbox.text());
    await field(p, '已阅读并同意体验须知').check();
    await field(p, '这是我的个人设备').setChecked(personal);
    await click(p, '登录');
    await theme(p, 'sunny');
    await home(p);
    check(!await p.evaluate(() => window.afterBellBack()), '首页吞掉了系统返回');
    return p;
  };
  const tabs = async (p, label) => {
    stage = label + ' · 四入口';
    await shot(p, label + '-home');
    await click(dock(p), '消息');
    await button(p, '通讯录').waitFor();
    await nav(p, '消息');
    // WebView adjustResize simulation. Only focused text editing should hide the dock.
    const size = p.viewportSize();
    const query = field(p, '搜索会话或最新消息');
    if (!await query.count()) await click(p, '搜索会话');
    await query.focus();
    await p.setViewportSize({ width: size.width, height: 380 });
    action = '输入时底栏让出短视口';
    await dock(p).waitFor({ state: 'hidden' });
    await p.setViewportSize(size);
    await query.blur();
    await click(p, '关闭搜索');
    await nav(p, '消息');
    await classThread(p);
    await click(dock(p), '小铃');
    await click(p, '小铃菜单');
    await button(p, '小铃工作台').waitFor();
    await click(p, '关闭菜单');
    await nav(p, '小铃');
    await click(dock(p), '我的');
    await button(p, '账号与安全').waitFor();
    check(await p.locator('.campus-links [data-art]').evaluateAll(items =>
      items.length === 3 && items.every(icon => icon.clientWidth >= 40 && getComputedStyle(icon).backgroundImage.includes('sun-icons'))),
      '个人中心快捷入口缺少首页插画');
    await button(p, label.startsWith('student') ? '学校资料' : '题库与作业').waitFor();
    await button(p, '实验与研学').waitFor();
    await nav(p, '我的');
    await fits(p);
    await click(dock(p), '消息');
    await button(p, '通讯录').waitFor();
    check(await field(p, '筛选类型').inputValue() === 'class', '切回消息丢失筛选');
    await click(dock(p), '首页');
    await home(p);
  };
  const appearance = async (p,label) => {
    await click(dock(p),'我的');
    await click(p,'个性化');
    const panel=pane(p,'个性化');
    await click(panel,label);
    await click(panel,'完成');
    await click(dock(p),'首页');
    await home(p);
  };
  const exercise = async (p, role, personal) => {
    await tabs(p, role + '-sunny');
    stage = role + ' · 切课和外观弹层';
    const courses = pane(p, '切换课程'), options = pane(p, '个性化');
    await click(p, '切换课程');
    await courses.locator('.ms-course[aria-pressed=true]').waitFor();
    check(await courses.locator('.ms-course').count() === (personal ? 2 : 3), '可选课程数量错误');
    await shot(p, role + '-courses');
    // Both teachers and students have two subjects in the disposable school.
    // Choosing by pressed state also handles different server ordering.
    const choice = courses.locator('.ms-course[aria-pressed=false]').first();
    const name = await choice.getAttribute('aria-label');
    check(name, '课程缺少可读名称');
    await choice.click();
    await courses.waitFor({ state: 'hidden' });
    await home(p);
    await click(p, '切换课程');
    await button(courses, name).waitFor();
    check(await button(courses, name).getAttribute('aria-pressed') === 'true', '未保留新选教学班');
    check(!await button(courses,'个性化').count(),'切换课程不应混入外观入口');
    await back(p);
    await click(dock(p),'我的');
    await click(p,'个性化');
    await button(options, '光序').waitFor();
    await click(options, '光序');
    await theme(p, 'studio');
    await shot(p, role + '-appearance');
    await click(options, '完成');
    await options.waitFor({ state: 'hidden' });
    await click(dock(p),'首页');
    await home(p);
    await click(p, '切换课程');
    await button(courses, name).waitFor();
    check(await button(courses, name).getAttribute('aria-pressed') === 'true', '换肤改变了当前班级');
    await shot(p, role + '-studio-courses');
    await back(p);
    await courses.waitFor({ state: 'hidden' });
    await home(p);
    await tabs(p, role + '-studio');
    stage = role + ' · 头像和应用信息';
    await click(p, '个人资料');
    await click(p, '个性化');
    await button(options, name).waitFor();
    check(await button(options, name).getAttribute('aria-pressed') === 'true', '个人页当前课程与首页不一致');
    await click(options, '晴日');
    await theme(p, 'sunny');
    await back(p);
    await nav(p,'我的');
    await click(p, '个性化');
    await click(options, '光序');
    await theme(p, 'studio');
    await click(options, '完成');
    await nav(p,'我的');
    await click(p, '应用信息与连接');
    const info = pane(p, '应用信息与连接');
    await info.waitFor();
    await back(p);
    await info.waitFor({ state: 'hidden' });
    await button(p, '账号与安全').waitFor();
    await back(p);
    await home(p);
    stage = role + ' · 深层返回和搜索筛选';
    await click(p, '搜索');
    await field(p, '搜索课程').waitFor();
    await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '搜索课程');
    await field(p, '搜索课程').fill('大学语文');
    await click(p, '搜索');
    await button(p, circuit).waitFor({ state: 'hidden' });
    const chinese = button(p, /大学语文合班/);
    await chinese.waitFor();
    await chinese.click();
    await p.getByRole('heading', { name: '课程详情', exact: true }).waitFor();
    check(!await dock(p).isVisible(), '深层页面遮挡主操作');
    await back(p);
    await chinese.waitFor();
    check(await field(p, '搜索课程').inputValue() === '大学语文' && !await button(p, circuit).count(), '返回时搜索丢失');
    await back(p);
    await home(p);
    await click(p, '查看课表');
    await fullWeek(p);
    await button(p, circuit).waitFor();
    await back(p);
    await home(p);
    stage = role + ' · 封面手势和返回';
    const cover = p.locator('.fs-cover');
    await p.locator('.fs-cover[data-slide="0"]').waitFor();
    await p.evaluate(() => document.fonts.ready);
    await cover.scrollIntoViewIfNeeded();
    const box = await cover.boundingBox();
    const y = box.y + box.height * .49;
    await p.mouse.move(box.x + box.width * .85, y);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * .42, y, { steps: 5 });
    await p.mouse.up();
    await p.locator('.fs-cover[data-slide="1"]').waitFor();
    await click(p,'查看课表');
    await fullWeek(p);
    await button(p, circuit).waitFor();
    await back(p);
    await p.locator('.fs-cover[data-slide="1"]').waitFor();
    await cover.locator('.fs-dots button').first().click();
    await p.locator('.fs-cover[data-slide="0"]').waitFor();
    stage = role + ' · 还原滚动位置';
    const full = p.viewportSize();
    await p.setViewportSize({ width: full.width, height: 430 });
    await p.waitForFunction(() => {
      const view = document.querySelector('.account-body');
      return innerHeight === 430 && view && view.scrollHeight - view.clientHeight > 20;
    });
    const before = await p.locator('.account-body').evaluate(view => {
      view.scrollTop = 80;
      return view.scrollTop;
    });
    check(before > 20, '短视口缺少滚动范围');
    await click(dock(p), '小铃');
    await button(p, '小铃菜单').waitFor();
    await click(dock(p), '首页');
    await home(p);
    action = '还原首页滚动位置';
    await p.waitForFunction(y => Math.abs(document.querySelector('.account-body').scrollTop - y) < 2, before);
    await p.setViewportSize(full);
    stage = role + ' · 输入、短视口与跨页草稿';
    await click(p, '消息中心');
    const thread = await classThread(p);
    await thread.click();
    const draft = '只是草稿，不发送。';
    const entry = field(p, '消息内容');
    const size = p.viewportSize();
    await entry.fill(draft);
    await p.setViewportSize({ width: size.width, height: 380 });
    await fits(p);
    check(await entry.inputValue() === draft, '缩短视口丢失草稿');
    await p.setViewportSize(size);
    if (personal) {
      // A second page updates the device preference while an editor is still mounted.
      const peer = await p.context().newPage();
      await peer.goto(origin);
      await theme(peer, 'studio');
      await appearance(peer,'晴日');
      await theme(peer, 'sunny');
      await peer.close();
    } else {
      await back(p);
      await appearance(p,'晴日');
      await click(dock(p),'消息');
      await thread.click();
      await entry.waitFor();
    }
    await theme(p, 'sunny');
    check(await entry.inputValue() === draft, '切换主题丢失输入');
    await back(p);
    await thread.waitFor();
    check((await thread.innerText()).includes(draft), '返回丢失会话草稿');
    if (role === 'student') {
      stage = '取消可能切换空间的选课';
      await click(dock(p), '首页');
      await home(p);
      await click(p, '查看全部课程');
      await click(p, '加入课程');
      const invite = field(p, '选课邀请码');
      await invite.fill('TEST-CANCEL');
      let warned = false;
      p.once('dialog', async d => {
        warned = d.type() === 'confirm' && d.message().includes('未发送的消息');
        await d.dismiss();
      });
      await click(p, '确认选课');
      check(warned && await invite.inputValue() === 'TEST-CANCEL', '取消选课时未保护草稿');
      await invite.fill('');
      await back(p);
      await button(p, '加入课程').waitFor();
      await back(p);
      await home(p);
      await click(dock(p), '消息');
      await thread.waitFor();
    }
    await thread.click();
    check(await entry.inputValue() === draft, '重进原会话后草稿被清除');
    await entry.fill('');
    await back(p);
    await button(p, '通讯录').waitFor();
    await click(dock(p), '首页');
    await home(p);
    stage = role + ' · 偏好和设备范围';
    await appearance(p,'光序');
    await theme(p, 'studio');
    const stored = await p.evaluate(key => localStorage.getItem(key), key);
    check(personal ? stored === 'studio' : stored === null, '公共设备写入了个人外观或个人设备未持久化');
    await p.reload();
    await theme(p, personal ? 'studio' : 'sunny');
    await home(p);
  };
  const compare = async (p, role, initial) => {
    stage = role + ' · 同班同尺寸对照';
    const size = p.viewportSize();
    await p.setViewportSize({ width: 390, height: 844 });
    await click(p, '切换课程');
    await click(pane(p, '切换课程'), /电路原理.*电气 2401/);
    await home(p);
    const cover = p.locator('.fs-cover');
    await cover.getByText(/电气 2401/).first().waitFor();
    for (const value of [initial, initial === 'sunny' ? 'studio' : 'sunny']) {
      if (value !== initial) await appearance(p,value==='studio'?'光序':'晴日');
      await theme(p, value);
      await shot(p, role + '-' + value + '-compare');
    }
    await appearance(p,initial==='studio'?'光序':'晴日');
    await theme(p, initial);
    await p.setViewportSize(size);
  };
  const openCourse = async p => {
    await click(p, '查看全部课程');
    await p.getByRole('heading', { name: p.viewportSize().width>=1024?'我的课程':'全部课程', exact: true }).waitFor();
    await click(p, circuit);
    await p.getByRole('heading', { name: '课程详情', exact: true }).waitFor();
  };
  try {
    const s = await login('student01', 390, true);
    await exercise(s, 'student', true);
    const t = await login('teacher01', 320, false);
    await exercise(t, 'teacher', false);
    await compare(s, 'student', 'studio');
    await compare(t, 'teacher', 'sunny');
    stage = 'PC 分界与字体放大';
    await s.setViewportSize({ width: 1024, height: 768 });
    await button(s, '个人中心').waitFor();
    check(!await dock(s).isVisible(), 'PC 出现手机导航');
    check(!await s.locator('.online-pc').count(), '安卓容器误用 PC 框架');
    await fits(s);
    await s.setViewportSize({ width: 390, height: 844 });
    await home(s);
    // Synthetic safe-area values exercise the layout without claiming hardware coverage.
    const large = await s.addStyleTag({ content: `
      html { font-size: 125% !important }
      .account-layout.fusion-mobile { --fusion-safe: 28px !important; --fusion-gutter: 14px !important }
    ` });
    await nav(s);
    check(await dock(s).evaluate(el => innerHeight - el.getBoundingClientRect().bottom >= 27),
      '底栏未避开模拟系统栏');
    await shot(s, 'student-large');
    await large.evaluate(el => el.remove());
    stage = '师生课堂保留状态与唯一主题入口';
    await appearance(t,'光序');
    await openCourse(t);
    await click(t, '开始上课');
    await click(t,'确认开课');
    const digits = t.locator('[data-lesson-code]');
    const code = (await digits.innerText()).replace(/\s/g, '');
    check(!await t.locator('.dl-boarding .dl-row small').count(), '教师签到卡重复显示地点');
    check(/^\d{4}$/.test(code), '课堂没有开启签到');
    await click(t, '课件');
    check(!await button(t,'切换外观').count(),'课件里不应出现换肤');
    await click(t,'关闭');
    await theme(t, 'studio');
    check((await digits.innerText()).replace(/\s/g, '') === code, '教师换肤后课堂改变');
    await openCourse(s);
    await click(s, '进入课堂');
    const input = field(s, '四位签到口令');
    await input.fill(code.slice(0, 2));
    check(!await s.locator('.dl-travel .dl-tag').count(), '学生签到卡重复显示地点');
    await click(s, '课堂工具');
    check(!await button(s,'切换外观').count(),'学生课堂不应出现换肤');
    await click(s,'关闭');
    const peer = await s.context().newPage();
    await peer.goto(origin);
    await appearance(peer,'晴日');
    await peer.close();
    await theme(s, 'sunny');
    check(await input.inputValue() === code.slice(0, 2), '课堂输入被换肤清除');
    await input.fill(code);
    await click(s, '确认签到');
    await s.getByText('已签到', { exact: true }).first().waitFor();
    await t.locator('[data-present="1"]').first().waitFor();
    check(!issues.length, issues[0]);
    return 'U02 联网浏览器通过。师生双主题、切课与偏好、四入口、滑动返回、消息草稿与取消选课、安卓返回模拟、320/390/1024 排版、短视口与课堂签到。未用实体设备。';
  } catch {
    // Never include Playwright input values, sign-in secrets or attendance codes.
    throw Error('U02 联网验收失败 · ' + stage + ' · ' + action);
  } finally {
    await Promise.all(contexts.map(ctx => ctx.close()));
  }
}
