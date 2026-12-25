// playwright-cli run-code --filename=tests/desktop-release.playwright.js
// One isolated class, two roles. The student must receive the newly authored task.
async (page) => {
  const root = new URL(page.url());
  if (!['127.0.0.1', 'localhost'].includes(root.hostname) || !['http:', 'https:'].includes(root.protocol))
    throw Error('Local preview only');
  root.hash = '';
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
  ctx.setDefaultTimeout(10000);
  const errors = [];
  const check = (condition, detail) => {
    if (!condition) throw Error(detail);
  };
  ctx.on('page', (tab) => {
    tab.on('pageerror', (e) => errors.push(e.message));
    tab.on('response', (r) => {
      if (r.url().startsWith(root.origin + '/') && r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
  });
  await ctx.route('**/*', (r) =>
    new URL(r.request().url()).origin === root.origin ? r.continue() : r.abort()
  );
  const open = async (role) => {
    const p = await ctx.newPage();
    await p.goto(root.href + '#' + role, { waitUntil: 'domcontentloaded' });
    await p.locator('.pc-' + role).waitFor();
    return p;
  };
  const tap = (p, name) => p.getByRole('button', { name, exact: true }).click();
  const nav = (p, n) => tap(p.locator('.pc-sidebar'), n);
  const main = (p) => p.locator('.cu-page:visible');
  const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('afterbell_v4_app_state')));
  const step = async (p, id) => {
    await p.locator('.page-loading:visible').first().waitFor({ state: 'hidden' });
    const bad = await p.locator('img:visible').evaluateAll(async (images) => {
      await Promise.allSettled(images.map((i) => i.decode()));
      return images.filter((i) => !i.naturalWidth).map((i) => i.src);
    });
    check(!bad.length, id + ' missing ' + bad.join(','));
    check(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      id + ' horizontal overflow'
    );
  };
  try {
    const t = await open('teacher'),
      s = await open('student');
    const tc = main(t),
      sc = main(s);
    const before = await state(t);
    const file = '电路实验 · 观测记录';
    const title = '实验报告 · 电容的充放电';
    const response = '断开电源后，电容两端的电压随时间逐渐降低。';
    const feedback = '请补充测量起点和时间常数。';
    const revision = '从断电时刻开始计时，电压降到初值的约 36.8% 时，经过的时间就是时间常数。';
    const comment = '订正后给出了可重复的测量步骤。';
    await nav(t, '我的资料');
    await tap(tc, '上传资料');
    const upload = t.getByRole('dialog', { name: '上传资料' });
    await upload.locator('input[type=file]').evaluate((el, name) => {
      const d = new DataTransfer();
      d.items.add(new File(['记录断开电源后电压随时间的变化。'], name + '.md', { type: 'text/markdown' }));
      el.files = d.files;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, file);
    await upload.getByPlaceholder('填写资料名称').waitFor();
    await step(t, 't1');
    await upload.locator('button[type=submit]').click();
    await upload.waitFor({ state: 'hidden' });
    await tc.locator('.cu-side').getByText(file, { exact: true }).first().waitFor();
    await step(t, 't2');
    await nav(s, '我的课程');
    await sc.locator('.cu-shelf button').first().click();
    await sc.locator('.cu-link').filter({ hasText: '课程资料' }).click();
    await sc.locator('.cu-file').filter({ hasText: file }).locator('button').first().click();
    const downloaded = s.waitForEvent('download');
    await tap(sc, '下载原件');
    check(
      (await downloaded).suggestedFilename() === file + '.md',
      'Original attachment did not reach this student'
    );
    await step(s, 's1');
    await nav(s, '首页');
    await nav(t, '首页');
    await tap(t, '开始上课');
    const T = t.locator('.lc-room:visible'),
      S = s.locator('.lc-room:visible');
    const code = (await T.locator('.lc-pass b').getAttribute('aria-label')).slice(-4);
    await s.locator('.pc-hero').getByText('正在上课', { exact: true }).waitFor();
    await tap(s, '进入课堂');
    await s.getByLabel('四位签到口令').fill(code);
    await step(s, 's2');
    await tap(s, '确认签到');
    await T.getByText(/已到\s*32\s*\/\s*35/)
      .first()
      .waitFor();
    await step(t, 't3');
    await tap(t, '互动');
    await tap(s, '互动');
    await tap(S, '举手抢答');
    await tap(T.locator('.lc-queue .lc-person').filter({ hasText: '林清晏' }), '同意回答');
    await tap(S, '我准备好了');
    await tap(T, '+2 分');
    await tap(T, '思路清晰');
    await S.getByText(/思路清晰.*2 分/)
      .first()
      .waitFor();
    await tap(t, '快问');
    await T.getByLabel('快问题目').fill('断开电源后，电容两端的电压如何变化？');
    await tap(T, '发给全班');
    await tap(s, '快答');
    await S.getByLabel('快答内容').fill(response);
    await step(s, 's3');
    await tap(S, '提交快答');
    await T.getByText(response, { exact: true }).first().waitFor();
    await step(t, 't4');
    await tap(T, '收卷');
    await tap(t, '下课');
    await tap(t, '仅保存复盘并下课');
    await S.getByText(/已下课/)
      .first()
      .waitFor();
    const archived = (await state(t)).lessonRecaps[0];
    check(archived.polls[0].votes[before.currentStudentId] === response, 'Missing archived response');
    await t.reload({ waitUntil: 'domcontentloaded' });
    await s.reload({ waitUntil: 'domcontentloaded' });
    await nav(s, '往期小结');
    await sc.locator('.pg-lesson button').first().click();
    await tap(sc, '我的快答');
    await sc.getByText(response, { exact: true }).first().waitFor();
    await step(s, 's4');
    await nav(t, '我的资料');
    await tc.locator('.cu-file').filter({ hasText: file }).locator('button').first().click();
    await tap(tc, '用这份资料出题');
    const q = t.locator('.qa-shell');
    await q.getByLabel('任务标题').fill(title);
    for (const [label, num] of [
      ['选择题数量', '0'],
      ['填空题数量', '0'],
      ['简答题数量', '1'],
    ])
      await q.getByLabel(label).fill(num);
    await tap(q, '手动命题');
    await q.getByLabel('题干', { exact: true }).fill('如何利用放电曲线测量一阶电路的时间常数？');
    await q.getByLabel('标准答案', { exact: true }).fill(revision);
    await tap(q, '完成编辑');
    await step(t, 't5');
    await tap(q, '选择发放班级');
    await q.getByRole('button', { name: /确认发放/ }).waitFor();
    await step(t, 't6');
    await q.getByRole('button', { name: /确认发放/ }).click();
    await q.waitFor({ state: 'hidden' });
    await nav(s, '我的作业');
    await sc.locator('.hw-entry').filter({ hasText: title }).click();
    await tap(sc, '开始做题');
    await tap(sc, '开始');
    await sc.getByLabel('简答作答').fill(response);
    await step(s, 's5');
    await tap(sc, '检查并提交');
    await tap(s.getByRole('dialog'), '确认提交');
    await sc.locator('.hw-receipt').waitFor();
    await nav(t, '作业批阅');
    await tc.getByLabel('搜索任务名称').fill(title);
    check(!(await t.locator('.qa-receipt:visible').count()), 'Publication receipt blocks grading');
    await tc.locator('button.hw-assignment').filter({ hasText: title }).click();
    const person = tc.locator('button.hw-person').filter({ hasText: '林清晏' });
    const read = async () => {
      await person.click();
      await tap(tc, '查看完整答卷');
    };
    await read();
    const score = tc.getByLabel('教师总分'),
      note = tc.getByLabel('教师评语', { exact: true }).first();
    await score.fill('78');
    await note.fill(feedback);
    await step(t, 't7');
    await tap(tc, '退回订正');
    await tap(t.getByRole('dialog'), '确认退回');
    await sc.getByText('已退回，请订正').waitFor();
    await tap(sc, '查看答卷');
    await tap(sc, '开始订正');
    await sc.getByLabel('简答作答').fill(revision);
    await step(s, 's6');
    await tap(sc, '检查并提交');
    await tap(sc, '重新提交');
    await sc.getByText('已提交，等待老师复核').waitFor();
    await tc.getByText('林清晏 已重新提交答卷').waitFor();
    await step(t, 't12');
    await tap(tc, '复核订正答卷');
    await tc.getByLabel('历史版本').waitFor();
    await score.fill('95');
    await note.fill(comment);
    await step(t, 't8');
    await tap(tc, '确认并返回名单');
    await tap(sc, '查看答卷');
    await sc.getByText('95 分', { exact: true }).waitFor();
    await sc.getByText(comment).first().waitFor();
    await sc.locator('summary').filter({ hasText: '上次订正说明' }).click();
    await sc.getByText(feedback, { exact: true }).waitFor();
    await sc.getByText('当时暂记 78 分', { exact: true }).waitFor();
    await step(s, 's7');
    const latest = (await state(s)).taskPackages.filter((p) => p.title === title);
    check(latest.length === 1, 'Unexpected number of tasks');
    const own = latest[0].classSubmissions.find((v) => v.studentId === before.currentStudentId);
    check(own.teacherScore === 95 && own.previous?.teacherScore === 78, 'Review history lost');
    await nav(s, '我的学情');
    await sc.getByRole('button', { name: /查看构成/ }).waitFor();
    await step(s, 's8');
    await sc.getByRole('button', { name: /查看构成/ }).click();
    await tap(sc, '查看全部记录');
    await tap(sc, '作业与测试');
    await sc.locator('.pg-activities button').filter({ hasText: title }).getByText(/95 分/).waitFor();
    await step(s, 's12');
    await nav(t, '平时分台账');
    await tc.getByLabel('搜索姓名或学号').fill('林清晏');
    await tc.locator('.pg-ledger>button').filter({ hasText: '林清晏' }).waitFor();
    await tap(tc, '导出成绩单');
    const csv = t.waitForEvent('download');
    await tap(tc, '导出 1 人');
    check((await csv).suggestedFilename().endsWith('.csv'), 'No CSV');
    await step(t, 't9');
    await nav(s, '小铃');
    await s.getByLabel('给小铃发消息').fill('如何判断电容已经放电？');
    await tap(sc, '发送');
    await s.locator('.bd-reply').first().waitFor({ timeout: 15000 });
    await step(s, 's9');
    for (const p of [s, t]) {
      await nav(p, '消息');
      await p.locator('.im-log').waitFor();
      await step(p, p === t ? 't10' : 's10');
      await nav(p, '设置');
      await p.locator('.de-id img').waitFor();
      await step(p, p === t ? 't11' : 's11');
    }
    check(!errors.length, errors.join('\n'));
    return '师生连续流程通过。新资料、原件下载、签到互动、收卷归档、原答复、手动命题、发放、退回重交、历史分数、学情、导出、小铃、消息和设置。';
  } finally {
    await ctx.close();
  }
}
