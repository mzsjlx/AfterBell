async page => {
  // The harness supplies a new PostgreSQL database and a single-use inbox for each identity.
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const contexts = [];
  const issues = [];
  const events = [];
  let stage = '登录', step = '', lessonId, pc;
  const check = (pass, reason) => {
    if (!pass) { step = reason; throw Error(); }
  };
  const button = (tab, name) => tab.getByRole('button', { name, exact: typeof name === 'string' });
  const field = (tab, name) => tab.getByLabel(name, { exact: true });
  const click = (tab, name) => {
    step = '点击 ' + name;
    return button(tab, name).click();
  };
  const show = (tab, text) => {
    step = '等待显示';
    return tab.getByText(text, { exact: true }).first().waitFor();
  };
  const fill = (tab, name, text) => {
    step = '填写 ' + name;
    return field(tab, name).fill(text);
  };
  const login = async (account, width, studio = false) => {
    const context = await page.context().browser().newContext({
      viewport: { width, height: width > 700 ? 960 : 844 }, reducedMotion: 'reduce',
    });
    contexts.push(context);
    const tab = await context.newPage();
    tab.setDefaultTimeout(15000);
    tab.on('dialog', d => d.accept());
    tab.on('pageerror', () => issues.push('页面脚本异常'));
    tab.on('response', r => {
      const path = new URL(r.url()).pathname;
      if (!/^\/lessons\/(interact|list|detail|watch|start|check-in|command)$/.test(path)) return;
      events.push(account + ' ' + path.slice(9) + ' ' + r.status());
      if (events.length > 6) events.shift();
    });
    tab.on('request', request => {
      const url = new URL(request.url());
      if (/^\/(auth|academic|lessons)\//.test(url.pathname) && (url.origin !== origin || url.search))
        issues.push('业务请求带查询参数或跨来源');
    });
    await tab.goto(origin);
    await click(tab, '密码登录');
    if (studio) await tab.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
    const inbox = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': account } });
    check(inbox.ok(), '仅可使用临时测试身份');
    await fill(tab, '账号', account);
    await fill(tab, '密码', await inbox.text());
    await field(tab, '已阅读并同意体验须知').check();
    await click(tab, '登录');
    await tab.locator('main[data-state="signed-in"][data-theme="' + (studio ? 'studio' : 'sunny') + '"]').waitFor();
    if (account === 'schooladmin01') return tab;
    await click(tab, '查看全部课程');
    await tab.getByRole('heading', { name: tab.viewportSize().width>=1024?'我的课程':'全部课程', exact: true }).waitFor();
    await click(tab, '电路原理 · 电气 2401');
    await tab.getByRole('heading', { name: '课程详情', exact: true }).waitFor();
    await show(tab, '明理楼 301');
    return tab;
  };
  // Wait for committed versions on the participants' actual pages. A second
  // write must not race a slower watch response from the first one.
  const rendered = async (tab, state) => {
    step = '等待课堂版本 ' + state.version;
    await tab.waitForFunction(version =>
      Number(document.querySelector('.ls-room, .st-journal-entry, .ptj-detail[data-version], .psj-detail[data-version]')?.dataset.version) >= version, state.version, { timeout: 18000 });
  };
  const act = async (tab, name, endpoint = 'interact', trigger) => {
    step = '等待按钮 ' + name;
    if (!trigger) await button(tab, name).waitFor();
    const [reply] = await Promise.all([
      tab.waitForResponse(r => r.url() === origin + '/lessons/' + endpoint && r.request().method() === 'POST'),
      trigger ? trigger() : click(tab, name),
    ]);
    check(reply.ok(), name + ' 返回 ' + reply.status());
    check(reply.headers()['cache-control'] === 'no-store', '响应允许缓存');
    const view = await reply.json();
    if (endpoint === 'list') {
      check(view.items.every(item=>!('roster' in item || 'code' in item)), '学生历史暴露名单或签到口令');
      return view;
    }
    check(view.id && (!lessonId || lessonId === view.id) && view.eventId && view.version, '课次或事件字段异常');
    if (tab !== pc) check(!('roster' in view || 'code' in view), '学生取得出勤名单或签到口令');
    await rendered(tab, view);
    return view;
  };
  const shot = async (tab, name, width) => {
    step = '截图 ' + name;
    await tab.setViewportSize({ width, height: width > 700 ? 950 : 844 });
    await tab.mouse.move(0, 0);
    await tab.locator('main > .message').waitFor({ state:'hidden' });
    await tab.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0,0);
      document.querySelectorAll('textarea').forEach(el => { el.scrollTop = 0; });
    });
    const safe = await tab.evaluate(() =>
      !document.querySelector('[data-lesson-code],.edu-code,code,input[type=password],input[aria-label="四位签到口令"]'));
    check(safe, '拒绝拍摄敏感字段');
    const fits = await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('button,select,textarea,input')].filter(el => el.offsetWidth).every(el => {
        const box = el.getBoundingClientRect();
        return box.left >= -1 && box.right <= innerWidth + 1;
      }));
    check(fits, name + ' 横向溢出');
    await tab.screenshot({ path:'output/playwright/p05-' + name + '-' + width + '.png', fullPage:true, animations:'disabled' });
  };
  const project = async name => {
    const quiz = name === '投影题面';
    const dialog = pc.getByRole('dialog');
    if (quiz) {
      const windows = pc.context().pages().length;
      await click(pc,name);
      await button(dialog,'确认投影').waitFor();
      check(pc.context().pages().length === windows,'确认前已打开题面投影');
    }
    step = '打开独立窗口';
    const [popup] = await Promise.all([
      pc.waitForEvent('popup'), quiz ? click(dialog,'确认投影') : click(pc,name),
    ]);
    popup.setDefaultTimeout(12000);
    await pc.bringToFront();
    return popup;
  };
  const privateDisplay = async popup => {
    step = '投影字段最小化';
    const body = await popup.locator('body').textContent();
    check(!/林清晏|谢明川|沈知行|许嘉宁|202401|签到名单|共用两端节点|比较电位差|各处的电流都相同/.test(body), '投影端显示名册或学生原文');
    check(!await popup.locator('input,textarea,.ls-room,[data-state="signed-in"]').count(), '投影加载了教师操作页面');
    check(await popup.evaluate(() => !window.opener), '投影端保留教师窗口引用');
  };
  const standby = async (popup, previous) => {
    await show(popup, '等待投影');
    await privateDisplay(popup);
    const content = await popup.locator('body').textContent();
    check(!content.replace(/\s/g, '').includes(previous.replace(/\s/g, '')), '待机状态残留上一次展示');
  };
  try {
    pc = await login('teacher02', 1440, true);
    const a = await login('student01', 390);
    const b = await login('student03', 320, true);
    stage = '开课和独立投影';
    const start = await act(pc, '开始上课', 'start');
    lessonId = start.id;
    // Replace the first popup's external guard with an empty script. Requests
    // from about:blank can start before Playwright attaches a route to it.
    await pc.evaluate(() => {
      const open = window.open;
      window.open = function (...args) {
        window.open = open;
        const popup = open.apply(window, args);
        const head = popup.document.head;
        const append = head.append.bind(head);
        head.append = (...nodes) => {
          for (const node of nodes) {
            if (node.tagName === 'SCRIPT' && node.src.includes('projection-watch')) {
              node.src = 'data:text/javascript,void%200';
            }
          }
          append(...nodes);
        };
        return popup;
      };
    });
    const unavailable = await project('投影口令');
    step = '确认未启动保护时不展示口令';
    await pc.getByText('投影保护未就绪，请重试').waitFor();
    await standby(unavailable, start.code);
    await unavailable.close();
    const codeWindow = await project('投影口令');
    await codeWindow.waitForFunction(value => document.body.textContent.replace(/\s/g,'').includes(value), start.code);
    await privateDisplay(codeWindow);
    const rotated = await act(pc, '更换口令', 'command');
    check(rotated.code && rotated.code !== start.code, '换码无效');
    await standby(codeWindow, start.code);
    await codeWindow.close();

    stage = '两位学生签到';
    for (const tab of [a,b]) {
      await act(tab, '进入课堂', 'detail');
      await fill(tab, '四位签到口令', rotated.code);
      const signed = await act(tab, '确认签到', 'check-in');
      check(signed.status === 'present', '签到失败');
      await rendered(pc, signed);
    }
    const closed = await act(pc, '关闭签到', 'command');
    check(closed.present === 2 && !closed.code, '关闭签到状态异常');
    await Promise.all([rendered(a,closed),rendered(b,closed)]);

    const panels = async name => Promise.all([pc,a,b].map(async tab => {
      if (tab===pc) {
        await click(tab.locator('.ia-tools'), name==='抢答' || name==='反馈' ? '互动' : name);
        if (name==='反馈') await click(tab,'反馈');
        return;
      }
      await click(tab,{抢答:'互动',反馈:'互动',复盘:'小结',快问:'快答'}[name]);
      if(name==='反馈') await click(tab,'反馈');
    }));
    const submit = async (tab, name) => {
      const reply = await act(tab,name);
      if (tab !== pc) await rendered(pc,reply);
      return reply.activity;
    };
    const latest = activity => activity.rounds.at(-1);
    stage = '举手撤回、重新申请、批准和确认';
    await panels('抢答');
    await submit(pc,'开始抢答');
    await submit(a,'举手抢答');
    await submit(a,'撤回举手');
    check(!await button(pc,'批准抢答 林清晏').count(), '撤回后仍允许批准');
    await submit(a,'举手抢答');
    const approval = await submit(pc,'批准抢答 林清晏');
    check(latest(approval).responses.some(r => r.status === 'approved'), '批准状态未保存');
    const confirmed = await submit(a,'确认回答');
    check(latest(confirmed).responses.some(r => r.status === 'confirmed'), '学生确认未保存');
    const annotated = await act(pc,'评价','interact',() => field(pc,'评价 林清晏').selectOption('流畅'));
    check(latest(annotated.activity).responses.some(r => r.label === '流畅' && r.points === 0),
      '描述性评价被当作额外加分');
    await field(pc,'点名学生').selectOption({ label:'谢明川 · 20240171' });
    await submit(pc,'指定点名');
    await submit(b,'确认回答');
    await submit(pc,'结束抢答');
    await submit(pc,'开始抢答');
    const picked = latest(await submit(pc,'随机点名')).responses.find(r => r.status === 'approved');
    check(picked && ['林清晏','谢明川'].includes(picked.name),'随机点名选中未到学生');
    await submit(picked.name === '林清晏' ? a : b,'确认回答');
    await submit(pc,'结束抢答');

    stage = '快问一与题面投影';
    await panels('快问');
    const prompt = '并联电路中，各支路的电压有什么关系？';
    const answer = '各支路共用两端节点，因此电压相等。';
    const another = '比较电位差，两条支路读数一致。';
    await fill(pc,'快问题面',prompt);
    const round1 = latest(await submit(pc,'发出快问'));
    const screen = await project('投影题面');
    await show(screen,prompt);
    check(await screen.locator('[data-quiz]').textContent() === prompt,'首轮投影题面不符');
    await privateDisplay(screen);
    await fill(a,'我的回答','各支路的电压相等。');
    const draft = latest(await submit(a,'提交快答'));
    await click(a,'修改快答');
    await fill(a,'我的回答',answer);
    const edited = latest(await submit(a,'提交快答'));
    check(edited.id === round1.id && edited.responses.length === 1 &&
      edited.responses[0].answer === answer && edited.responses[0].revision > draft.responses[0].revision,
      '同轮修改未产生正确版本');
    await fill(b,'我的回答',another);
    const other = latest(await submit(b,'提交快答'));
    check(other.responses.length === 1 && other.responses[0].answer === another, '学生回答串人');
    await privateDisplay(screen);
    const unsent = '如果考虑导线电阻，还需要单独分析。';
    await click(a,'修改快答');
    await fill(a,'我的回答',unsent);
    const collection = await act(pc,'收卷');
    const collected = latest(collection.activity);
    check(collected.closedAt && collected.count === 2 && collected.responses.length === 2 &&
      collected.responses.some(r => r.answer === answer) && collected.responses.some(r => r.answer === another),
      '收卷后教师记录数量或版本异常');
    await standby(screen,prompt);
    await screen.close();
    await rendered(a, collection);
    await a.locator('.ia-draft').getByText(unsent, { exact: true }).waitFor();
    await show(a,answer);
    await show(a,unsent);
    check(!await button(a,'修改快答').count(), '收卷仍可修改');
    await shot(a,'draft',390);
    stage = '按原回答加分与撤销';
    const pointsFor = state => latest(state).responses.find(r => r.answer === answer)?.points;
    check(pointsFor(await submit(pc,'加分 林清晏')) === 1,'加分结果有误');
    check(pointsFor(await submit(pc,'撤分 林清晏')) === 0,'撤销加分未归零');
    await shot(pc,'answers',1440);

    stage = '第二轮快问与投影断线';
    const prompt2 = [
      '串联电路中，流过每个元件的电流有什么关系？',
      '比较各处的电流', 'A. 依次变大', 'B. 依次变小', 'C. 都一样',
      'D. 取决于电阻', '请选择一项', '并说明理由。',
    ].join('\n');
    await click(pc,'新问题');
    await fill(pc,'快问题面',prompt2);
    const round2 = latest(await submit(pc,'发出快问'));
    check(round2.id !== round1.id && round2.count === 0, '新轮混入上一轮回答');
    await show(a,prompt2);
    const projector = await project('投影题面');
    await show(projector,prompt2);
    // A short question can still take eight lines. Check both shrinking and growing.
    for (const [width,height] of [[1920,1080],[1366,768],[1024,768]]) {
      await projector.setViewportSize({width,height});
      await projector.waitForFunction(prompt => {
        const title = document.querySelector('[data-projection-title]');
        const text = document.querySelector('[data-quiz]');
        return text?.textContent === prompt && title?.getBoundingClientRect().top >= 0 &&
          text.getBoundingClientRect().bottom <= innerHeight + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          document.documentElement.scrollHeight <= innerHeight + 1;
      },prompt2);
    }
    await privateDisplay(projector);
    await pc.context().setOffline(true);
    try {
      await standby(projector,prompt2);
      await shot(projector,'standby',1024);
    } finally {
      await pc.context().setOffline(false);
      await projector.close();
      await pc.bringToFront();
    }
    const nextAnswer = '串联电路中各处的电流都相同。';
    await fill(b,'我的回答',nextAnswer);
    const quiz = await submit(b,'提交快答');
    check(latest(quiz).id === round2.id && latest(quiz).responses[0].answer === nextAnswer &&
      quiz.rounds.find(r => r.id === round1.id)?.responses[0]?.answer === another &&
      !JSON.stringify(quiz).includes(answer), '轮次或学生原文串联');
    const final = latest(await submit(pc,'收卷'));
    check(final.id === round2.id && final.closedAt && final.count === 1,'第二轮收卷异常');

    stage = '无反馈复盘与课堂提问';
    await click(pc,'复盘');
    await click(pc,'生成复盘');
    const summary = field(pc,'复盘内容');
    check((await summary.inputValue()).includes('暂无'), '无反馈时填入推算值');
    await shot(pc,'no-feedback',1440);
    await click(pc,'保留草稿');
    await panels('反馈');
    await submit(a,'刚刚好');
    const pace = await submit(a,'太快了');
    const current = pace.feedback.at(-1);
    check(current.fast === 1 && current.good === 0 && current.slow === 0,'重复提交反馈被多计');
    const question = '两个元件交换位置会影响电流吗？';
    await fill(a,'我的问题',question);
    const asked = await submit(a,'提交问题');
    check(asked.questions.some(q => q.own && q.body === question && q.round === round2.round),'提问未关联成员');
    await show(b,question);
    const voted = await submit(b,'同问');
    check(voted.questions.some(q => q.body === question && q.voted),'同问状态丢失');
    const resolved = await submit(pc,'标记已讲');
    check(resolved.questions.find(q => q.body === question)?.resolved,'标记已讲未生效');
    await b.locator('small').filter({ hasText:/已讲\s*·\s*1 人同问/ }).waitFor();
    await field(b,'匿名提问').check();
    await fill(b,'我的问题','如果其中一个元件短路，另一个元件会怎样？');
    const anonymous = (await submit(b,'提交问题')).questions.find(q => q.anonymous);
    check(anonymous?.author === '匿名同学' && !JSON.stringify(anonymous).includes('谢明川'),
      '匿名提问仍带姓名');
    await show(pc,'匿名同学');
    await shot(b,'feedback',320);

    stage = '复盘保存失败后重试与重复保存';
    await panels('复盘');
    await click(pc,'编辑复盘');
    await click(pc,'重新生成');
    const content = (await summary.inputValue()).trim();
    check(content && !content.includes(answer) && !content.includes(another), '复盘公开文本出现作答原文');
    check(content.split('第 ' + round2.round + ' 轮').at(-1).includes('疑问 2 条，已讲 1 条'), '复盘遗漏本轮疑问或统计有误');
    // Simulate a failed archive write only in the teacher context. The draft
    // must remain editable and no success state should be invented.
    const attempts = [];
    pc.on('request', request => {
      if (request.url() === origin + '/lessons/interact') attempts.push(request.headers()['idempotency-key']);
    });
    await pc.route(origin + '/lessons/interact', route => route.fulfill({
      status:503, json:{code:'SERVICE_UNAVAILABLE',message:'复盘保存失败，请重试。'},
    }), { times:1 });
    const [failure] = await Promise.all([
      pc.waitForResponse(r => r.url() === origin + '/lessons/interact'),
      click(pc,'保存复盘'),
    ]);
    check(failure.status() === 503, '未触发模拟保存失败');
    await show(pc.getByRole('dialog'),'复盘还没有保存');
    check((await summary.inputValue()).trim() === content,'失败后复盘草稿丢失');
    const firstSave = await submit(pc,'重新保存');
    check(firstSave.recap?.summary === content,'重试未保存草稿');
    check(attempts.length === 2 && attempts[0] && attempts[0] === attempts[1],'复盘失败重试没有复用防重标识');
    const unique = '下次课将用实验验证串并联规律。';
    await click(pc,'编辑复盘');
    await fill(pc,'复盘内容',content + '\n' + unique);
    const updated = await submit(pc,'保存复盘');
    check(updated.recap.revision > firstSave.recap.revision && updated.recap.summary.includes(unique),
      '重新保存未更新同一份复盘');
    check(attempts[2] && attempts[2] !== attempts[1],'复盘内容更改后仍复用旧请求标识');
    await shot(pc,'recap',1024);

    stage = '个人收藏和两位同学的小结';
    const own = await submit(a,'收藏本节');
    check(own.saved && JSON.stringify(own).includes(answer) && !JSON.stringify(own).includes(another),
      '个人小结包含他人原文或收藏未保存');
    await button(a,'取消收藏').waitFor();
    await button(b,'收藏本节').waitFor();
    await shot(a,'saved',390);
    await click(pc,'下课');
    const ended = await act(pc,'仅下课','command');
    check(ended.endedAt && ended.activity.recap.summary.includes(unique),'归档复盘丢失');
    await Promise.all([rendered(a,ended),rendered(b,ended)]);

    stage = '教师按月份、教学班与课型核对复盘';
    await click(pc,'返回');
    await click(pc,'课堂记录');
    const history = button(pc,/^查看课堂记录/);
    await history.waitFor();
    const group = field(pc,'筛选教学班');
    check(await group.inputValue() === start.groups[0].id,'班级页未定位所属教学班');
    await field(pc,'筛选课型').selectOption('实验课');
    await show(pc,'暂无课堂记录');
    await field(pc,'筛选课型').selectOption(updated.recap.kind);
    await history.waitFor();
    await fill(pc,'筛选月份','2000-01');
    await show(pc,'暂无课堂记录');
    const month = new Date(Date.parse(start.startedAt) + 8 * 3600000).toISOString().slice(0,7);
    await fill(pc,'筛选月份',month);
    await history.waitFor();
    check(await history.count() === 1,'重复保存生成了多份复盘');

    stage = 'U06.2 教学手记、零同频和历次快问';
    await pc.setViewportSize({width:390,height:844});
    const diary = pc.locator('.tr-entries');
    await button(diary,/^查看课堂记录/).waitFor();
    check(!await diary.getByText(/暂无反馈|到课/).count(),'复盘列表多余注释');
    await field(pc,'筛选课型').selectOption('实验课');
    await pc.locator('.tr-entries p').filter({hasText:'暂无课堂记录'}).waitFor();
    await field(pc,'筛选课型').selectOption(updated.recap.kind);
    await click(diary,/^查看课堂记录/);
    await pc.locator('.tg-insights').waitFor();
    const stats=(await pc.locator('.tg-facts').textContent()).replace(/\s/g,'');
    check(stats.includes('3次互动') && stats.includes('0%同频'),'参与次数不符或把零反馈率当成无反馈');
    await pc.locator('.tg-insights summary').click();
    check((await pc.locator('.tg-insights details').innerText()).includes(unique),'折叠的原始复盘内容丢失');
    await shot(pc,'teaching',390);
    const tabs = pc.locator('.tg-overview');
    await click(tabs,/^快问/);
    await show(pc,nextAnswer);
    await field(pc,'选择快问轮次').selectOption(round1.id);
    await show(pc,answer);
    await show(pc,another);
    check(!await pc.getByText(nextAnswer,{exact:true}).count(),'首轮快问串入第二轮原文');
    await click(tabs,/^互动/);
    await pc.locator('.tg-interactions article').nth(2).waitFor();
    check((await pc.locator('.tg-interactions').innerText()).includes('流畅'),'抢答评价丢失');
    await click(tabs,/^疑问/);
    await show(pc,question);
    await show(pc,'课后跟进');
    check((await pc.locator('.tg-doubts').innerText()).includes('匿名同学'),'未保留匿名标签');
    await click(pc,'返回');
    await button(diary,/^查看课堂记录/).waitFor();
    check(await field(pc,'筛选课型').inputValue()===updated.recap.kind,'退出详情后丢失课型');
    await pc.setViewportSize({width:1440,height:950});
    await group.waitFor();
    check(await group.inputValue()===start.groups[0].id && await field(pc,'筛选月份').inputValue()===month,
      '跨布局返回后丢失教学班和月份');

    stage = '桌面端复盘归档版本';
    const archive = await act(pc,/^查看课堂记录/,'detail');
    check(archive.activity.recap.revision === updated.recap.revision,'归档读取了错误的复盘版本');

    stage = '往期小结和收藏筛选';
    for (const tab of [a,b]) {
      await click(tab,'返回');
      await click(tab,'课堂记录');
      await button(tab,/^查看课堂记录/).first().waitFor();
      check(await tab.locator('.st-journal .mj-attendance').first().evaluate(row=>
        row.getBoundingClientRect().height < 100 && row.innerText.includes('已出勤')),
      '课堂小结的个人出勤未显示或被拉伸为侧栏');
      const saved = await act(tab,'已收藏','list');
      check(saved.allCount === 1 && saved.savedCount === (tab === a ? 1 : 0) &&
        saved.total === saved.savedCount, '本班小结或个人收藏数量错误');
      if (tab === b) {
        await show(tab,'还没有收藏的小结');
        check(!await button(tab,/^查看课堂记录/).count(),'个人收藏串用户');
        await click(tab,'全部');
      }
      const state = await act(tab,/^查看课堂记录/,'detail');
      check(state.endedAt && state.activity.saved === (tab === a) &&
        state.activity.recap.summary.includes(unique) &&
        !JSON.stringify(state.activity).includes(tab === a ? another : answer),
        '归档资料或人员隔离错误');
      await show(tab,'小结详情');
      await show(tab,'我的快答');
      await button(tab,tab === a ? '已收藏，取消收藏笔记' : '收藏笔记').waitFor();
      await show(tab,tab === a ? answer : nextAnswer);
      await click(tab,'查看课堂记录');
      await button(tab,'小结').waitFor();
      await show(tab,tab === a ? answer : nextAnswer);
    }

    stage = '撤销任教后独立投影待机';
    const admin = await login('schooladmin01',1440,true);
    await button(admin, '账号与安全').waitFor();
    await click(admin,'学校管理');
    step = '选择任教班级';
    await admin.getByRole('combobox', { name:'教学班', exact:true }).selectOption(start.groups[0].id);
    step = '找到课堂教师';
    const teacherRow = admin.getByRole('listitem').filter({ hasText:'许嘉宁 · T002' });
    await button(teacherRow,'撤销任教').waitFor();
    await click(pc,'返回');
    step = '课堂记录恢复';
    await history.waitFor();
    await click(pc,'返回');
    lessonId = undefined;
    const nextLesson = await act(pc,'开始上课','start');
    check(nextLesson.id !== start.id && nextLesson.code,'撤权测试未开启新课次');
    const live = await project('投影口令');
    await live.waitForFunction(value => document.body.textContent.replace(/\s/g,'').includes(value), nextLesson.code);
    await privateDisplay(live);
    // Observe the server denying the existing teacher watch, not just the projection timeout.
    const [review] = await Promise.all([
      admin.waitForResponse(r => r.url() === origin + '/academic/admin-review' && r.request().method() === 'POST'),
      pc.waitForResponse(r => r.url() === origin + '/lessons/watch' && r.status() === 404, { timeout:18000 }),
      click(teacherRow,'撤销任教'),
    ]);
    check(review.ok(),'管理员撤销任教失败');
    await pc.locator('.ls-room').waitFor({ state:'hidden' });
    await standby(live,nextLesson.code);
    await live.close();
    check(!issues.length,issues[0]);
    return 'P05 师生浏览器联调通过。举手撤回与批准、两轮快问、答卷版本和草稿、加分撤分、反馈同问、复盘重试、U06.2 教学手记跨布局返回与历史轮次、个人收藏、投影换码、收卷、断网及撤销任教后待机，覆盖双主题与四种宽度。';
  } catch (error) {
    // Never include Playwright call logs, response payloads, projection text or input values.
    const reason = error?.name === 'TimeoutError' ? '超时' : '失败';
    throw Error('P05 浏览器验收' + reason + ' · ' + stage + ' · ' + step + ' · ' + events.join(' / '));
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
}
