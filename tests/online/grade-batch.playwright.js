async page => {
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const contexts = [], issues = [], events = [];
  let stage = '登录', step = '';
  const check = (ok, reason) => {
    if (!ok) { step = reason; throw Error(); }
  };
  const size = width => ({ width, height: ({ 320: 660, 390: 844, 1024: 768, 1440: 960 })[width] });
  const button = (tab, name) => tab.getByRole('button', { name, exact: true });
  const field = (tab, name) => tab.getByLabel(name, { exact: true });
  const show = (tab, value) => tab.getByText(value, { exact: true }).first().waitFor();
  const click = (tab, name) => {
    step = '点击 ' + name;
    return button(tab, name).click();
  };
  const fill = (tab, name, value) => {
    step = '填写 ' + name;
    return field(tab, name).fill(value);
  };
  const login = async (identity, widths) => {
    const inbox = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': identity } });
    check(inbox.ok(), '未收到临时测试身份');
    const proof = await inbox.text();
    const tabs = [];
    for (const [width, studio] of widths) {
      const context = await page.context().browser().newContext({ viewport: size(width), reducedMotion: 'reduce' });
      contexts.push(context);
      const tab = await context.newPage();
      tab.setDefaultTimeout(15000);
      tab.on('pageerror', () => issues.push('页面脚本异常'));
      tab.on('request', request => {
        const url = new URL(request.url());
        if (/^\/(auth|academic|materials|lessons|papers|grades)\//.test(url.pathname) && (url.origin !== origin || url.search))
          issues.push('业务请求跨来源或带查询参数');
      });
      tab.on('response', response => {
        const path = new URL(response.url()).pathname;
        if (!/^\/(materials|papers|lessons|grades)\//.test(path)) return;
        events.push(path.split('/').at(-1) + ' ' + response.status());
        if (events.length > 7) events.shift();
        if (path.startsWith('/grades/') && response.ok() && response.headers()['cache-control'] !== 'no-store')
          issues.push('成绩响应允许缓存');
      });
      await tab.goto(origin);
      await click(tab, '密码登录');
      if (studio) await tab.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
      await fill(tab, '账号', identity);
      await fill(tab, '密码', proof);
      await field(tab, '已阅读并同意体验须知').check();
      await click(tab, '登录');
      await tab.locator('main[data-state="signed-in"][data-theme="' + (studio ? 'studio' : 'sunny') + '"]').waitFor();
      tabs.push(tab);
    }
    return tabs;
  };
  const shot = async (tab, name, width) => {
    step = '截图 ' + name;
    await tab.setViewportSize(size(width));
    await tab.mouse.move(0, 0);
    await tab.locator('main > .message').waitFor({ state: 'hidden' });
    const fits = await tab.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
      return document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('button,select,textarea,input')].filter(el => el.offsetWidth).every(el => {
          const box = el.getBoundingClientRect();
          return box.left >= -1 && box.right <= innerWidth + 1;
        });
    });
    check(fits, name + ' 在 ' + width + 'px 横向溢出');
    check(!await tab.locator('[data-lesson-code],.edu-code,code,input[type=password]').count(), '拒绝拍摄敏感字段');
    const overlay = await tab.getByRole('dialog').count() > 0;
    await tab.screenshot({ path: 'output/playwright/p08-batch-' + name + '-' + width + '.png', fullPage: !overlay, animations: 'disabled' });
  };
  const perform = async (tab, action, trigger) => {
    const path = action.startsWith('/') ? action : '/grades/' + action;
    const [response] = await Promise.all([
      tab.waitForResponse(r => r.url() === origin + path && r.request().method() === 'POST'),
      typeof trigger === 'string' ? click(tab, trigger) : trigger(),
    ]);
    check(response.ok(), action + ' 返回 ' + response.status());
    return response;
  };
  const read = async (tab, action, trigger) => (await perform(tab, action, trigger)).json();
  // Run setup and independent read-back through the same origin in each
  // signed-in browser context. Credentials never leave the page.
  const api = async (tab, path, body = {}) => {
    step = path;
    const result = await tab.evaluate(async ({ path, body }) => {
      const auth = await (await fetch('/auth/me', { cache: 'no-store' })).json();
      const response = await fetch(path, {
        method: 'POST', credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json', 'X-Workspace-Id': auth.user.active.workspaceId,
          'X-CSRF-Token': auth.csrf, 'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify(body),
      });
      return { status: response.status, data: await response.json() };
    }, { path, body });
    check(result.status === 200, path + ' 返回 ' + result.status);
    return result.data;
  };
  try {
    const [pc, other] = await login('teacher01', [[1440, true], [1024, false]]);
    const [a] = await login('student01', [[390, false]]);
    const [b] = await login('student02', [[320, true]]);
    let cancelNext = false, cancelled = 0, requested = 0;
    pc.on('dialog', async dialog => {
      if (cancelNext) { cancelNext = false; cancelled++; await dialog.dismiss(); }
      else {
        if (dialog.message().includes('确认采纳所选 2 份')) requested++;
        await dialog.accept();
      }
    });
    stage = '准备两份客观题答卷';
    const groupId = (await api(pc, '/papers/catalog')).groups.find(g => g.name === '电气 2401').id;
    const questionId = await pc.evaluate(() => crypto.randomUUID());
    const title = '单位基础练习';
    const { versionId } = await api(pc, '/papers/save', {
      source: 'manual', revision: 0, title, minutes: 0, extension: false,
      questions: [{ id: questionId, kind: 'choice', prompt: '电流的国际单位是？', options: ['安培', '伏特'],
        answer: '安培', parts: [], points: 100, extension: '', rubric: '', knowledge: '基本单位' }],
    });
    const input = { versionId, targets: [{ groupId, dueAt: new Date(Date.now() + 3600000).toISOString() }] };
    const { token } = await api(pc, '/papers/preview', input);
    const { assignmentId } = await api(pc, '/papers/publish', { ...input, token });
    const ids = [];
    for (const [tab, body] of [[a, '安培'], [b, '伏特']]) {
      const { recipientId } = (await api(tab, '/papers/tasks')).items.find(r => r.assignmentId === assignmentId);
      ids.push(recipientId);
      await api(tab, '/papers/start', { recipientId });
      const { drafts } = await api(tab, '/papers/draft', {
        recipientId, entries: [{ questionId, part: 0, extension: false, revision: 0, body, fileIds: [] }],
      });
      await api(tab, '/papers/submit', { recipientId, entries: drafts, allowMissing: false });
    }
    stage = '教师首页与个人资料库数量';
    const materials = button(pc.locator('.edu-board'), '我的资料');
    const home = button(pc.getByRole('navigation', { name: '主导航', exact: true }), '首页');
    await pc.getByRole('heading', { name: '教学工作台', exact: true }).waitFor();
    check(await home.getAttribute('aria-current') === 'page', '教师工作台未选中首页');
    await materials.getByText('0 份', { exact: true }).waitFor();
    const empty = await read(pc, '/materials/list', () => materials.click());
    check(empty.total === 0 && empty.canUpload, '教师个人资料库初始状态错误');
    await click(pc, '上传资料');
    await field(pc, '选择本机文件').setInputFiles({
      name: '单位.txt', mimeType: 'text/plain', buffer: Buffer.from('电流的国际单位为安培。'),
    });
    await fill(pc, '资料名称', '常用单位对照');
    const saved = await read(pc, '/materials/upload', '确认上传');
    await button(pc, '撤回资料').waitFor();
    const summary = await read(pc, 'summary', () => home.click());
    check(summary.pending === 2 && summary.personalMaterials === 1 && summary.dashboardCanReview &&
      summary.dashboard.some(row => row.assignmentId===assignmentId && row.groupId===groupId &&
        row.pending===2 && row.submitted===2 && row.assigned>=2), '首页授权任务与全局数量不一致');
    const totals = await api(pc,'/grades/summary');
    check(totals.pending === 2 && totals.personalMaterials === 1 && Object.keys(totals).length === 2,
      '无参数汇总应仅包含待过目和个人资料数量');
    await materials.getByText('1 份', { exact: true }).waitFor();
    await show(pc, '2 份待过目');
    const library = await read(pc, '/materials/list', () => materials.click());
    check(library.total === summary.personalMaterials && library.items[0].id === saved.id &&
      library.items[0].library === 'personal', '首页数量与资料库不一致');
    await api(pc, '/materials/withdraw', { id: saved.id, revision: saved.revision });
    const after = await read(pc, 'summary', () => home.click());
    check(after.personalMaterials === 0 && after.pending === 2, '已撤回资料仍出现在首页统计中');
    await materials.getByText('0 份', { exact: true }).waitFor();
    stage = '初核与离开保护';
    const roster = await read(pc, 'roster', '作业批阅');
    await click(pc, '全部答卷');
    const [first, second] = ids;
    for (const recipientId of ids) {
      const row = roster.items.find(r => r.recipientId === recipientId);
      await read(pc, 'detail', '批阅 ' + row.student + ' ' + title);
      const checked = await read(pc, 'precheck', '客观题初核');
      check(checked.row.state === 'objective' && checked.row.score === (recipientId === first ? 100 : 0), '初核分数异常');
      await button(pc, '客观题初核').waitFor({ state: 'hidden' });
      if (recipientId === first) {
        await fill(pc, '总评', '未保存的总评');
        check(await pc.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), '刷新未拦截');
        cancelNext = true;
        await click(pc, '返回名单');
        check(cancelled === 1 && await field(pc, '总评').inputValue() === '未保存的总评', '取消离开后总评丢失');
      }
      await read(pc, 'roster', '返回名单');
    }
    stage = '切换初审来源';
    await click(pc, '批量采纳');
    await show(pc, '暂无 AI 初审结果');
    check(await button(pc, 'AI 初审').getAttribute('aria-pressed') === 'true' &&
      await button(pc, '确认采纳').isDisabled(), '默认来源错误或空选可提交');
    await click(pc, '客观题初核');
    await click(pc, '全选可采纳项');
    await show(pc, '已选 2 份');
    await click(pc, 'AI 初审');
    await click(pc, '客观题初核');
    await show(pc, '已选 0 份');
    await click(pc, '全选可采纳项');
    await shot(pc, 'selected', 1024);
    stage = '另一设备保存草稿后批量提交';
    const { row } = await api(other, '/grades/detail', { recipientId: second });
    await api(other, '/grades/review', {
      recipientId: second, submissionId: row.submissionId, revision: row.revision, state: 'draft',
      marks: [{ questionId, points: 22, comment: '保留教师复核' }], feedback: '待核对',
    });
    const result = await read(pc, 'batch', '确认采纳');
    check(requested === 1 && result.accepted.length === 1 && result.accepted[0] === first &&
      result.skipped.length === 1 && result.skipped[0].recipientId === second &&
      result.skipped[0].reason === '存在批阅草稿', '批量采纳未正确跳过并发草稿');
    await show(pc, '已确认 1 份 · 跳过 1 份');
    await shot(pc, 'result', 390);
    const accepted = await api(other, '/grades/detail', { recipientId: first });
    const skipped = await api(other, '/grades/detail', { recipientId: second });
    check(accepted.row.state === 'confirmed' && accepted.row.score === 100 &&
      skipped.row.state === 'draft' && skipped.row.score === 22, '教师侧复读分数异常');
    const student = await api(a, '/grades/detail', { recipientId: first });
    check(student.row.state === 'none' && student.row.score === null && !student.attempts[0].history.length, '未发布即泄露确认成绩');
    await click(pc, '更多操作');
    await click(pc, '批量采纳');
    await click(pc, '客观题初核');
    await show(pc, '暂无客观题初核结果');
    stage = '保存师生独立偏好';
    await read(other, 'ledger', '平时分台账');
    await other.locator('summary').filter({ hasText: '助教偏好' }).click();
    await field(other, '允许助教提供初审建议').check();
    await read(other, 'preference', '保存偏好');
    await read(a, 'ledger', '学习情况');
    await a.locator('summary').filter({ hasText: '自习目标' }).click();
    await fill(a, '每日自习时长', '45');
    await read(a, 'preference', '保存偏好');
    await shot(a, 'preference', 320);
    const teacher = await api(pc, '/grades/preferences');
    const one = await api(a, '/grades/preferences');
    const two = await api(b, '/grades/preferences');
    check(teacher.assist && teacher.revision === 1 && teacher.studyMinutes === 30 &&
      !one.assist && one.studyMinutes === 45 && one.revision === 1 &&
      !two.assist && two.studyMinutes === 30 && two.revision === 0, '偏好持久化或隔离异常');
    check(!issues.length, issues[0]);
    return 'P08 批量采纳通过。首页资料统计、客观题初核、离开保护、来源切换、并发跳过、未发布隔离及师生偏好均已验证。';
  } catch {
    throw Error('P08 批量验收 · ' + stage + ' · ' + step + ' · ' + events.join(' / '));
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
}
