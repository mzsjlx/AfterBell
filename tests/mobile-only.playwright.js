// playwright-cli run-code --filename=tests/mobile-only.playwright.js
async page => {
  const base = page.url().split('#')[0];
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(base)) throw Error('Local builds only');
  const context = await page.context().browser().newContext({reducedMotion: 'reduce'});
  // Keep these local layout checks independent of remote font availability.
  await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => route.abort());
  context.setDefaultTimeout(7000);
  const results = [];
  const errors = [];
  const open = async (path, width, role) => {
    const tab = await context.newPage();
    tab.on('pageerror', e => errors.push(e.message));
    tab.on('response', response => {
      if (response.url().startsWith(base) && response.status() >= 400) errors.push(response.url());
    });
    await tab.setViewportSize({width, height: width >= 768 ? 850 : 740});
    await tab.goto(base + path, {waitUntil: 'domcontentloaded'});
    await tab.locator('.mobile-appearance .sun-' + role).waitFor();
    const frame = await tab.locator('.mobile-appearance').boundingBox();
    if (!frame || frame.width > Math.min(width, 480) || frame.x < 0 || frame.y < 0) throw Error('Invalid viewport ' + path);
    if (await tab.locator('.mobile-dock').count() !== 1) throw Error('Missing mobile navigation');
    if (/网页端|产品官网|运营配置|切换至电脑|访问铃后官网/.test(await tab.locator('body').innerText())) throw Error('Retired entry ' + path);
    results.push((path || '/') + ' ' + width + 'px ' + role);
    return tab;
  };
  const tap = (tab, name) => tab.getByRole('button', { name, exact: true }).first().click();
  try {
    const desktop = await open('#student/mobile', 1440, 'student');
    await tap(desktop, '我的');
    await tap(desktop, '设置');
    if ((await desktop.locator('body').innerText()).includes('官网')) throw Error('Link to old landing page');
    await desktop.getByText('切换至教师端', { exact: true }).click();
    await desktop.locator('.sun-teacher').waitFor();
    await desktop.reload({ waitUntil: 'domcontentloaded' });
    await desktop.locator('.sun-teacher').waitFor();
    await desktop.setViewportSize({width: 375, height: 780});
    await desktop.locator('.mobile-appearance:not(.is-framed) .sun-teacher').waitFor();
    await tap(desktop, '我的');
    await tap(desktop, '设置');
    await desktop.getByText('切换至学生端', { exact: true }).click();
    await desktop.locator('.sun-student').waitFor();
    results.push('双向切换、刷新和缩放');
    await desktop.close();
    for (const [path, width, role] of [
      ['', 320, 'student'], ['#student', 1023, 'student'], ['#teacher', 1023, 'teacher'],
      ['#teacher/classes', 768, 'teacher'], ['#ops', 768, 'student'],
      ['#student/mobile', 390, 'student'], ['#teacher/mobile', 390, 'teacher'],
    ]) {
      const tab = await open(path, width, role);
      await tab.close();
    }
    if (errors.length) throw Error(errors.join('\n'));
    return results;
  } finally {
    await context.close();
  }
}
