async page => {
  const url = new URL(page.url());
  if (url.hostname !== '127.0.0.1') throw Error('Local preview only');
  const context = await page.context().browser().newContext({ reducedMotion: 'reduce' });
  const check = (ok, label) => { if (!ok) throw Error(label); };
  const errors = [];
  await context.addInitScript(() => {
    // Only the device's two appearance choices may be shared. Even a read of
    // demo data or a write of a login-related value should fail the check.
    const reject = () => {
      window.__demoAccess = true;
      throw Error('Unexpected storage access');
    };
    for (const name of ['sessionStorage', 'indexedDB']) {
      Object.defineProperty(window, name, { get: reject });
    }
    const storage = window.localStorage;
    const key = 'afterbell.mobile.appearance.v1';
    Object.defineProperty(window, 'localStorage', { value: new Proxy({
      getItem: k => k === key ? storage.getItem(k) : reject(),
      setItem: (k, value) => k === key && ['sunny', 'studio'].includes(value) ? storage.setItem(k, value) : reject(),
    }, {
      get: (target, field) => Object.hasOwn(target, field) ? target[field] : reject(),
      set: reject,
    }) });
  });
  try {
    const windowTab = await context.newPage();
    windowTab.on('pageerror', e => errors.push(e.message));
    windowTab.setDefaultTimeout(8000);
    const state = name => windowTab.locator('main[data-state="' + name + '"]').waitFor();
    let mode = 'first';
    let release;
    const paused = new Promise(resolve => { release = resolve; });
    await windowTab.route('**/health/ready', async route => {
      if (mode === 'first') {
        await paused;
        return route.abort();
      }
      if (mode === 'malformed') return route.fulfill({ json: { status: 'ok' } });
      if (mode === 'unavailable') return route.fulfill({ status: 503, json: {} });
      return route.continue();
    });
    await windowTab.goto(url.origin + '/#teacher');
    await state('loading');
    release();
    await state('error');
    const retry = () => windowTab.getByRole('button', { name: '重试' }).click();
    for (mode of ['unavailable', 'malformed']) {
      await retry();
      await state('error');
    }
    mode = 'real';
    const response = windowTab.waitForResponse(r => r.url().endsWith('/health/ready'));
    await retry();
    await state('signed-out');
    const result = await response;
    check(result.status() === 200 && result.headers()['x-request-id'], 'Expected live API');
    await windowTab.getByText('未登录', { exact: true }).waitFor();
    await windowTab.getByRole('button', { name: '登录', exact: true }).waitFor();
    for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [320, 640]]) {
      await windowTab.setViewportSize({ width, height });
      await windowTab.waitForFunction(() => Array.from(document.images).every(img => img.complete));
      const layout = await windowTab.evaluate(() => ({
        fits: document.documentElement.scrollWidth <= innerWidth,
        separated: innerWidth > 720 ||
          document.querySelector('.sky').getBoundingClientRect().bottom <=
          document.querySelector('.connection').getBoundingClientRect().top,
        loaded: Array.from(document.images).every(img => img.naturalWidth > 0),
        storageRead: window.__demoAccess,
      }));
      check(layout.fits && layout.separated && layout.loaded && !layout.storageRead, JSON.stringify(layout));
      await windowTab.screenshot({ path: 'output/playwright/online-' + width + '.png', fullPage: true });
    }
    check(!errors.length, errors.join(' / '));
    return '联网构建通过加载、断线、503、异常响应、重试、真实数据库就绪及四种宽度检查，未访问演示存储';
  } finally {
    await context.close();
  }
}
