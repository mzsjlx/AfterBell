// playwright-cli run-code --filename=tests/desktop-courses.playwright.js
// Use throwaway storage, an in-memory attachment and the local question generator.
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
  await ctx.route('**/*', (route) =>
    new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort()
  );
  const open = async (role) => {
    const p = await ctx.newPage();
    await p.goto(base + '#' + role, { waitUntil: 'domcontentloaded' });
    await p.locator('.pc-' + role).waitFor();
    return p;
  };
  const check = (ok, label) => {
    if (!ok) throw Error(label);
  };
  const button = (p, name) => p.getByRole('button', { name, exact: true });
  const click = (p, name) => button(p, name).click();
  const current = (p) => p.locator('.cu-page:visible');
  const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('afterbell_v4_app_state')));
  try {
    const student = await open('student'),
      teacher = await open('teacher');
    const s = current(student),
      t = current(teacher);
    const before = await state(teacher);
    await click(student.locator('.pc-sidebar'), '我的课程');
    const shelf = s.locator('.cu-shelf button');
    await shelf.first().waitFor();
    const titles = await shelf.locator('strong').allTextContents();
    check(titles.length >= 2, 'Missing courses');
    await s.getByLabel('搜索课程或老师').fill(titles[1]);
    await shelf.first().click();
    await click(s, '本节安排');
    await click(s, '返回课程');
    await click(s, '返回');
    check((await shelf.count()) === 1, 'Course filter not restored');
    await s.getByLabel('搜索课程或老师').fill('');
    await click(s, '课表');
    await s.locator('.cu-schedule button').filter({ hasText: titles[0] }).first().click();
    await s.locator('.cu-link').filter({ hasText: '课程资料' }).click();
    const name = '流体力学笔记-PC校验';
    const query = s.getByLabel('搜索资料或章节');
    await query.fill(name);
    await s.locator('.cu-empty').waitFor();
    await click(teacher.locator('.pc-sidebar'), '我的课程');
    await t.locator('.cu-class').first().click();
    const select = t.getByLabel('切换班级');
    await select.selectOption({ index: 1 });
    await t
      .locator('.cu-classroom h1')
      .getByText(/自动化/)
      .waitFor();
    await select.selectOption({ index: 0 });
    await t.locator('.cu-link').filter({ hasText: '班级成员' }).click();
    await click(t, '下一页');
    const rows = t.locator('button.cu-row');
    await rows.nth(2).click();
    const no = await rows.nth(2).locator('small').innerText();
    await click(t, '定向巩固');
    await teacher.locator('.qa-shell').waitFor();
    await click(teacher.locator('.qa-shell'), '关闭');
    await teacher.locator('.pc-veil').waitFor({ state: 'detached' });
    check((await t.locator('.cu-side').innerText()).includes(no), 'Member changed on return');
    await t.getByLabel('排序').selectOption('score_desc');
    const marks = (await rows.locator('b').allTextContents()).map(Number);
    check(marks.length > 1 && marks.every((x, i) => !i || x <= marks[i - 1]), 'Score order');
    await t.getByLabel('搜索姓名或学号').fill(no);
    check((await rows.count()) === 1, 'Student number filter');
    await click(t, '导出');
    await t.getByText('当前筛选共 1 人').waitFor();
    const file = teacher.waitForEvent('download');
    await click(t, '导出 CSV');
    check((await file).suggestedFilename().endsWith('.csv'), 'Missing export');
    const expected = await rows.locator('b').innerText();
    await click(t, '导出');
    const popup = teacher.waitForEvent('popup');
    await click(t, '打印 / PDF');
    const print = await popup;
    check(
      (await print.locator('p').innerText()).includes('均分 ' + expected + ' 分'),
      'Printed mean ignores filter'
    );
    check((await print.locator('tbody tr').count()) === 1, 'Printed rows ignore filter');
    await print.close();
    await t.getByLabel('搜索姓名或学号').fill('不存在的学生');
    check(await button(t, '导出').isDisabled(), 'Empty grade export');
    await click(t, '重置筛选');
    await click(t, '返回');
    await t.locator('.cu-link').filter({ hasText: '课程资料' }).click();
    await click(t, '按资料类别');
    await click(t, '全部收起');
    check((await t.locator('.cu-file').count()) === 0, 'Folders');
    await click(t, '全部展开');
    await click(t, '上传资料');
    const upload = teacher.getByRole('dialog', { name: '上传资料' });
    const count = () => upload.locator('input:checked').count();
    check((await count()) === 1, 'Class upload default');
    await upload.getByLabel('资料分类').selectOption('私人草稿');
    check((await count()) === 0, 'Private material defaults');
    await click(upload, '取消');
    await click(teacher, '我的资料');
    await click(t, '多选');
    await t.getByLabel('全选本页').check();
    await click(t, '下一页');
    await t.locator('.cu-list .cu-file button').first().click();
    await t.getByText('已选 7 份').waitFor();
    await click(t, '合并出题');
    const setup = teacher.locator('.qa-shell');
    await setup.waitFor();
    check((await setup.locator('button[aria-label^="移除 "]').count()) === 7, 'Sources lost');
    await click(setup, '关闭');
    await t.getByText('已选 7 份').waitFor();
    await click(t, '退出多选');
    await click(t, '上传资料');
    check((await count()) === before.classes.length, 'Personal upload default');
    await upload.locator('input[type=file]').evaluate((el, title) => {
      const data = new DataTransfer();
      data.items.add(new File(['# ' + title], title + '.md', { type: 'text/markdown' }));
      el.files = data.files;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, name);
    await teacher.evaluate(() => {
      window.restoreFileStore = IDBFactory.prototype.open;
      IDBFactory.prototype.open = () => {
        throw Error('Simulated IndexedDB write failure');
      };
    });
    await upload.locator('button[type=submit]').click();
    await upload.getByRole('alert').waitFor();
    check((await upload.getByPlaceholder('填写资料名称').inputValue()) === name, 'File name lost');
    check((await state(teacher)).resources.length === before.resources.length, 'Failed attachment published');
    await teacher.evaluate(() => {
      IDBFactory.prototype.open = window.restoreFileStore;
      delete window.restoreFileStore;
    });
    await click(upload, '重试');
    const match = s.locator('.cu-file').filter({ hasText: name });
    await match.waitFor();
    await match.locator('button').first().click();
    const original = student.waitForEvent('download');
    await click(s, '下载原件');
    check((await original).suggestedFilename() === name + '.md', 'Original file not downloadable');
    const shared = t.locator('.cu-side input[type=checkbox]').first();
    await shared.uncheck();
    await match.waitFor({ state: 'detached' });
    await t.getByRole('switch', { name: '加入小铃知识库' }).click();
    check(!(await state(teacher)).resources[0].mountedToAI, 'AI switch');
    check((await match.count()) === 0, 'AI switch granted class access');
    await shared.check();
    await match.waitFor();
    await click(t, '用这份资料出题');
    await setup.getByText(name, { exact: true }).waitFor();
    check(!(await setup.getByText('电路示例题库').count()), 'Unrelated examples for fluid mechanics');
    await setup.getByLabel('选择题数量').fill('0');
    await setup.getByLabel('填空题数量').fill('0');
    await click(setup, '手动命题');
    await setup.getByLabel('题干', { exact: true }).fill('请概述流体连续性方程的含义。');
    await setup.getByLabel('标准答案', { exact: true }).fill('反映流体运动中的质量守恒。');
    await click(setup, '完成编辑');
    await click(teacher, '选择发放班级');
    await teacher.getByRole('button', { name: /确认发放/ }).click();
    await teacher.locator('.pc-veil').waitFor({ state: 'detached' });
    await teacher.getByRole('status').filter({ hasText: '已向 1 个班发放' }).waitFor();
    await s.getByText('关联练习').waitFor();
    const after = await state(student);
    check(after.taskPackages.length === before.taskPackages.length + 1, 'Duplicate or missing assignment');
    check(after.resources.length === before.resources.length + 1, 'Duplicate or missing resource');
    await click(s, '返回');
    await s.getByText('继续学习').waitFor();
    for (const tab of [student, teacher]) {
      await click(tab, '账户菜单');
      await click(tab, '个人中心');
      const target = tab === teacher ? '我的资料' : '我的课程';
      await tab.locator('.de-shortcuts button').filter({ hasText: target }).click();
      await tab.locator('.de-page').waitFor({ state: 'detached' });
      await current(tab).getByRole('heading', { name: target, exact: true }).waitFor();
    }
    const issued = after.taskPackages.find((pkg) => !before.taskPackages.some((p) => p.id === pkg.id));
    await student.reload({ waitUntil: 'domcontentloaded' });
    await student.locator('.pc-student').waitFor();
    const refreshed = (await state(student)).taskPackages.find((pkg) => pkg.id === issued.id);
    check(refreshed?.classSubmissions?.length === 0, 'Reload generated submissions for a new assignment');
    check(!errors.length, errors.join('\n'));
    return '通过课程与班级切换、成员筛选和导出、跨页多选、附件失败重试、师生授权与下载、知识库开关、出题发放及关联练习';
  } finally {
    await ctx.close();
  }
}
