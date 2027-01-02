async page => {
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const contexts = [];
  const issues = [];
  let stage = '登录';
  let step = '';
  let lessonId;
  let target;
  const traces = new Map();
  const check = (ok, reason) => {
    if (!ok) { step = reason; throw Error(); }
  };
  const button = (tab, name) => tab.getByRole('button', { name, exact: typeof name === 'string' });
  const click = (tab, name) => {
    target = tab;
    step = '点击' + name;
    return button(tab, name).click();
  };
  const field = (tab, name) => tab.getByLabel(name, { exact: true });
  const label = (tab, text) => {
    step = '等待' + text;
    return tab.getByText(text, { exact: true }).first().waitFor();
  };
  const count = (tab, n) => {
    step = '等待已到 ' + n + ' 人';
    return tab.locator('[data-present="' + n + '"]').first().waitFor({ timeout: 20000 });
  };
  const shot = async (tab, name, width) => {
    step = '检查 ' + name + ' 布局';
    await tab.setViewportSize({ width, height: { 320: 660, 390: 844, 1024: 768, 1440: 960 }[width] });
    await tab.mouse.move(0, 0);
    await tab.locator('main > .message').waitFor({ state: 'hidden' });
    await tab.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
    const safe = await tab.evaluate(() =>
      !document.querySelector('[data-lesson-code],.edu-code,code,input[type=password]') &&
      !document.querySelector('input[aria-label="四位签到口令"]')?.value);
    check(safe, '拒绝拍摄口令或敏感字段');
    const fits = await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('input,button,select')].filter(el => el.offsetWidth).every(el => {
        const box = el.getBoundingClientRect();
        return box.left >= -1 && box.right <= innerWidth + 1;
      }));
    check(fits, name + ' 横向溢出');
    await tab.screenshot({ path: 'output/playwright/p04-' + name + '-' + width + '.png', fullPage: true });
  };
  const login = async (account, width, studio = false) => {
    stage = '登录 ' + account;
    const context = await page.context().browser().newContext({
      viewport: { width, height: width > 700 ? 960 : 844 }, reducedMotion: 'reduce',
    });
    contexts.push(context);
    const tab = await context.newPage();
    tab.setDefaultTimeout(12000);
    const log = [];
    traces.set(tab, log);
    const record = (req, status) => {
      const endpoint = new URL(req.url()).pathname;
      if (/^\/lessons\/(list|detail|start|check-in|watch|command)$/.test(endpoint)) {
        log.push(endpoint.slice(9) + '=' + status);
        if (log.length > 6) log.shift();
      }
    };
    tab.on('request', r => record(r, 'start'));
    tab.on('response', r => record(r, r.status()));
    tab.on('requestfailed', r => record(r, 'aborted'));
    tab.on('dialog', d => d.accept());
    tab.on('pageerror', () => issues.push('页面异常'));
    tab.on('request', request => {
      const url = new URL(request.url());
      if (/^\/(auth|academic|lessons)\//.test(url.pathname) && (url.origin !== origin || url.search))
        issues.push('业务请求包含查询参数或跨来源');
    });
    await tab.goto(origin);
    await click(tab, '密码登录');
    if (studio) await tab.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
    const inbox = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': account } });
    check(inbox.ok(), '仅在专用临时库内运行');
    await field(tab, '账号').fill(account);
    await field(tab, '密码').fill(await inbox.text());
    await field(tab, '已阅读并同意体验须知').check();
    await click(tab, '登录');
    await tab.locator('main[data-state="signed-in"][data-theme="' + (studio ? 'studio' : 'sunny') + '"]').waitFor();
    await button(tab, '查看全部课程').waitFor();
    return tab;
  };
  const course = async tab => {
    await click(tab, '查看全部课程');
    // Both home and the catalog can show the same class. Wait for the identity
    // refresh and navigation before clicking a card with that accessible name.
    step = '等待课程书架切换完成';
    await tab.getByRole('heading', { name: tab.viewportSize().width>=1024?'我的课程':'全部课程', exact: true }).waitFor();
    await click(tab, '电路原理 · 电气 2401');
    step = '等待课程详情切换完成';
    await tab.getByRole('heading', { name: '课程详情', exact: true }).waitFor();
    await label(tab, '明理楼 301');
  };
  const endpoint = action => origin + '/lessons/' + action;
  const act = async (tab, action, name, mode = 'normal') => {
    target = tab;
    step = '等待按钮 ' + name;
    await button(tab, name).waitFor();
    step = '操作 ' + name;
    const [response] = await Promise.all([
      tab.waitForResponse(r => r.url() === endpoint(action) && r.request().method() === 'POST'),
      (async () => {
        if (mode === 'repeat') await button(tab, name).evaluate(node => { node.click(); node.click(); });
        else await click(tab, name);
        step = '等待 ' + action + ' 响应';
      })(),
    ]);
    step = '解析 ' + action + ' 响应';
    check(response.headers()['cache-control'] === 'no-store', '课堂响应允许共享缓存');
    if (mode === 'expired') {
      check(response.status() === 400 && (await response.json()).code === 'CHECKIN_CODE', '旧口令没有按预期被拒绝');
      await tab.getByRole('alert').filter({ hasText: '口令不正确' }).waitFor();
      return;
    }
    check(response.ok(), action + ' 返回 ' + response.status());
    const data = await response.json();
    check(data.id && (!lessonId || data.id === lessonId) && data.version > 0 && data.eventId, '课次或版本异常');
    return data;
  };
  const studentView = data => {
    check(!('roster' in data) && !('code' in data), '学生可读取教师字段');
    return data;
  };
  const enter = async tab => {
    await course(tab);
    const current = studentView(await act(tab, 'detail', '进入课堂'));
    check(current.status === 'absent', '新开课堂预填了学生出勤');
    step = '等待课堂签到输入框';
    await field(tab, '四位签到口令').waitFor();
  };
  try {
    const pc = await login('teacher02', 1440, true);
    const first = await login('student01', 390);
    const second = await login('student03', 320, true);
    const late = await login('student02', 390);
    stage = '电气班首次开课';
    await course(pc);
    const start = await act(pc, 'start', '开始上课');
    lessonId = start.id;
    check(start.present === 0 && start.total === 3 && start.roster.length === 3, '初始人数不符');
    await count(pc, 0);
    const display = pc.locator('[data-lesson-code]');
    const firstCode = (await display.innerText()).replace(/\s/g, '');
    check(/^\d{4}$/.test(firstCode) && firstCode === start.code, '教师签到口令显示异常');
    stage = '学生进入授权课堂与离开后返回';
    await enter(first);
    await shot(first, 'check-in', 390);
    await click(first, '返回');
    await click(first, '返回');
    await click(first, '回到课堂');
    await field(first, '四位签到口令').waitFor();
    await enter(second);

    stage = '更换口令后拒绝旧口令';
    const changed = await act(pc, 'command', '更换口令');
    check(changed.version > start.version && changed.eventId !== start.eventId &&
      /^\d{4}$/.test(changed.code) && changed.code !== firstCode, '换码后口令或版本未变');
    await field(first, '四位签到口令').fill(firstCode);
    await act(first, 'check-in', '确认签到', 'expired');
    stage = '学生一签到，教师页实时更新';
    await field(first, '四位签到口令').fill(changed.code);
    const one = studentView(await act(first, 'check-in', '确认签到'));
    check(one.present === 1 && one.status === 'present' && one.version > changed.version, '第一次签到回执异常');
    await label(first, '已签到');
    await count(pc, 1);
    await count(second, 1);

    stage = '学生二离线提交，恢复后重试';
    const pin = field(second, '四位签到口令');
    const attempts = [];
    second.on('request', request => {
      if (request.url() === endpoint('check-in')) attempts.push(request.headers()['idempotency-key']);
    });
    await pin.fill(changed.code);
    await second.context().setOffline(true);
    try {
      await Promise.all([
        second.waitForEvent('requestfailed', r => r.url() === endpoint('check-in')),
        click(second, '确认签到'),
      ]);
      await second.getByRole('alert').waitFor();
      check(await pin.inputValue() === changed.code, '断线后输入丢失');
      await count(pc, 1);
    } finally {
      await second.context().setOffline(false);
    }
    stage = '恢复网络后服务暂时失败，重试仍是同一次签到';
    await second.route(endpoint('check-in'), route => route.fulfill({
      status: 500, json: { code: 'INTERNAL_ERROR' },
    }), { times: 1 });
    await Promise.all([
      second.waitForResponse(r => r.url() === endpoint('check-in') && r.status() === 500),
      click(second, '确认签到'),
    ]);
    await second.getByRole('alert').waitFor();
    check(await pin.inputValue() === changed.code, '服务失败后输入丢失');
    await count(pc, 1);
    check(attempts.length === 2 && attempts[0] && attempts[0] === attempts[1], '断线重试没有沿用防重标识');
    step = '重试时连续点击两次签到';
    const two = studentView(await act(second, 'check-in', '确认签到', 'repeat'));
    check(attempts.length === 3 && attempts[1] === attempts[2], '服务失败后重试丢失防重标识或重复发送');
    check(two.present === 2 && two.status === 'present' && two.version > one.version, '第二次签到回执异常');
    await label(second, '已签到');
    await count(pc, 2);
    await count(first, 2);
    await shot(second, 'signed', 320);
    stage = '教师刷新后继续同一课次';
    await pc.reload();
    await course(pc);
    const resumed = await act(pc, 'detail', '继续课堂');
    check(resumed.present === 2 && resumed.version === two.version, '继续课堂改变了出勤');
    stage = '第三名学生进入已开始的课堂';
    await enter(late);
    stage = '关闭签到和补签申请';
    const closed = await act(pc, 'command', '关闭签到');
    check(!closed.code && closed.present === 2, '关闭签到后仍有有效口令或人数变化');
    const pending = studentView(await act(late, 'command', '申请补签'));
    check(pending.status === 'pending' && pending.present === 2, '未审批就被计为已到');
    await label(late, '待审批');
    await shot(late, 'pending', 390);
    const approve = '批准补签 沈知行';
    await button(pc, approve).waitFor();
    await shot(pc, 'attendance', 1440);
    stage = '教师批准补签与人工修正';
    const approved = await act(pc, 'command', approve);
    check(approved.present === 3, '补签审批未正确计入');
    await label(late, '已签到');
    await count(pc, 3);
    const marked = await act(pc, 'command', '设为未到 沈知行');
    check(marked.present === 2 && marked.version > approved.version, '教师修正未保存');
    await count(pc, 2);
    await count(late, 2);
    stage = '修正后再次申请补签，核对拒绝结果';
    await act(late, 'command', '申请补签');
    const rejected = await act(pc, 'command', '拒绝补签 沈知行');
    check(rejected.present === 2, '拒绝补签后到课人数变化');
    await label(late, '补签未通过');
    await click(late, '小结');
    await label(late.locator('.dl-stats'), '补签未通过');
    await shot(late, 'rejected-summary', 320);
    stage = '结束课堂与历史记录';
    await click(pc, '下课');
    const ended = await act(pc, 'command', '仅下课');
    check(ended.endedAt && !ended.code && ended.present === 2, '结束课次状态错误');
    await label(pc, '课堂已结束');
    await label(first, '课堂已结束');
    await label(second, '课堂已结束');
    await label(late, '课堂已结束');
    await click(late, '返回');
    await click(late, '课堂记录');
    await label(late.locator('.mj-attendance'), '补签未通过');
    await click(pc, '返回');
    await click(pc, '课堂记录');
    const record = await act(pc, 'detail', /^查看课堂记录/);
    check(record.endedAt === ended.endedAt && record.version === ended.version &&
      record.roster.filter(row => row.status === 'present').length === 2, '归档未保留课次及最终出勤');
    await label(pc, '课堂已结束');
    await shot(pc, 'archive', 1024);
    check(!issues.length, issues[0]);
    return 'P04 四个独立浏览器会话通过。教师实时 0→1→2、旧口令拒绝、离线与 500 后重试、刷新继续、补签审批、人工修正、下课与归档，覆盖晴日及光序。';
  } catch (error) {
    // Browser call logs can include credentials or the current four-digit code.
    const state = target && await target.evaluate(() => ({
      hidden: document.hidden, signedIn: !!document.querySelector('main[data-state="signed-in"]'),
      detail: !!document.querySelector('.ls-entry'), room: !!document.querySelector('.ls-room'),
      pin: !!document.querySelector('input[aria-label="四位签到口令"]'),
      warning: !!document.querySelector('.ls-warning'), retry: !!document.querySelector('.ls-retry'),
      buttons: Array.from(document.querySelectorAll('button')).filter(n => n.offsetWidth)
        .map(n => n.getAttribute('aria-label') || n.textContent.trim())
        .filter(name => /^(开始上课|继续课堂|进入课堂|回到课堂|确认签到|申请补签|重试|重连|下课)$/.test(name)),
    })).catch(() => null);
    const reason = error?.name === 'TimeoutError' ? '超时' : '失败';
    throw Error('P04 浏览器验收' + reason + ' · ' + stage + ' · ' + step + ' · ' +
      JSON.stringify({ state, trace: traces.get(target) }));
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
}
