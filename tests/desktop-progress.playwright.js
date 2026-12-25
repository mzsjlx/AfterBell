// playwright-cli run-code --filename=tests/desktop-progress.playwright.js
// Disposable local context only. No network requests to external services.
async (page) => {
  const base = page.url().split('#')[0];
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(base)) throw Error('Local builds only');
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce', acceptDownloads: true });
  ctx.setDefaultTimeout(9500);
  await ctx.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort()
  );
  const errors = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  const assert = (v, label) => {
    if (!v) throw Error(label);
  };
  const tap = (p, name) =>
    p
      .getByRole('button', { name, exact: typeof name === 'string' })
      .first()
      .click();
  const read = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('afterbell_v4_app_state')));
  const workspace = (p) => p.locator('.cu-page:visible');
  const nav = (p, name) => tap(p.locator('.pc-sidebar'), name);
  const back = (v) => v.locator('.cu-trail [aria-label="返回"],.cu-head [aria-label="返回"]').first().click();
  const assertQuestion = async (v) => {
    await v.locator('.hw-picker [aria-current]').waitFor();
    assert(
      (await v.locator('.hw-picker [aria-current]').getAttribute('aria-label')) === '第 2 题',
      'wrong question index'
    );
  };
  try {
    const s = await ctx.newPage(),
      a = workspace(s);
    await s.goto(base + '#student');
    await nav(s, '往期小结');
    await a.locator('.pg-lesson').first().waitFor();
    const initial = await read(s),
      me = initial.students.find((x) => x.id === initial.currentStudentId);
    const lesson = initial.lessonRecaps.find((l) => l.id === 'recap-lesson-05');
    assert(
      (await a.locator('.pg-lesson').count()) ===
        initial.lessonRecaps.filter(
          (l) => l.classId === me.classId && l.courseName === initial.opsConfig.courseTitle
        ).length,
      'other classes in student list'
    );
    await a.getByLabel('搜索小结').fill('一阶暂态');
    if (!lesson.studentTakeawaySaved) await a.locator('.pg-save').first().click();
    await s.reload();
    await nav(s, '往期小结');
    await tap(a, /已收藏/);
    assert((await a.locator('.pg-lesson').count()) === 1, 'bookmark after reload');
    await a.locator('.pg-lesson button').first().click();
    await tap(a, '我的快答');
    const text = await a.innerText();
    for (const x of lesson.pollSummary.studentResponses) {
      assert(
        text.includes(x.answerLabel) === (x.studentId === me.id),
        'other student answer or missing own answer'
      );
    }
    assert(
      !lesson.doubtsSummary.some((d) => text.includes(d.studentName)) && !text.includes('同频'),
      'unnecessary class data'
    );
    await tap(a, /互动 \+/);
    await tap(a, '回到本讲小结');
    await back(a);
    await back(a);
    assert(
      (await a.locator('.pg-tabs button[aria-pressed=true]').innerText()) === '我的快答',
      'summary tab reset'
    );
    await back(a);
    assert((await a.locator('.pg-lesson').count()) === 1, 'bookmark filter lost');
    await nav(s, '我的学情');
    await tap(a, /查看构成/);
    await a.locator('.pg-activities').waitFor();
    assert((await a.locator('.pg-activities>button').count()) === 1, 'duplicated legacy bonus');
    await tap(a, '计分规则');
    await tap(a, '关闭');
    await back(a);
    await tap(a, '全部章节');
    await a.getByLabel('搜索知识点').fill('戴维南');
    await tap(a, /第 2 题/);
    await assertQuestion(a);
    await back(a);
    assert((await a.getByLabel('搜索知识点').inputValue()) === '戴维南', 'lost chapter selection');
    await back(a);
    await a.getByLabel('切换课程').selectOption({ index: 1 });
    await a.getByText('暂无平时分记录').waitFor();
    assert((await a.locator('.pg-hero').count()) === 0, 'borrowed grade for unrelated course');
    await a.getByLabel('切换课程').selectOption({ index: 0 });
    await nav(s, '往期小结');
    await tap(a, '阅读小结');
    await tap(a, /课堂答疑/);

    const t = await ctx.newPage(),
      v = workspace(t);
    await t.goto(base + '#teacher');
    await nav(t, '课堂复盘');
    await v.getByLabel('筛选班级').selectOption(me.classId);
    await v.locator('.pg-lesson button').first().click();
    await tap(v, /快答 31/);
    assert(
      (await v.innerText()).includes('原文 ' + lesson.pollSummary.studentResponses.length + ' 份'),
      'raw answer count'
    );
    await v.getByLabel('搜索姓名或回答').fill(me.name);
    await tap(v, '查看学习档案');
    assert((await v.locator('.pg-person h1').innerText()).includes(me.name), 'quick answer student changed');
    await back(v);
    await tap(v, /互动 3/);
    await tap(v, /林清晏/);
    await tap(v, '查看个人台账');
    assert((await v.locator('.pg-person h1').innerText()).includes(me.name), 'interaction student changed');
    await back(v);
    await tap(v, /疑问 2/);
    await tap(v, '重新跟进');
    await a.getByText('待课后跟进', { exact: true }).waitFor();
    await tap(v, '标为已讲解');
    await tap(v, '用这道问题出题');
    const quiz = t.getByRole('dialog', { name: '出题工作台' });
    await quiz.waitFor();
    assert(
      (await quiz.locator('textarea').evaluateAll((nodes) => nodes.map((n) => n.value).join(' '))).includes(
        lesson.doubtsSummary[0].text
      ),
      'missing doubt in quiz setup'
    );
    await tap(quiz, '关闭');
    await tap(v, 'AI 复盘');
    await tap(v, '重新分析');
    await v.getByText(/1 轮快答共收到 31 份回答/).waitFor();
    await nav(t, '我的课程');
    await v.locator('.cu-class').first().click();
    await tap(v, '查看详情');
    await v.locator('.pg-kps>div>button').filter({ hasText: '戴维南' }).click();
    await v.locator('.pg-people>button').filter({ hasText: me.name }).click();
    await tap(v, /第 2 题/);
    await assertQuestion(v);
    await back(v);
    await tap(v, '个人台账');
    assert((await v.locator('.pg-person h1').innerText()).includes(me.name), 'topic detail student changed');
    await back(v);
    await back(v);
    await tap(v, '重点关注');
    await tap(v, '个人档案');
    await back(v);
    await tap(v, '高频提问');
    await v.getByLabel('提问来源').selectOption('recap');
    await tap(v, /查看答疑/);
    await v.getByLabel('疑问状态').waitFor();
    await back(v);
    assert((await v.getByLabel('提问来源').inputValue()) === 'recap', 'lost class question filter');
    await nav(t, '平时分台账');
    await v.getByLabel('搜索姓名或学号').fill('does-not-exist');
    assert(await v.getByRole('button', { name: '导出成绩单' }).isDisabled(), 'empty export');
    await v.getByLabel('搜索姓名或学号').fill('');
    await v.getByLabel('成绩排序').selectOption('score_desc');
    await v.locator('.pg-bands button').last().click();
    const expected = initial.students
      .filter((x) => x.classId === me.classId && x.gradeBreakdown.finalRegularScore >= 90)
      .sort((x, y) => y.gradeBreakdown.finalRegularScore - x.gradeBreakdown.finalRegularScore);
    const pageSize = await v.locator('.pg-ledger>button').count();
    assert(expected.length > pageSize + 1, 'multiple pages needed');
    await tap(v, '下一页');
    const firstOnPage = await v.locator('.pg-ledger>button').first().innerText();
    await v.locator('.pg-ledger>button').first().click();
    assert(firstOnPage.includes(expected[pageSize].name), 'pagination order');
    await tap(v, '下一位');
    assert(
      (await v.locator('.pg-person h1').innerText()).includes(expected[pageSize + 1].name),
      'next person should stay in filter'
    );
    await back(v);
    assert((await v.locator('.pg-ledger>button').first().innerText()) === firstOnPage, 'lost page');
    await tap(v, '导出成绩单');
    const [file] = await Promise.all([t.waitForEvent('download'), tap(v, '导出 ' + expected.length + ' 人')]);
    const stream = await file.createReadStream();
    let body = '';
    stream.setEncoding('utf8');
    for await (const chunk of stream) body += chunk;
    const data = body.trim().split('\n').slice(1);
    assert(
      data.length === expected.length && data.every((row, i) => row.split(',')[0] === expected[i].studentNo),
      'wrong CSV scope or order'
    );
    await tap(v, '导出成绩单');
    await v.locator('.pg-format').last().click();
    const [print] = await Promise.all([t.waitForEvent('popup'), tap(v, '打印 ' + expected.length + ' 人')]);
    assert((await print.locator('tbody tr').count()) === expected.length, 'wrong printed scope');
    const printed = await print.locator('tbody tr td:nth-child(2)').allTextContents();
    assert(
      printed.every((no, i) => no === expected[i].studentNo),
      'wrong printed order'
    );
    await print.close();
    await v.getByLabel('切换班级').selectOption({ index: 1 });
    assert(!(await v.locator('.pg-ledger').innerText()).includes(me.studentNo), 'cross-class ledger');
    const final = await read(t);
    assert(
      JSON.stringify(initial.taskPackages) === JSON.stringify(final.taskPackages),
      'viewing changed assignments'
    );
    assert(JSON.stringify(initial.students) === JSON.stringify(final.students), 'viewing changed grades');
    // Stress the same views with a large class, duplicate names and long free text.
    await s.close();
    await t.evaluate(() => {
      const state = JSON.parse(localStorage.afterbell_v4_app_state);
      const student = state.students.find((x) => x.id === state.currentStudentId);
      for (let i = state.students.filter((x) => x.classId === student.classId).length; i < 180; i++) {
        state.students.push({
          ...student,
          id: 'extra-' + i,
          name: '同名同学',
          studentNo: String(900000 + i),
        });
      }
      const rec = state.lessonRecaps.find((l) => l.id === 'recap-lesson-05');
      rec.pollSummary.studentResponses[0].answerLabel = '完整回答'.repeat(1200);
      for (let i = 0; i < 12; i++)
        state.lessonRecaps.push({
          ...rec,
          id: 'archive-' + i,
          lessonTitle: '研讨课 ' + i,
          dateLabel: '2026-11-' + String(i + 10) + ' 08:00',
        });
      localStorage.setItem('afterbell_v4_app_state', JSON.stringify(state));
    });
    await t.setViewportSize({ width: 1024, height: 720 });
    await t.reload();
    await nav(t, '平时分台账');
    await v.getByLabel('搜索姓名或学号').fill('同名同学');
    await tap(v, '导出成绩单');
    const [big] = await Promise.all([t.waitForEvent('download'), tap(v, '导出 145 人')]);
    const bigStream = await big.createReadStream();
    bigStream.setEncoding('utf8');
    let csv = '';
    for await (const block of bigStream) csv += block;
    const ids = csv
      .trim()
      .split('\n')
      .slice(1)
      .map((line) => line.split(',')[0]);
    assert(ids.length === 145 && new Set(ids).size === 145, 'large class cross-page export');
    await v.getByLabel('搜索姓名或学号').fill('900179');
    await v.locator('.pg-ledger>button').click();
    assert(
      (await v.locator('.pg-person').innerText()).includes('900179'),
      'matched name instead of student ID'
    );
    await nav(t, '课堂复盘');
    await v.getByLabel('月份').selectOption('2026-11');
    await tap(v, '下一页');
    const title = await v.locator('.pg-lesson strong').first().innerText();
    await v.locator('.pg-lesson button').first().click();
    await tap(v, /快答 31/);
    assert((await v.locator('.pg-answer').innerText()).length === 4800, 'truncated answer');
    assert(
      await v
        .locator('.pg-answer')
        .evaluate(
          (el) =>
            el.parentElement.scrollHeight > el.parentElement.clientHeight &&
            el.scrollWidth <= el.clientWidth + 1
        ),
      'long text overflow'
    );
    await back(v);
    assert((await v.locator('.pg-lesson strong').first().innerText()) === title, 'archive position reset');
    assert(!errors.length, errors.join('\n'));
    return {
      student: 'private summaries, bookmarks, filtered history and wrong answer',
      teacher: 'recap, quiz, cross-tab doubts, wrong answer and personal grades',
      csvAndPrint: expected.length,
    };
  } finally {
    await ctx.close();
  }
}
