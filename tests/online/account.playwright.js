async page => {
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const browser = page.context().browser();
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const first = '19900000001', second = '19900000002', replacement = '19900000003';
  const themeKey = 'afterbell.mobile.appearance.v1';
  const school = '联网体验学校';
  const failures = [];
  const confirmations = [];
  let stage = '打开联网版', action = '';
  const check = (condition, reason) => { if (!condition) { action = reason; throw Error(); } };
  const field = (tab, name) => tab.getByLabel(name, { exact: true });
  const button = (tab, name) => tab.getByRole('button', { name, exact: true });
  const press = (tab, name) => {
    action = '点击' + name;
    return button(tab, name).click();
  };
  const profile = async tab => {
    await press(tab, '账户菜单');
    await press(tab, '个人中心');
    await tab.getByRole('heading', {name: '个人中心', exact: true}).waitFor();
  };
  const fill = (tab, name, value) => {
    action = '填写' + name;
    return field(tab, name).fill(value);
  };
  const state = (tab, name) => {
    action = '等待 ' + name;
    return tab.locator('main[data-state="' + name + '"]').waitFor();
  };
  const open = async context => {
    const tab = await context.newPage();
    tab.setDefaultTimeout(6500);
    tab.on('pageerror', () => failures.push('页面异常'));
    tab.on('dialog', dialog => {
      confirmations.push(dialog.message());
      return dialog.accept();
    });
    tab.on('request', request => {
      const endpoint = new URL(request.url());
      if (endpoint.pathname.startsWith('/auth/') && (endpoint.origin !== origin || endpoint.search)) {
        failures.push('身份请求地址含额外信息或来源不匹配');
      }
    });
    await tab.goto(origin + '/#teacher');
    return tab;
  };
  const submit = async (tab, label, route, status = 200) => {
    const [response] = await Promise.all([
      tab.waitForResponse(r => r.url() === origin + '/auth/' + route && r.request().method() === 'POST'),
      press(tab, label),
    ]);
    check(response.status() === status, route + ' 返回 ' + response.status());
    check(response.headers()['cache-control'] === 'no-store', '敏感响应允许缓存');
    return response.json();
  };
  const inbox = async key => {
    const message = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': key } });
    check(message.status() === 200, '未收到模拟消息');
    return message.text();
  };
  const sms = async (tab, number, purpose = 'login', label = '手机号', prefix = '') => {
    await fill(tab, label, number);
    await submit(tab, '获取' + prefix + '验证码', 'sms');
    await fill(tab, prefix + '验证码', await inbox(purpose + ':' + number));
  };
  const register = async (tab, number) => {
    await state(tab, 'signed-out');
    await sms(tab, number);
    await field(tab, '已阅读并同意体验须知').check();
    const { user } = await submit(tab, '登录', 'phone');
    check(user && !user.active && !user.members.length && !user.personal, '首次登录被赋予额外权限');
    check(!user.phone.includes(number), '返回未脱敏号码');
    await state(tab, 'signed-in');
    return user.id;
  };
  const enterPassword = async (tab, number, password) => {
    await state(tab, 'signed-out');
    await press(tab, '密码登录');
    await fill(tab, '账号', number);
    await fill(tab, '密码', password);
    await field(tab, '已阅读并同意体验须知').check();
    const personal = tab.context() === phone;
    await field(tab, '这是我的个人设备').setChecked(personal);
    const { user } = await submit(tab, '登录', 'password');
    check(user.personal === personal && user.hasPassword, '设备模式或密码状态错误');
    await state(tab, 'signed-in');
    if (!user.active) await chooseSchool(tab);
    return user;
  };
  const chooseSchool = async tab => {
    action = '选择校园身份';
    const [response] = await Promise.all([
      tab.waitForResponse(r => r.url() === origin + '/auth/switch'),
      tab.getByRole('button', { name: /联网体验学校/ }).click(),
    ]);
    check(response.ok(), '切换身份失败');
    if (tab.context() === phone) await press(tab, '我的');
    else {
      await tab.getByRole('heading', {name: '学习首页', exact: true}).waitFor();
      await profile(tab);
    }
    await button(tab, '账号与安全').waitFor();
    await press(tab, '首页');
    return (await response.json()).user.active;
  };
  const setPassword = async (tab, password) => {
    await fill(tab, '新密码', password);
    await fill(tab, '确认新密码', password);
  };
  const privacy = async tab => {
    action = '检查存储与旧账号残留';
    const clean = await tab.evaluate(key => !sessionStorage.length && !document.cookie &&
      Object.keys(localStorage).every(k => k === key && ['sunny', 'studio'].includes(localStorage[k])), themeKey);
    check(clean, '会话或个人资料留在可读存储');
    check(await tab.evaluate(async () => !(await indexedDB.databases()).length), '账户页写入了本地数据库');
  };
  const fits = async (tab, width) => {
    const height = { 320: 640, 390: 844, 1024: 768, 1440: 900 }[width];
    await tab.setViewportSize({ width, height });
    const ok = await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('input,button')].filter(el => el.offsetWidth).every(el => {
        const rect = el.getBoundingClientRect();
        return rect.left >= -1 && rect.right <= innerWidth + 1;
      }));
    check(ok, width + ' 像素布局横向溢出');
  };
  const home = async tab => {
    await tab.reload();
    await state(tab, 'signed-in');
  };
  try {
    const pc = await open(desktop);
    const [initial, updated, reset] = await pc.evaluate(() => Array.from({ length: 3 }, () => crypto.randomUUID()));
    stage = '换肤保留输入与设备记忆';
    await state(pc, 'signed-out');
    await fill(pc, '手机号', first);
    await press(pc, '切换外观');
    check(await field(pc, '手机号').inputValue() === first, '切换外观丢失输入');
    await pc.reload();
    await pc.locator('main[data-state="signed-out"][data-theme="studio"]').waitFor();
    check(!await field(pc, '手机号').inputValue(), '手机号在刷新后被持久保存');

    stage = '短信注册、接受学生邀请';
    const account = await register(pc, first);
    await press(pc, '加入学校');
    await fill(pc, '邀请码', await inbox('invite'));
    const { user: student } = await submit(pc, '确认加入', 'join');
    check(student.active?.role === 'student' && student.active.number === 'B0001', '邀请未按授予的身份生效');
    await home(pc);
    await pc.getByRole('heading', {name: '学习首页', exact: true}).waitFor();
    await profile(pc);
    await pc.locator('.pcf-hero').getByText(school, { exact: true }).waitFor();
    await pc.locator('.pcf-hero').getByText('学生', { exact: true }).waitFor();
    // Read the copy command's argument without touching the system clipboard.
    await pc.evaluate(() => {
      navigator.clipboard.writeText = async number => { window.__copiedNumber = number; };
    });
    await press(pc, '复制编号');
    check(await pc.evaluate(() => window.__copiedNumber === 'B0001'), '名片复制了其他身份的编号');
    check(!await pc.getByText('教师', { exact: true }).count(), '更改网址后展示未授权教师身份');
    await privacy(pc);
    await fits(pc, 1440);
    await pc.screenshot({ path: 'output/playwright/account-1440.png', fullPage: true });
    await fits(pc, 1024);
    await fits(pc, 1440);
    await press(pc, '返回');
    stage = '查看课程前重新校验身份';
    const [membership] = await Promise.all([
      pc.waitForResponse(r => r.url() === origin + '/auth/me'),
      press(pc, '查看全部课程'),
    ]);
    check((await membership.json()).user.active.memberId === student.active.memberId, '课程未核对成员身份');
    await pc.getByText('这学期还没有课程', { exact: true }).waitFor();
    await press(pc, '返回');

    stage = '创建个人空间、切回学生身份';
    await profile(pc);
    await press(pc, '切换身份');
    const { user: owner } = await submit(pc, '创建个人空间', 'personal');
    check(owner.active?.role === 'teacher' && owner.members.length === 2 &&
      owner.active.workspaceId !== student.active.workspaceId, '个人空间和学校授权混淆');
    await pc.getByRole('heading', {name: '教学工作台', exact: true}).waitFor();
    await press(pc, '账户菜单');
    await press(pc, '身份管理');
    stage = '切换未送达，保留旧身份并只读核验';
    let switches = 0;
    pc.on('request', r => { if (r.url() === origin + '/auth/switch') switches++; });
    await pc.route('**/auth/switch', r => r.fulfill({status:503, body:'Unavailable'}), {times:1});
    const [current] = await Promise.all([
      pc.waitForResponse(r => r.url() === origin + '/auth/me' && r.ok()),
      pc.getByRole('button', {name:/联网体验学校/}).click(),
    ]);
    await pc.locator('main[data-verifying]').waitFor({state:'hidden'});
    check((await current.json()).user.active.memberId === owner.active.memberId && switches === 1,
      '身份核验错误或自动重发了切换');
    check((await chooseSchool(pc)).memberId === student.active.memberId, '未恢复正确的学校编号');

    stage = '短信确认后首次设置密码';
    await profile(pc);
    await press(pc, '账号与安全');
    await press(pc, '修改登录密码');
    await sms(pc, first, 'login', '当前手机号');
    await setPassword(pc, initial);
    const { user: configured } = await submit(pc, '保存密码', 'change-password');
    check(configured.hasPassword, '密码未保存');

    stage = '独立移动端密码登录与远程退出';
    const mobile = await open(phone);
    check((await enterPassword(mobile, first, initial)).id === account, '登录身份错误');
    await press(mobile, '我的');
    await fits(mobile, 390);
    await mobile.screenshot({ path: 'output/playwright/account-390.png', fullPage: true });
    await press(mobile, '账号与安全');
    await fits(mobile, 320);
    await press(mobile, '登录设备管理');
    await button(mobile, '远程退出').waitFor();
    await fits(mobile, 320);
    await mobile.context().setOffline(true);
    await button(mobile, '重新连接').waitFor();
    await button(mobile, '远程退出').waitFor();
    await fits(mobile, 320);
    const refreshed = mobile.waitForResponse(r => r.url().endsWith('/auth/sessions') && r.ok());
    await mobile.context().setOffline(false);
    await refreshed;
    await button(mobile, '重新连接').waitFor({state:'hidden'});
    await submit(mobile, '远程退出', 'revoke');
    await pc.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await state(pc, 'signed-out');
    await pc.getByRole('alert').filter({hasText:/登录/}).waitFor();
    check(!await pc.locator('.account-layout').count(), '已退出后残留旧身份');
    await pc.reload();
    await state(pc, 'signed-out');
    await privacy(pc);
    await home(mobile);
    await fits(mobile, 390);

    stage = '更改密码、验证原号码和新号码';
    await press(mobile, '我的');
    await press(mobile, '账号与安全');
    await press(mobile, '修改登录密码');
    await fill(mobile, '当前密码', initial);
    await setPassword(mobile, updated);
    await submit(mobile, '保存密码', 'change-password');
    await home(mobile);
    await press(mobile, '我的');
    await press(mobile, '账号与安全');
    await press(mobile, '绑定手机');
    await fits(mobile, 320);
    await sms(mobile, first, 'login', '原手机号', '原手机');
    await sms(mobile, replacement, 'bind', '新手机号', '新手机');
    const { user: rebound } = await submit(mobile, '确认绑定', 'bind');
    check(rebound.phone.endsWith(replacement.slice(-4)), '新绑定号码不匹配');
    await fits(mobile, 390);
    await home(mobile);
    await press(mobile, '我的');
    await submit(mobile, '退出登录', 'logout');
    await state(mobile, 'signed-out');
    await privacy(mobile);

    stage = '找回密码后在另一设备登录';
    await press(pc, '忘记密码');
    await sms(pc, replacement, 'reset');
    await setPassword(pc, reset);
    await submit(pc, '重置密码', 'reset');
    check((await enterPassword(pc, replacement, reset)).id === account, '找回密码后身份错误');

    stage = '多标签页退出、旧响应到达与公共设备换人';
    const other = await open(desktop);
    await state(other, 'signed-in');
    await profile(other);
    await press(other, '账号与安全');
    await profile(pc);
    await press(pc, '账号与安全');
    await press(pc, '修改登录密码');
    await fill(pc, '当前密码', reset);
    let resume, held;
    const waiting = new Promise(resolve => { held = resolve; });
    const paused = new Promise(resolve => { resume = resolve; });
    await other.route('**/auth/sessions', async route => {
      const response = await route.fetch();
      held(response.status());
      await paused;
      await route.fulfill({ response });
    }, { times: 1 });
    try {
      await press(other, '登录设备管理');
      check(await Promise.race([waiting, other.waitForTimeout(6500)]) === 200,
        '未暂留前一账号设备列表');
      await press(pc, '账户菜单');
      await submit(pc, '退出登录', 'logout');
      check(confirmations.at(-1)?.includes('输入尚未提交'), '退出未提示清除草稿');
      await state(other, 'signed-out');
      check(await register(pc, second) !== account, '新用户沿用了前任身份');
      await state(other, 'signed-in');
    } finally {
      resume();
    }
    await button(other, '加入学校').waitFor();
    for (const tab of [pc, other]) {
      check(!await tab.getByText(school).count() && !await button(tab, '远程退出').count(),
        '新用户看到了前一账号的空间或设备');
      await privacy(tab);
    }
    await other.close();

    stage = '注销申请';
    check((await enterPassword(mobile, replacement, reset)).id === account, '登录身份不匹配');
    await press(mobile, '我的');
    await press(mobile, '账号与安全');
    await press(mobile, '申请注销');
    await fill(mobile, '当前密码', reset);
    const { user } = await submit(mobile, '提交注销申请', 'delete-request');
    check(user.deletionRequested, '注销申请未记录');
    check(!failures.length, failures[0]);
    return '联网账号通过短信注册、学校邀请、个人空间、身份切换、换肤、设置密码、双设备登录、远程退出、改密、换绑、找回、多标签页换人及注销申请';
  } catch {
    // Do not forward Playwright call logs: a failed fill can contain a secret.
    throw Error('联网账号检查失败，' + stage + '，' + action);
  } finally {
    await Promise.all([desktop.close(), phone.close()]);
  }
}
