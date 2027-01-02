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
  const show = (tab, value) => tab.getByText(value, { exact: true }).first().waitFor();
  const click = (tab, name) => {
    step = '点击 ' + name;
    return button(tab, name).click();
  };
  const fill = (tab, name, value) => {
    step = '填写 ' + name;
    return field(tab, name).fill(value);
  };
  const login = async (identity, widths) => {
    const inbox = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': identity } });
    check(inbox.ok(), '未收到临时测试身份');
    const proof = await inbox.text();
    const tabs = [];
    for (const [width, studio] of widths) {
      const context = await page.context().browser().newContext({ viewport: size(width), reducedMotion: 'reduce' });
      contexts.push(context);
      const tab = await context.newPage();
      tab.setDefaultTimeout(15000);
      tab.on('pageerror', () => issues.push('页面脚本异常'));
      tab.on('request', request => {
        const url = new URL(request.url());
        if (/^\/(auth|academic|materials|lessons|papers)\//.test(url.pathname) && (url.origin !== origin || url.search))
          issues.push('业务请求跨来源或带查询参数');
      });
      tab.on('response', response => {
        const path = new URL(response.url()).pathname;
        if (!/^\/(materials|papers|lessons)\//.test(path)) return;
        events.push(path.split('/').at(-1) + ' ' + response.status());
        if (events.length > 7) events.shift();
        if (path.startsWith('/papers/') && response.ok() && response.headers()['cache-control'] !== 'no-store')
          issues.push('作业响应允许缓存');
      });
      await tab.goto(origin);
      await click(tab, '密码登录');
      if (studio) await tab.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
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
    await tab.screenshot({ path: 'output/playwright/p07-' + name + '-' + width + '.png', fullPage: !overlay, animations: 'disabled' });
  };
  const perform = async (tab, action, trigger) => {
    const path = action.startsWith('/') ? action : '/papers/' + action;
    const [response] = await Promise.all([
      tab.waitForResponse(r => r.url() === origin + path && r.request().method() === 'POST'),
      typeof trigger === 'string' ? click(tab, trigger) : trigger(),
    ]);
    check(response.ok(), action + ' 返回 ' + response.status());
    return response;
  };
  const read = async (tab, action, trigger) => (await perform(tab, action, trigger)).json();
  // Consume a real successful response, then let the web client see only a
  // transport error. The database transaction and authentication are untouched.
  const loseReply = (tab, action) => tab.evaluate(action => {
    const send = window.fetch;
    window.fetch = async (...args) => {
      if (new URL(args[0], location.href).pathname !== '/papers/' + action) return send(...args);
      window.fetch = send;
      const reply = await send(...args);
      if (!reply.ok) return reply;
      await reply.arrayBuffer();
      throw new TypeError('模拟回包丢失');
    };
  }, action);
  const title = '节点电流与电阻测量';
  const original = '并联两条支路电流分别为 0.2 A 和 0.3 A，干路电流是多少？';
  const key = '各支路电流相加，总电流为 0.5 A。';
  const firstGroup = '电气 2401', secondGroup = '自动化 2402';
  const sunnyArt = async (tab, selector) => {
    step = '检查晴日插图 ' + selector;
    const visible = await tab.locator(selector).evaluate(async el => {
      const style = getComputedStyle(el, '::before');
      const url = style.backgroundImage.match(/^url\("(.+)"\)$/)?.[1];
      if (!url || new URL(url).origin !== location.origin || style.display === 'none') return false;
      const image = new Image();
      image.src = url;
      await image.decode();
      return image.naturalWidth > 0 && image.naturalHeight > 0;
    });
    check(visible, '晴日插图未进入联网包 ' + selector);
  };
  const openTask = async tab => {
    // The phone home feed also fetches /papers/tasks for the active group.
    // Wait for it before observing the unfiltered assignment list.
    if (tab.viewportSize().width < 1024) await tab.locator('.mf-feed .mf-row, .mf-feed .mf-empty').first().waitFor();
    const list = await read(tab, 'tasks', () => click(tab.viewportSize().width < 1024 ? tab : tab.locator('.edu-board'), '我的作业'));
    const current = list.items.find(item => item.title === title);
    check(current && list.items.length === 1, '作业数量或课程错误');
    const sunny = tab.viewportSize().width < 1024 && await tab.locator('main[data-theme=sunny]').count();
    if (sunny) {
      await sunnyArt(tab, '.mt-priority');
      await click(tab, '筛选');
      const filters = tab.getByRole('dialog', { name: '筛选作业' });
      await fill(filters, '搜索作业或课程', '节点');
      await field(filters, '任务来源').selectOption('manual');
      await field(filters, '作业状态').selectOption('all');
      await click(filters, '确定');
      await show(tab, '全部状态');
      await button(tab, '打开作业 ' + title).waitFor();
      await click(tab, '清除筛选');
    }
    const book = await read(tab, 'view', '打开作业 ' + title);
    check(book.recipientId === current.recipientId, '打开作业对应的接收记录错误');
    if (sunny) await sunnyArt(tab, '.mt-cover');
    return book;
  };
  try {
    const [pc] = await login('teacher01', [[1440, true]]);
    pc.on('dialog', dialog => dialog.accept());
    stage = '大学语文多份资料选材、追加与审阅';
    await click(pc.locator('.edu-board'), '我的资料');
    const titles = ['散文叙述视角', '第一人称的局限', '视角变化与读者感受'];
    for (const name of titles) {
      await click(pc, '上传资料');
      await field(pc, '选择本机文件').setInputFiles({
        name: name + '.txt', mimeType: 'text/plain', buffer: Buffer.from('大学语文讲义　' + name),
      });
      await fill(pc, '资料名称', name);
      await read(pc, '/materials/upload', '确认上传');
      await button(pc, '按资料出题').waitFor();
      await read(pc, '/materials/list', '返回');
    }
    for (const name of titles.slice(0, 2)) {
      step = '勾选第 ' + (titles.indexOf(name) + 1) + ' 份资料';
      await field(pc, '选择资料 ' + name).check();
    }
    const chosen = await read(pc, '/materials/quiz', '按资料出题');
    check(chosen.items.length === 2, '多选出题遗漏资料');
    await click(pc, '追加资料');
    await field(pc, '追加 ' + titles[2]).check();
    await click(pc, '收起选材');
    await fill(pc, '试卷标题', '大学语文 · 散文的叙述视角');
    await fill(pc, '命题重点', '区分作者和叙述者');
    await fill(pc, '选择题题量', '0');
    await fill(pc, '填空题题量', '0');
    await fill(pc, '简答题题量', '2');
    const generated = await read(pc, 'generate', '生成题目');
    check(generated.questions.length === 2, '生成题量不符');
    await click(pc, '整卷重新生成');
    const revised = await read(pc, 'generate', '重新生成');
    await click(pc, '查看第 2 题');
    await click(pc, '删除第 2 题');
    await click(pc, '编辑第 1 题');
    await fill(pc, '第 1 题标准答案', '叙述者通过有限视角组织故事，不能直接等同于作者。');
    await click(pc, '完成修改');
    await shot(pc, 'materials', 390);
    const chinese = await read(pc, 'save', '保存试卷');
    check(chinese.count === 1 && chinese.questions[0].id === revised.questions[0].id &&
      chinese.source === 'materials' && chinese.materials.length === 3, '重写或删除后题目与资料关联错误');
    await button(pc, '编辑试卷').waitFor();
    await click(pc, '返回来源');
    step = '核对原选中的资料';
    check(await field(pc, '选择资料 ' + titles[0]).isChecked(), '发卷返回资料时选择丢失');
    await click(pc, '返回');

    stage = '课堂复盘、课后巩固稿与原路返回';
    await click(pc, '查看全部课程');
    await pc.getByRole('heading', { name: pc.viewportSize().width>=1024?'我的课程':'全部课程', exact: true }).waitFor();
    // On mobile the home shortcut follows today's subject, which varies by weekday.
    if (pc.viewportSize().width < 1024) {
      await click(pc,'切换课程');
      await click(pc.getByRole('dialog'),'全部课程');
    }
    const group = await read(pc, '/academic/detail', '电路原理 · ' + firstGroup);
    const lesson = await read(pc, '/lessons/start', '开始上课');
    if (pc.viewportSize().width >= 1024) {
      await click(pc, '下课');
      await read(pc, '/lessons/command', () => click(pc.getByRole('dialog'), '仅下课'));
    } else {
      await read(pc, '/lessons/command', '下课');
    }
    await click(pc, '复盘');
    await click(pc, '生成复盘');
    await read(pc, '/lessons/interact', '保存复盘');
    await click(pc, '生成课后巩固');
    await fill(pc, '试卷标题', '电路原理 · 课后巩固');
    // Stay on the phone through recap and review. One short answer in the
    // original test now corresponds to 0/0/1 in the three quota controls.
    await fill(pc, '选择题题量', '0');
    await fill(pc, '填空题题量', '0');
    await fill(pc, '简答题题量', '1');
    const recapDraft = await read(pc, 'generate', '生成 1 题');
    check(recapDraft.questions.length === 1 && recapDraft.questions[0].kind === 'text', '巩固题型或题量有误');
    await click(pc, '编辑第 1 题');
    await fill(pc, '第 1 题标准答案', '从电荷守恒出发分析支路电流。');
    await click(pc, '完成');
    const recap = await read(pc, 'save', '保存试卷');
    check(recap.lessonId === lesson.id && recap.source === 'lesson', '课后巩固未关联课堂');
    await button(pc, '编辑试卷').waitFor();
    await click(pc, '返回来源');
    await button(pc, '生成课后巩固').waitFor();
    await click(pc, '返回');

    stage = '从班级进入手动命题、排序和整卷审阅';
    await pc.setViewportSize(size(1440));
    await read(pc, 'catalog', '班级作业');
    await click(pc, '新建练习');
    await fill(pc, '试卷标题', title);
    await fill(pc, '作答时长', '45');
    await fill(pc, '命题重点', '电流守恒与测量依据');
    await field(pc, '选做拓展').check();
    await click(pc, '手动命题');
    await fill(pc, '第 1 题题干', '依据欧姆定律分析测量结果。');
    await click(pc, '第 1 题添加小问');
    await fill(pc, '第 1 题小问 1', '请说明所用公式和适用条件。');
    await click(pc, '第 1 题添加小问');
    await fill(pc, '第 1 题小问 2', '给出一种误差来源。');
    await fill(pc, '第 1 题标准答案', '温度不变时由电压与电流的比值求电阻，并考虑仪表内阻。');
    await fill(pc, '第 1 题评分标准', '适用条件和误差分析各 5 分。');
    await fill(pc, '第 1 题选做拓展', '如何通过多次测量减小随机误差？');
    await click(pc, '添加题目');
    await field(pc, '第 2 题题型').selectOption('choice');
    await fill(pc, '第 2 题题干', '理想电流表应如何连接？');
    await fill(pc, '第 2 题选项 A', '串联');
    await fill(pc, '第 2 题选项 B', '并联');
    await field(pc, '第 2 题标准答案').selectOption('串联');
    await click(pc, '上移第 2 题');
    await click(pc, '添加题目');
    await field(pc, '第 3 题题型').selectOption('blank');
    await fill(pc, '第 3 题题干', original);
    await fill(pc, '第 3 题标准答案', key);
    const saved = await read(pc, 'save', '保存试卷');
    check(saved.count === 3 && saved.minutes === 45 && saved.extension && saved.questions[0].kind === 'choice' &&
      saved.questions[1].parts.length === 2 && saved.source === 'manual', '题型、顺序或试卷设置丢失');
    await button(pc, '选择班级').waitFor();
    await shot(pc, 'review', 1440);

    stage = '整批预检、分班截止与发放回包丢失';
    const catalog = await read(pc, 'catalog', '选择班级');
    check(await field(pc, '选择 ' + firstGroup).isChecked(), '没有默认选择当前班级');
    await click(pc, '全选');
    check(await field(pc, '选择 ' + secondGroup).isChecked(), '全选未包含第二个班');
    await click(pc, '取消全选');
    for (const name of [firstGroup, secondGroup]) await field(pc, '选择 ' + name).check();
    const date = days => new Date(Date.parse(catalog.serverTime) + (days * 24 + 8) * 3600000).toISOString().slice(0, 16);
    await fill(pc, '截止时间 ' + firstGroup, date(2));
    await fill(pc, '截止时间 ' + secondGroup, date(3));
    await read(pc, 'catalog', '重新读取班级');
    check(await field(pc, '截止时间 ' + firstGroup).inputValue() === date(2) &&
      await field(pc, '截止时间 ' + secondGroup).inputValue() === date(3), '刷新名单后丢失分班截止时间');
    const preview = await read(pc, 'preview', '整批预检');
    check(preview.targets.length === 2 && preview.total === 4 && preview.targets.find(t => t.groupId === group.id)?.count === 3 &&
      preview.targets[0].dueAt !== preview.targets[1].dueAt, '预检名单或截止时间异常');
    await click(pc, '修改班级与时间');
    // Returning from desktop preflight to the mobile class picker must
    // preserve both recipients and dates. The phone preflights on entry.
    const phonePlan = await read(pc, 'preview', () => pc.setViewportSize(size(320)));
    check(phonePlan.total === preview.total && phonePlan.targets.length === preview.targets.length &&
      preview.targets.every(a => phonePlan.targets.some(b =>
        a.groupId === b.groupId && a.count === b.count && a.dueAt === b.dueAt)), '手机预检改变了发放范围或分班截止时间');
    await button(pc, '确认发放 · 2 班 4 人').waitFor();
    await shot(pc, 'targets', 320);
    await click(pc, '确认发放 · 2 班 4 人');
    await button(pc, '确认发放').waitFor();
    await shot(pc, 'preview', 1024);
    await loseReply(pc, 'publish');
    const first = await perform(pc, 'publish', '确认发放');
    const retry = await perform(pc, 'publish', '重试本次发放');
    const delivered = await retry.json();
    check((await first.json()).assignmentId === delivered.assignmentId && delivered.recipients.length === 4 &&
      first.request().headers()['idempotency-key'] && first.request().headers()['idempotency-key'] ===
      retry.request().headers()['idempotency-key'], '发放重试未复用请求或名单重复');
    await click(pc, '返回来源');
    await button(pc, '查看发放 ' + title).waitFor();

    stage = '更新题库后重新核对已发原题';
    await click(pc, '题库');
    await read(pc, 'paper', '打开试卷 ' + title);
    await click(pc, '编辑试卷');
    await click(pc, '查看第 3 题');
    await click(pc, '编辑第 3 题');
    await fill(pc, '第 3 题题干', '修改后的题库题干');
    await fill(pc, '第 3 题标准答案', '修改后的标准答案');
    await click(pc, '完成修改');
    await click(pc, '查看第 2 题');
    await click(pc, '编辑第 2 题');
    await fill(pc, '第 2 题选做拓展', '修改后的拓展问题');
    const updated = await read(pc, 'save', '保存试卷');
    check(updated.revision === 2 && updated.versionId !== saved.versionId, '更新题库未生成新版本');
    await click(pc, '返回来源');
    await click(pc, '已发作业');
    const issued = await read(pc, 'assignment', '查看发放 ' + title);
    check(issued.paper.versionId === saved.versionId && issued.paper.questions[2].answer === key &&
      issued.paper.questions[1].extension === saved.questions[1].extension, '题库修改覆盖已发卷');
    await pc.getByText('查看已发原题', { exact: true }).click();
    await click(pc, '第 3 题');
    await show(pc, original);
    await shot(pc, 'frozen', 1440);
    await click(pc, '返回发放详情');

    stage = '手机接收、计时和另一班隔离';
    const [mobile, desktop] = await login('student01', [[390, false], [1024, true]]);
    const [peer] = await login('student04', [[320, true]]);
    const received = await openTask(mobile);
    const other = await openTask(peer);
    check(other.assignmentId === received.assignmentId && received.groupId === group.id &&
      other.dueAt !== received.dueAt && other.name === secondGroup && !received.questions.length, '分班截止或开始前题面错误');
    check(received.questionKinds?.join(',') === 'choice,text,blank' && !JSON.stringify(received).includes(original),
      '开答前答题卡题型顺序不符，或提前显示题面');
    await show(mobile, '0 / 3 已答');
    await shot(mobile, 'information', 390);
    await click(mobile, '更多');
    const options = mobile.getByRole('dialog', { name: '作业选项' });
    await options.getByText(firstGroup, { exact: false }).waitFor();
    check(!await button(options, '切换外观').count(),'作业选项不应出现换肤');
    const unopened = await read(mobile, 'view', '刷新状态');
    check(!unopened.startedAt && !unopened.questions.length, '作业选项刷新后错误开答');
    const otherBook = await read(peer, 'start', '开始作答');
    check(otherBook.drafts.length === 0, '第二班作答初始值错误');
    const attempt = await read(mobile, 'start', '开始作答');
    check(attempt.questions.length === 3 && attempt.questions[2].prompt === original &&
      attempt.questions.every(q => !('rubric' in q) && !('answer' in q)) &&
      !JSON.stringify(attempt).includes(key), '学生看到新版题目或标准答案');
    await mobile.getByRole('timer').waitFor();
    await shot(mobile, 'choice', 390);
    await click(mobile, '选项 A');
    await show(mobile, '草稿已保存');
    const swipe = async (target, dx, dy = 0) => {
      const point = { pointerType:'touch', isPrimary:true, pointerId:7, button:0, clientX:dx < 0 ? 290 : 60, clientY:300 };
      await target.dispatchEvent('pointerdown', point);
      const end = { ...point, clientX:point.clientX + dx, clientY:point.clientY + dy };
      await target.dispatchEvent('pointermove', end);
      await target.dispatchEvent('pointerup', end);
    };
    const card = mobile.locator('.sp-question');
    const active = async n => check(await card.getAttribute('aria-label') === '第 '+n+' 题作答', '滑动翻题位置有误');
    await swipe(card, 180);
    await active(1);
    await swipe(card, -180, 240);
    await active(1);
    await swipe(card, -180);
    await active(2);
    await swipe(card, 180);
    await active(1);
    await click(mobile, '下一题');
    await click(mobile, '第 1 小问');
    const long = '在温度恒定的欧姆电阻上，电压与电流成正比。\n'.repeat(120);
    await fill(mobile, '简答作答', long);
    await swipe(field(mobile, '简答作答'), -180);
    await active(2);
    await swipe(card, -180);
    await active(3);
    await swipe(card, -180);
    await active(3);
    await swipe(card, 180);
    await active(2);
    await click(mobile, '第 1 小问');
    check(await field(mobile, '简答作答').inputValue() === long, '翻题清除了小问草稿');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
    await field(mobile, '答题图片').setInputFiles({ name: 'answer.png', mimeType: 'image/png', buffer: png });
    await show(mobile, '草稿已保存');
    await mobile.getByAltText('答题图片 1').waitFor();
    await click(mobile, '返回');
    await show(mobile, '1 / 3 已答');
    await click(mobile, '继续作答');
    await active(2);
    await click(mobile, '第 1 小问');
    check(await field(mobile, '简答作答').inputValue() === long, '从详情继续作答后小问草稿丢失');
    await mobile.getByAltText('答题图片 1').waitFor();

    stage = '本机存储已满、离线离开确认、保存失败与漏答检查';
    // This tab stays unable to persist in Web Storage for the rest of the
    // test. Offline text should remain in memory and sync to the API later.
    check(await mobile.evaluate(() => {
      Storage.prototype.setItem = () => { throw new DOMException('存储已满', 'QuotaExceededError'); };
      try { localStorage.setItem('quota-probe', ''); } catch (error) { return error.name === 'QuotaExceededError'; }
      return false;
    }), '未能模拟存储配额耗尽');
    await mobile.context().setOffline(true);
    await mobile.getByText(/当前离线/).waitFor();
    await click(mobile, '第 2 小问');
    const short = '电流表内阻会影响测量值。';
    await fill(mobile, '简答作答', short);
    await show(mobile, '待同步 · 仅本页保留');
    check(await mobile.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))),
      '未同步的作答缺少页面刷新保护');
    let warned = false;
    mobile.once('dialog', async dialog => { warned = dialog.message().includes('离开后会丢失'); await dialog.dismiss(); });
    await click(mobile, '返回');
    check(warned && await field(mobile, '简答作答').inputValue() === short, '离开确认未保留本地草稿');
    await mobile.route(origin + '/papers/draft', route => route.fulfill({
      status: 503, json: { code: 'SERVICE_UNAVAILABLE', message: '暂时无法保存，请重试。' },
    }), { times: 1 });
    await mobile.context().setOffline(false);
    await button(mobile, '重试保存').waitFor();
    check(await field(mobile, '简答作答').inputValue() === short, '保存失败清除了输入');
    await read(mobile, 'draft', '重试保存');
    await click(mobile, '答题卡');
    await show(mobile, '答题卡（2/3）');
    await click(mobile, '检查并提交');
    await mobile.getByRole('dialog').getByText('还有 1 题未答', { exact: true }).waitFor();
    await button(mobile.getByRole('dialog'), '第 3 题').waitFor();
    await shot(mobile, 'missing', 320);
    await click(mobile, '返回作答');

    stage = '另一设备回读小问与图片、并发编辑';
    const recovered = await openTask(desktop);
    check(recovered.drafts.length === 3 && recovered.drafts.some(d => d.body === long && d.fileIds.length === 1) &&
      recovered.drafts.some(d => d.body === short), '换设备后文本或图片不一致');
    if (await button(desktop, '展开题卡').count()) await click(desktop, '展开题卡');
    await click(desktop, '第 2 题');
    await click(desktop, '第 1 小问');
    check(await field(desktop, '简答作答').inputValue() === long, '长答案未完整恢复');
    await desktop.getByAltText('答题图片 1').waitFor();
    await shot(desktop, 'recovered', 1024);
    await click(desktop, '第 2 小问');
    await fill(desktop, '简答作答', '还应考虑电压表的分流。');
    await show(desktop, '草稿已保存');
    await fill(mobile, '简答作答', '应考虑电流表内阻的影响。');
    await click(mobile, '采用云端草稿');
    check(await field(mobile, '简答作答').inputValue() === '还应考虑电压表的分流。', '并发草稿未正确合并');
    await click(mobile, '第 3 题');
    await fill(mobile, '填空作答', '0.5 A');
    await click(mobile, '检查并提交');
    await show(mobile, '已答完全部 3 题。');

    stage = '确认期间另一设备改动，阻止使用旧快照交卷';
    let submissions = 0;
    mobile.on('request', r => { if (r.url() === origin + '/papers/submit') submissions++; });
    const finalText = '还应考虑电压表分流和电流表内阻。';
    await read(desktop, 'draft', () => fill(desktop, '简答作答', finalText));
    await click(mobile, '确认交卷');
    await show(mobile, '另一台设备更新了作答，请重新检查后再交卷。');
    check(submissions === 0, '确认期间的远端编辑没有阻止旧版交卷');
    await click(mobile, '第 2 题');
    await click(mobile, '第 2 小问');
    check(await field(mobile, '简答作答').inputValue() === finalText, '重新核对时未读取另一设备的改动');
    await click(mobile, '答题卡');
    await show(mobile, '答题卡（3/3）');
    await click(mobile, '检查并提交');
    await show(mobile, '已答完全部 3 题。');

    stage = '交卷成功后丢回包，查询原回执';
    await loseReply(mobile, 'submit');
    const submitted = await read(mobile, 'submit', '确认交卷');
    const lookedUp = await read(mobile, 'view', '查询回执');
    check(submissions === 1 && submitted.receipt?.id && lookedUp.receipt?.id === submitted.receipt.id &&
      lookedUp.receipt.submittedAt === submitted.receipt.submittedAt, '回执重查不一致或重复交卷');
    await show(mobile, lookedUp.receipt.id);
    await shot(mobile, 'receipt', 390);

    stage = '专注写作、原题和小问拓展、回读原卷';
    await click(mobile, '查看答卷');
    await click(mobile, '第 2 题');
    await click(mobile, '第 2 小问');
    await show(mobile, finalText);
    check(!await field(mobile, '简答作答').count(), '已交答卷仍可编辑');
    await click(mobile, '返回');
    await show(mobile, lookedUp.receipt.id);
    await click(mobile, '去做拓展');
    await click(mobile, '原题');
    await fill(mobile, '拓展作答', '多次测量后取平均值。');
    await show(mobile, '笔记已保存');
    await click(mobile, '第 1 小问');
    await mobile.locator('.writing-paper').getByRole('button', { name: '展开专注书写' }).click();
    await mobile.getByRole('heading', { name: '专注书写' }).waitFor();
    const note = '测量时保持温度稳定，检查仪表校零。'.repeat(80);
    await fill(mobile, '拓展作答', note);
    await mobile.locator('.ms-notes[data-focus=true]').getByText('笔记已保存', { exact: true }).waitFor();
    await shot(mobile, 'notes', 390);
    await click(mobile, '收起');
    check(await field(mobile, '拓展作答').inputValue() === note, '退出专注书写后拓展笔记丢失');
    await click(mobile, '完成返回');
    await show(mobile, lookedUp.receipt.id);
    await read(mobile, 'tasks', '返回');
    const final = await read(mobile, 'view', '打开作业 ' + title);
    check(final.drafts.some(d => d.extension && d.part === 1 && d.body === note) &&
      final.drafts.some(d => d.extension && !d.part && d.body === '多次测量后取平均值。') &&
      final.drafts.some(d => !d.extension && d.part === 1 && d.body === long) &&
      final.drafts.some(d => !d.extension && d.part === 2 && d.body === finalText) &&
      final.receipt.id === submitted.receipt.id, '拓展覆盖原卷或回执发生变化');
    await click(peer, '作答选项');
    const untouched = await read(peer, 'view', '刷新状态');
    check(!untouched.receipt && !untouched.drafts.length, '同卷另一班学生看到了他人作答');
    const latest = await read(pc, 'assignment', '刷新名单');
    check(latest.submitted === 1 && latest.recipients.filter(r => r.submittedAt).length === 1, '教师接收名单与回执不符');
    check(!issues.length, issues[0]);
    return 'P07 联网通过。大学语文多资料命题、课堂巩固、电路原理双班发放、刷新保留各班截止时间、历史卷与名单、离线和换设备、本机存储已满与保存失败、离开保护、图片与长文、草稿冲突、漏答、交卷前并发修改、交卷丢包后查回执和拓展，覆盖四个会话、双主题及四种宽度。';
  } catch (error) {
    const reason = error?.name === 'TimeoutError' ? '超时' : '失败';
    throw Error('P07 浏览器验收' + reason + ' · ' + stage + ' · ' + step + ' · ' + events.join(' / '));
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
}
