// playwright-cli run-code --filename=tests/desktop-live.playwright.js
// A closed local context contains the teacher, student, display and test records.
async (page) => {
  const base = page.url().split('#')[0];
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(base)) throw Error('Local builds only');
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  ctx.setDefaultTimeout(8000);
  const errors = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  await ctx.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort()
  );
  const check = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  const btn = (p, name) => p.getByRole('button', { name, exact: true });
  const tap = (p, name) => btn(p, name).first().click();
  const show = (p, text) => p.getByText(text, { exact: true }).first().waitFor();
  const state = (p) => p.evaluate(() => JSON.parse(localStorage.afterbell_v4_app_state));
  const open = async (role) => {
    const p = await ctx.newPage();
    await p.goto(base + '#' + role, { waitUntil: 'domcontentloaded' });
    await p.locator('.pc-shell').waitFor();
    return p;
  };
  try {
    const t = await open('teacher'),
      s = await open('student');
    const T = t.locator('.lc-room:visible'),
      S = s.locator('.lc-room:visible');
    const code = () => T.locator('.lc-pass b').innerText();
    const standby = (p) => p.locator('.pr-wait').waitFor();
    const project = async () => {
      await tap(t, '投影预览');
      const popup = t.waitForEvent('popup');
      await tap(t, '开始投影');
      return popup;
    };
    await tap(t, '开始上课');
    await tap(s, '进入课堂');
    const initial = await code();
    const p = await project();
    await show(p, initial);
    check(
      (await p.locator('.pc-shell, .mobile-appearance, .cu-page, input, textarea').count()) === 0,
      'Private app mounted in projection'
    );
    check(!/林清晏|20240|补签|名单/.test(await p.locator('body').innerText()), 'Roster exposed');
    await tap(t, '换口令');
    await standby(p);
    const next = await code();
    check(initial !== next, 'Old code repeated');
    const field = s.getByLabel('四位签到口令');
    await field.fill(initial);
    await field.press('Enter');
    await S.getByText(/口令不对/).waitFor();
    await field.fill(next);
    await field.press('Enter');
    await show(S, '已签到');
    await show(T, '已到 32 / 35');
    await tap(t, '继续投影');
    await tap(t, '开始投影');
    await show(p, next);
    await tap(t, '结束签到');
    await standby(p);
    await tap(T, '已签 32');
    await T.getByLabel('搜索姓名或学号').fill('林清晏');
    await tap(T, '撤销签到');
    await tap(S, '申请补签');
    await tap(T, '补签申请 1');
    await tap(T, '同意补签');
    await show(S, '已签到');
    await tap(t, '重新签到');
    await tap(t, '互动');
    await tap(s, '互动');
    await tap(S, '举手抢答');
    await tap(S, '取消举手');
    await tap(S, '举手抢答');
    await tap(T.locator('.lc-queue .lc-person').filter({ hasText: '林清晏' }), '同意回答');
    await tap(S, '我准备好了');
    await tap(T, '+2 分');
    await tap(T, '思路清晰');
    await S.getByText(/思路清晰.*2 分/)
      .first()
      .waitFor();
    await T.getByLabel('搜索姓名或学号').fill('林清晏');
    await tap(T, '点名');
    await tap(S, '我准备好了');
    for (let i = 0; i < 20; i++) await tap(T, '换一位');
    check((await state(t)).liveSession.rollHistory.length === 22, 'History truncated');
    await tap(t, '快问');
    const long = Array.from(
      { length: 18 },
      (_, i) => '段落' + (i + 1) + ' 请结合文章中的对话，分析人物为什么作出这样的决定。\n'
    ).join('');
    await T.getByLabel('快问题目').fill(long);
    await tap(t, '复盘');
    await tap(t, '快问');
    check((await T.getByLabel('快问题目').inputValue()) === long, 'Question draft lost');
    await tap(T, '发给全班');
    await tap(t, '继续投影');
    await tap(t, '开始投影');
    await p.locator('.pr-poll').waitFor();
    const text = p.locator('.pr-text:not([aria-hidden])');
    await btn(p, '下一屏').waitFor();
    const resizeDisplay = async (width, height) => {
      await p.setViewportSize({ width, height });
      await p.evaluate(() => document.fonts.ready.then(() => true));
      await p.waitForFunction((expected) => {
        const slide = document.querySelector('.pr-poll');
        const body = slide?.querySelector('.pr-text:not([aria-hidden])');
        return body && Math.abs(slide.clientWidth - expected) < 1 &&
          Math.abs(parseFloat(getComputedStyle(body).fontSize) - expected * 0.045) < 0.1;
      }, Math.min(width, height * 16 / 9));
    };
    await resizeDisplay(1024, 720);
    let displayed = '';
    for (let i = 0; i < 50; i++) {
      const fragment = await text.textContent();
      check(await text.evaluate((el) => el.scrollHeight <= el.clientHeight + 1), 'Projection text clipped');
      displayed += fragment;
      if (!(await btn(p, '下一屏').isEnabled())) break;
      await tap(p, '下一屏');
    }
    check(displayed === long.trim(), 'Prompt lost during pagination');
    const lastPage = await text.textContent();
    await resizeDisplay(1600, 900);
    check(
      (await text.textContent()).includes(lastPage.slice(0, 6)),
      'Projection lost its reading position after resizing'
    );
    await tap(s, '快答');
    const answer = S.getByLabel('快答内容');
    await answer.waitFor();
    check(
      (await state(t)).liveSession.activePoll.responses.length === 0,
      'Unrelated circuit examples in a reading question'
    );
    const original = '不应该出现在投影上的回答。' + '选择体现了人物性格的变化。'.repeat(160);
    await answer.fill(original);
    await tap(S, '展开作答');
    await tap(S, '提交快答');
    await T.getByLabel('搜索姓名或关键词').fill('林清晏');
    await tap(T, '+1');
    await S.getByText('老师精选 +1 分').waitFor();
    const awarded = (await state(t)).students.find((u) => u.id === 'stu-01').points;
    await tap(S, '修改我的回答');
    await answer.fill('第二次已提交的答案');
    await tap(S, '重新提交');
    await show(T, '第二次已提交的答案');
    await tap(T, '已 +1');
    check(
      (await state(t)).students.find((u) => u.id === 'stu-01').points === awarded - 10,
      'Bonus doubled after edit'
    );
    await tap(S, '修改我的回答');
    await answer.fill('收卷前没来得及交的修改');
    check(!/林清晏|提交的答案|未提交|加分/.test(await p.locator('body').textContent()), 'Response exposed');
    await tap(T, '收卷');
    await standby(p);
    await show(S, '第二次已提交的答案');
    await show(S, '收卷前没来得及交的修改');
    await tap(T, '新问题');
    await T.getByLabel('快问题目').fill('第二轮的问题');
    await tap(T, '发给全班');
    await show(S, '第二轮的问题');
    await tap(S, '快问记录');
    await s.getByLabel('选择快问轮次').selectOption('0');
    await show(s, '收卷前没来得及交的修改');
    await tap(s, '关闭');
    await p.close();
    await btn(t, '投影预览').waitFor();
    const p2 = await project();
    await p2.locator('.pr-poll').waitFor();
    await tap(t, '暂停投影');
    await standby(p2);
    await tap(t, '继续投影');
    await tap(t, '开始投影');
    await p2.locator('.pr-poll').waitFor();
    await tap(t, '复盘');
    await standby(p2);
    await tap(s, '小结');
    await tap(S, '收藏笔记');
    await tap(S, '想慢一点');
    await S.locator('.lc-tabs button').filter({ hasText: '提问' }).click();
    await S.getByLabel('我的提问').fill('这个问题需要老师讲解');
    await tap(S, '提问');
    await T.locator('.lc-tabs button').filter({ hasText: '疑问' }).click();
    const row = T.locator('.lc-doubt').filter({ hasText: '这个问题需要老师讲解' });
    await tap(row, '标为已讲');
    await S.locator('.lc-doubt')
      .filter({ hasText: '这个问题需要老师讲解' })
      .getByText(/已讲解/)
      .waitFor();
    await tap(T, 'AI 复盘');
    await tap(T, '生成复盘');
    await tap(T, '保存复盘卡片');
    await show(T, '复盘卡片已保存');
    await tap(t, '下课');
    await tap(t, '取消');
    check((await state(t)).liveSession.active, 'Cancel ended class');
    await tap(t, '下课');
    await t.evaluate(() => {
      window.oldWrite = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'afterbell_v4_app_state') throw Error('Storage full');
        window.oldWrite.call(this, key, value);
      };
    });
    await tap(t, '仅保存复盘并下课');
    await t.getByRole('dialog').getByRole('alert').waitFor();
    check((await state(t)).liveSession.active, 'Failed archive ended live session');
    await t.evaluate(() => {
      Storage.prototype.setItem = window.oldWrite;
      delete window.oldWrite;
    });
    await tap(t, '仅保存复盘并下课');
    await show(S, '已下课');
    const first = (await state(t)).lessonRecaps[0];
    check(
      first.polls.length === 2 &&
        first.polls.every((p) => !p.active) &&
        first.interactionRecords.length === 22 &&
        first.studentTakeawaySaved,
      'Incomplete archive'
    );
    check(first.polls[0].votes['stu-01'] === '第二次已提交的答案', 'Draft replaced answer');
    await tap(t, '开始上课');
    await T.locator('.lc-pass').waitFor();
    const p3 = await project();
    await show(p3, await code());
    await tap(t, '下课');
    await tap(t, '仅保存复盘并下课');
    await standby(p3);
    await t.reload({ waitUntil: 'domcontentloaded' });
    await t.locator('.pc-teacher').waitFor();
    const recaps = (await state(t)).lessonRecaps.filter((r) => r.id.startsWith('recap-live-'));
    check(
      recaps.length === 2 && recaps[0].id !== first.id && recaps[1].id === first.id,
      'Second class lost prior archive'
    );
    // Exercise a large lesson in the same isolated context after closing the first two runs.
    await s.close();
    await t.setViewportSize({ width: 1024, height: 720 });
    await t.evaluate(() => {
      const x = JSON.parse(localStorage.afterbell_v4_app_state);
      const current = x.students.filter((u) => u.classId === 'cls-ee2401');
      for (let n = current.length; n < 180; n++)
        x.students.push({ ...current[0], id: 'large-' + n, name: '同学' + n, studentNo: String(30000 + n) });
      localStorage.afterbell_v4_app_state = JSON.stringify(x);
    });
    await t.reload({ waitUntil: 'domcontentloaded' });
    await tap(t, '开始上课');
    await show(T, '已到 176 / 180');
    await tap(T, '已签 176');
    await T.getByLabel('搜索姓名或学号').fill('30179');
    await show(T, '同学179');
    await tap(t, '互动');
    await T.getByLabel('搜索姓名或学号').fill('30179');
    await tap(T, '点名');
    await T.locator('.lc-speaker').getByText('同学179').waitFor();
    await tap(t, '快问');
    await tap(T, '发给全班');
    await tap(T, '下一页');
    const firstVisible = T.locator('.lc-reply b').first();
    const old = await firstVisible.innerText();
    const peer = await open('student');
    await tap(peer, '进入课堂');
    await tap(peer, '快答');
    await peer.getByLabel('快答内容').fill('本页之后到达的回答');
    await tap(peer, '提交快答');
    await show(T, '查看新增 1 份');
    check((await firstVisible.innerText()) === old, 'New arrival moved the reading position');
    await tap(T, '查看新增 1 份');
    await show(T, '本页之后到达的回答');
    await tap(t, '本节课件');
    await tap(T, '上传资料');
    const upload = t.getByRole('dialog');
    await upload.getByPlaceholder('填写资料名称').fill('课内阅读材料');
    await upload.locator('button[type=submit]').click();
    await show(T, '课内阅读材料');
    await tap(peer, '本节资料');
    await show(peer.locator('.lc-room'), '课内阅读材料');
    await peer.locator('.lc-room').getByText('课内阅读材料', { exact: true }).click();
    await peer
      .locator('.cu-page:visible .cu-side')
      .getByText('课内阅读材料', { exact: true })
      .first()
      .waitFor();
    await tap(peer.locator('.cu-page:visible'), '返回');
    await show(peer.locator('.lc-room'), '课内阅读材料');
    await peer.close();
    await t.evaluate(() => {
      const x = JSON.parse(localStorage.afterbell_v4_app_state);
      x.liveSession.paceVotes = {};
      x.liveSession.presentIds = [];
      x.liveSession.startedAtMs -= 1000 * 60 * 80;
      x.liveSession.doubts = Array.from({ length: 110 }, (_, i) => ({
        id: 'large-doubt-' + i,
        studentName: '同学' + i,
        studentId: 'large-' + i,
        time: '10:35',
        text: '大班提问第' + i + '条',
        upvoterIds: [],
        resolved: false,
      }));
      localStorage.afterbell_v4_app_state = JSON.stringify(x);
    });
    await t.reload({ waitUntil: 'domcontentloaded' });
    await tap(t, '回到课堂');
    await show(T, '已到 0 / 180');
    await tap(t, '复盘');
    await show(T, '暂无反馈');
    await tap(T, '疑问 110');
    await T.getByLabel('搜索提问或姓名').fill('第109条');
    await tap(T, '标为已讲');
    await tap(t, '下课');
    await tap(t, '仅保存复盘并下课');
    const large = (await state(t)).lessonRecaps[0];
    check(
      large.paceCount === 0 &&
        large.presentCount === 0 &&
        parseInt(large.durationLabel) >= 80 &&
        large.doubtsSummary[109].resolved,
      'Empty attendance or large class migration'
    );
    await tap(t, '开始上课');
    const p4 = await project();
    await show(p4, await code());
    await t.close();
    await standby(p4);
    check(!errors.length, errors.join('\n'));
    return '通过口令轮换、补签、点名、22 次互动、长题分页、投影清屏、答题修改与撤分、收卷草稿、两轮快问、反馈、归档失败重试和同日两次课、大班 180 人、课件共享与 110 条提问';
  } finally {
    await ctx.close();
  }
}
