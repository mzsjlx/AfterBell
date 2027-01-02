async page => {
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const contexts = [], issues = [], events = [];
  let stage = '登录', step = '';
  const check = (ok, reason) => {
    if (!ok) { step = reason; throw Error(); }
  };
  const size = width => ({ width, height: ({ 320: 660, 390: 844, 1024: 768, 1440: 960 })[width] });
  const button = (tab, name) => tab.getByRole('button', { name, exact: true });
  const field = (tab, name) => tab.getByLabel(name, { exact: true });
  const show = (tab, value) => {
    step = '显示 ' + value;
    return tab.getByText(value, { exact: true }).first().waitFor();
  };
  const click = (tab, name) => {
    step = '点击 ' + name;
    return button(tab, name).click();
  };
  const fill = (tab, name, value) => {
    step = '填写 ' + name;
    return field(tab, name).fill(value);
  };
  const takeProof = async identity => {
    const inbox = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': identity } });
    check(inbox.ok(), '未收到临时测试身份');
    return inbox.text();
  };
  const login = async (identity, widths, existingProof) => {
    const proof = existingProof ?? await takeProof(identity);
    const tabs = [];
    for (const [width, studio] of widths) {
      const context = await page.context().browser().newContext({ viewport: size(width), reducedMotion: 'reduce' });
      contexts.push(context);
      const tab = await context.newPage();
      tab.setDefaultTimeout(15000);
      tab.on('pageerror', () => issues.push('页面脚本异常'));
      tab.on('request', request => {
        const url = new URL(request.url());
        if (/^\/(auth|academic|materials|lessons|papers|grades|community)\//.test(url.pathname) && (url.origin !== origin || url.search))
          issues.push('业务请求跨来源或带查询参数');
      });
      tab.on('response', response => {
        const path = new URL(response.url()).pathname;
        if (!/^\/(materials|papers|lessons|grades|community)\//.test(path)) return;
        events.push(path.split('/').at(-1) + ' ' + response.status());
        if (events.length > 7) events.shift();
        if (path.startsWith('/community/') && response.ok() && response.headers()['cache-control'] !== 'no-store')
          issues.push('消息响应允许缓存');
      });
      await tab.goto(origin);
      await click(tab, '密码登录');
      if (studio) await click(tab, '切换外观');
      await fill(tab, '账号', identity);
      await fill(tab, '密码', proof);
      await field(tab, '已阅读并同意体验须知').check();
      await click(tab, '登录');
      await tab.locator('main[data-state="signed-in"][data-theme="' + (studio ? 'studio' : 'sunny') + '"]').waitFor();
      tabs.push(tab);
    }
    return tabs;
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
    const overlay = await tab.getByRole('dialog').count() > 0;
    await tab.screenshot({ path: 'output/playwright/p09-messages-' + name + '-' + width + '.png', fullPage: !overlay, animations: 'disabled' });
  };
  const perform = async (tab, action, trigger) => {
    const path = action.startsWith('/') ? action : '/papers/' + action;
    const [response] = await Promise.all([
      tab.waitForResponse(r => r.url() === origin + path && r.request().method() === 'POST' &&
        !r.request().postDataJSON()?.alertsOnly),
      typeof trigger === 'string' ? click(tab, trigger) : trigger(),
    ]);
    check(response.ok(), action + ' 返回 ' + response.status());
    return response;
  };
  const read = async (tab, action, trigger) => (await perform(tab, action, trigger)).json();
  // Use the signed-in preview for the P07 fixture. Keep proofs and cookies in the browser.
  const api = (tab, path, body = {}) => {
    step = path;
    return tab.evaluate(async ({ path, body }) => {
      const me = await (await fetch('/auth/me')).json();
      const response = await fetch(path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json', 'X-CSRF-Token': me.csrf,
          'X-Workspace-Id': me.user.active.workspaceId, 'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw Error(path);
      return response.json();
    }, { path, body });
  };
  try {
    const [t] = await login('teacher01', [[1440, true]]);
    const [s] = await login('student01', [[390, false]]);
    t.on('dialog', dialog => dialog.accept());
    s.on('dialog', dialog => dialog.accept());
    const msg = action => '/community/message-' + action;
    const open = (tab, item) => read(tab, msg('detail'), '打开会话 ' + item.title + ' ' + item.group);
    const inBox = (tab, name) => button(tab.locator('.msg-body,.msg-mobile'), name);
    const waitText = (tab, text) => tab.getByRole('log').getByText(
      tab.viewportSize().width<1024 ? text.replace(/^【[^】]+】/,'') : text, { exact: true }).waitFor();
    const member = tab => tab.evaluate(async () => (await (await fetch('/auth/me')).json()).user.active.memberId);
    const teacher = await member(t), student = await member(s);
    stage = '查找师生会话';
    const catalog = await api(t, '/papers/catalog');
    const groupId = catalog.groups.find(g => g.name === '电气 2401').id;
    const list = await read(t, msg('list'), '消息');
    const contact = list.items.find(item => item.groupId === groupId && item.peerId === student);
    const group = list.items.find(item => item.groupId === groupId && item.kind === 'class');
    check(contact && group, '缺少私信或班级群');
    await click(t,'搜索会话');
    await field(t,'筛选类型').selectOption('teacher');
    await t.locator('.msg-preview').first().waitFor();
    const colleagues=list.items.filter(r=>r.role==='teacher' && r.kind==='direct');
    check(colleagues.length && await t.locator('.msg-index .msg-preview').count()===colleagues.length,
      '同事筛选没有匹配教师');
    await field(t,'筛选类型').selectOption('student');
    await fill(t, '搜索会话或最新消息', contact.title);
    const direct = await open(t, contact);
    check(direct.members.length === 2 && direct.members.every(m => [teacher, student].includes(m.memberId)), '私信成员范围错误');
    await click(t, '更多功能');
    await click(t, '更多');
    check(await t.locator('.chat-more button').count() === 5, '教师工具数不符');
    await click(t, '发送课件');
    const body = '【课件分享】请重点阅读第七页。';
    check(await field(t, '消息内容').inputValue() === '【课件分享】' && !(await t.locator('.msg-log article').count()),
      '工具没有只写入草稿');
    await fill(t, '消息内容', body);
    await click(t,'会话详情');
    await click(t, '会话成员');
    await show(t, '会话成员 · 2 人');
    await click(t, '返回');
    check(await field(t, '消息内容').inputValue() === body, '查看详情后私信草稿丢失');

    stage = '浏览器丢失投递回包后重试';
    let firstRequest, delivered;
    await t.route(origin + msg('send'), async route => {
      firstRequest = route.request().headers()['idempotency-key'];
      const response = await route.fetch();
      delivered = (await response.json()).seq;
      await route.abort();
    }, { times: 1 });
    await click(t, '发送');
    await button(t, '重试发送').waitFor();
    check(!!firstRequest && !!delivered && await field(t, '消息内容').inputValue() === body, '未保留失败草稿');
    await shot(t, 'retry', 1440);
    const retry = await perform(t, msg('send'), '重试发送');
    check((await retry.json()).seq === delivered && retry.request().headers()['idempotency-key'] === firstRequest,
      '重试未使用原请求或重复发出');
    await waitText(t, body);
    await click(t,'会话详情');
    await click(t, '通知与分享');
    await waitText(t, body);
    await fill(t, '搜索通知与分享', '第七页');
    await click(t.locator('.pmi-detail'),'搜索');
    await waitText(t, body);
    await click(t, '返回');
    await click(t, '查找聊天记录');
    await fill(t, '搜索聊天记录', '第七页');
    const found = await read(t, msg('detail'), () => click(t.locator('.pmi-detail'),'搜索'));
    check(found.total === 1 && found.items[0].body === body, '搜索匹配或重复投递');
    await click(t, '返回');

    stage = '学生未读、已读同步和手机上的消息工具';
    const mine = await read(s, msg('list'), '消息中心');
    const target = mine.items.find(item => item.groupId === groupId && item.peerId === teacher);
    check(target?.unread === 1 && mine.unread === 1, '学生未读数量错误');
    const filterMessages = async value => {
      if (!await field(s, '筛选类型').count()) await click(s,'搜索会话');
      await field(s,'筛选类型').selectOption(value);
    };
    check((await s.locator('.sun-inbox nav button').allTextContents()).length===3 &&
      !await s.locator('.sun-inbox .edu-pages,.sun-inbox .mail-actions').count(), '消息导航仍有旧分页或工具栏');
    await filterMessages('unread');
    const [seen] = await Promise.all([
      s.waitForResponse(r => r.url() === origin + msg('update') && r.request().postDataJSON().readSeq),
      open(s, target),
    ]);
    check(seen.ok(), '阅读状态未保存');
    await waitText(s, body);
    await click(s, '更多功能');
    check((await s.locator('.chat-tray button').allTextContents()).join() === '相册,拍摄,表情,更多', '聊天工具不符');
    await shot(s, 'tools', 390);
    const reply = '老师，这一步可以再讲讲吗？';
    await click(s, '更多');
    await click(s, '快捷短语');
    await click(s, reply);
    check(await field(s, '消息内容').inputValue() === reply && !(await s.getByRole('log').getByText(reply).count()),
      '快捷回复未等待确认');
    const final = reply + '关于节点电流。';
    await fill(s, '消息内容', final);
    await read(s, msg('send'), '发送');
    await waitText(t, final);
    await shot(t, 'chat', 1024);
    await click(s, '会话详情');
    await read(s, msg('update'), '置顶会话');
    await s.locator('[aria-label="置顶会话"][aria-pressed=true]').waitFor();
    await read(s, msg('update'), '消息免打扰');
    await s.locator('[aria-label="消息免打扰"][aria-pressed=true]').waitFor();
    const after = (await api(s, msg('list'))).items.find(r => r.room === target.room);
    check(after.pinned && after.muted && !after.unread, '置顶、免打扰或已读状态未保存');
    await read(s, msg('update'), '清空聊天记录');
    await show(s, '暂无消息');
    const otherView = await api(t, msg('detail'), { room: contact.room });
    check(otherView.total === 2 && !otherView.room.pinned && !otherView.room.muted, '清空或偏好影响了对方');
    const unsent = '这段私信草稿只属于当前学生。';
    await fill(s, '消息内容', unsent);
    await click(s, '返回');
    await inBox(s, '全部').click();
    await t.setViewportSize(size(1440));
    await click(t, '返回');
    stage = '班级通知和新建小组';
    if (!await field(t,'筛选类型').count()) await click(t,'搜索会话');
    await field(t,'筛选类型').selectOption('class');
    await fill(t,'搜索会话或最新消息','');
    await open(t,group);
    await click(t,'会话详情');
    await click(t, '发通知');
    await click(t,group.group);
    const announcement = '明天讨论实验方案，请提前阅读任务书。';
    await fill(t, '通知内容', announcement);
    await click(t,'预览通知');
    const notice = await read(t, msg('send'), '发送班级通知');
    check(notice.room === group.room, '班级通知传给了错误的班级');
    await waitText(t, announcement);
    await click(s, '系统通知');
    await show(s, announcement);
    await click(s, '返回');
    const updated = await api(s, msg('list'));
    const classes = updated.items.filter(item => item.kind === 'class' && item.lastText.includes(announcement));
    check(classes.length === 1 && classes[0].groupId === groupId, '通知超出了班级范围');
    await filterMessages('class');
    await open(s, classes[0]);
    await waitText(s, announcement);
    check(!await field(s, '消息内容').inputValue(), '私信草稿串入了班级群');
    await shot(s, 'notice', 320);
    await click(s, '返回');
    await click(t, '返回');
    await click(t, '添加');
    await click(t, '新建小组');
    await click(t,group.group);
    const teamTitle = '周四研讨组';
    await fill(t, '小组名称', teamTitle);
    await t.locator('.msg-members label').filter({ hasText: contact.title }).getByRole('checkbox').check();
    await read(t, msg('team'), '创建小组');
    await show(t, teamTitle);
    const personal = '周四课后讨论。';
    await fill(t, '消息内容', personal);
    await read(t, msg('send'), '发送');
    stage = '班级动态、互动和作者删除';
    await read(s,msg('feed'),'发现');
    check(!await s.locator('button').filter({hasText:/系统通知|发通知|刷新消息|切换外观/}).count(),'发现仍有旧工具');
    await click(s,'发动态');
    if (mine.items.filter(row=>row.kind==='class').length>1)
      await s.locator('.moment-target').filter({hasText:'电气 2401'}).click();
    const moment='雨后的教学楼，阳光又出来了。';
    await fill(s,'动态内容',moment);
    const post=await read(s,msg('post'),'发布');
    await show(s,moment);
    const feed=await api(t,msg('feed'));
    check(feed.items.some(row=>row.id===post.id && row.groupId===groupId && row.body===moment),'教师没有收到班级动态');
    const row=s.locator('.moment').filter({hasText:moment});
    await read(s,msg('like'),()=>button(row,'点赞').click());
    await row.locator('[aria-label="点赞"][aria-pressed=true]').waitFor();
    await button(row,'评论').click();
    await fill(s,'评论内容','明天一起散步。');
    await read(s,msg('post'),'发送');
    await row.locator('[aria-label="评论"]').filter({hasText:'1'}).waitFor();
    await shot(s,'moments',390);
    await read(s,msg('remove'),()=>button(row,'删除').click());
    await row.waitFor({state:'hidden'});
    check(!(await api(t,msg('feed'))).items.some(item=>item.id===post.id),'删除的动态仍然可见');
    await inBox(s,'全部').click();
    const teams = await api(s,msg('list'));
    const team = teams.items.find(item => item.kind === 'team' && item.title === teamTitle);
    await filterMessages('team');
    const teamData = await open(s, team);
    check(teamData.members.length === 2 && teamData.items[0].body === personal, '小组成员或消息不符');
    await shot(s, 'team', 320);

    stage = '分享的课堂笔记可查，普通聊天不进入分享列表';
    await click(s, '更多功能');
    await click(s, '更多');
    await click(s, '分享笔记');
    const note = '【课堂笔记】先标注参考方向。';
    check(await field(s, '消息内容').inputValue() === '【课堂笔记】', '分享笔记没有写入草稿');
    await fill(s, '消息内容', note);
    await read(s, msg('send'), '发送');
    await click(t,'会话详情');
    await click(t, '通知与分享');
    await waitText(t, note);
    check(!await t.locator('.pmi-detail [role=log]').getByText(personal).count(), '普通小组聊天被列为分享');
    await click(t, '返回');

    stage = '学生在预览催交期间交卷';
    const title = '电流方向小测';
    const questionId = await t.evaluate(() => crypto.randomUUID());
    const { versionId } = await api(t, '/papers/save', {
      source: 'manual', revision: 0, minutes: 0, extension: false, title,
      questions: [{ id: questionId, kind: 'text', prompt: '如何约定电流方向？', answer: '先约定参考方向。', rubric: '',
        knowledge: '参考方向', points: 100, parts: [], options: [], extension: '' }],
    });
    const targets = [{ groupId, dueAt: new Date(Date.now() + 3600000).toISOString() }];
    const { token } = await api(t, '/papers/preview', { versionId, targets });
    await api(t, '/papers/publish', { versionId, targets, token });
    await click(t, '首页');
    await click(t, '题库与作业');
    await click(t, '已发作业');
    await read(t, 'assignment', '查看发放 ' + title);
    const preview = await read(t, msg('preview'), '提醒未交');
    check(preview.items.length === 3, '预览未包含所有未交学生');
    const reminder = '请在今晚完成本次电流方向练习。';
    await fill(t, '私信内容', reminder);
    const { recipientId } = (await api(s, '/papers/tasks')).items.find(item => item.title === title);
    await api(s, '/papers/start', { recipientId });
    const { drafts } = await api(s, '/papers/draft', {
      recipientId, entries: [{ questionId, part: 0, extension: false, body: '先选定正方向。', revision: 0, fileIds: [] }],
    });
    await api(s, '/papers/submit', { recipientId, entries: drafts, allowMissing: false });
    const [conflict, changed] = await Promise.all([
      t.waitForResponse(r => r.url() === origin + msg('remind')),
      read(t, msg('preview'), '确认提醒 3 人'),
    ]);
    check(conflict.status() === 409 && changed.items.length === 2 && !changed.items.some(i => i.recipientId === recipientId),
      '未交名单变更时未要求再次确认');
    await show(t, '名单已更新，尚未发送。请重新核对。');
    check(await field(t, '私信内容').inputValue() === reminder, '名单刷新清除了催交草稿');
    await shot(t, 'reminder', 1440);
    const sent = await read(t, msg('remind'), '确认提醒 2 人');
    check(sent.sent === 2, '催交没有逐人发送');
    check(!(await api(s, msg('detail'), { room: target.room })).items.length, '已交者收到了私信');
    check(!(await api(t, msg('detail'), { room: group.room })).items.some(m => m.kind === 'task'), '催交公开到了班级群');

    stage = '同一设备切换账号，进入提醒对应作业';
    await s.setViewportSize(size(1440));
    await click(s, '账户菜单');
    await click(s, '退出登录');
    await s.locator('main[data-state="signed-out"]').waitFor();
    const identity = 'student02';
    const secondProof = await takeProof(identity);
    await click(s, '密码登录');
    await fill(s, '账号', identity);
    await fill(s, '密码', secondProof);
    await field(s, '已阅读并同意体验须知').check();
    await click(s, '登录');
    await s.locator('main[data-state="signed-in"]').waitFor();
    await button(s, '消息').locator('.pc-dot').waitFor();
    const switched = await read(s, msg('list'), '消息');
    const next = switched.items.find(item => item.groupId === groupId && item.peerId === teacher);
    check(!switched.items.some(item => item.title === teamTitle) && next?.unread === 1 && !next.pinned && !next.muted,
      '换号后上一学生的小组或偏好残留');
    await click(s, '搜索会话');
    await field(s,'筛选类型').selectOption('direct');
    const deliveredTask = await open(s, next);
    check(deliveredTask.total === 1 && deliveredTask.items[0].kind === 'task' &&
      deliveredTask.items[0].body.includes(reminder) && !await field(s, '消息内容').inputValue() &&
      !(await s.getByText(unsent).count()), '催交私信异常或上一账号草稿残留');
    await shot(s, 'personal-task', 390);
    const opened = await read(s, 'view', '打开作业');
    check(opened.recipientId === deliveredTask.items[0].recipientId && opened.title === title, '催交链接未进入本人练习');
    stage = '批阅名单中只提醒一个人';
    const roster = await read(t, '/grades/roster', '作业批阅');
    await click(t, '全部答卷');
    const missing = roster.items.find(row => !row.submissionId && row.recipientId !== opened.recipientId);
    const single = await read(t, msg('preview'), '提醒提交 ' + missing.student + ' ' + title);
    check(single.items.length === 1 && single.items[0].recipientId === missing.recipientId, '单人提醒错选或扩大了范围');
    const privateSend = await read(t, msg('remind'), '确认提醒 1 人');
    check(privateSend.sent === 1 && (await api(s, msg('detail'), { room: next.room })).total === 1,
      '单人提醒重复触达了其他学生');

    stage = '从班群发起匿名同问';
    await s.setViewportSize(size(1440));
    const active = await read(s, msg('list'), '消息');
    const classRoom = active.items.find(item => item.kind === 'class' && item.groupId === groupId);
    await click(s, '搜索会话');
    await field(s,'筛选类型').selectOption('class');
    await open(s, classRoom);
    await waitText(s, announcement);
    const subject = '电流方向约定', question = '在不同坐标系下参考方向如何选择？';
    await click(s, '会话详情');
    const forum = await read(s, '/community/research-questions', '发起同问');
    check(forum.groupId === groupId, '消息发起同问时班级错位');
    await fill(s, '知识点', subject);
    await s.getByRole('combobox', { name: '问题类型', exact: true }).selectOption('exercise');
    await fill(s, '问题内容', question);
    await field(s, '匿名提问').check();
    const posted = await read(s, '/community/research-post', '发布问题');
    await show(s, question);
    const visible = (await api(t, '/community/research-questions', { groupId, id: posted.id })).questions[0];
    check(visible.topic === subject && visible.kind === 'exercise' && visible.author === '匿名同学' &&
      !JSON.stringify(visible).includes(await member(s)), '匿名同问没有保留类型、知识点或暴露了身份');
    await button(s.locator('.rs-body'), '返回').click();
    await waitText(s, announcement);

    stage = '学生退课后原班群停止接收';
    await fill(s, '消息内容', '退课时不能留下这段会话草稿。');
    const [out] = await login(identity, [[390, false]], secondProof);
    await api(out, '/academic/drop', { groupId });
    const newNotice = '本条通知只面向当前班级成员。';
    await api(t, msg('send'), { room: group.room, kind: 'notice', body: newNotice });
    await show(s, '该会话已不可访问，请返回消息中心。');
    check(!await s.locator('.msg-log, .msg-compose').count() &&
      !await s.getByText(newNotice).count(), '撤权后仍展示聊天记录、草稿或新通知');
    const remaining = await read(s, msg('list'), '返回');
    check(!remaining.items.some(item => item.groupId === groupId), '退课后班群或相关私信仍可访问');

    stage = '协作教师无发布权时保留聊天、收起通知操作';
    const [colleague] = await login('teacher02', [[1440, true]]);
    const catalog2 = await read(colleague, msg('list'), '消息');
    const readonly = catalog2.items.find(item => item.kind === 'class' && item.groupId === groupId);
    await click(colleague,'搜索会话');
    await field(colleague,'筛选类型').selectOption('class');
    check(group.canPublish && !readonly.canPublish && !await inBox(colleague, '发通知').count(),
      '无发布权的教师仍能发班级通知');
    await open(colleague, readonly);
    await waitText(colleague, newNotice);
    await click(colleague, '会话详情');
    check(!await button(colleague,'发通知').count(),'协作教师仍有发布入口');
    await click(colleague,'关闭详情');
    await click(colleague, '更多功能');
    await click(colleague, '更多');
    await show(colleague, '快捷短语');
    check(!await inBox(colleague, '课堂通知').count() && await field(colleague, '消息内容').isEditable(),
      '协作教师的课堂通知权限或普通聊天能力错误');
    check(!issues.length, issues[0]);
    return 'P09 消息联网通过。动态、点赞、评论、作者删除、系统通知、私信、班级通知、小组、快捷工具、师生分享、丢包重试、搜索、已读、免打扰、清空、角标、换号隔离、催交冲突重查和逐人打开作业、班群匿名提问、跨会话退课撤权及教师发布权限，覆盖晴日、光序与四种宽度。';
  } catch (error) {
    const reason = error?.name === 'TimeoutError' ? '超时' : '失败';
    throw Error('P09 消息验收' + reason + ' · ' + stage + ' · ' + step + ' · ' + events.join(' / '));
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
}
