// playwright-cli run-code --filename=tests/desktop-tools.playwright.js
// Disposable, local-only student and teacher clients sharing one demo store.
async (page) => {
  const base = page.url().split('#')[0];
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(base)) throw Error('Local builds only');
  const ctx = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1024, height: 720 }, reducedMotion: 'reduce' });
  ctx.setDefaultTimeout(5500);
  await ctx.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort()
  );
  const errors = [];
  ctx.on('page', (tab) => tab.on('pageerror', (e) => errors.push(e.message)));
  const open = async (role) => {
    const p = await ctx.newPage();
    await p.goto(base + '#' + role, { waitUntil: 'domcontentloaded' });
    await p.locator('.pc-shell').waitFor();
    return p;
  };
  const check = (ok, n) => {
    if (!ok) throw Error(n);
  };
  const hit = (v, name) => v.getByRole('button', { name, exact: true }).first().click();
  const item = (v, name) => v.getByRole('button', { name }).first().click();
  const nav = (p, n) => hit(p.locator('.pc-sidebar'), n);
  const area = (p) => p.locator('.de-page');
  const body = (p) => p.getByLabel('消息正文');
  const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('afterbell_v4_app_state')));
  const find = (p, text) => p.locator('.im-log').getByText(text, { exact: false }).last().waitFor();
  const post = async (p, v) => {
    await body(p).fill(v);
    await hit(area(p), '发送');
    await find(p, v);
  };
  const person = (p, name) => p.locator('.im-contact').filter({ hasText: name }).first().click();
  const theme = async (p, name) => {
    await nav(p, '个性化');
    await hit(p.locator('.de-appearance'), name);
    await hit(p, '完成');
  };
  try {
    const s = await open('student'),
      t = await open('teacher');
    const seed = await state(s);
    const me = seed.students.find((x) => x.id === seed.currentStudentId);
    const room = seed.classes.find((c) => c.id === me.classId);
    await nav(s, '消息');
    await nav(t, '消息');
    const note = '这次复习先看讲义第六页';
    await hit(area(t), '发通知');
    await item(area(t), room.name);
    await t.getByLabel('通知正文').fill(note);
    await hit(area(t), '预览通知');
    check(!(await state(s)).roomMessages, 'Preview modified class messages');
    await hit(t, '返回修改');
    check((await t.getByLabel('通知正文').inputValue()) === note, 'Notice text lost');
    await hit(area(t), '预览通知');
    await hit(t, '发送班级通知');
    await person(s, room.name + ' · 课程群');
    await find(s, note);
    await post(s, '收到，明天见');
    await find(t, '收到，明天见');
    await hit(area(s), '聊天详情');
    await item(area(s), '群成员');
    await area(s).getByPlaceholder('搜索姓名或学号').fill(me.studentNo);
    await area(s).locator('.im-member').getByText(me.name).waitFor();
    await hit(area(s), '关闭详情');
    await hit(area(s), '查找聊天记录');
    await area(s).getByPlaceholder('搜索聊天记录').fill('讲义第六页');
    await item(area(s), '定位原消息');
    await s.locator('[data-focus=true]').waitFor();
    await hit(area(s), '关闭详情');
    await person(s, seed.opsConfig.teacherName);
    const draft = '老师，我想请教一个问题。';
    await body(s).fill(draft);
    await nav(s, '首页');
    await nav(s, '消息');
    await person(s, seed.opsConfig.teacherName);
    check((await body(s).inputValue()) === draft, 'Missing private draft');
    await hit(area(s), '快捷回复与工具');
    await s.locator('.im-tools button').first().click();
    check((await body(s).inputValue()).startsWith(draft + '\n'), 'Editable template');
    await theme(t, '光序');
    await s.locator('.pc-studio').waitFor();
    check((await body(s).inputValue()).includes(draft), 'Theme lost draft');
    await post(s, draft);
    await person(t, me.name);
    await find(t, draft);
    await post(t, '可以，发来看看。');
    await find(s, '可以，发来看看。');
    await hit(area(s), '聊天详情');
    await s.getByRole('switch', { name: '置顶聊天' }).click();
    await hit(area(s), '清空聊天记录');
    await hit(s, '确认清空');
    check(!(await s.locator('.im-log article').count()), 'Local clear');
    await find(t, draft);
    await hit(area(s), '关闭详情');
    await post(t, '重新收到消息');
    await find(s, '重新收到消息');
    await hit(area(s), '提问');
    await s.getByLabel('问题标题').fill('为什么会出现负号');
    await s.getByLabel('问题描述').fill('画好参考方向后算出了负值');
    await hit(area(s), '展开编辑区');
    await hit(area(s), '发布同问');
    await s.waitForFunction(() =>
      JSON.parse(localStorage.getItem('afterbell_v4_app_state')).questions.some(
        (q) => q.clusterTitle === '为什么会出现负号'
      )
    );
    await nav(t, '小铃');
    await item(area(t), '核对未交');
    const missing = t.locator('.de-line input');
    const taskId = await t.getByLabel('选择任务').inputValue();
    const task = seed.taskPackages.find((pkg) => pkg.id === taskId);
    const unsubmitted = seed.students.filter(
      (who) => who.classId === task.classId && !task.classSubmissions?.some((sub) => sub.studentId === who.id)
    );
    check((await missing.count()) === unsubmitted.length, 'Missing count');
    await missing.first().check();
    await missing.nth(1).check();
    await t.getByLabel('提醒正文').fill('仅限选中学生的提醒');
    await hit(area(t), '预览提醒');
    await hit(area(t), '分别发送');
    await area(t).getByText('已分别发送 2 条提醒').waitFor();
    check(
      (await state(t)).teacherInbox.filter((x) => x.messages.at(-1)?.text === '仅限选中学生的提醒').length ===
        2,
      'Recipients'
    );
    await hit(area(t), '返回');
    await item(area(t), '汇总最近课堂');
    await hit(area(t), '查看本讲疑问');
    await hit(t.locator('.cu-page:visible'), '返回');
    await area(t).locator('.bd-insight').waitFor();
    await item(area(t), '生成 10');
    await hit(area(t), '带入出题');
    await t.locator('.qa-top').first().waitFor();
    await t.reload({ waitUntil: 'domcontentloaded' });
    await nav(t, '小铃');
    await t.getByLabel('助教班级').selectOption({ index: 1 });
    await t.getByLabel('给小铃发消息').fill('仅当前班的草稿');
    await t.getByLabel('助教班级').selectOption({ index: 2 });
    check(!(await t.getByLabel('给小铃发消息').inputValue()), 'Class scope');
    await t.getByLabel('助教班级').selectOption({ index: 1 });
    check((await t.getByLabel('给小铃发消息').inputValue()) === '仅当前班的草稿', 'Class draft lost');
    await t.getByLabel('给小铃发消息').fill('列出尚未交作业的学生');
    await hit(area(t), '发送');
    await t.locator('.bd-reply .de-copy').first().waitFor({ timeout: 18000 });
    const roster = await t.locator('.bd-reply').innerText();
    check(
      roster.includes(task.title) && roster.includes('未交 ' + unsubmitted.length + ' 人'),
      'Roster count'
    );
    check(
      unsubmitted.every((who) => roster.includes(who.name)),
      'Roster names'
    );
    await nav(s, '小铃');
    await item(area(s), '讲讲我');
    const question = await s.getByLabel('选择错题').inputValue();
    await hit(area(s), '回到原答卷');
    await hit(s.locator('.cu-page:visible'), '返回');
    check((await s.getByLabel('选择错题').inputValue()) === question, 'Wrong answer return');
    await s.getByLabel('给小铃发消息').fill('请解释我错在哪');
    await hit(area(s), '发送');
    await s.locator('.bd-reply').first().waitFor({ timeout: 15000 });
    await hit(area(s), '新对话');
    await hit(area(s), '最近对话');
    await s.locator('.bd-entry').first().click();
    await s.getByText('请解释我错在哪', { exact: true }).first().waitFor();
    check((await s.getByLabel('选择错题').inputValue()) === question, 'History origin');
    await hit(area(s), '新对话');
    await item(area(s), '结合课程资料');
    const file = await s.getByLabel('阅读资料').inputValue();
    await hit(area(s), '打开课程资料');
    await hit(s.locator('.cu-page:visible'), '返回');
    check((await s.getByLabel('阅读资料').inputValue()) === file, 'Resource return');
    const pages = {
      消息通知: ['notifications', ['dnd_schedule', '免打扰时段']],
      通用设置: ['general_settings', ['font_size', '字体大小'], ['storage_cache', '存储空间与缓存']],
      账号与安全: [
        'account_security',
        ['bind_phone', '绑定手机'],
        ['change_password', '修改登录密码'],
        ['devices', '登录设备管理'],
      ],
      隐私与权限: ['privacy', ['permissions', '系统权限管理'], ['privacy_policy', '隐私政策摘要']],
      帮助与反馈: ['help_feedback', ['faq_detail', null], ['feedback_form', '提交意见反馈']],
      关于铃后: [
        'about',
        ['about_features', '功能介绍'],
        ['about_terms', '用户服务协议'],
        ['about_changelog', '版本更新日志'],
      ],
    };
    let count = 0;
    for (const skin of ['晴日', '光序']) {
      await theme(s, skin);
      for (const p of [t, s]) {
        await nav(p, '账户菜单');
        await nav(p, '个人中心');
        await p.locator('.de-identity').waitFor();
        await hit(area(p), '全部设置');
        await item(area(p), p === t ? '评分权重' : '学习目标');
        const verify = async (route) => {
          const detail = p.locator('.de-detail[data-page="' + route + '"] main');
          await detail.waitFor();
          check(
            await detail.evaluate(
              (el) => el.scrollWidth <= el.clientWidth + 2 && el.innerText.trim().length > 2
            ),
            'Settings overflow / empty ' + route
          );
          count++;
        };
        await verify('teaching_rules');
        for (const [label, [parent, ...subs]] of Object.entries(pages)) {
          await item(p.locator('.de-settings aside'), label);
          await verify(parent);
          for (const [child, name] of subs) {
            if (name) await item(p.locator('.de-detail'), name);
            else await p.locator('.acc-faq button').first().click();
            await verify(child);
            await hit(area(p), '返回');
            await p.locator('.de-detail[data-page="' + parent + '"]').waitFor();
          }
        }
      }
    }
    check(!errors.length, errors.join('\n'));
    return (
      '班级通知、成员、查找、私信、模板与草稿、同问、分别提醒、复讲出题、对话和班级隔离，双端双主题设置首页及 ' +
      count +
      ' 次子页检查通过'
    );
  } finally {
    await ctx.close();
  }
}
