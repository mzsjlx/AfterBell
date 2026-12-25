// Run through playwright-cli against a local application. Never modify the caller's store.
async (page) => {
  const origin = page.url().split('#')[0];
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(origin)) throw Error('Local builds only');
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1024, height: 640 }, reducedMotion: 'reduce' });
  ctx.setDefaultTimeout(9500);
  await ctx.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(origin).origin ? r.continue() : r.abort()
  );
  const errors = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  const open = async (role) => {
    const p = await ctx.newPage();
    await p.goto(origin + '#' + role, { waitUntil: 'domcontentloaded' });
    await p.locator('.pc-' + role).waitFor();
    return p;
  };
  const hit = (p, name) => p.getByRole('button', { name, exact: true }).first().click();
  const nav = (p, name) => hit(p.locator('.pc-sidebar'), name);
  const check = (ok, desc) => {
    if (!ok) throw Error(desc);
  };
  const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('afterbell_v4_app_state')));
  const fits = async (p) => {
    const problems = await p
      .locator('.pc-shell')
      .evaluate((root) =>
        [
          root,
          ...root.querySelectorAll(
            '.pc-main,.cu-page,.pg-column,.pg-split,.rs-editor,.cu-pager,.rs-reader footer'
          ),
        ]
          .filter(
            (el) =>
              el.clientWidth &&
              (el.scrollWidth > el.clientWidth + 2 || el.getBoundingClientRect().bottom > innerHeight + 1)
          )
          .map((el) => el.className)
      );
    check(!problems.length, 'Layout ' + problems.join(' / '));
  };
  try {
    const s = await open('student');
    await nav(s, '小铃');
    const firstDraft = '这里有未发送的疑问';
    await s.getByLabel('给小铃发消息').fill(firstDraft);
    await nav(s, '首页');
    const emptyQuery = '如何运用叙事视角分析人物？';
    await s.getByLabel('搜索课程、作业或资料').fill(emptyQuery);
    await hit(s, '带到小铃提问');
    const draft = s.locator('.bd-composer textarea');
    await draft.waitFor();
    check((await draft.inputValue()) === emptyQuery, 'Missing unsent search draft');
    await s.waitForFunction(
      ([a, b]) =>
        Object.keys(sessionStorage)
          .filter((k) => k.startsWith('afterbell.dialogues.v1.'))
          .some((k) => {
            const threads = JSON.parse(sessionStorage.getItem(k));
            return [a, b].every((input) => threads.some((t) => t.input === input));
          }),
      [firstDraft, emptyQuery]
    );
    await nav(s, '研学实践');
    const slot = s.locator('.rs-slot').first();
    await slot.waitFor();
    await fits(s);
    const old = (await state(s)).labSlots[0];
    await slot.click();
    check(!(await state(s)).labSlots[0].booked, 'Preview booked');
    await hit(s, '确认预约');
    await s.locator('.rs-slot[aria-pressed=true]').first().waitFor();
    check((await state(s)).labSlots[0].seatsLeft === old.seatsLeft - 1, 'Seat decrement');
    await hit(s, '我的预约');
    await s.locator('.rs-slot').first().click();
    await hit(s, '确认取消');
    check((await state(s)).labSlots[0].seatsLeft === old.seatsLeft, 'Seat restored');
    // Simultaneous PC and phone confirmation must only reserve one seat.
    const deep = await ctx.newPage();
    await deep.goto(origin + '#student/research', { waitUntil: 'domcontentloaded' });
    const direct = deep.locator('.rs-slot').first();
    await direct.click();
    const mobile = await ctx.newPage();
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.goto(origin + '#student/mobile/research', { waitUntil: 'domcontentloaded' });
    const phoneSlot = mobile.locator('.mobile-lab .lab-days button').first();
    await phoneSlot.click();
    await deep.locator('.rs-slot').first().and(deep.locator('[aria-pressed=true]')).waitFor();
    await hit(deep, '确认预约');
    await deep.getByText('预约状态有变化，请刷新后重试').waitFor();
    const reserved = (await state(deep)).labSlots[0];
    check(
      reserved.booked && reserved.seatsLeft === old.seatsLeft - 1,
      'Stale booking changed the reservation'
    );
    await phoneSlot.click();
    await deep.locator('.rs-slot').first().and(deep.locator('[aria-pressed=false]')).waitFor();
    check((await state(deep)).labSlots[0].seatsLeft === old.seatsLeft, 'Phone cancellation lost');
    await mobile.close();
    await deep.close();
    await hit(s, '实践案例');
    check((await s.locator('.rs-experiment').count()) === 1, 'Lab kind');
    await hit(s, '仿真实验');
    check((await s.locator('.rs-experiment a[target=_blank]').count()) >= 1, 'Simulator link lost');
    await hit(s, '同问广场');
    const title = '课堂讨论第十阶段检查';
    await hit(s, '发起同问');
    await s.getByLabel('问题标题').fill(title);
    await s.getByLabel('问题描述').fill('请解释选择参考方向的理由。'.repeat(55));
    await hit(s, '展开编辑区');
    await hit(s, '取消');
    await nav(s, '消息');
    await hit(s, '提问');
    check((await s.getByLabel('问题标题').inputValue()) === title, 'Question draft lost');
    await s.getByLabel('问题描述').fill('我先画箭头再列方程，怎么确定实际方向？');
    await hit(s, '发布同问');
    await nav(s, '研学实践');
    await hit(s, '同问广场');
    await s.getByLabel('提问排序').selectOption('latest');
    await s.locator('.rs-reader h2').getByText(title).waitFor();
    const q = (await state(s)).questions[0];
    check(q.isAnonymous && q.authorName === '匿名', 'Anonymous question');
    const t = await open('teacher');
    await nav(t, '同问答疑');
    await t.getByLabel('搜索提问或解答').fill(title);
    await t.locator('.rs-reader h2').getByText(title).waitFor();
    await t.getByLabel('答疑班级').selectOption({ index: 2 });
    await t.getByText('暂无相关提问').waitFor();
    await t.getByLabel('答疑班级').selectOption(q.classId);
    const reply = '先约定一个方向。若数值是负的，实际电流就与箭头相反。';
    await t.getByLabel('教师解答').fill(reply);
    await fits(t);
    await hit(t, '预览答复');
    check(!(await state(t)).questions[0].officialReply, 'Reply sent on preview');
    await hit(t, '返回修改');
    await t.getByLabel('搜索提问或解答').fill('');
    await t.getByLabel('搜索提问或解答').fill(title);
    check((await t.getByLabel('教师解答').inputValue()) === reply, 'Reply draft lost');
    await hit(t, '预览答复');
    await hit(t, '确认发布');
    await s.locator('.rs-response').getByText(reply).waitFor();
    await hit(s, '还有点懵');
    await t.getByLabel('提问排序').selectOption('confused');
    await t.locator('.rs-question').filter({ hasText: title }).waitFor();
    await hit(s, '懂了');
    await t.getByText('暂无相关提问').waitFor();
    await s.locator('.rs-reader .pg-row button').click();
    check((await state(s)).questions[0].upvotes === 0, 'Vote failed');
    await t.close();
    await s.evaluate(() => {
      const k = 'afterbell_v4_app_state',
        a = JSON.parse(localStorage.getItem(k));
      const clone = (x, n, f) =>
        Array.from({ length: n }, (_, i) => ({ ...x, id: 'stress-' + x.id + '-' + i, ...f(i) }));
      const f = a.friends.find((x) => x.role === 'teacher');
      f.messages = clone(f.messages[0], 1200, (i) => ({ text: '旧对话记录编号' + i + '。', time: '10:30' }));
      a.classes.push(...clone(a.classes[0], 105, (i) => ({ name: '项目教学班' + i })));
      a.resources.push(
        ...clone(a.resources[0], 1024, (i) => ({
          name: '实践资料-' + i + '-研究报告.pdf',
          textContent: '',
          dataUrl: '',
        }))
      );
      a.questions.push(
        ...clone(a.questions[0], 320, (i) => ({ clusterTitle: '问答' + i + ' 教学与实践'.repeat(26) }))
      );
      a.labSlots[0] = { ...a.labSlots[0], booked: false, seatsLeft: 0 };
      localStorage.setItem(k, JSON.stringify(a));
    });
    await s.reload({ waitUntil: 'domcontentloaded' });
    await nav(s, '研学实践');
    check(await s.locator('.rs-slot').first().isDisabled(), 'Full slot allowed');
    await hit(s, '同问广场');
    await hit(s, '下一页');
    await s.getByLabel('搜索提问或解答').fill('问答319');
    await s.locator('.rs-reader h2').filter({ hasText: '问答319' }).waitFor();
    await nav(s, '消息');
    const log = s.locator('.im-log');
    await log.getByText('旧对话记录编号1199。').waitFor();
    check((await log.locator('article').count()) <= 80, 'Long chat mounted all messages');
    await hit(s, '查找聊天记录');
    await fits(s);
    await s.getByLabel('搜索聊天记录').fill('编号6。');
    await s.locator('.im-info-row').first().click();
    await log.locator('[data-focus=true]').getByText('旧对话记录编号6。').waitFor();
    await hit(s, '回到最新消息');
    await log.getByText('旧对话记录编号1199。').waitFor();
    const second = await open('teacher');
    await hit(second, '切换班级');
    await second.getByLabel('搜索班级').fill('项目教学班104');
    await hit(second, '项目教学班104');
    await second.locator('.pc-picker>button').getByText('项目教学班104').waitFor();
    await second.getByRole('searchbox').fill('实践资料');
    await second.locator('.pc-more').waitFor();
    check((await second.locator('.pc-results button').count()) <= 13, 'Unbounded search list');
    await second.getByRole('searchbox').fill('实践资料-1023-');
    await second.locator('.pc-results button').first().click();
    await second
      .locator('.cu-side')
      .getByText('实践资料-1023-研究报告.pdf', { exact: true })
      .first()
      .waitFor();
    await fits(second);
    check(!errors.length, errors.join('\n'));
    return '预约与取消、满员、匿名同问、教师预览和跨标签答复、反馈、草稿、1200 条消息、105 个新增班级、1024 份新增资料、320 条新增问题';
  } finally {
    await ctx.close();
  }
}
