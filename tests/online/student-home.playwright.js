async page => {
  // Only use the temporary school created by prepareCourseScreens.
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview required');
  const shots='output/playwright/pc-restoration/PC08-A/run/PC03-B/shots/';
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const contexts=[],issues=[];
  let stage='准备',action='',captures=0;
  const check=(ok,label)=>{if (!ok) {action=label;throw Error();}};
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const click=(root,name)=>{action='点击'+name;return button(root,name).click();};
  const header=p=>p.locator('.pc-head');
  const back=p=>click(header(p),'返回');
  const home=p=>p.locator('.pc-student-home');
  const agenda=p=>home(p).locator('.pc-agenda');
  const shelf=p=>home(p).locator('.pc-shelf');
  const feed=p=>home(p).locator('.pc-activity');
  const tasks=p=>feed(p).locator('.pc-task[data-recipient]');
  const week=p=>agenda(p).locator('.pc-week');
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  const group=(root,id)=>root.locator('button[data-group="'+id+'"]');
  async function read(p,path,run) {
    const [reply]=await Promise.all([
      p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST'),
      run(),
    ]);
    check(reply.ok(),'接口异常 '+path);
    return reply.json();
  }
  async function login(account,width=1440) {
    stage='虚构身份登录';
    const context=await page.context().browser().newContext({
      viewport:{width,height:900},reducedMotion:'reduce',
    });
    contexts.push(context);
    const p=await context.newPage();
    p.setDefaultTimeout(14000);
    p.on('pageerror',()=>issues.push('脚本异常'));
    p.on('response',r=>{
      if (new URL(r.url()).pathname.startsWith('/assets/') && r.status()>=400) issues.push('静态资源失效');
    });
    await p.goto(origin);
    await click(p,'密码登录');
    const inbox=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':account}});
    check(inbox.ok(),'测试身份未创建');
    await field(p,'账号').fill(account);
    await field(p,'密码').fill(await inbox.text());
    await field(p,'已阅读并同意体验须知').check();
    await field(p,'这是我的个人设备').check();
    const mine=account==='student01'?await read(p,'/papers/tasks',()=>click(p,'登录')):await click(p,'登录');
    await p.locator('main[data-state="signed-in"]').waitFor();
    return {p,mine};
  }
  async function landing(p,theme) {
    action='学习首页和主导航';
    await p.locator('.online-pc[data-desktop-page="home"][data-theme="'+theme+'"]').waitFor();
    await header(p).getByRole('heading',{name:'学习首页',exact:true}).waitFor();
    await home(p).waitFor();
    const current=p.getByRole('navigation',{name:'主导航'}).locator('[aria-current=page]');
    check(await current.getAttribute('aria-label')==='首页','主导航未选中首页');
  }
  async function shot(p,theme,view) {
    action='实拍 '+theme+' '+view;
    await landing(p,theme);
    await p.locator('main > .message').waitFor({state:'hidden'});
    await tasks(p).nth(2).waitFor();
    await shelf(p).locator('button[data-group]').nth(3).waitFor();
    await p.mouse.move(1,1);
    await p.evaluate(()=>window.scrollTo(0,0));
    const safe=await p.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all([...document.images].map(img=>img.decode()));
      return !!document.querySelector('.pc-student-home') &&
        !document.querySelector('input[type=password],input[autocomplete="one-time-code"],.edu-code,code,canvas,.qr-match,.ls-qr,[data-lesson-code],.ls-room,.sp-body');
    });
    check(safe,'禁止拍摄登录、口令和答卷');
    await p.screenshot({path:shots+'student-'+theme+'-'+view+'.png',animations:'disabled',caret:'hide'});
    captures++;
  }
  async function layout(p,theme,width,height) {
    action='检查布局 '+theme+' '+width;
    await p.setViewportSize({width,height});
    await p.locator('.pc-sidebar[data-rail="'+(width<1400?'small':'large')+'"]').waitFor();
    const result=await home(p).evaluate(el=>{
      const rect=selector=>el.querySelector(selector).getBoundingClientRect();
      const a=rect('.pc-lead'),b=rect('.pc-agenda'),c=rect('.pc-shelf'),d=rect('.pc-activity');
      const fits=document.documentElement.scrollWidth<=innerWidth+1 &&
        [a,b,c,d].every(r=>r.width>0 && r.left>=-1 && r.right<=innerWidth+1);
      const rows=a.right<=b.left+1 && Math.min(c.top,d.top)>=Math.max(a.bottom,b.bottom)-1;
      return {fits,sunny:rows && c.right<=d.left+1 && Math.abs(a.width/b.width-1.44)<.19 &&
        Math.abs(c.width/d.width-1.44)<.19,studio:rows && d.right<=c.left+1 &&
        Math.abs(a.width/b.width-2.2)<.31 && Math.abs(d.width/c.width-1.6)<.22};
    });
    check(result.fits,'页面横向溢出 '+width);
    if (width>=1440) check(result[theme],'课程、日历、书架和学习动态分区不符 '+width);
  }
  async function taskRows(p,mine) {
    action='任务准确性与可见性';
    await tasks(p).nth(2).waitFor();
    const ids=await tasks(p).evaluateAll(els=>els.map(e=>e.dataset.recipient));
    check(mine.items.length===6 && new Set(mine.items.map(t=>t.groupId)).size===2,'跨班任务不完整');
    const byStatus={};
    for (const [i,id] of ids.entries()) {
      const item=mine.items.find(t=>t.recipientId===id);
      check(item && (await tasks(p).nth(i).innerText()).includes(item.title),'动态与答卷不匹配');
      byStatus[item.status]=item;
    }
    check(ids.length===3 && byStatus.open && byStatus.submitted && byStatus.graded?.publishedScore===94,
      '动态未覆盖待办、待批和已发布反馈');
    return byStatus;
  }
  async function openWeek(p) {
    if (!await week(p).isVisible()) await click(agenda(p),'选择日期');
    await week(p).waitFor();
  }
  async function calendar(p,theme,id) {
    stage=theme+' · 按日查课和切换外观';
    await openWeek(p);
    const selected=()=>week(p).locator('button[aria-pressed=true]').getAttribute('aria-label');
    if (await selected()!==today) await click(week(p),today);
    await group(agenda(p),id).waitFor();
    await openWeek(p);
    // Pick another day in the visible week. Prefer Thursday, the literature course.
    const days=await week(p).locator('button[aria-pressed]').evaluateAll(els=>els.map(el=>el.getAttribute('aria-label')));
    check(days.length===7 && days.includes(today),'周历范围错误');
    const date=days[3]===today?days[0]:days[3];
    await click(week(p),date);
    await openWeek(p);
    check(await selected()===date,'选定日期未更新');
    await shot(p,theme,'calendar');
    await click(header(p),'切换外观');
    await landing(p,theme==='sunny'?'studio':'sunny');
    await openWeek(p);
    check(await selected()===date,'切换外观丢失所选日期');
    await click(header(p),'切换外观');
    await landing(p,theme);
    await openWeek(p);
    await click(week(p),today);
    const detail=await read(p,'/academic/detail',()=>group(agenda(p),id).click());
    check(detail.id===id && detail.lectureNo===6 && detail.lectureOn===today,'按日打开了错误的教学班或讲次');
    await p.locator('.edu-hero').getByText('电气 2401',{exact:true}).waitFor();
    await back(p);
    await landing(p,theme);
  }
  async function classes(p,theme,id) {
    stage=theme+' · 课程书架与课表';
    await click(shelf(p),'课表');
    await group(shelf(p).locator('.pc-course-list'),id).waitFor();
    await click(shelf(p),'书架');
    const opened=await read(p,'/academic/detail',()=>group(shelf(p).locator('.pc-books'),id).click());
    check(opened.id===id,'书架没有打开所选班级');
    await p.locator('.edu-hero').getByText('大学语文合班',{exact:true}).waitFor();
    await back(p);
    await landing(p,theme);
    if (theme==='studio') await click(shelf(p),'课表');
    stage=theme+' · 个人中心和返回';
    await click(p.locator('.pc-sidebar'),'账户菜单');
    await click(p.locator('.pc-sidebar .pc-pop'),'个人中心');
    await header(p).getByRole('heading',{name:'个人中心',exact:true}).waitFor();
    await back(p);
    await landing(p,theme);
    await tasks(p).nth(2).waitFor();
  }
  async function homework(p,theme,mine) {
    stage=theme+' · 待办回到同一答卷';
    const status=await taskRows(p,mine);
    const open=async task=>{
      action='按接收记录进入本人作业';
      const paper=await read(p,'/papers/view',()=>feed(p)
        .locator('.pc-task[data-recipient="'+task.recipientId+'"]').click());
      check(paper.recipientId===task.recipientId && paper.groupId===task.groupId &&
        paper.assignmentId===task.assignmentId,'工作台作业定位错误');
      await p.locator('.sp-header').getByText(task.title,{exact:true}).waitFor();
      return paper;
    };
    const pending=await open(status.open);
    if (!pending.startedAt) await click(p,'开始作答');
    const draft='第一步记录题目所给条件，第二步核对结论。'+(theme==='sunny'?'初稿':'修订');
    action='填写并等待自动保存';
    await field(p,'简答作答').fill(draft);
    await p.locator('.sp-sync').getByText('草稿已保存',{exact:true}).first().waitFor();
    await back(p);
    await landing(p,theme);
    const restored=await open(status.open);
    check(restored.startedAt && !restored.receipt && await field(p,'简答作答').inputValue()===draft,
      '待办回到答卷后草稿丢失');
    await back(p);
    await landing(p,theme);
    stage=theme+' · 待批与公开反馈';
    const submitted=await open(status.submitted);
    check(submitted.status==='submitted' && submitted.receipt,'待批改作业缺少本人回执');
    await p.locator('.sp-receipt').getByText('已交卷，等待批阅',{exact:true}).waitFor();
    await back(p);
    await landing(p,theme);
    await open(status.graded);
    const history=await read(p,'/grades/detail',()=>click(p,'批阅与历史'));
    check(history.row.recipientId===status.graded.recipientId,'批后反馈串卷');
    await p.locator('.rv-body .pdfb-hero').filter({hasText:/94\s*\/\s*100/}).waitFor();
    await click(p.locator('.pdfb-result'),'第 1 题');
    await p.locator('.pdfb-comment').getByText(/表达清晰，可以再补一个例子/).first().waitFor();
    await click(p.locator('.pdfb-head'),'完成');
    await click(p.locator('.pdfb-head'),'返回');
    await p.locator('.sp-receipt').waitFor();
    await back(p);
    await landing(p,theme);
    await click(feed(p),'全部作业');
    await p.locator('.sp-tabs').getByRole('button',{name:/全部\s*6/}).waitFor();
    await back(p);
    await landing(p,theme);
  }
  async function live(p,t,theme,id) {
    stage=theme+' · 教师开课与学生签到';
    await t.bringToFront();
    const teacherCard=t.locator('.pc-teacher-home .pc-teach');
    await button(teacherCard,'开始上课').waitFor();
    if (await teacherCard.getAttribute('data-teach-group')!==id) {
      await click(teacherCard,'切换授课班级');
      await click(t.locator('.pc-teach-panel'),'电路原理 · 电气 2401');
      await t.locator('.pc-teach[data-teach-group="'+id+'"]').waitFor();
    }
    const started=await read(t,'/lessons/start',()=>click(teacherCard,'开始上课'));
    check(started.groups.length===1 && started.groups[0].id===id && /^\d{4}$/.test(started.code),
      '教师未打开指定课堂');
    const teacherRoom=t.locator('.ls-teacher');
    await click(t.locator('.ia-tools'),'快问');
    await field(t,'快问题面').fill('请用自己的话描述电流的参考方向。');
    const launch=await read(t,'/lessons/interact',()=>click(t,'发出快问'));
    check(launch.id===started.id,'快问未关联指定课堂');
    await p.bringToFront();
    const main=home(p).locator('.pc-student-action');
    const strip=p.locator('.pc-student-live');
    action='等待课堂同步';
    await main.filter({hasText:'进入课堂'}).waitFor();
    await strip.waitFor();
    const entered=await read(p,'/lessons/detail',()=>main.click());
    check(entered.id===started.id && entered.status==='absent' && !('code' in entered) && !('roster' in entered),
      '未签到学生定位错误或收到教师字段');
    await p.locator('.ls-room[data-active=attendance]').waitFor();
    await field(p,'四位签到口令').fill(started.code);
    const receipt=await read(p,'/lessons/check-in',()=>click(p,'确认签到'));
    check(receipt.id===started.id && receipt.status==='present','签到回执错误');
    await p.locator('.ls-response').getByText('已签到',{exact:true}).waitFor();
    await back(p);
    await landing(p,theme);
    stage=theme+' · 浮条续接快答';
    await main.filter({hasText:'回到课堂'}).waitFor();
    await button(strip,'回到课堂').waitFor();
    await shot(p,theme,'live');
    const resumed=await read(p,'/lessons/detail',()=>click(strip,'回到课堂'));
    check(resumed.id===started.id && resumed.status==='present' && !resumed.endedAt,'浮条未续接刚签到的课堂');
    await p.locator('.ls-room[data-active=quiz]').waitFor();
    await button(p.locator('.ia-tools'),'快答').waitFor();
    await field(p,'我的回答').waitFor();
    await back(p);
    await landing(p,theme);
    await button(strip,'回到课堂').waitFor();
    stage=theme+' · 课堂结束后清理浮条';
    await t.bringToFront();
    await click(teacherRoom.locator('.ls-title'),'下课');
    const ended=await read(t,'/lessons/command',()=>click(t.getByRole('dialog'),'仅下课'));
    check(ended.id===started.id && ended.endedAt,'下课失败');
    await teacherRoom.getByText('课堂已结束',{exact:true}).waitFor();
    await back(t);
    await p.bringToFront();
    await strip.waitFor({state:'hidden'});
    await main.filter({hasText:'回到课堂'}).waitFor({state:'hidden'});
  }
  async function feedEdges(p,mine) {
    // Only simulate server states after every capture. Never open a synthetic assignment.
    stage='动态读取失败与同名任务状态';
    const url=origin+'/papers/tasks';
    const [a,b]=mine.items.filter(t=>t.status==='open');
    const third=mine.items.find(t=>t.status==='submitted');
    const duplicate={...a,title:'单元练习',returned:true,expired:false,exception:null};
    const items=[duplicate,duplicate,
      {...b,title:duplicate.title,expired:true,returned:false,exception:null},
      {...third,status:'open',expired:false,startedAt:null,exception:'approved',returned:false},
    ];
    let unavailable=true;
    await p.route(url,route=>unavailable?route.fulfill({status:500,json:{code:'INTERNAL_ERROR'}}):
      route.fulfill({json:{...mine,items}}));
    await p.reload();
    await feed(p).getByRole('alert').waitFor();
    check(await tasks(p).count()===0,'动态读取失败时仍展示已失效的任务');
    unavailable=false;
    await click(feed(p),'重新加载');
    await tasks(p).nth(2).waitFor();
    for (const [item,label,due] of [[a,'去订正',true],[b,'已截止',false],[third,'去补交',true]]) {
      const row=feed(p).locator('.pc-task[data-recipient="'+item.recipientId+'"]');
      check(await row.count()===1 && (await row.innerText()).includes(label) &&
        await row.evaluate(el=>el.classList.contains('due'))===due,'任务状态或接收记录去重错误');
      if (item!==third) check((await row.innerText()).includes(item.name),'同名作业未标出班级');
    }
    await p.unroute(url);
    await p.reload();
    await taskRows(p,mine);
  }
  async function extraSchedule(p,circuit) {
    stage='模拟课表多页、同名班和跨周返回';
    const url=origin+'/academic/schedule';
    let loaded=0;
    let first;
    await p.route(url,async route=>{
      const {offset=0}=route.request().postDataJSON();
      if (!first) first=await (await route.fetch()).json();
      const base=first.items.find(g=>g.id===circuit);
      const items=offset===0?Array.from({length:100},(_,index)=>({
        ...base,id:'fixture-'+index,groupName:'模拟班'+(index+1),lectureOn:null,lectureTitle:null,lectureNo:null,
      })):[base];
      loaded++;
      await route.fulfill({json:{...first,items,total:101}});
    });
    await p.reload();
    await landing(p,'studio');
    await group(agenda(p),circuit).waitFor();
    await shelf(p).locator('.pc-more-books').filter({hasText:'101'}).waitFor();
    check(loaded>=2 && (await shelf(p).innerText()).includes('模拟班1'),'未读取第二页或同名教学班合并');
    await openWeek(p);
    await click(week(p),'下一周');
    const date=week(p).locator('button[aria-pressed=true]');
    const next=await date.getAttribute('aria-label');
    check(Date.parse(next)-Date.parse(today)===7*86400000,'没有按周切换日期');
    await click(week(p),'上一周');
    check(await date.getAttribute('aria-label')===today,'跨周返回丢失日期');
    await p.unroute(url);
    await p.reload();
    await group(agenda(p),circuit).waitFor();
  }
  async function emptySemester() {
    const {p:t}=await login('teacher04');
    await click(t.getByRole('navigation',{name:'主导航'}),'我的课程');
    await t.locator('.edu-grid .edu-card').click();
    const {invite}=await read(t,'/academic/invite',()=>click(t,'邀请学生'));
    const {p}=await login('student05',1024);
    stage='长课程名和退课';
    await landing(p,'sunny');
    const only=shelf(p).locator('button[data-group]');
    await only.waitFor();
    check(await only.count()===1 && (await only.innerText()).includes('跨学科研究方法'),'另一学校课程或长标题错误');
    await p.setViewportSize({width:1024,height:640});
    for (const theme of ['sunny','studio']) {
      if (theme==='studio') {await click(header(p),'切换外观');await landing(p,theme);}
      await only.waitFor();
      check(await home(p).evaluate(el=>document.documentElement.scrollWidth<=innerWidth+1 &&
        el.querySelector('.pc-lead').getBoundingClientRect().right<=innerWidth+1),'长课程名溢出');
    }
    const detail=await read(p,'/academic/detail',()=>only.click());
    p.once('dialog',d=>d.message().includes('确认退出')?d.accept():d.dismiss());
    await click(p,'退课');
    await p.locator('.pcc-blank').getByText('这学期还没有课程',{exact:true}).waitFor();
    await back(p);
    await landing(p,'studio');
    stage='空学期重新加入';
    const empty=home(p).locator('.pc-no-courses');
    await button(empty,'加入课程').waitFor();
    check(!await only.count() && !await tasks(p).count(),'空学期保留旧课程或任务');
    await click(empty,'加入课程');
    await field(p,'选课邀请码').fill(invite);
    const joined=await read(p,'/academic/enroll',()=>click(p,'确认选课'));
    check(joined.groupId===detail.id,'加入课程定位错误');
    await button(p,'退课').waitFor();
    await back(p);
    await landing(p,'studio');
    await group(shelf(p),detail.id).waitFor();
  }
  try {
    const {p:t}=await login('teacher01');
    const {p,mine}=await login('student01');
    const circuit=mine.items.find(task=>task.name==='电气 2401').groupId;
    const literature=mine.items.find(task=>task.name==='大学语文合班').groupId;
    for (const theme of ['sunny','studio']) {
      stage=theme+' · 学习首页';
      if (theme==='studio') await click(header(p),'切换外观');
      await landing(p,theme);
      await taskRows(p,mine);
      await shelf(p).locator(theme==='sunny'?'.pc-books':'.pc-course-list').waitFor();
      await group(agenda(p),circuit).waitFor();
      // Match the approved pre-class scene without changing school schedules,
      // grades, or the clock in either of the two interactive browser pages.
      const morning=await p.context().newPage();
      morning.setDefaultTimeout(14000);
      morning.on('pageerror',()=>issues.push('课前页面脚本异常'));
      try {
        stage=theme+' · 上海时间 07:30 的课前首页';
        await morning.clock.setFixedTime(new Date(today+'T07:30:00+08:00'));
        await morning.goto(origin);
        await landing(morning,theme);
        const lead=home(morning).locator('.pc-lead');
        await lead.getByText('电路原理',{exact:true}).waitFor();
        check(/下节课.*08:00/.test(await lead.innerText()) && (await lead.innerText()).includes('正弦稳态'),
          '课前下一讲或时间不符');
        for (const [width,height] of sizes) {
          await layout(morning,theme,width,height);
          await shot(morning,theme,width);
        }
        const waiting=await read(morning,'/academic/detail',()=>click(lead,'进入课堂'));
        check(waiting.id===circuit,'课前入口未定位到下一讲');
        await morning.locator('.ls-entry').getByText('等待老师上课',{exact:true}).waitFor();
      } finally {
        await morning.close();
        await p.bringToFront();
      }
      await layout(p,theme,1440,900);
      if (theme==='sunny') {
        stage='晴日 · 主卡作业与往期小结';
        const lead=home(p).locator('.pc-lead');
        await click(lead,'切换至我的作业');
        await button(lead,'查看作业').waitFor();
        const history=await read(p,'/lessons/list',()=>click(lead,'切换至往期小结'));
        check(Array.isArray(history.items),'无法读取小结');
        await button(lead,'查看小结').waitFor();
        await lead.locator('.pc-dots button').first().click();
      }
      await calendar(p,theme,circuit);
      await classes(p,theme,literature);
      await live(p,t,theme,circuit);
      await homework(p,theme,mine);
    }
    await extraSchedule(p,circuit);
    await feedEdges(p,mine);
    await p.close();
    await t.close();
    await emptySemester();
    check(captures===16 && !issues.length,issues[0] || '截图数目错误');
    return 'PC03-B 双主题六档、按日查课、书架与列表、个人中心返回、签到优先、浮条续接快答、下课、跨班待办草稿恢复、待批回执、已发布评语、长课名和退课后空学期重新加入通过。另测课前等待，浏览器模拟跨页同名班级、跨周、动态加载失败、重试、同名去重、截止、订正与补交，16 张学习首页实拍。';
  } catch (error) {
    // Exclude raw browser logs, classroom codes, answer bodies and credentials.
    throw Error('PC03-B · '+stage+' · '+action+' · '+error.name);
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
}
