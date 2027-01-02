async page => {
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const contexts = [];
  const issues = [];
  const events = [];
  let stage = '登录', step = '';
  const check = (ok, reason) => {
    if (!ok) { step = reason; throw Error(); }
  };
  const button = (tab, name) => tab.getByRole('button', { name, exact: true });
  const field = (tab, name) => tab.getByLabel(name, { exact: true });
  const click = (tab, name) => {
    step = '点击 ' + name;
    return button(tab, name).click();
  };
  const fill = (tab, name, value) => {
    step = '填写 ' + name;
    return field(tab, name).fill(value);
  };
  const size = width => ({ width, height: ({ 320: 660, 390: 844, 1024: 768, 1440: 960 })[width] });
  const open = async context => {
    const tab = await context.newPage();
    tab.setDefaultTimeout(15000);
    tab.on('dialog', dialog => dialog.accept());
    tab.on('pageerror', () => issues.push('页面脚本异常'));
    tab.on('request', request => {
      const url = new URL(request.url());
      if (/^\/(auth|academic|materials)\//.test(url.pathname) && (url.origin !== origin || url.search))
        issues.push('业务请求跨来源或带查询参数');
    });
    tab.on('response', reply => {
      const path = new URL(reply.url()).pathname;
      if (!/^\/(academic|materials)\//.test(path)) return;
      events.push(path.split('/').at(-1) + ' ' + reply.status());
      if (events.length > 6) events.shift();
      if (reply.headers()['cache-control'] !== 'no-store') issues.push('资料响应缺少禁止缓存标记');
    });
    await tab.goto(origin);
    return tab;
  };
  const login = async (account, width, studio = false) => {
    stage = '登录 ' + account;
    const context = await page.context().browser().newContext({
      viewport: size(width), reducedMotion: 'reduce', acceptDownloads: true,
    });
    contexts.push(context);
    const tab = await open(context);
    await click(tab, '密码登录');
    if (studio) await tab.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
    const inbox = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': account } });
    check(inbox.ok(), '未收到临时测试身份');
    await fill(tab, '账号', account);
    await fill(tab, '密码', await inbox.text());
    await field(tab, '已阅读并同意体验须知').check();
    await click(tab, '登录');
    await tab.locator('main[data-state="signed-in"][data-theme="' + (studio ? 'studio' : 'sunny') + '"]').waitFor();
    return tab;
  };
  const shot = async (tab, name, width) => {
    step = '截图 ' + name;
    await tab.setViewportSize(size(width));
    await tab.mouse.move(0, 0);
    await tab.locator('main > .message').waitFor({ state: 'hidden' });
    const fits = await tab.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
      return document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('button,select,textarea,input')].filter(el => el.offsetWidth).every(el => {
          const box = el.getBoundingClientRect();
          return box.left >= -1 && box.right <= innerWidth + 1;
        });
    });
    check(fits, name + ' 在 ' + width + 'px 横向溢出');
    check(!await tab.locator('[data-lesson-code],.edu-code,code,input[type=password]').count(), '拒绝拍摄敏感字段');
    await tab.screenshot({ path: 'output/playwright/p06-' + name + '-' + width + '.png', fullPage: true, animations: 'disabled' });
  };
  const expectReply = (tab, action) => tab.waitForResponse(reply =>
    reply.url() === origin + '/materials/' + action && reply.request().method() === 'POST' &&
    // The mobile course overview fetches a count in parallel. Only the library
    // response contains the page of items exercised here.
    (action !== 'list' || reply.request().postDataJSON().limit !== 1));
  const perform = async (tab, action, trigger, status) => {
    const [reply] = await Promise.all([
      expectReply(tab, action), typeof trigger === 'string' ? click(tab, trigger) : trigger(),
    ]);
    check(status ? reply.status() === status : reply.ok(), action + ' 返回 ' + reply.status());
    return reply;
  };
  const toEnd = tab => () => tab.locator('.account-body').evaluate(view=>{
    document.activeElement?.blur();
    const scroller=view.closest('[data-dock=true]')?view:document.scrollingElement;
    scroller.scrollTop=scroller.scrollHeight;
    view.dispatchEvent(new WheelEvent('wheel',{deltaY:80,bubbles:true}));
  });
  const read = async (tab, action, trigger) => (await perform(tab, action, trigger)).json();
  const reader = tab => tab.getByRole('dialog', { name: '资料详情', exact: true });
  const leaveReader = (tab, action = 'list') => read(tab, action, () => click(reader(tab), '返回'));
  const options = async (tab, inspect) => {
    await click(tab, '筛选资料');
    const sheet = tab.getByRole('dialog', { name: '资料选项', exact: true });
    await sheet.waitFor();
    const value = await inspect(sheet);
    await click(sheet, '完成');
    await sheet.waitFor({ state: 'hidden' });
    return value;
  };
  const course = async (tab, groupName = '电气 2401') => {
    await click(tab, '查看全部课程');
    // The home page may already show the same course while auth refreshes.
    await tab.getByRole('heading', { name: tab.viewportSize().width>=1024?'我的课程':'全部课程', exact: true }).waitFor();
    const [group] = await Promise.all([
      tab.waitForResponse(origin + '/academic/detail'), click(tab, '电路原理 · ' + groupName),
    ]);
    const { id } = await group.json();
    const list = await read(tab, 'list', '课程资料');
    step = '核对当前教学班';
    const verifyGroup = async root => {
      const group = field(root, '选择教学班');
      await group.waitFor();
      check(id && await group.inputValue() === id, '课程详情未定位到指定教学班');
    };
    if (tab.viewportSize().width < 1024) await options(tab, verifyGroup);
    else await verifyGroup(tab);
    return { id, list };
  };
  const verifyDownload = async (tab, filename, original) => {
    const [download, binary] = await Promise.all([
      tab.waitForEvent('download'), perform(tab, 'download', '下载原件'),
    ]);
    check(download.suggestedFilename() === filename && (await binary.body()).equals(original), '原件名或下载响应有误');
    const chunks = [];
    for await (const part of await download.createReadStream()) chunks.push(part);
    check(Buffer.concat(chunks).equals(original), '保存的附件与上传字节不同');
  };
  const title = '并联电路的电流测量';
  const filename = '并联测量.txt';
  const summary = '用两组读数核对节点电流关系。';
  const content = '实验记录\r\n干路电流为 0.45 A，两条支路的电流分别为 0.20 A 和 0.25 A。\r\n';
  const original = Buffer.from(content);
  const folder = '第二章';
  const category = '课堂讲义';
  const openTitle = '打开资料 ' + title;
  try {
    const pc = await login('teacher01', 1440, true);
    stage = '教师从课程进入班级资料库';
    const { id: groupId, list } = await course(pc);
    check(list.canUpload && !list.total, '空库或教师上传权限异常');
    const upload = async (name, file, text, retry = false) => {
      await click(pc, '上传资料');
      step = '选择本机文件';
      await field(pc, '选择本机文件').setInputFiles({ name: file, mimeType: 'text/plain', buffer: Buffer.from(text) });
      await fill(pc, '资料名称', name);
      await fill(pc, '目录', retry ? folder : '第一章');
      await fill(pc, '分类', retry ? category : '预习资料');
      await fill(pc, '摘要', retry ? summary : name + '的课前阅读材料。');
      let firstKey, committed;
      if (retry) {
        await shot(pc, 'upload', 1440);
        // Keep Chromium's original multipart bytes and cookies intact. Lose
        // only the first successful reply on its way back to the upload form.
        await pc.evaluate(() => {
          const send = window.fetch;
          window.fetch = async (...args) => {
            if (new URL(args[0], location.href).pathname !== '/materials/upload') return send(...args);
            window.fetch = send;
            const reply = await send(...args);
            if (!reply.ok) return reply;
            await reply.arrayBuffer();
            return Response.json({ code: 'SERVICE_UNAVAILABLE', message: '上传结果未收到，请重试。' }, { status: 503 });
          };
        });
        const first = await perform(pc, 'upload', '确认上传');
        committed = await first.json();
        firstKey = first.request().headers()['idempotency-key'];
        check(committed && firstKey, '未提交首次上传或缺少防重标识');
        await pc.getByText('上传结果未收到，请重试。', { exact: true }).first().waitFor();
        check(await field(pc, '资料名称').inputValue() === name, '失败后上传表单丢失');
      }
      const reply = await perform(pc, 'upload', '确认上传');
      check(reply.request().headers()['content-type'].startsWith('multipart/form-data;'), '原件未按文件上传');
      const saved = await reply.json();
      if (retry) check(firstKey === reply.request().headers()['idempotency-key'] && saved.id === committed.id,
        '重试未复用原请求和资料');
      step = '等待教师资料详情';
      // Wait for the permissions panel's own /list before observing Back.
      await button(pc, '保存权限').waitFor();
      const refreshed = await read(pc, 'list', '返回');
      const current = refreshed.items.find(item => item.title === name);
      check(current && current.groupId === groupId && current.revision === 1 && current.manage, '建档版本或归属有误');
      return refreshed;
    };

    stage = '教师上传三份预习资料';
    for (const name of ['电阻的串联', '电压表的读数', '欧姆定律']) {
      await upload(name, name + '.txt', name + '。请画出测量电路图。');
    }
    stage = '上传讲义、丢失回包和防重重试';
    const all = await upload(title, filename, content, true);
    const lecture = all.items.find(item => item.title === title);
    check(all.total === 4 && lecture.byteSize === original.length && lecture.filename === filename, '重复建档或文件信息有误');

    stage = '另一教学班隔离、按课次与分类分组';
    const other = all.groups.find(g => g.name === '自动化 2402');
    check(other?.canPublish, '缺少第二个授权教学班');
    const group = field(pc, '选择教学班');
    const separate = await read(pc, 'list', () => group.selectOption(other.id));
    check(!separate.total && !separate.folders.length && !separate.categories.length, '班级资料或目录串班');
    await pc.getByText('暂无资料', { exact: true }).waitFor();
    await read(pc, 'list', () => group.selectOption(groupId));
    await button(pc, openTitle).waitFor();
    const byLesson = await read(pc, 'list', '按课次');
    const section = pc.locator('summary').filter({ hasText: '未关联课次' });
    await section.click();
    await button(pc, openTitle).waitFor({ state: 'hidden' });
    await section.click();
    await button(pc, openTitle).waitFor();
    const byCategory = await read(pc, 'list', '按分类');
    check(byLesson.total === 4 && byCategory.total === 4 && byCategory.items.every(item =>
      byLesson.items.some(row => row.id === item.id)), '按课次与分类分组时资料有遗漏');

    stage = '跨页选择并重新核对两份资料的出题权限';
    const first = await read(pc, 'list', () => field(pc, '每页资料').selectOption('3'));
    check(first.items.length === 3, '第一页数量有误');
    const one = first.items[0];
    await field(pc, '选择资料 ' + one.title).check();
    const second = await read(pc, 'list', '下一页');
    const two = second.items[0];
    check(second.items.length === 1 && !first.items.some(item => item.id === two.id), '资料分页重复或遗漏');
    await field(pc, '选择资料 ' + two.title).check();
    await read(pc, 'list', '上一页');
    await field(pc, '选择资料 ' + one.title).waitFor();
    check(await field(pc, '选择资料 ' + one.title).isChecked(), '翻页丢失勾选');
    const quiz = await read(pc, 'quiz', '检查出题权限');
    check(quiz.items.length === 2 && [one, two].every(pick => quiz.items.some(item =>
      item.id === pick.id && item.revision === pick.revision)), '出题检查未覆盖两页的实际选择');
    await pc.getByText('已核对 2 份资料的出题权限', { exact: true }).first().waitFor();
    await shot(pc, 'selection', 1024);
    await fill(pc, '搜索资料', title);
    const searched = await read(pc, 'list', '搜索');
    check(searched.total === 1 && searched.items[0].id === lecture.id, '教师按标题搜索异常');
    await read(pc, 'detail', openTitle);
    await button(pc, '保存权限').waitFor();
    await shot(pc, 'permissions', 1440);

    const colleague = await login('teacher02', 1024);
    stage = '普通授课教师保留出题选择';
    const assigned = await course(colleague);
    check(assigned.id === groupId && !assigned.list.canUpload, '普通授课教师获得班级上传权限');
    await field(colleague, '选择资料 ' + title).check();
    await button(colleague, '检查出题权限').waitFor();

    const student = await login('student01', 390);
    stage = '学生按目录、分类和标题筛选班级资料';
    const enrolled = await course(student);
    check(enrolled.id === groupId && !enrolled.list.canUpload && enrolled.list.total === 4, '学生课程或上传权限错误');
    check(!await button(student, '上传资料').count(), '学生出现上传入口');
    await options(student, async sheet => {
      check(!await button(sheet, '上传资料').count(), '学生筛选中出现上传入口');
      const directory = await read(student, 'list', () => field(sheet, '筛选目录').selectOption(folder));
      check(directory.total === 1 && directory.items[0].id === lecture.id, '按目录筛选错误');
      const filtered = await read(student, 'list', () => field(sheet, '筛选分类').selectOption(category));
      check(filtered.total === 1 && filtered.items[0].id === lecture.id, '按分类筛选错误');
      await shot(student, 'filters', 390);
    });
    await fill(student, '搜索资料', '并联');
    const result = await read(student, 'list', '搜索');
    check(result.total === 1 && !result.items[0].manage && !result.items[0].quiz, '学生搜索结果或出题权限错误');
    await button(student, openTitle).waitFor();
    await shot(student, 'course', 390);

    stage = '手机阅读正文和摘要、收藏后从收藏重开';
    const detail = await read(student, 'detail', openTitle);
    check(detail.id === lecture.id && detail.body.includes('0.45 A') && detail.summary === summary,
      '手机未读到讲义正文或摘要');
    await reader(student).getByText(/干路电流为 0\.45 A/).waitFor();
    await reader(student).getByText(summary, { exact: true }).waitFor();
    check(!await button(student, '撤回资料').count() && !await button(student, '检查出题权限').count(),
      '学生出现管理或出题入口');
    await perform(student, 'bookmark', () => click(reader(student), '收藏'));
    await button(reader(student), '取消收藏').waitFor();
    await leaveReader(student);
    await button(student, openTitle).waitFor();
    const saved = await read(student, 'list', '已收藏');
    check(saved.total === 1 && saved.items[0].id === lecture.id && saved.items[0].saved, '收藏未保存');
    await read(student, 'detail', openTitle);
    await button(reader(student), '取消收藏').waitFor();
    await shot(student, 'reading', 390);

    stage = '手机逐字节核对下载的原件';
    let downloads = 0;
    student.on('download', () => downloads++);
    await verifyDownload(student, filename, original);

    stage = '同一学生在另一标签页用小铃检索';
    const tool = await open(student.context());
    const mobileTool = tool.viewportSize().width < 1024;
    await click(mobileTool ? tool : tool.getByRole('navigation',{name:'主导航'}), '小铃');
    await click(tool, '小铃菜单');
    if (mobileTool) await click(tool, '小铃工作台');
    await click(tool, '检索资料');
    await fill(tool, '检索关键词', '干路电流');
    const found = await read(tool, 'retrieve', '检索');
    check(found.items.length === 1 && found.items[0].id === lecture.id && found.items[0].excerpt.includes('0.45 A'),
      '小铃未查到指定资料');
    await button(tool, openTitle).waitFor();
    await tool.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
    await tool.locator('main[data-theme="studio"]').waitFor();
    await shot(tool, 'retrieval', 320);

    stage = '教师单独关闭下载，学生旧详情无法取得原件';
    await field(pc, '允许下载').uncheck();
    await perform(pc, 'grant', '保存权限');
    const [restricted] = await Promise.all([
      expectReply(student, 'detail'), perform(student, 'download', '下载原件', 403),
    ]);
    check(restricted.ok() && !(await restricted.json()).download, '关闭下载后详情仍返回下载权限');
    await student.getByText('未开放原件下载', { exact: true }).first().waitFor();
    await student.getByText(/干路电流为 0\.45 A/).first().waitFor();
    check(downloads === 1 && !await button(student, '下载原件').count(), '拒绝下载后保留下载入口或生成了附件');

    stage = '恢复下载权限后重新打开收藏';
    await field(pc, '允许下载').check();
    await perform(pc, 'grant', '保存权限');
    await leaveReader(student);
    const restored = await read(student, 'detail', openTitle);
    check(restored.download && restored.saved, '恢复下载后收藏或权限缺失');
    await button(student, '下载原件').waitFor();

    stage = '撤回后从旧详情下载、重读和返回收藏';
    await perform(pc, 'withdraw', '撤回资料');
    const [denied] = await Promise.all([
      expectReply(student, 'detail'), perform(student, 'download', '下载原件', 404),
    ]);
    check(denied.status() === 404 && downloads === 1, '撤回后仍可获取原件或重读详情');
    await button(student, '重试').waitFor();
    check(!/0\.45 A|两组读数/.test(await student.locator('body').innerText()), '撤回后保留正文或摘要');
    await shot(student, 'withdrawn', 390);
    const unavailable = await leaveReader(student);
    check(!unavailable.total && !unavailable.items.length, '撤回后资料重新出现在收藏');
    await student.getByText('没有匹配的资料', { exact: true }).first().waitFor();
    check(!await button(student, openTitle).count(), '收藏中残留撤回的入口');

    stage = '撤回前的小铃结果与重新检索';
    await perform(tool, 'detail', openTitle, 404);
    await button(tool, '重试').waitFor();
    check(!/0\.45 A|两组读数/.test(await tool.locator('body').innerText()), '旧检索入口泄漏内容');
    const empty = await leaveReader(tool, 'retrieve');
    check(!empty.items.length, '小铃重新检索仍可取得撤回内容');
    await tool.getByText('没有匹配的资料', { exact: true }).first().waitFor();
    check(!await button(tool, openTitle).count(), '小铃保留失效入口');

    stage = '撤回后其他教师从旧选择发起出题检查';
    const [updated] = await Promise.all([
      expectReply(colleague, 'list'), perform(colleague, 'quiz', '检查出题权限', 403),
    ]);
    check(updated.ok() && !(await updated.json()).items.some(item => item.id === lecture.id), '撤回后仍返回资料');
    await colleague.getByText('共 3 份', { exact: true }).waitFor();
    check(!await button(colleague, openTitle).count() && !await button(colleague, '检查出题权限').count(),
      '撤回的资料仍可选择出题');

    stage = '个人资料默认只对上传者开放';
    const personal = await read(pc, 'list', '个人资料');
    check(personal.canUpload && !personal.total, '课程资料出现在个人资料库');
    const guide = '串联电路测量指南';
    const openGuide = '打开资料 ' + guide;
    const chooseFile = (name, text) => field(pc, '选择本机文件').setInputFiles({
      name, mimeType: 'text/markdown', buffer: Buffer.from(text),
    });
    await click(pc, '上传资料');
    let sent = false;
    const observeUpload = request => { if (request.url() === origin + '/materials/upload') sent = true; };
    pc.on('request', observeUpload);
    await chooseFile('超长讲义.md', '文'.repeat(60001));
    await pc.getByText('纯文本资料限 60000 字符，请分篇上传。', { exact: true }).waitFor();
    check(!sent && await button(pc, '确认上传').isDisabled(), '超长文件未在上传前拦截');
    pc.off('request', observeUpload);
    await chooseFile(guide + '.md', '分别测量两个电阻两端的电压。');
    await fill(pc, '目录', '实验指导');
    await fill(pc, '分类', '课堂讲义');
    await fill(pc, '摘要', '记录串联电路各段电压。');
    const privateItem = await read(pc, 'upload', '确认上传');
    check(privateItem.library === 'personal' && privateItem.title === guide && !privateItem.groupId,
      '个人资料归属或文件名自动填充有误');
    const before = await read(student, 'list', '清除筛选');
    check(before.total === 3 && !before.items.some(item => item.id === privateItem.id), '未共享资料对学生可见');

    stage = '两个班分别发放可下载与仅阅读的资料';
    const target = field(pc, '下发班级');
    await target.selectOption(groupId);
    await perform(pc, 'grant', '下发到班级');
    await button(pc, '解除共享').waitFor();
    await target.selectOption(other.id);
    for (const permission of ['允许下载', '允许小铃检索', '允许出题']) await field(pc, permission).uncheck();
    await perform(pc, 'grant', '下发到班级');
    await button(pc, '解除共享').waitFor();
    const shared = await read(student, 'list', toEnd(student));
    check(shared.total === 4 && shared.items.some(item => item.id === privateItem.id), '下发后课程缺少共享资料');
    const old = await read(student, 'detail', openGuide);
    check(old.download && !old.manage && old.groupId === groupId && old.revision === 1, '首班共享权限异常');
    await button(student, '下载原件').waitFor();
    const peer = await login('student04', 320);
    stage = '第二个班只读单份资料';
    const secondClass = await course(peer, other.name);
    check(secondClass.id === other.id && secondClass.list.total === 1, '跨班共享条目不准确');
    const readOnly = await read(peer, 'detail', openGuide);
    check(readOnly.id === old.id && !readOnly.download && !readOnly.retrieve && !readOnly.manage, '跨班授权合并');
    await reader(peer).getByText('未开放原件下载', { exact: true }).waitFor();
    check(await button(reader(peer), '未开放原件下载').isDisabled(), '只读资料仍能触发下载');
    await shot(peer, 'read-only', 320);

    stage = '换版后旧下载请求失效并重新取得新版本';
    const replacement = '串联测量修订版.md';
    const revised = '记录两个电阻两端的电压，再与电源电压比较。';
    await click(pc, '上传新版本');
    await chooseFile(replacement, revised);
    await fill(pc, '摘要', '补充与电源电压的比较步骤。');
    const next = await read(pc, 'upload', '确认上传');
    check(next.id === old.id && next.revision === 2 && next.versions.length === 2 &&
      next.grants.some(g => g.active && g.groupId === groupId && g.download) &&
      next.grants.some(g => g.active && g.groupId === other.id && !g.download), '换版产生重复资料或覆盖授权');
    // Upload returns before the detail and its grant selector finish reloading.
    await pc.getByText('原件 · V2', { exact: true }).waitFor();
    await target.selectOption(groupId);
    await button(pc, '解除共享').waitFor();
    await shot(pc, 'shared', 1440);
    const [changed] = await Promise.all([
      expectReply(student, 'detail'), perform(student, 'download', '下载原件', 409),
    ]);
    check(changed.ok() && (await changed.json()).revision === 2 && downloads === 1, '旧版本下载未失效');
    await student.getByText(revised, { exact: true }).waitFor();
    await verifyDownload(student, replacement, Buffer.from(revised));

    stage = '解除一个班的共享，另一个班保留新版本与只读权限';
    await pc.bringToFront();
    check(await target.inputValue() === groupId, '换版后选择的授权班级发生变化');
    await perform(pc, 'grant', '解除共享');
    const [unshared] = await Promise.all([
      expectReply(student, 'detail'), perform(student, 'download', '下载原件', 404),
    ]);
    check(unshared.status() === 404 && downloads === 2, '解除共享仍可访问原件');
    await button(student, '重试').waitFor();
    const removed = await leaveReader(student);
    check(removed.total === 3 && !removed.items.some(item => item.id === old.id), '首班保留已解除共享的资料');
    await leaveReader(peer);
    const remaining = await read(peer, 'detail', openGuide);
    check(remaining.id === old.id && remaining.revision === 2 && !remaining.download &&
      !remaining.retrieve && remaining.body === revised, '第二个班的版本或授权受影响');
    await peer.getByText(revised, { exact: true }).waitFor();
    check(!issues.length, issues[0]);
    return 'P06 联网通过。上传丢包重试、跨页选择、手机筛选收藏、原件逐字节核对、撤回后旧入口与小铃检索、两班分别授权、换版与解除共享，覆盖四个会话、两种外观与四种宽度。';
  } catch (error) {
    // Never print intercepted headers, request bodies or Playwright fill logs.
    const reason = error?.name === 'TimeoutError' ? '超时' : '失败';
    throw Error('P06 浏览器验收' + reason + ' · ' + stage + ' · ' + step + ' · ' + events.join(' / '));
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
}
