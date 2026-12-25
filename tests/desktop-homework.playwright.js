// playwright-cli run-code --filename=tests/desktop-homework.playwright.js
// All scores, messages and storage-failure simulations belong to this disposable context.
async (page) => {
  const base = page.url().split('#')[0];
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(base)) throw Error('Local builds only');
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
  ctx.setDefaultTimeout(7200);
  const errors = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  await ctx.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort()
  );
  const check = (ok, n) => {
    if (!ok) throw Error(n);
  };
  const btn = (x, name) => x.getByRole('button', { name, exact: true });
  const tap = (x, name) => btn(x, name).click();
  const open = async (role) => {
    const tab = await ctx.newPage();
    await tab.goto(base + '#' + role, { waitUntil: 'domcontentloaded' });
    await tab.locator('.pc-' + role).waitFor();
    return tab;
  };
  const getState = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('afterbell_v4_app_state')));
  const task = async (p) => (await getState(p)).taskPackages.find((pkg) => pkg.id === 'tp-hw-transient');
  const own = async (p) => (await task(p)).classSubmissions.find((sub) => sub.studentId === 'stu-01');
  const failStorage = (p) =>
    p.evaluate(() => {
      window.originalSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (k === 'afterbell_v4_app_state') throw Error('Simulated write error');
        window.originalSet.call(this, k, v);
      };
    });
  const restore = (p) =>
    p.evaluate(() => {
      Storage.prototype.setItem = window.originalSet;
      delete window.originalSet;
    });
  try {
    const student = await open('student'),
      teacher = await open('teacher');
    const s = student.locator('.cu-page:visible'),
      t = teacher.locator('.cu-page:visible');
    const title = '一阶暂态三要素法课后巩固';
    await tap(student.locator('.pc-sidebar'), '我的作业');
    await s.getByLabel('任务类型').selectOption('作业');
    await s.locator('.hw-entry').filter({ hasText: title }).click();
    await tap(s, '开始做题');
    await tap(s, '开始');
    await s.locator('.hw-options button').first().click();
    await tap(s, '查看资料');
    await s.locator('.hw-aside article').first().waitFor();
    await tap(s, '查看资料');
    await tap(s, '下一题');
    await s.locator('.hw-options button').first().click();
    await tap(s, '第 4 题');
    await tap(s, '手写示例');
    await s.locator('input[type=file]').evaluate(async (el) => {
      const file = await (await fetch('./teacher-assets/hw-preview-lin.png')).blob();
      const dt = new DataTransfer();
      dt.items.add(new File([file], '答卷.png', { type: 'image/png' }));
      el.files = dt.files;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await btn(s, '移除图片2').waitFor();
    await tap(s, '检查并提交');
    const dialog = student.getByRole('dialog');
    check((await dialog.innerText()).includes('已答 3 / 4'), 'A and image-only answers');
    await tap(dialog, '去答第 3 题');
    await s.getByPlaceholder('输入答案').fill('   ');
    await tap(s, '检查并提交');
    await tap(dialog, '去答第 3 题');
    await s.getByPlaceholder('输入答案').fill('63.2');
    await tap(s, '检查并提交');
    await failStorage(student);
    await tap(dialog, '确认提交');
    await dialog.getByRole('alert').waitFor();
    check(!(await own(student)), 'Failed submit recorded');
    await restore(student);
    await tap(dialog, '关闭');
    await tap(student, '重试保存');
    await tap(s, '检查并提交');
    await tap(dialog, '确认提交');
    await s.locator('.hw-receipt').waitFor();
    const first = await own(student);
    check(
      first.reviewStatus === 'needs_teacher' && Object.values(first.questionImages)[0].length === 2,
      'Images lost'
    );
    await tap(teacher.locator('.pc-sidebar'), '作业批阅');
    await t.getByLabel('搜索任务名称').fill(title);
    await t.locator('button.hw-assignment').click();
    const row = t.locator('button.hw-person').filter({ hasText: '林清晏' });
    await row.click();
    await tap(t, '查看完整答卷');
    await tap(t, '第 4 题');
    const score = t.getByLabel('教师总分');
    const comment = t.getByLabel('教师评语', { exact: true }).first();
    await score.fill('101');
    check(await btn(t, '确认并返回名单').isDisabled(), 'Invalid score');
    await score.fill('0');
    check(await btn(t, '减一分').isDisabled(), 'Negative score');
    await score.fill('100');
    check(await btn(t, '加一分').isDisabled(), 'Score over 100');
    await score.fill('84');
    await comment.fill('请写出等效电阻的计算步骤。');
    await tap(t, '放大答题图片1');
    const photo = teacher.getByRole('dialog');
    await tap(photo, '旋转');
    await tap(photo, '放大');
    await tap(photo, '下一张');
    await tap(photo, '关闭');
    await tap(t, '下一份');
    check((await comment.inputValue()) !== '请写出等效电阻的计算步骤。', 'Draft leaked');
    await tap(t, '上一份');
    check(
      (await score.inputValue()) === '84' && (await comment.inputValue()).includes('等效电阻'),
      'Draft lost'
    );
    await tap(t, '返回名单');
    await tap(t, '批量采纳');
    const bulk = teacher.getByRole('dialog');
    check(!(await bulk.locator('input').nth(1).isChecked()), 'Manual selection default');
    check((await bulk.locator('label').nth(1).innerText()).includes('1 份'), 'Draft included in bulk');
    await tap(bulk, '取消');
    await row.click();
    await tap(t, '查看完整答卷');
    await tap(t, '退回订正');
    await tap(teacher.getByRole('dialog'), '确认退回');
    await s.getByText('已退回，请订正').waitFor();
    const phone = await ctx.newPage();
    await phone.setViewportSize({ width: 360, height: 740 });
    await phone.goto(base + '#teacher/mobile', { waitUntil: 'domcontentloaded' });
    await phone.getByText('作业批阅', { exact: true }).first().click();
    await phone.getByText(title, { exact: true }).first().click();
    await phone.locator('.tf-tabs button').filter({ hasText: '已批改' }).click();
    await phone.getByText('林清晏', { exact: true }).first().click();
    await phone.getByText('已退回，等待学生重新提交').waitFor();
    await phone.getByText('请写出等效电阻的计算步骤。').waitFor();
    check((await phone.locator('.tg-checkbar button').count()) === 0, 'Returned grade still editable');
    await phone.close();
    await tap(s, '查看答卷');
    await tap(s, '开始订正');
    await tap(s, '第 4 题');
    await s.getByLabel('简答作答').fill('由换路后的等效电阻求时间常数。');
    await tap(s, '移除图片2');
    await tap(s, '检查并提交');
    await tap(s, '重新提交');
    await s.getByText('已提交，等待老师复核').waitFor();
    const resub = await own(student);
    check(
      resub.previous?.teacherScore === 84 && resub.previous?.id === first.id && resub.id !== first.id,
      'Missing revision'
    );
    check(
      Object.values(resub.questionImages)[0].length === 1 &&
        Object.values(resub.previous.questionImages)[0].length === 2,
      'History mutated'
    );
    await row.click();
    await tap(t, '查看完整答卷');
    await tap(t, '第 4 题');
    await t.getByLabel('历史版本').waitFor();
    await score.fill('92');
    await comment.fill('订正完整，推导清晰。');
    await failStorage(teacher);
    await tap(t, '确认并批下一份');
    check(
      (await score.inputValue()) === '92' && (await own(teacher)).reviewStatus === 'needs_teacher',
      'Moved after write failure'
    );
    await restore(teacher);
    await tap(teacher, '重试保存');
    await tap(t, '确认并批下一份');
    await t.locator('.hw-grading h2').filter({ hasText: '谢明川' }).waitFor();
    check((await comment.inputValue()) !== '订正完整，推导清晰。', 'Comment leaked');
    await tap(t, '确认并返回名单');
    await tap(s, '查看答卷');
    await s.getByText('92 分', { exact: true }).waitFor();
    await s.getByText('订正完整，推导清晰。').waitFor();
    await s.getByText(/客观题答对 \d+ \/ 3 题/).waitFor();
    await tap(s, '拓展问答');
    const field = s.getByLabel('拓展作答');
    const long = '考察当电容发生变化时，电路响应和时间常数的变化。\n'.repeat(180);
    await field.fill(long);
    await tap(s, '专注书写');
    await tap(s, '下一问');
    await field.fill('第二问');
    await tap(s, '上一问');
    check((await field.inputValue()) === long, 'Long extension changed');
    await tap(s, '退出专注');
    await tap(t, '批量采纳');
    await bulk.getByRole('button', { name: /确认采纳/ }).click();
    check(
      (await task(teacher)).classSubmissions.every((v) => v.reviewStatus === 'teacher_confirmed'),
      'Bulk not applied'
    );
    check((await own(teacher)).teacherScore === 92, 'Confirmed score overwritten');
    await t.locator('.cu-tabs button').filter({ hasText: '未提交' }).click();
    await t.locator('.hw-absent input').first().check();
    await tap(t, '提醒 1 人');
    await tap(teacher.getByRole('dialog'), '确认提醒 1 人');
    await btn(t, '已提醒').waitFor();
    await tap(t, '返回');
    check((await t.getByLabel('搜索任务名称').inputValue()) === title, 'Task filter lost');
    await student.reload({ waitUntil: 'domcontentloaded' });
    await student.locator('.pc-student').waitFor();
    const pkg = await task(student);
    check(pkg.extensionAnswers[pkg.questions[0].id + '-ext-0'] === long, 'Reload lost writing');
    check((await own(student)).previous?.teacherScore === 84, 'History lost after reload');

    // The last student on page two should hand off to the first on page three.
    await student.close();
    await teacher.setViewportSize({ width: 1024, height: 720 });
    const names = await teacher.evaluate(() => {
      const state = JSON.parse(localStorage.afterbell_v4_app_state);
      const source = state.taskPackages.find((p) => p.id === 'tp-hw-transient');
      const roster = state.students.filter((u) => u.classId === source.classId);
      for (let i = roster.length; i < 180; i++) {
        const u = { ...roster[0], id: 'volume-' + i, name: '同学' + i, studentNo: String(30000 + i) };
        state.students.push(u);
        roster.push(u);
      }
      const questions = Array.from({ length: 60 }, (_, i) => ({
        id: 'q' + i,
        kind: 'short',
        prompt: '请结合课堂笔记和实验结果，说明你对材料的理解。'.repeat(7),
      }));
      const classSubmissions = roster.slice(1, 161).map((u, i) => ({
        id: 'volume-sub-' + i,
        studentName: u.name,
        studentId: u.id,
        studentNo: u.studentNo,
        submittedAt: '2026-12-23 12:30',
        answers: { q59: '长答'.repeat(800) },
        aiScore: 76,
        aiConfidence: 'high',
        reviewStatus: i < 24 ? 'needs_teacher' : i < 36 ? 'ai_passed' : 'teacher_confirmed',
      }));
      state.taskPackages.unshift({
        id: 'pkg-volume',
        classId: source.classId,
        className: source.className,
        category: '作业',
        deadline: source.deadline,
        title: '跨学科研读与课堂笔记研究实践'.repeat(6),
        questions,
        classSubmissions,
      });
      localStorage.setItem('afterbell_v4_app_state', JSON.stringify(state));
      return classSubmissions.map((s) => s.studentName);
    });
    await teacher.reload({ waitUntil: 'domcontentloaded' });
    await tap(teacher.locator('.pc-sidebar'), '作业批阅');
    await t.locator('button.hw-assignment').filter({ hasText: '跨学科' }).click();
    for (const name of ['待过目 24', '已批改 136', '未提交 20']) await btn(t, name).waitFor();
    await tap(t, '下一页');
    await t.locator('button.hw-person').nth(6).click();
    await tap(t, '查看完整答卷');
    await t.getByText(names[13], { exact: true }).waitFor();
    await tap(t, '第 60 题');
    await t.getByText('长答'.repeat(800), { exact: true }).waitFor();
    const back = btn(t, '返回名单');
    check(await back.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'Back link truncated');
    await comment.fill('第十四份的评语。');
    const more = btn(t, '确认并批下一份');
    check(await more.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight), 'Next cut off');
    await more.click();
    await t.getByText(names[14], { exact: true }).waitFor();
    check((await comment.inputValue()) === '', 'Comment carried across pages');
    await back.click();
    await tap(t, '批量采纳');
    await btn(bulk, '确认采纳 12 份').waitFor();
    check(!errors.length, errors.join('\n'));
    return '通过漏答检查、多图、交卷失败重试、教师分数边界、草稿隔离、退回重交、版本对照、连续批阅、筛选、批量采纳、未交提醒、长文拓展、刷新和 180 人班级跨页批阅';
  } finally {
    await ctx.close();
  }
}
