async page => {
  // PC08-B. Disposable school and three independent browser contexts. All writes use the UI.
  const { hostname, origin } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const contexts = [], issues = [], shots = new Set();
  const dir = 'output/playwright/pc-restoration/PC08-B/work/';
  let stage = '登录', action = '';
  const title = '节点电流与测量误差', group = '电气 2401';
  const question = '两条支路分别流出 0.2 A 和 0.3 A。说明干路电流的大小、方向和实验中产生偏差的原因。';
  const standard = '取流入为正，干路流入电流为 0.5 A。测量误差可来自仪表精度及导线接触。';
  const rubric = '守恒关系与方向共七十分，误差解释三十分。';
  const answerA = '由电荷守恒可知，干路电流流入节点，两条支路电流流出节点。相加可得 0.5 A。' +
    Array.from({ length: 40 }, (_, i) => '\n核对第 ' + (i+1) + ' 组记录时，先统一电流的参考方向，再计算各支路读数与干路读数之差。').join('') +
    '\n最后检查电流表的分辨率和接线端子的接触情况。';
  const students = [
    { name: '晴日', account: 'student01', answer: answerA, score: 98, reveal: true,
      comment: '能区分测量方向和参考方向。', feedback: '推导很清楚。下一步试着用表格整理多组读数。' },
    { name: '光序', account: 'student03', answer: '按节点电流定律，干路流入 0.5 A。电流表的精度有限。',
      score: 86, reveal: false, comment: '可再写出带符号的节点方程。', feedback: '方向正确。再补充一种连接误差的来源。' },
  ];
  const check = (ok, label) => { if (!ok) { action = label; throw Error(); } };
  const button = (p,name) => p.getByRole('button',{name,exact:true});
  const field = (p,name) => p.getByLabel(name,{exact:true});
  const click = (p,name) => { action = '点击 '+name; return button(p,name).click(); };
  const fill = (p,name,value) => { action = '填写 '+name; return field(p,name).fill(value); };
  const show = (p,value) => p.getByText(value,{exact:true}).first().waitFor();
  const read = async (p,path,trigger) => {
    const [response] = await Promise.all([
      p.waitForResponse(r => r.url() === origin+path && r.request().method()==='POST'),
      typeof trigger === 'string' ? click(p,trigger) : trigger(),
    ]);
    check(response.ok(),path+' 状态 '+response.status());
    return response.json();
  };
  async function login(account,width,height,studio) {
    const ctx = await page.context().browser().newContext({
      viewport:{width,height}, reducedMotion:'reduce', hasTouch:width<1024, isMobile:width<1024,
    });
    contexts.push(ctx);
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror',() => issues.push('页面脚本异常'));
    p.on('response',r => {
      const {pathname} = new URL(r.url());
      if (/^\/(grades|papers)\//.test(pathname) && r.ok() && r.headers()['cache-control'] !== 'no-store')
        issues.push('作业或批阅响应可缓存');
      if (pathname.startsWith('/assets/') && r.status()>=400) issues.push('资源错误');
    });
    p.on('dialog',d => d.accept());
    const proof = await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':account}});
    check(proof.ok(),'隔离测试身份缺失');
    await p.goto(origin);
    await p.getByText('Wi-Fi 联测 · 仅限临时密码账号',{exact:true}).waitFor();
    check(!await p.getByRole('button',{name:/手机号登录|扫码登录|忘记密码/}).count(),'联测出现不可用的登录方式');
    if (studio) await click(p,'切换外观');
    await fill(p,'账号',account);
    await fill(p,'密码',await proof.text());
    await field(p,'已阅读并同意体验须知').check();
    await field(p,'这是我的个人设备').check();
    await click(p,'登录');
    await p.locator('main[data-state="signed-in"][data-theme="'+(studio?'studio':'sunny')+'"]').waitFor();
    return p;
  }
  async function capture(p,name) {
    action = '截图 '+name;
    await p.locator('main > .message').waitFor({state:'hidden'});
    await p.mouse.move(0,0);
    const fits = await p.evaluate(async () => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      await document.fonts.ready;
      window.scrollTo(0,0);
      document.querySelector('.account-body')?.scrollTo(0,0);
      await new Promise(done => requestAnimationFrame(()=>requestAnimationFrame(done)));
      return document.documentElement.scrollWidth <= innerWidth+1;
    });
    check(fits,'页面横向溢出 '+name);
    check(!await p.locator('input[type=password], [data-lesson-code], .edu-code, code, .qr-match, .ls-qr').count(),'拒拍敏感字段');
    check(!shots.has(name),'重复截图');
    await p.screenshot({path:dir+name+'.png',animations:'disabled',caret:'hide',
      mask:[p.locator('.pcr-recipient, .pcr-reader-head h2, .pcr-reader-head h2 + span, .pcr-roster small')],
      maskColor:'#e4e5e9'});
    shots.add(name);
  }
  async function assign(t) {
    stage = '教师桌面手动命题与整批预检';
    await read(t,'/papers/catalog',()=>click(t.locator('.pc-teaching-tools'),'题库与作业'));
    await click(t,'新建练习');
    await fill(t,'试卷标题',title);
    await fill(t,'作答时长','0');
    await click(t,'手动命题');
    await fill(t,'第 1 题题干',question);
    await fill(t,'第 1 题分值','100');
    await fill(t,'第 1 题标准答案',standard);
    await fill(t,'第 1 题评分标准',rubric);
    const catalog = await read(t,'/papers/catalog','选择发放班级');
    const target = catalog.groups.find(g=>g.name===group);
    check(target?.count===3 && target.canPublish,'隔离教学班人数或权限异常');
    await field(t,'选择 '+group).check();
    const due = new Date(Date.parse(catalog.serverTime)+56*3600000).toISOString().slice(0,16);
    await fill(t,'截止时间 '+group,due);
    const preview = await read(t,'/papers/preview','整批预检');
    check(preview.total===3 && preview.targets.length===1 && preview.targets[0].groupId===target.id,'预检对象错误');
    await button(t,'确认发放').waitFor();
    await capture(t,'01-sunny-preview');
    const sent = await read(t,'/papers/publish','确认发放');
    check(sent.recipients.length===3 && sent.paper.questions.length===1 && sent.paper.questions[0].prompt===question,'发放后题面或名单错误');
    await click(t,'返回来源');
    await button(t,'查看发放 '+title).waitFor();
    return sent.assignmentId;
  }
  async function open(p,assignment) {
    await p.locator('.mf-feed .mf-row, .mf-feed .mf-empty').first().waitFor();
    const list = await read(p,'/papers/tasks','我的作业');
    const current = list.items.find(item=>item.assignmentId===assignment);
    check(current && list.items.length===1,'任务列表不符');
    const book = await read(p,'/papers/view','打开作业 '+title);
    check(book.recipientId===current.recipientId && book.name===group && book.assignmentId===assignment,'打开作业班级或任务不符');
    return book;
  }
  async function solve(student,i,assignment) {
    const {p,answer,name} = student;
    stage = name+'手机尺寸收卷与作答';
    const book = await open(p,assignment);
    check(!book.questions.length,'开答前暴露题目');
    student.id = book.recipientId;
    const data = await read(p,'/papers/start','开始作答');
    check(data.questions[0].prompt===question && !data.questions[0].answer && !data.questions[0].rubric,'题面或学生权限错误');
    if (!i) {
      stage = '晴日离线输入长答、联网保存与刷新';
      await p.context().setOffline(true);
      await fill(p,'简答作答',answer);
      await show(p,'待同步 · 仅本页保留');
      check(await field(p,'简答作答').inputValue()===answer,'离线作答丢失');
      await p.context().setOffline(false);
      await show(p,'草稿已保存');
      await p.reload();
      const restored = await open(p,assignment);
      check(restored.drafts.length===1 && restored.drafts[0].body===answer,'刷新后草稿与云端不一致');
      await field(p,'简答作答').waitFor();
    } else {
      await fill(p,'简答作答',answer);
      await show(p,'草稿已保存');
    }
    check(await field(p,'简答作答').inputValue()===answer,'作答输入框与学生草稿不一致');
    await capture(p,i?'03-opal-answer':'02-sunny-restored');
    await click(p,'检查并提交');
    const submitted = await read(p,'/papers/submit','确认交卷');
    check(submitted.receipt?.attempt===1 && submitted.receipt.id && submitted.recipientId===student.id,'交卷回执不符');
    student.receipt = submitted.receipt.id;
    await show(p,'已交卷，等待批阅');
  }
  async function review(t,student,i,rows) {
    const {p,name,score,feedback,comment,reveal,id} = student;
    const other = students[1-i];
    const row = rows.find(r=>r.recipientId===id);
    check(row && row.submittedAt,'名单中缺少本人的答卷');
    const list = t.locator('.pcr-inbox'), sheet = t.locator('.pcr-sheet');
    stage = '教师桌面批阅第 '+(i+1)+' 份';
    await click(list,'待过目');
    action = '预览本人答卷';
    await button(list,'预览 '+row.student+' '+title).click();
    await click(list.locator('.pcr-preview'),'查看完整答卷');
    await field(sheet,'第 1 题得分').waitFor();
    const paper = await sheet.innerText();
    check(paper.includes(student.answer.slice(0,13)) && !paper.includes(other.answer.slice(0,13)),'批阅对象串卷');
    await fill(sheet,'第 1 题得分',String(score));
    await fill(sheet,'第 1 题评语',comment);
    await fill(sheet,'总评',feedback);
    if (!i) await capture(t,'04-opal-grading');
    await click(sheet,'确认批阅');
    const confirmed = await read(t,'/grades/review',()=>click(sheet,'确认评分'));
    check(confirmed.row.recipientId===id && confirmed.row.score===score && confirmed.row.state==='confirmed','批阅分数或状态不符');
    stage = name+'发布前不可见分数、评语或答案';
    const waiting = await read(p,'/grades/detail','批阅与历史');
    check(waiting.row.score==null && !waiting.attempts[0].history.length && !waiting.questions[0].answer &&
      !JSON.stringify(waiting).includes(feedback),'未发布时泄露分数或评语');
    await read(p,'/papers/view','交卷回执');
    const answerSwitch = field(sheet,'向学生开放标准答案');
    check(!await answerSwitch.isChecked(),'默认开放标准答案');
    if (reveal) await answerSwitch.check();
    stage = name+'发布与个人反馈';
    const release = await read(t,'/grades/review',()=>click(sheet,'发布成绩'));
    check(release.row.state==='published' && release.row.score===score,'成绩发布失败');
    const detail = await read(p,'/grades/detail','批阅与历史');
    const result = JSON.stringify(detail);
    check(detail.row.recipientId===id && detail.row.score===score && detail.attempts.length===1 &&
      detail.attempts[0].answers[0].body===student.answer && result.includes(feedback) && result.includes(comment) &&
      result.includes(standard)===reveal && !result.includes(rubric) &&
      !result.includes(other.feedback) && !result.includes(other.comment) &&
      !result.includes(other.answer.slice(0,13)), '答卷、分数、总评、解析或学生隔离不符');
    await show(p.locator('.fb-letter'),feedback);
    await capture(p,i?'06-opal-result':'05-sunny-result');
    await click(p,'第 1 题');
    await p.getByText(comment,{exact:false}).first().waitFor();
    check((await p.locator('main').innerText()).includes(standard)===reveal,'标准答案授权与页面不符');
    await click(sheet,'返回名单');
    await list.waitFor();
  }
  try {
    const t = await login('teacher01',1440,900,false);
    const assignment = await assign(t);
    for (const [i,student] of students.entries()) {
      student.p = await login(student.account,i?412:390,i?915:844,!!i);
      await solve(student,i,assignment);
    }
    check(students[0].receipt!==students[1].receipt && students[0].id!==students[1].id,'两个会话共用作答记录');
    stage = '切换光序与读取提交名单';
    await click(t.locator('.pc-head'),'切换外观');
    await t.locator('.online-pc[data-theme=studio]').waitFor();
    const nav = t.getByRole('navigation',{name:'主导航'});
    await read(t,'/grades/roster',()=>click(nav,'作业批阅'));
    const list = t.locator('.pcr-inbox');
    const roster = await read(t,'/grades/roster',()=>click(list,'查看批阅 '+group+' '+title));
    check(roster.items.length===3 && roster.items.filter(r=>r.submittedAt).length===2 &&
      roster.items.every(r=>r.assignmentId===assignment),'名单人数或发放范围不符');
    for (const [i,student] of students.entries()) await review(t,student,i,roster.items);
    await click(list,'已批改');
    for (const student of students) {
      const row = roster.items.find(r=>r.recipientId===student.id);
      await button(list,'查看批阅 '+row.student+' '+title).waitFor();
    }
    check(!issues.length,issues[0]);
    check(shots.size===6,'截图缺失');
    return 'PC08-B 作业通过。教师 1440×900 晴日手动命题、预检、发放至 1 班 3 人。晴日 390×844、光序 412×915 两个独立学生浏览器提交，另 1 人未交。'+answerA.length+' 字符长答离线输入、恢复保存和刷新回读。光序教师逐人确认和发布，未发布分数隐藏，两人分别收到 98 分与 86 分，评语和答案开放范围隔离。共 6 张截图。';
  } catch (error) {
    throw Error('PC08-B 作业 · '+stage+' · '+action+' · '+shots.size+' 张 · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  } finally {
    await Promise.all(contexts.map(ctx=>ctx.close()));
  }
}
