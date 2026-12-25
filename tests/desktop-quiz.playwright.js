// playwright-cli run-code --filename=tests/desktop-quiz.playwright.js
// Local, disposable pages. The model endpoint below is intercepted, never contacted.
async (page) => {
  const base = page.url().split('#')[0];
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(base)) throw Error('Local builds only');
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  ctx.setDefaultTimeout(7400);
  const errors = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  let mode = 'bad',
    calls = 0;
  const fixture = {
    kind: 'choice',
    prompt: '从第一段可以得出哪一项结论？',
    options: ['甲', '乙', '丙', '丁'],
    correctIndex: 1,
    explanation: '第二项。',
  };
  await ctx.route('**/*', (route) => {
    const url = route.request().url();
    if (url === 'https://test.invalid/chat/completions') {
      calls++;
      const result = mode === 'bad' ? [] : mode === 'invalid' ? [{ ...fixture, correctIndex: 7 }] : [fixture];
      return route.fulfill({ json: { choices: [{ message: { content: JSON.stringify(result) } }] } });
    }
    return new URL(url).origin === new URL(base).origin ? route.continue() : route.abort();
  });
  const check = (ok, s) => {
    if (!ok) throw Error(s);
  };
  const state = (p) => p.evaluate(() => JSON.parse(localStorage.afterbell_v4_app_state));
  const btn = (el, name) => el.getByRole('button', { name, exact: true });
  const tap = (el, name) => btn(el, name).click();
  try {
    const t = await ctx.newPage(),
      s = await ctx.newPage();
    await s.goto(base + '#student', { waitUntil: 'domcontentloaded' });
    await s.locator('.pc-student').waitFor();
    await t.goto(base + '#teacher', { waitUntil: 'domcontentloaded' });
    const q = t.locator('.qa-shell');
    const enter = async () => {
      await tap(t.locator('.pc-sidebar'), '我的资料');
      await tap(t, '用这份资料出题');
      await q.waitFor();
    };
    const field = (label) => q.getByLabel(label, { exact: true });
    const number = async (c, b, a) => {
      await field('选择题数量').fill('' + c);
      await field('填空题数量').fill('' + b);
      await field('简答题数量').fill('' + a);
    };
    await enter();
    const initial = await state(t);
    const title = '电路原理 · 随堂验收';
    await field('任务标题').fill(title);
    await tap(q, '考试');
    check((await field('作答时长').inputValue()).includes('90'), 'Duration');
    await tap(q, '课后巩固');
    await tap(q, '添加资料');
    const dialog = q.locator('.cu-window');
    await dialog.locator('input[type=checkbox]').first().check();
    await tap(dialog, '添加 1 份');
    check((await field('任务标题').inputValue()) === title, 'Title overwritten');
    await q.locator('.qa-file .cu-icon').last().click();
    check(await q.locator('.qa-file .cu-icon').isDisabled(), 'Last file removable');
    await number(0, 0, 0);
    check(await btn(q, '生成 0 题').isDisabled(), 'Allowed zero');
    await number(22, 20, 20);
    await tap(q, '生成 60 题');
    await btn(q, '第 60 题').waitFor();
    await tap(q, '第 60 题');
    await tap(q, '个性化');
    await t.locator('.pref-modal .view-studio').click();
    await tap(t.locator('.pref-modal'), '完成');
    await t.locator('.qa-shell.pc-studio .qa-dir [aria-current][aria-label="第 60 题"]').waitFor();
    await tap(q, '出题设置');
    await number(1, 1, 1);
    await q.getByRole('switch').click();
    await tap(q, '生成 3 题');
    await tap(dialog, '确认重新生成');
    await btn(q, '第 3 题').waitFor();
    await tap(q, '设为正确答案 B');
    await tap(q, '编辑');
    await field('选项 B').fill('更新的第二选项');
    await field('解析').fill('更正后的解析');
    await tap(q, '完成编辑');
    await tap(q, '第 3 题');
    await tap(q, '编辑');
    await field('题干').fill('原稿保留校验');
    await field('评分要点').fill('解释原因');
    await t.setViewportSize({ width: 390, height: 844 });
    check((await field('题干').inputValue()) === '原稿保留校验', 'Narrow layout lost edits');
    await t.setViewportSize({ width: 1280, height: 720 });
    await tap(q, '关闭');
    await tap(dialog, '保留草稿并离开');
    await t.reload({ waitUntil: 'domcontentloaded' });
    await enter();
    await tap(dialog, '继续编辑');
    check((await field('题干').inputValue()) === '原稿保留校验', 'Reload lost draft');
    await tap(q, '完成编辑');
    await tap(q, '整卷重新生成');
    await dialog.getByText(/涉及修改/).waitFor();
    await tap(dialog, '保留原稿');
    await tap(q, '第 2 题');
    await tap(q, '移除');
    await tap(dialog, '确认移除');
    await q.getByText('原稿保留校验', { exact: true }).last().waitFor();
    await tap(q, '选择发放班级');
    const list = q.locator('.qa-classes input[type=checkbox]');
    await list.first().uncheck();
    const confirm = q.getByRole('button', { name: /确认发放/ });
    check(await confirm.isDisabled(), 'Able to send with no recipients');
    await tap(q, '全选');
    await tap(q, '取消全选');
    await list.first().check();
    await field('搜索班级').fill('2402');
    await tap(q, '全选匹配班级');
    await q.getByText(/筛选范围外/).waitFor();
    check((await confirm.innerText()).includes('2 班 69 人'), 'Wrong filtered selection');
    await tap(q, '返回审题');
    await tap(q, '出题设置');
    await field('作答时长').fill('75 分钟');
    await tap(q, '沿用原题');
    await tap(q, '选择发放班级');
    await q.getByText('75 分钟', { exact: true }).waitFor();
    check((await confirm.innerText()).includes('2 班 69 人'), 'Selection lost on back');
    await t.evaluate(() => {
      window.originalSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'afterbell_v4_app_state') throw Error('Storage unavailable');
        return window.originalSet.call(this, key, value);
      };
    });
    await confirm.click();
    await q.getByText(/未能保存任务/).waitFor();
    check((await state(t)).taskPackages.length === initial.taskPackages.length, 'Phantom publication');
    await t.evaluate(() => (Storage.prototype.setItem = window.originalSet));
    await confirm.evaluate((b) => {
      b.click();
      b.click();
    });
    await q.waitFor({ state: 'detached' });
    await t.getByRole('status').filter({ hasText: '已向 2 个班发放' }).waitFor();
    await s.waitForFunction(
      (title) => JSON.parse(localStorage.afterbell_v4_app_state).taskPackages[0].title === title,
      title,
    );
    const after = await state(s);
    const [a, b] = after.taskPackages;
    check(
      after.taskPackages.length === initial.taskPackages.length + 2 &&
        a.classId !== b.classId &&
        a.id !== b.id,
      'Publication not atomic',
    );
    check(
      a.questions[0].id !== b.questions[0].id &&
        a.questions.length === 2 &&
        !a.classSubmissions.length &&
        !b.classSubmissions.length,
      'Non-independent tasks',
    );
    check(
      a.questions.every((x) => x.extensions.length === 3) &&
        a.questions[0].correctIndex === 1 &&
        a.questions[0].referenceAnswer === '更新的第二选项' &&
        a.questions[1].explanation === '解释原因',
      'Edited answers lost',
    );
    check(
      JSON.stringify(initial.resources.map((r) => r.grants)) ===
        JSON.stringify(after.resources.map((r) => r.grants)),
      'Grants changed',
    );
    await tap(s.locator('.pc-sidebar'), '我的作业');
    await s.locator('.cu-page:visible').getByText(title, { exact: true }).first().waitFor();
    await s.close();
    await t.evaluate(() => {
      const d = JSON.parse(localStorage.afterbell_v4_app_state);
      d.aiConfig = {
        ...d.aiConfig,
        mode: 'custom',
        baseUrl: 'https://test.invalid',
        apiKey: 'local-test-only',
      };
      d.opsConfig.courseTitle = '大学语文';
      localStorage.afterbell_v4_app_state = JSON.stringify(d);
    });
    await t.reload({ waitUntil: 'domcontentloaded' });
    await enter();
    await number(1, 0, 0);
    await tap(q, '生成 1 题');
    await q.getByText(/题型或数量/).waitFor();
    mode = 'valid';
    await tap(q, '生成 1 题');
    await q.getByText(fixture.prompt, { exact: true }).last().waitFor();
    check(await btn(q, '移除').isDisabled(), 'Last question removable');
    await tap(q, '编辑');
    await field('题干').fill('保留这份手改稿');
    await tap(q, '完成编辑');
    mode = 'invalid';
    await tap(q, '整卷重新生成');
    await tap(dialog, '确认重新生成');
    await q.getByText(/原稿已保留/).waitFor();
    check(
      (await q.locator('.qa-prompt').innerText()) === '保留这份手改稿' && calls === 3,
      'Incorrect model recovery',
    );
    check(!errors.length, errors.join('; '));
    return '通过 0/60 题、增减资料、换卷保稿、跨尺寸与刷新、答案同步、拓展、多班筛选、保存失败重试、防重复发放、资料授权和模拟模型异常';
  } finally {
    await ctx.close();
  }
}
