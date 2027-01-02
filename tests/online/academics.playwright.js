async page => {
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const contexts = [];
  const errors = [];
  let stage = '开始教务联调';
  let step = '';
  const check = (ok, message) => { if (!ok) { stage += ' · ' + message; throw Error(); } };
  // A semester may begin halfway through a week, before the first scheduled Monday.
  const fullWeek=async tab=>{
    const week=tab.getByLabel('选择周次',{exact:true});
    await week.waitFor();
    await week.selectOption('2');
    await tab.locator('.tt-course').first().waitFor();
  };
  const button = (tab, name) => tab.getByRole('button', { name, exact: typeof name === 'string' });
  const field = (tab, name) => tab.getByLabel(name, { exact: true });
  const click = (tab, name) => {
    step = '点击' + name;
    return button(tab, name).click();
  };
  const see = (tab, name) => {
    step = '等待' + name;
    return tab.getByText(name, { exact: true }).waitFor();
  };
  const size = width => ({ width, height: ({ 320: 660, 390: 844, 1024: 768, 1440: 960 })[width] });
  const response = async (tab, action, trigger) => {
    const [reply] = await Promise.all([
      tab.waitForResponse(r => r.url() === origin + '/academic/' + action && r.request().method() === 'POST'),
      trigger(),
    ]);
    check(reply.ok(), action + ' 返回 ' + reply.status());
    check(reply.headers()['cache-control'] === 'no-store', '响应允许共享缓存');
    return reply.json();
  };
  const perform = (tab, label, action) => response(tab, action, () => click(tab, label));
  const shot = async (tab, width, name) => {
    step = '截图 ' + name;
    await tab.setViewportSize(size(width));
    await tab.mouse.move(1, 1);
    await tab.locator('main[data-state="signed-in"]').waitFor();
    await tab.locator('main > .message').waitFor({ state: 'hidden' });
    await tab.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
    const fits = await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('select,textarea,button,input')].filter(n => n.offsetWidth).every(n => {
        const box = n.getBoundingClientRect();
        return box.left >= -1 && box.right <= innerWidth + 1;
      }));
    check(fits, name + ' 在 ' + width + 'px 横向溢出');
    check(!await tab.locator('input[type=password], .edu-code, code').count(), '截图中有敏感字段');
    await tab.screenshot({ path: 'output/playwright/p03-' + name + '-' + width + '.png', fullPage: true });
  };
  const login = async (account, width, studio = false) => {
    stage = '登录 ' + account;
    const context = await page.context().browser().newContext({ viewport: size(width), reducedMotion: 'reduce' });
    contexts.push(context);
    const tab = await context.newPage();
    tab.setDefaultTimeout(9000);
    tab.on('dialog', dialog => dialog.accept());
    tab.on('pageerror', () => errors.push('页面异常'));
    tab.on('request', request => {
      const target = new URL(request.url());
      if (/^\/(auth|academic)\//.test(target.pathname) && (target.origin !== origin || target.search))
        errors.push('敏感请求带查询参数或跨来源');
    });
    await tab.goto(origin + '/#teacher');
    await click(tab, '密码登录');
    if (studio) await tab.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
    const message = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': account } });
    check(message.status() === 200, '未收到测试身份');
    await field(tab, '账号').fill(account);
    await field(tab, '密码').fill(await message.text());
    await field(tab, '已阅读并同意体验须知').check();
    await click(tab, '登录');
    await tab.locator('main[data-state="signed-in"][data-theme="' + (studio ? 'studio' : 'sunny') + '"]').waitFor();
    const desktop = width >= 1024 && account !== 'schooladmin01';
    if (width < 1024) await click(tab, '我的');
    if (desktop) {
      await click(tab, '账户菜单');
      await click(tab, '个人中心');
    }
    await button(tab, '账号与安全').waitFor();
    if (width < 1024) await click(tab, '首页');
    if (desktop) await click(tab, '返回');
    return tab;
  };
  const circuit = '电路原理 · 电气 2401';
  const course = '中国古代文学 · 阅读研习班';
  try {
    const student = await login('student01', 390);
    stage = '学生首页和本学期课程';
    await see(student, '学习首页');
    await student.locator('.fs-cover .fs-title').waitFor();
    await shot(student, 390, 'home');
    const list = await perform(student, '查看全部课程', 'catalog');
    const original = list.items.find(g => g.code === 'CIR101');
    check(original && list.total === 2 && list.items.some(g => g.code === 'CHN101'), '跨课选课不符');
    await button(student, circuit).waitFor();
    await shot(student, 320, 'catalog');
    const current = await perform(student, circuit, 'detail');
    check(current.id === original.id && !current.canPublish, '课程授权不符');
    await see(student, '明理楼 301');
    check(!await button(student, '班级成员').count(), '学生出现成员管理入口');
    await click(student, '返回');
    stage = '下学期重修实例';
    step = '切换学期';
    // Let the catalog reload after Back before observing the term-specific request.
    await button(student, circuit).waitFor();
    const nextTerm = list.terms.find(t => t.id !== list.termId);
    check(nextTerm, '缺少下一学期');
    const next = await response(student, 'catalog', () => field(student, '选择学期').selectOption(nextTerm.id));
    check(next.total === 1 && next.items[0].courseId === original.courseId &&
      next.items[0].offeringId !== original.offeringId, '重修覆盖了本学期');
    await button(student, /重修班/).waitFor();
    await click(student, '返回');

    stage = '学生课表与书架定位';
    const schedule = await perform(student, '查看课表', 'schedule');
    check(schedule.items.some(g => g.id === original.id), '缺少上课安排');
    await fullWeek(student);
    await button(student, circuit).waitFor();
    await shot(student, 390, 'schedule');
    const selected = await perform(student, circuit, 'detail');
    check(selected.offeringId === original.offeringId, '课表定位错误');
    await see(student, '明理楼 301');
    await click(student, '返回');
    await button(student, circuit).waitFor();
    await click(student, '返回');

    stage = '小铃查课与打开';
    const tools = await perform(student, '小铃', 'tool');
    check(tools.total === list.total && tools.items.every(g => list.items.some(x => x.id === g.id)), '工具返回越界');
    await field(student,'给小铃发消息').waitFor();
    await click(student,'小铃菜单');
    await click(student,'小铃工作台');
    await student.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
    await click(student, '查询我的课程');
    await button(student, '打开指定课程 ' + circuit).waitFor();
    await shot(student, 390, 'assistant');
    const opened = await perform(student, '打开指定课程 ' + circuit, 'tool');
    check(opened.id === original.id, '工具定位错误');
    await see(student, '明理楼 301');

    const other = await login('student05', 320);
    stage = '另一学校同学号同课同班';
    await click(other, '我的');
    await other.getByRole('heading',{name:'晴川理工学院',exact:true}).waitFor();
    await see(other.locator('.campus-id'), '学生');
    await see(other, '学号 20240103');
    await click(other, '首页');
    const foreign = await perform(other, '查看全部课程', 'catalog');
    check(foreign.total === 1 && foreign.items[0].id !== original.id, '两校课程混淆');
    await perform(other, circuit, 'detail');
    await see(other, '致远楼 101');
    check(!await other.getByText('明理楼 301').count(), '显示其他学校地点');
    await shot(other, 320, 'other-school');

    const lead = await login('teacher01', 1440, true);
    stage = '教师双班与合班';
    const assigned = await perform(lead, '查看全部课程', 'catalog');
    check(assigned.total === 3 && assigned.items.filter(g => g.canPublish && g.code === 'CIR101').length === 2,
      '负责人班级权限错误');
    await button(lead, circuit).waitFor();
    await shot(lead, 1440, 'teacher');
    await perform(lead, /大学语文合班/, 'detail');
    const combined = await perform(lead, '班级成员', 'members');
    check(combined.total === 4 && combined.classes.length === 2, '合班名单错误');
    await see(lead, '共 4 人');
    await shot(lead, 1024, 'roster');
    stage = '名单分页、排序与行政班筛选';
    const first = await response(lead, 'members', () => field(lead, '每页人数').selectOption('3'));
    const second = await perform(lead, '下一页', 'members');
    check(first.items.length === 3 && second.items.length === 1 &&
      !first.items.some(s => s.memberId === second.items[0].memberId), '分页重复');
    const division = combined.classes.find(c => c.name === '自动化 2402');
    const filtered = await response(lead, 'members', () => field(lead, '筛选行政班').selectOption(division.id));
    check(filtered.total === 1 && filtered.items[0].number === '20240122', '跨班筛选错误');
    await response(lead, 'members', () => field(lead, '成员排序').selectOption('name'));
    await field(lead, '搜索姓名或学号').fill('20240122');
    await perform(lead, '搜索', 'members');
    await shot(lead, 320, 'roster');
    const member = await perform(lead, /陆星辞/, 'member');
    check(member.name === '陆星辞' && member.className === division.name, '成员详情错误');
    await see(lead, '成员详情');
    await see(lead, '陆星辞');
    await shot(lead, 390, 'member');

    const teacher = await login('teacher02', 1024);
    stage = '授课教师的课程范围与开课申请';
    const restricted = await perform(teacher, '查看全部课程', 'catalog');
    check(restricted.total === 1 && restricted.items[0].id === original.id &&
      !restricted.items[0].canPublish, '普通教师看到了未授课的班级');
    await click(teacher.locator('.pc-catalog'), '创建课程');
    step = '填写开课申请';
    await field(teacher, '课程名称').fill('中国古代文学');
    await field(teacher, '课程编号').fill('WEB301');
    await field(teacher, '教学班名称').fill('阅读研习班');
    await field(teacher, '上课地点').fill('知行楼 209');
    await shot(teacher, 1024, 'create');
    const pending = await perform(teacher, '提交审核', 'create');
    check(pending.status === 'pending', '学校课程未等待审核');
    await see(teacher, '等待学校审核');
    check(!await button(teacher, '邀请学生').count(), '待审核时可以邀请学生');

    const admin = await login('schooladmin01', 1440, true);
    stage = '学校管理与批准任教';
    check(!await button(admin, '查看全部课程').count(), '管理员获得教学权限');
    await perform(admin, '学校管理', 'admin-overview');
    await button(admin, '批准任教').waitFor();
    await shot(admin, 1440, 'admin');
    await perform(admin, '批准任教', 'admin-review');
    await see(admin, '暂无任教申请');
    stage = '名单冲突预览与有效名单确认';
    await click(admin, '名单导入');
    await admin.locator('select').selectOption(pending.groupId);
    const textarea = admin.locator('textarea');
    const file = admin.locator('input[type=file]');
    step = '选择冲突示例';
    await file.setInputFiles('docs/backend/examples/roster-conflicts.csv');
    await admin.waitForFunction(() => document.querySelector('textarea')?.value.includes('宋砚白'));
    const conflict = await perform(admin, '预览名单', 'admin-preview');
    check(!conflict.valid && conflict.rows.map(r => r.reason).join('|') ===
      '学号与校内姓名不符|名单内学号重复|名单内学号重复|学号与校内姓名不符', '冲突原因未准确定位');
    await see(admin, '4 行需要处理');
    check(await button(admin, '确认导入').isDisabled(), '冲突仍允许确认');
    await shot(admin, 1024, 'preview');
    step = '换成可导入示例';
    await file.setInputFiles('docs/backend/examples/roster-ready.csv');
    await admin.waitForFunction(() => document.querySelector('textarea')?.value.includes('谢明川'));
    check(!await button(admin, '确认导入').count(), '换文件后保留了旧预览');
    await perform(admin, '预览名单', 'admin-preview');
    await see(admin, '可导入 3 人');
    await click(admin, '取消导入');
    check(!await textarea.inputValue() && !await button(admin, '确认导入').count(), '取消后仍有预览或数据');
    await textarea.fill('20240108,沈知行');
    await perform(admin, '预览名单', 'admin-preview');
    await see(admin, '可导入 1 人');
    const imported = await perform(admin, '确认导入', 'admin-import');
    check(imported.imported === 1, '未导入有效学生');

    stage = '重新读取审核、名单与邀请码';
    await teacher.reload();
    await perform(teacher, '查看全部课程', 'catalog');
    const approved = await perform(teacher, course, 'detail');
    check(approved.status === 'approved' && approved.memberCount === 1 && !approved.canPublish,
      '批准后的授权与名单不符');
    const { invite } = await perform(teacher, '邀请学生', 'invite');
    stage = '学生接受邀请后退课';
    await student.reload();
    await perform(student, '查看全部课程', 'catalog');
    await click(student, '加入课程');
    await field(student, '选课邀请码').fill(invite);
    const joined = await perform(student, '确认选课', 'enroll');
    check(joined.groupId === approved.id, '选课定位错误');
    await see(student, '知行楼 209');
    await perform(student, '退课', 'drop');
    await button(student, circuit).waitFor();
    check(!await button(student, course).count(), '退课后仍有原入口');
    stage = '退出空间与退出账号';
    await student.reload();
    await click(student, '我的');
    await click(student, '切换身份');
    await click(student, '退出当前空间');
    await button(student, '退出当前空间').waitFor({ state: 'hidden' });
    await student.reload();
    await button(student, /铃后示范大学/).waitFor();
    check(!await button(student, '查看全部课程').count(), '退出空间后仍显示课程');
    await click(student, /铃后示范大学/);
    await click(student, '我的');
    await click(student, '退出登录');
    await student.locator('main[data-state="signed-out"]').waitFor();
    check(!await student.getByText('明理楼 301').count(), '退出后残留课程');
    check(!errors.length, errors[0]);
    return 'P03 通过四尺寸双主题、两校同号、重修、课表、小铃两工具、合班分页与详情、学校审核、名单预检与导入、邀请选退课和退出空间';
  } catch {
    // Omit Playwright's default call log: failed fills may include credentials.
    throw Error('P03 浏览器验收失败 · ' + stage + ' · ' + step);
  } finally {
    await Promise.all(contexts.map(c => c.close()));
  }
}
