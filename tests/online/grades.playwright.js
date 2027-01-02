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
  const show = (tab, value) => {
    step = '显示 ' + value;
    return tab.getByText(value, { exact: true }).first().waitFor();
  };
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
    await tab.screenshot({ path: 'output/playwright/p08-' + name + '-' + width + '.png', fullPage: !overlay, animations: 'disabled' });
  };
  const perform = async (tab, action, trigger) => {
    const path = action.startsWith('/') ? action : '/papers/' + action;
    const [response] = await Promise.all([
      tab.waitForResponse(r => r.url() === origin + path && r.request().method() === 'POST'),
      typeof trigger === 'string' ? click(tab, trigger) : trigger(),
    ]);
    check(response.ok(), action + ' 返回 ' + response.status());
    return response;
  };
  const read = async (tab, action, trigger) => (await perform(tab, action, trigger)).json();
  const checkImage = async (scope, width) => {
    step = '核对答卷图片 ' + width;
    const image = scope.getByAltText('答题图片 1', { exact: true });
    await image.waitFor();
    check(await image.evaluate(async img => {
      await img.decode();
      return img.naturalWidth;
    }) === width, '两次答卷混用了图片');
  };
  const makeNote = (tab, width) => tab.evaluate(width => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = 96;
    const brush = canvas.getContext('2d');
    brush.fillStyle = '#fff6e7';
    brush.fillRect(0, 0, width, canvas.height);
    brush.fillStyle = '#284f85';
    brush.font = '22px sans-serif';
    brush.fillText(width === 180 ? 'I1 = I2 + I3' : 'I1 − I2 − I3 = 0', 14, 55);
    return canvas.toDataURL().split(',')[1];
  }, width);
  // Use the signed-in preview for the P07 fixture. Keep proofs and cookies in the browser.
  const api = (tab, path, body = {}) => {
    step = path;
    return tab.evaluate(async ({ path, body }) => {
      const me = await (await fetch('/auth/me')).json();
      const form = new FormData();
      if (path === '/papers/image') {
        form.append('file', new Blob([Uint8Array.from(atob(body.png), ch => ch.charCodeAt(0))], { type: 'image/png' }), 'note.png');
        form.append('meta', JSON.stringify(body.meta));
      }
      const response = await fetch(path, {
        method: 'POST',
        headers: {
          ...(path !== '/papers/image' && { 'Content-Type': 'application/json' }), 'X-CSRF-Token': me.csrf,
          'X-Workspace-Id': me.user.active.workspaceId, 'Idempotency-Key': crypto.randomUUID(),
        },
        body: path === '/papers/image' ? form : JSON.stringify(body),
      });
      if (!response.ok) throw Error(path);
      return response.json();
    }, { path, body });
  };
  try {
    const [t, ledger] = await login('teacher01', [[1440, true], [1440, false]]);
    const [s] = await login('student01', [[390, false]]);
    t.on('dialog', dialog => dialog.accept());
    s.on('dialog', dialog => dialog.accept());
    stage = '准备一份已交卷的简答题';
    const title = '电流定律练习', knowledge = '电荷守恒';
    const answer = '节点上各支路电流的代数和为零。', rubric = '表达准确并说明方向约定。';
    const first = '流入电流和流出电流相等。', revised = '以流入为正，流出为负，节点电流的代数和为零。';
    const reason = '请补充电流方向的约定。', feedback = '方向约定清晰，结论正确。';
    const groupId = (await api(t, '/papers/catalog')).groups.find(g => g.name === '电气 2401').id;
    const questionId = await t.evaluate(() => crypto.randomUUID());
    const { versionId } = await api(t, '/papers/save', {
      source: 'manual', revision: 0, minutes: 0, extension: false, title,
      questions: [{ id: questionId, kind: 'text', prompt: '简述基尔霍夫电流定律。', answer, rubric, knowledge, chapter:'第一章',
        points: 100, parts: [], options: [], extension: '' }],
    });
    const targets = [{ groupId, dueAt: new Date(Date.now() + 3600000).toISOString() }];
    const { token } = await api(t, '/papers/preview', { versionId, targets });
    await api(t, '/papers/publish', { versionId, targets, token });
    const { recipientId } = (await api(s, '/papers/tasks')).items.find(item => item.title === title);
    await api(s, '/papers/start', { recipientId });
    const { fileId } = await api(s, '/papers/image', {
      meta: { recipientId, questionId, part: 0, extension: false, attempt: 0 }, png: await makeNote(s, 180),
    });
    const { drafts } = await api(s, '/papers/draft', {
      recipientId, entries: [{ questionId, part: 0, extension: false, body: first, revision: 0, fileIds: [fileId] }],
    });
    await api(s, '/papers/submit', { recipientId, entries: drafts, allowMissing: false });

    stage = '教师保存草稿并退回';
    const list = await read(t, '/grades/roster', '作业批阅');
    await click(t, '全部答卷');
    const person = list.items.find(item => item.recipientId === recipientId);
    const review = '批阅 ' + person.student + ' ' + title;
    await read(t, '/grades/detail', review);
    await checkImage(t, 180);
    await fill(t, '第 1 题得分', '78');
    await fill(t, '第 1 题评语', '还缺少方向约定。');
    await fill(t, '总评', '需要订正。');
    // Let the real server commit, then lose the reply once before React sees it.
    await t.evaluate(() => {
      const send = window.fetch;
      window.fetch = async (...args) => {
        if (new URL(args[0], location.href).pathname !== '/grades/review') return send(...args);
        window.fetch = send;
        const response = await send(...args);
        if (!response.ok) return response;
        await response.arrayBuffer();
        throw new TypeError('模拟批阅回包丢失');
      };
    });
    const lost = await perform(t, '/grades/review', '保存批阅草稿');
    await t.locator('.sp-stack [role=alert]').waitFor();
    check(await field(t, '总评').inputValue() === '需要订正。', '丢包后未保留总评');
    const retry = await perform(t, '/grades/review', '保存批阅草稿');
    const draft = await retry.json();
    check(draft.row.score === 78 && draft.attempts[0].history.length === 1 &&
      lost.request().headers()['idempotency-key'] &&
      lost.request().headers()['idempotency-key'] === retry.request().headers()['idempotency-key'], '重试后批阅重复或内容不符');
    const privateView = await api(s, '/grades/detail', { recipientId });
    check(!privateView.attempts[0].history.length && privateView.row.score == null &&
      !JSON.stringify(privateView).includes(answer) && !JSON.stringify(privateView).includes(rubric), '学生看到了未发布的批阅');
    stage = '手机取消退回，桌面确认退回';
    await t.setViewportSize(size(390));
    await button(t, '批阅选项').waitFor();
    await click(t, '退回订正');
    const returnSheet = t.getByRole('dialog', { name: '退回订正' });
    await fill(returnSheet, '退回原因', reason);
    check(await field(returnSheet, '总评').inputValue() === '需要订正。' &&
      await field(returnSheet, '订正截止时间').inputValue(), '退回弹层缺少总评或订正截止时间');
    await click(returnSheet, '关闭');
    await returnSheet.waitFor({ state: 'hidden' });
    check((await api(t, '/grades/detail', { recipientId })).row.state === 'draft', '取消退回仍修改了答卷状态');
    await t.setViewportSize(size(1440));
    await t.locator('.sp-header').waitFor();
    await click(t, '退回订正');
    await fill(t, '退回原因', reason);
    await shot(t, 'return', 1440);
    await read(t, '/grades/review', '确认退回');
    await t.locator('.sp-header').getByText(/已退回/).waitFor();

    stage = '退回后核对班级台账与手机个人平时分';
    let openBookData = await read(ledger, '/grades/ledger', '平时分台账');
    if (openBookData.groupId !== groupId)
      openBookData = await read(ledger, '/grades/ledger', () => field(ledger, '成绩班级').selectOption(groupId));
    const taskOf = book => book.rows.find(row => row.number === person.number)
      .tasks.find(task => task.recipientId === recipientId);
    const returned = taskOf(openBookData);
    check(returned.returned && !returned.submittedAt && returned.score === null, '退回作业被计作完成或零分');
    await ledger.setViewportSize(size(390));
    await click(ledger, '查看成绩 ' + person.number);
    await show(ledger.getByRole('dialog',{name:'个人平时分'}), '已退回 · 待重交');
    await shot(ledger, 'returned-ledger', 320);
    await ledger.close();

    stage = '学生订正并重交';
    await read(s, 'tasks', '我的作业');
    await read(s, 'view', '打开作业 ' + title);
    await field(s, '简答作答').waitFor();
    check(await field(s, '简答作答').inputValue() === first, '进入订正时原答未保留');
    await click(s, '返回');
    await show(s, '老师已退回，请订正后重交');
    await click(s, '继续作答');
    await field(s, '简答作答').waitFor();
    check(await field(s, '简答作答').inputValue() === first, '原答未保留');
    await checkImage(s, 180);
    await click(s, '移除图片 1');
    await field(s, '答题图片').setInputFiles({
      name: 'note.png', mimeType: 'image/png', buffer: Buffer.from(await makeNote(s, 240), 'base64'),
    });
    await fill(s, '简答作答', revised);
    await show(s, '草稿已保存');
    await checkImage(s, 240);
    await shot(s, 'resubmit', 390);
    await click(s, '检查并提交');
    const submitted = await read(s, 'submit', '确认交卷');
    check(submitted.receipt.attempt === 2, '订正未产生第二次回执');
    const secondTask = taskOf(await api(t, '/grades/ledger', {groupId}));
    check(secondTask.attempt === 2 && !secondTask.returned && secondTask.submittedAt, '重交后未恢复当前提交');
    await show(s, '已交卷，等待批阅');

    stage = '手机按班找重交答卷，核对原卷与订正';
    await read(t, '/grades/roster', '返回名单');
    await t.setViewportSize(size(390));
    const scoped = await read(t, '/grades/roster', '查看批阅 ' + person.name + ' ' + title);
    check(scoped.items.length && scoped.items.every(row => row.groupId === groupId && row.assignmentId === person.assignmentId),
      '班级名单混入其他作业或班级');
    await click(t, /^未提交/);
    await fill(t, '搜索学生姓名或学号', person.number);
    await show(t, '没有匹配的学生');
    await click(t, /^待过目/);
    await checkImage(t, 240);
    await read(t, '/grades/detail', review);
    await click(t, '批阅选项');
    await click(t, '第 1 次答卷');
    await show(t, first);
    await checkImage(t.locator('.tg-written'), 180);
    check(!await button(t, '确认评分').count() && !await button(t, '编辑第 1 题评分').count(), '旧答卷仍可编辑');
    await click(t, '最新答卷');
    await t.getByText('对照上次作答', { exact: true }).click();
    await show(t, first);
    await show(t, revised);
    await checkImage(t.locator('.rv-compare'), 180);
    await checkImage(t.locator('.tg-written'), 240);
    await click(t, '编辑第 1 题评分');
    await fill(t, '第 1 题得分', '95');
    await fill(t, '第 1 题评语', '符号已统一。');
    await click(t, '完成');
    await click(t, '第 1 题减一分');
    await button(t, '总分 94 分，编辑第 1 题得分').waitFor();
    await click(t, '第 1 题加一分');
    await button(t, '总分 95 分，编辑第 1 题得分').waitFor();
    await fill(t, '总评', feedback);
    stage = '手机换肤、切换桌面保留整卷与逐题草稿';
    await click(t, '批阅选项');
    await t.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
    await t.locator('main[data-theme="sunny"]').waitFor();
    if (await t.getByRole('dialog').count()) await click(t.getByRole('dialog'), '关闭');
    check(await field(t, '总评').inputValue() === feedback, '手机切换外观后总评丢失');
    await shot(t, 'mobile-review', 320);
    await t.setViewportSize(size(1024));
    check(await field(t, '第 1 题得分').inputValue() === '95' &&
      await field(t, '第 1 题评语').inputValue() === '符号已统一。' &&
      await field(t, '总评').inputValue() === feedback, '切换到桌面后丢失逐题批阅或总评');
    const comparison=t.getByRole('switch',{name:'对照上次作答'});
    check(await comparison.isChecked(),'桌面未默认展开上次作答');
    await comparison.click();
    check(!await comparison.isChecked(),'无法收起对照');
    await comparison.click();
    await show(t, first);
    await show(t, revised);
    await shot(t, 'compare', 1024);
    stage = '手机确认评分，发布前学生不可见';
    await t.setViewportSize(size(390));
    await click(t, '批阅选项');
    const saved = await read(t, '/grades/review', '保存批阅草稿');
    check(saved.row.state === 'draft' && saved.row.score === 95 && saved.attempts[1].history.at(-1).feedback === feedback,
      '手机未保存第二次答卷的分数和总评');
    const confirmed = await read(t, '/grades/review', '确认评分');
    check(confirmed.row.state === 'confirmed' && confirmed.row.score === 95, '确认分数错误或已直接发布');
    const waiting = await read(s, '/grades/detail', '批阅与历史');
    check(waiting.row.score == null && !waiting.attempts[1].history.length && !waiting.questions[0].answer,
      '学生看到了确认但未发布的分数、评语或答案');
    await show(s, revised);
    check(!(await s.locator('main').innerText()).includes(feedback), '未发布时学生看到了总评');
    await read(s, 'view', '交卷回执');
    await click(t, '发布成绩');
    const releaseSheet = t.getByRole('dialog', { name: '发布成绩' });
    check(!await field(releaseSheet, '向学生开放标准答案').isChecked(), '手机发布默认开放了标准答案');
    await click(releaseSheet, '关闭');
    await t.setViewportSize(size(1024));
    await field(t, '向学生开放标准答案').check();
    const published = await read(t, '/grades/review', '发布成绩');
    check(published.row.score === 95, '发布分数错误');
    stage = '学生查看历史与反馈';
    const detail = await read(s, '/grades/detail', '批阅与历史');
    check(detail.attempts.length === 2 && detail.row.score === 95 && detail.questions[0].answer === answer, '发布后的成绩或答案可见性错误');
    check(!JSON.stringify(detail).includes(rubric), '开放标准答案时泄露了教师评分标准');
    const [originalImages, revisedImages] = detail.attempts.map(attempt => attempt.answers[0].fileIds);
    check(originalImages.length === 1 && originalImages[0] === fileId && revisedImages.length === 1 &&
      revisedImages[0] !== fileId, '重交后附件记录不匹配');
    await s.locator('.fb-letter').getByText(feedback, { exact: true }).waitFor();
    await show(s, '总评　' + feedback);
    await click(s, '第 1 次答卷');
    await show(s, first);
    await checkImage(s, 180);
    await show(s, '退回原因　' + reason);
    await shot(s, 'history', 320);
    await click(s, '查看作答');
    await show(s, first);
    check(!(await s.locator('main').innerText()).includes(answer), '退回版误用重交后开放的标准答案');
    await click(s, '完成');
    await click(s, '第 2 次答卷');
    await show(s, revised);
    await checkImage(s, 240);
    await shot(s, 'feedback', 390);
    stage = '学生核对解析、切换历史作答与列表直达';
    await click(s, '第 1 题');
    await show(s, answer);
    await s.locator('.fb-analysis').getByText(/符号已统一/).waitFor();
    await s.getByText('对照上次作答', { exact: true }).click();
    await show(s, first);
    await show(s, revised);
    await checkImage(s.locator('.rv-compare'), 180);
    await checkImage(s.locator('.fb-answer'), 240);
    await click(s, '第 1 次答卷');
    await show(s, first);
    check(!(await s.locator('main').innerText()).includes(answer), '解析切换到退回版后残留标准答案');
    await click(s, '第 2 次答卷');
    await show(s, answer);
    await click(s, '答题卡');
    await click(s.getByRole('dialog', { name: '答题卡' }), '第 1 题');
    await click(s, '完成');
    await read(s, 'view', '交卷回执');
    await read(s, 'tasks', '完成返回');
    await click(s, /^已批改/);
    const direct = await read(s, '/grades/detail', '打开作业 ' + title);
    check(direct.row.recipientId === recipientId && direct.row.score === 95, '作业列表未直达当前批阅');
    await show(s, revised);

    const openBook = async (tab, label) => {
      const book = await read(tab, '/grades/ledger', label);
      if (book.groupId === groupId) return book;
      return read(tab, '/grades/ledger', () => field(tab, '成绩班级').selectOption(groupId));
    };
    const save = (action, label) => read(t, '/grades/ledger', () => read(t, '/grades/' + action, label));
    const inspect = '查看成绩 ' + person.number;
    const studentRow = book => book.rows.find(row => row.number === person.number);
    stage = '核对计分规则与样表';
    await openBook(t, '平时分台账');
    await click(t, '计分规则');
    for (const [part, percent] of [['课堂', '20'], ['作业', '35'], ['测试', '20'], ['考试', '25']])
      await fill(t, part + '权重', percent);
    await show(t, '89.65');
    check(await button(t, '确认规则').isDisabled(), '未经核对可以直接确认规则');
    await field(t, '已核对样表和计分规则').check();
    await shot(t, 'rules', 1024);
    await save('rule', '确认规则');
    await click(t, '返回台账');

    stage = '暂记、确认与班级发布';
    const book = await read(t, '/grades/ledger', inspect);
    check(studentRow(book).scores.homework === 95 && studentRow(book).tasks.length === 1 &&
      studentRow(book).tasks[0].attempt === 2, '作业均分包含已退回版本');
    await click(t,'录入成绩');
    await fill(t, '课堂基础分', '92');
    await fill(t, '测试分', '80');
    await fill(t, '考试分', '88');
    const recorded = studentRow(await save('record', '暂记'));
    check(recorded.status === 'provisional' && recorded.scores.total === 89.65, '暂记总评不符');
    await t.locator('.pgd-total small').filter({hasText:'暂记'}).waitFor();
    await click(t,'录入成绩');
    const approved = studentRow(await save('record', '确认成绩'));
    check(approved.status === 'confirmed' && approved.scores.total === 89.65, '确认后总评不符');
    await show(t, '已确认');
    await click(t, '返回台账');
    await s.setViewportSize(size(1024));
    await click(s,'我的学情');
    const chosen=field(s,'成绩班级');
    await chosen.waitFor();
    const pending=await read(s,'/grades/ledger',await chosen.inputValue()===groupId ? '刷新成绩' : ()=>chosen.selectOption(groupId));
    check(!pending.rows.length, '学生看到了尚未发布的总评');
    await show(s, '本班暂未发布你的成绩');
    const released = studentRow(await save('release', '发布已确认成绩'));
    check(released.status === 'published', '未按范围发布');
    const before = await read(s, '/grades/ledger', '刷新成绩');
    check(before.rows.length === 1 && studentRow(before).scores.total === 89.65, '学生首次看见的总评不符');
    await show(s, '已发布成绩明细');
    await shot(s, 'released', 1024);

    stage = '更正成绩与学生学情';
    await read(t, '/grades/ledger', inspect);
    await click(t,'更正成绩');
    await fill(t, '考试分', '90');
    check(await button(t, '更正并发布').isDisabled(), '更正未要求说明');
    const correction = '核对卷面后补计两分。';
    await fill(t, '更正原因', correction);
    const corrected = studentRow(await save('record', '更正并发布'));
    check(corrected.status === 'corrected' && corrected.scores.total === 90.15, '更正后的总评不符');
    await show(t, '已更正');
    await shot(t, 'corrected', 1440);
    await click(t, '返回台账');
    await s.setViewportSize(size(320));
    const latest = await read(s, '/grades/ledger', '刷新成绩');
    check(latest.rows.length === 1 && studentRow(latest).history.map(item => item.scores.total).join(',') === '89.65,90.15',
      '学生可见的成绩记录不符');
    const report = s.locator('.ml-course');
    await report.locator('.st-score strong').filter({hasText:/^90[.]15$/}).waitFor();
    check((await report.locator('.st-histogram b').allTextContents()).join(',')==='95',
      '成绩趋势包含已退回作答或漏掉最新发布的分数');
    await report.locator('.st-histogram button').click();
    await report.locator('.lr-selected').filter({hasText:title}).waitFor();
    await report.getByRole('button',{name:/^待巩固/}).click();
    await report.locator('.lr-task').filter({hasText:title}).getByRole('button',{name:'查看错题'}).waitFor();
    await click(s,'表现记录');
    await click(s,'章节掌握');
    await report.getByText('成绩记录', {exact:true}).click();
    await s.locator('summary').filter({ hasText: '已更正 · 90.15' }).click();
    await show(s, '更正原因　' + correction);
    await shot(s, 'insights', 320);
    await s.getByText('自习目标', { exact: true }).click();
    await fill(s, '每日自习时长', '47');
    const pref = await read(s, '/grades/preferences', () => read(s, '/grades/preference', '保存偏好'));
    check(pref.studyMinutes === 47, '自习时长未保存');

    stage = '按学号与状态筛选，导出与打印';
    await fill(t, '搜索姓名或学号', person.number);
    await read(t, '/grades/ledger', '搜索');
    const filtered = await read(t, '/grades/ledger', () => field(t, '成绩状态').selectOption('corrected'));
    check(filtered.total === 1 && filtered.rows[0].number === person.number, '筛选名单不符');
    await show(t, '匹配 1 人');
    await shot(t, 'ledger', 1440);
    await t.evaluate(() => {
      window.print = () => {
        window.printedScores = Array.from(document.querySelectorAll('.lg-print tbody tr'), row => row.textContent);
      };
    });
    await click(t,'导出成绩单');
    const [file, csv] = await Promise.all([t.waitForEvent('download'), read(t, '/grades/export', '导出 1 人')]);
    check(file.suggestedFilename().endsWith('.csv') && !(await file.failure()) &&
      csv.rows.length === 1 && csv.rows[0].number === person.number && csv.rows[0].scores.total === 90.15,
      'CSV 下载或范围错误');
    await click(t,'导出成绩单');
    await field(t,'打印成绩单').check();
    await read(t, '/grades/export', '打印 1 人');
    await t.waitForFunction(() => !!window.printedScores);
    const printed = await t.evaluate(() => window.printedScores);
    check(printed.length === 1 && printed[0].includes(person.number) && printed[0].includes('90.15'), '打印名单或总评错误');
    await click(t, '知识点分析');
    await field(t, knowledge + '得分率').waitFor();
    check(await field(t, knowledge + '得分率').getAttribute('value') === '95', '知识点得分率错误');
    check(await field(t, '章节 第一章得分率').getAttribute('value') === '95', '章节得分率错误');
    await t.setViewportSize(size(1024));
    const problem=t.locator('.lg-fold').filter({hasText:title});
    await problem.locator('summary').click();
    await problem.locator('button[aria-label="跟进学生 '+person.number+'"]').waitFor();
    await show(t,'待跟进 · 1 人');
    await show(t,'简述基尔霍夫电流定律。');
    await shot(t, 'topics', 1024);
    check(await problem.evaluate(d=>d.open),'失分题意外收起');
    const follow = await read(t, '/grades/ledger', '跟进学生 ' + person.number);
    check(follow.rows.length === 1 && studentRow(follow).scores.total === 90.15, '跟进学生明细错位');
    stage = '手机教师分段、个人平时分与成绩管理';
    await t.setViewportSize(size(390));
    await read(t,'/grades/ledger','返回台账');
    const mobileBook = await read(t,'/grades/ledger','返回台账');
    check(mobileBook.bands?.join(',')==='0,0,0,0,1' && mobileBook.average===90.2, '更正总分未归入 90+ 分段');
    const inBand = await read(t,'/grades/ledger','90+分 · 1 人');
    check(inBand.total===1 && inBand.rows[0].number===person.number,'分段名单错位');
    await click(t,inspect);
    const personal = t.getByRole('dialog',{name:'个人平时分'});
    await show(personal,'90.15');
    await t.setViewportSize(size(320));
    await personal.getByRole('button',{name:'定向巩固'}).waitFor();
    await click(personal,'关闭');
    check(await button(t,'90+分 · 1 人').getAttribute('aria-pressed')==='true','关闭面板丢失分段');
    await click(t,inspect);
    const managed = await read(t,'/grades/ledger','成绩管理');
    check(studentRow(managed).history.some(h=>h.status==='corrected'),'成绩管理缺更正记录');
    await fill(t,'更正原因','待核对的草稿');
    await t.setViewportSize(size(1024));
    await t.locator('.tg-record').waitFor({state:'detached'});
    check(await field(t,'更正原因').inputValue()==='待核对的草稿','跨布局切换丢失更正原因');

    stage = '同一浏览器更换学生账号';
    await s.setViewportSize(size(1440));
    await click(s, '账户菜单');
    await click(s, '退出登录');
    await s.locator('main[data-state="signed-out"]').waitFor();
    const identity = 'student02';
    const proof = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': identity } });
    check(proof.ok(), '未收到第二个测试身份');
    await click(s, '密码登录');
    await fill(s, '账号', identity);
    await fill(s, '密码', await proof.text());
    await field(s, '已阅读并同意体验须知').check();
    await click(s, '登录');
    await s.locator('main[data-state="signed-in"]').waitFor();
    await click(s,'我的学情');
    await chosen.waitFor();
    const switched=await read(s,'/grades/ledger',await chosen.inputValue()===groupId ? '刷新成绩' : ()=>chosen.selectOption(groupId));
    await show(s, '本班暂未发布你的成绩');
    check(!switched.rows.length && !switched.topics.length && !switched.chapters.length && !switched.problems.length &&
      !(await s.locator('main').innerText()).includes('90.15'), '换人后残留其他学生的成绩或分析');
    check(!issues.length, issues[0]);
    return 'P08 联网通过。';
  } catch (error) {
    const reason = error?.name === 'TimeoutError' ? '超时' : '失败';
    throw Error('P08 浏览器验收' + reason + ' · ' + stage + ' · ' + step + ' · ' + events.join(' / '));
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
}
