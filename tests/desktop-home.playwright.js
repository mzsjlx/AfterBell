// playwright-cli run-code --filename=tests/desktop-home.playwright.js
// Use an isolated browser context for demo attendance and all changes to local storage.
async (page) => {
  const base = page.url().split('#')[0];
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(base)) throw Error('Local builds only');
  const context = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  context.setDefaultTimeout(6500);
  await context.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort()
  );
  const errors = [];
  context.on('page', (tab) => tab.on('pageerror', (e) => errors.push(e.message)));
  const open = async (path) => {
    const tab = await context.newPage();
    await tab.goto(base + path, { waitUntil: 'domcontentloaded' });
    await tab.locator('.pc-shell').waitFor();
    return tab;
  };
  const button = (tab, name) => tab.getByRole('button', { name, exact: true }).first().click();
  const pane = (tab) => tab.locator('.pc-veil + .h-dvh');
  const tap = (tab, name) => pane(tab).getByText(name, { exact: true }).first().click();
  const check = (ok, description) => {
    if (!ok) throw Error(description);
  };
  const close = async (tab) => {
    if ((await tab.locator('.lc-room:visible').count()) && !(await tab.locator('.pc-veil').count())) {
      await button(tab, '返回');
      return;
    }
    if (!(await tab.locator('.pc-veil').count())) {
      await button(tab, '首页');
      await tab.locator('.pc-page').waitFor();
      return;
    }
    await tab.locator('.pc-veil button').click();
    await tab.locator('.pc-veil').waitFor({ state: 'detached' });
  };
  try {
    const student = await open('');
    const teacher = await open('#teacher');
    const state = () => student.evaluate(() => localStorage.getItem('afterbell_v4_app_state'));
    const before = await state();
    const sizes = [
      [1024, 768],
      [1280, 720],
      [1366, 768],
      [1440, 900],
      [1920, 1080],
      [2560, 1440],
    ];
    for (const [theme, label] of [
      ['studio', '光序'],
      ['sunny', '晴日'],
    ]) {
      await button(student, '个性化');
      await button(student, label);
      await button(student, '完成');
      for (const tab of [teacher, student]) {
        await tab.locator('.pc-' + theme).waitFor();
        for (const [width, height] of sizes) {
          await tab.setViewportSize({ width, height });
          const problems = await tab.locator('.pc-shell').evaluate((el) => {
            const bad = [];
            for (const node of el.querySelectorAll(
              '.pc-main, .pc-sidebar, .pc-card, .pc-hero, .pc-head, button'
            )) {
              const box = node.getBoundingClientRect();
              if (
                box.width &&
                (node.scrollWidth > node.clientWidth + 2 || box.left < -1 || box.right > innerWidth + 1)
              )
                bad.push(node.className + ' ' + node.textContent.slice(0, 12));
            }
            return bad;
          });
          check(!problems.length, theme + ' ' + width + ' ' + problems.join(' / '));
        }
        await tab.setViewportSize({ width: 1440, height: 900 });
      }
    }
    check(before && before === (await state()), 'Theme modified app data');
    for (const tab of [student, teacher]) {
      await button(tab, '折叠导航');
      await button(tab, '展开导航');
      for (const label of await tab
        .locator('.pc-sidebar nav button')
        .evaluateAll((buttons) => buttons.slice(1).map((b) => b.ariaLabel))) {
        await button(tab, label);
        const surface = [
          '我的课程',
          '我的资料',
          '作业批阅',
          '我的作业',
          '课堂复盘',
          '平时分台账',
          '往期小结',
          '我的学情',
          '研学实践',
          '同问答疑',
          '小铃',
          '消息',
        ].includes(label)
          ? tab.locator('.cu-page:visible')
          : pane(tab);
        await surface.waitFor();
        await surface.locator('.page-loading').waitFor({state:'detached'});
        check((await surface.innerText()).trim().length > 2, 'Empty ' + label);
        await close(tab);
      }
      await button(tab, '设置');
      await tab.locator('.de-page h1').filter({ hasText: '设置' }).waitFor();
      await close(tab);
      const find = tab.getByRole('searchbox');
      await find.fill('一阶暂态');
      await tab.locator('.pc-results button').first().click();
      await tab
        .locator('.cu-page:visible')
        .getByText(/一阶暂态/)
        .first()
        .waitFor();
      await close(tab);
      const searchMaterial = async () => {
        await find.fill('一阶阻容与阻感');
        await tab.locator('.pc-results button').first().click();
        await tab
          .locator('.cu-side')
          .getByText(/一阶阻容与阻感/)
          .first()
          .waitFor();
      };
      await searchMaterial();
      if (tab === student) {
        const bookmark = tab.getByRole('button', { name: '收藏当前资料' });
        const original = await bookmark.getAttribute('aria-pressed');
        await bookmark.click();
        await close(tab);
        await searchMaterial();
        check(
          (await bookmark.getAttribute('aria-pressed')) !== original,
          'Bookmark lost across panel navigation'
        );
      }
      await close(tab);
    }
    await button(student, '课表');
    await student.locator('.pc-course-list button').first().click();
    await student.locator('.cu-study').waitFor();
    await button(student, '返回');
    await student.locator('.pc-veil').waitFor({ state: 'detached' });
    await button(student, '书架');
    await student.locator('.pc-books button').first().click();
    await close(student);
    await button(teacher, '切换班级');
    await button(teacher, '自动化 2402 班');
    check((await teacher.locator('.pc-picker').innerText()).includes('自动化'), 'Class not selected');
    await button(teacher, '切换班级');
    await button(teacher, '电气 2401 班');
    await button(teacher, '开始上课');
    const code = (await teacher.locator('.lc-pass b').getAttribute('aria-label')).slice(-4);
    await close(teacher);
    await button(teacher, '回到课堂');
    check(
      (await teacher.locator('.lc-pass b').getAttribute('aria-label')).endsWith(code),
      'Session replaced'
    );
    await student.locator('.pc-hero').getByText('正在上课', { exact: true }).waitFor();
    await button(student, '进入课堂');
    await student.getByLabel('四位签到口令').fill(code);
    await button(student, '确认签到');
    await teacher
      .locator('.lc-room')
      .getByText(/已到\s*32\s*\/\s*35/)
      .first()
      .waitFor();
    await button(teacher, '快问');
    await button(teacher, '发给全班');
    await button(student, '快答');
    const box = student.locator('.lc-room').locator('textarea:visible').first();
    const draft = '先画出等效电路，再计算电流。';
    await box.fill(draft);
    await student.setViewportSize({ width: 390, height: 844 });
    await student.locator('.mobile-dock').waitFor();
    await student.setViewportSize({ width: 1366, height: 768 });
    check((await box.inputValue()) === draft, 'Resize lost classroom draft');
    await button(student, '提交快答');
    await teacher.locator('.lc-room').getByText(draft, { exact: true }).first().waitFor();
    await button(teacher, '收卷');
    await button(teacher, '下课');
    await button(teacher, '下课并布置课后巩固');
    await teacher.getByRole('dialog', { name: '出题工作台' }).getByLabel('出题进度').waitFor();
    await student
      .locator('.lc-room')
      .getByText(/已下课/)
      .first()
      .waitFor();
    await close(student);
    await button(student, '账户菜单');
    await button(student, '切换至教师端');
    await student.locator('.pc-teacher').waitFor();
    await student.reload({ waitUntil: 'domcontentloaded' });
    await student.locator('.pc-teacher').waitFor();
    check(!errors.length, errors.join('\n'));
    return '通过 24 组尺寸与外观、双端菜单、搜索、课程、切班、开课与返回、签到、跨尺寸保留草稿、快答、收卷、下课、切换身份和刷新';
  } finally {
    await context.close();
  }
}
