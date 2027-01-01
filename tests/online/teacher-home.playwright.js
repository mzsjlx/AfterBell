async page => {
  // prepareCourseScreens creates a fresh temporary school for this flow.
  const {origin,hostname} = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview required');
  const shots = 'output/playwright/pc-restoration/PC08-A/run/PC03-A/shots/';
  const sizes = [[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const issues = [], contexts = [];
  let stage = '准备', action = '', captures = 0;
  const check = (ok, message) => {
    if (!ok) { action = message; throw Error(); }
  };
  const button = (root, name) => root.getByRole('button',{name,exact:true});
  const click = (root, name) => {
    action = '点击' + name;
    return button(root,name).click();
  };
  const home = p => p.locator('.pc-teacher-home');
  const card = p => home(p).locator('.pc-teach');
  const grading = p => home(p).locator('.pc-grading');
  const rows = p => grading(p).locator('button.pc-review');
  const header = p => p.locator('.pc-head');
  const back = p => click(header(p),'返回');
  const title = (p,name) => {
    action = '等待' + name;
    return header(p).getByRole('heading',{name,exact:true}).waitFor();
  };
  const dashboard = request => request.url() === origin + '/grades/summary' &&
    request.method()==='POST' && request.postDataJSON().dashboard === true;
  async function read(p, path, run) {
    const [response] = await Promise.all([
      p.waitForResponse(r => path === 'dashboard' ? dashboard(r.request()) :
        r.url() === origin+path && r.request().method()==='POST'),
      run(),
    ]);
    check(response.ok(), '业务接口异常 ' + path);
    return response.json();
  }
  async function login(account,width=1440) {
    stage='虚构教师密码登录';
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
    const field = name => p.getByLabel(name,{exact:true});
    await field('账号').fill(account);
    await field('密码').fill(await inbox.text());
    await field('已阅读并同意体验须知').check();
    await field('这是我的个人设备').check();
    const summary=await read(p,'dashboard',()=>click(p,'登录'));
    return {p,summary};
  }
  async function landing(p,theme) {
    await p.locator('.online-pc[data-desktop-page="home"][data-theme="'+theme+'"]').waitFor();
    await title(p,'教学工作台');
    const current=p.getByRole('navigation',{name:'主导航'}).locator('[aria-current="page"]');
    check(await current.getAttribute('aria-label')==='首页','登录后未选中首页');
    await card(p).waitFor();
  }
  async function shot(p,theme,view) {
    action='实拍 '+view;
    await p.locator('main[data-state="signed-in"]').waitFor();
    await p.locator('main > .message').waitFor({state:'hidden'});
    const safe=await p.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all([...document.images].map(image=>image.decode()));
      return !!document.querySelector('.pc-teacher-home') &&
        !document.querySelector('input[type=password],input[autocomplete="one-time-code"],.edu-code,code,canvas,.qr-match,.ls-qr,[data-lesson-code],.ls-room');
    });
    check(safe,'禁止拍摄登录、口令或答卷');
    await p.mouse.move(1,1);
    await p.screenshot({path:shots+'teacher-'+theme+'-'+view+'.png',animations:'disabled',caret:'hide'});
    captures++;
  }
  async function layout(p,theme,width,height) {
    action='视口 '+width+'×'+height;
    await p.setViewportSize({width,height});
    await p.locator('.pc-sidebar[data-rail="'+(width<1400?'small':'large')+'"]').waitFor();
    await p.evaluate(()=>window.scrollTo(0,0));
    const shape=await home(p).evaluate(el=>{
      const box=sel=>el.querySelector(sel).getBoundingClientRect();
      const lead=box('.pc-lead'),timeline=box('.pc-timeline'),table=box('.pc-grading');
      const fits=document.documentElement.scrollWidth<=innerWidth+1 &&
        [lead,timeline,table].every(r=>r.width>0 && r.left>=-1 && r.right<=innerWidth+1);
      return {fits, sunny:lead.right<=timeline.left+1 && table.top>=lead.bottom-1 &&
        table.width>lead.width && lead.width/timeline.width>1.35 && lead.width/timeline.width<1.95,
        studio:lead.width>table.width && table.top>=lead.bottom-1 && table.right<=timeline.left+1 &&
          table.width/timeline.width>1.35 && table.width/timeline.width<1.95};
    });
    check(shape.fits,'首页横向溢出 '+width);
    if (width>=1440) check(shape[theme],'授课卡、课表和批阅分区不符 '+width);
  }
  async function verifySummary(p,theme,summary) {
    action='跨班批阅进度';
    const data=summary.dashboard;
    check(summary.dashboardCanReview && summary.pending===6 && data.length===5,'全局待过目或首页前五条错误');
    check(new Set(data.map(row=>row.groupId)).size===2,'批阅缺少跨班任务');
    await rows(p).nth(4).waitFor();
    check(await rows(p).count()===5,'首页批阅行数错误');
    await p.locator('.pc-sidebar .pc-count').filter({hasText:/^6$/}).waitFor();
    for (const [i,item] of data.entries()) {
      const row=rows(p).nth(i);
      check(await row.getAttribute('data-assignment')===item.assignmentId &&
        await row.getAttribute('data-group')===item.groupId,'批阅任务顺序不符');
      const text=await row.innerText();
      check(text.includes(item.title) && text.includes(item.name),'批阅行缺少标题或班级');
      const progress=(await row.locator('.pc-progress').innerText()).replace(/\s/g,'');
      check(progress.includes(item.submitted+'/'+item.assigned),'已交或应交人数错误');
      const amount=(await row.locator('.pc-amount').innerText()).replace(/\s/g,'');
      check(amount===(item.pending?item.pending+'份':'已批完'),'待过目与已批完状态错误');
      if (theme==='sunny') {
        const time=await row.locator('time[datetime]').getAttribute('datetime');
        check(Date.parse(time)===Date.parse(item.dueAt),'班级截止时间不符');
      }
    }
  }
  async function selectGroup(p,theme,name,room,capture=false) {
    const picker=p.getByRole('dialog',{name:'选择授课班级'});
    await click(card(p),'切换授课班级');
    await button(picker,name).waitFor();
    if (capture) await shot(p,theme,'switch');
    await click(picker,name);
    await picker.waitFor({state:'hidden'});
    action='切换教学班后核实教室';
    await card(p).filter({hasText:room}).waitFor();
    await button(card(p),'开始上课').waitFor();
    return card(p).getAttribute('data-teach-group');
  }
  async function teach(p,theme,summary) {
    stage=theme+' · 工作台';
    await landing(p,theme);
    await verifySummary(p,theme,summary);
    // The landing class depends on the day of the week. Always switch away
    // before selecting the target classroom used in both sets of screenshots.
    stage=theme+' · 切换班级';
    await button(card(p),'开始上课').waitFor();
    if (!(await card(p).innerText()).includes('知行楼 201'))
      await selectGroup(p,theme,'大学语文 · 大学语文合班','知行楼 201');
    const groupId=await selectGroup(p,theme,'电路原理 · 电气 2401','明理楼 301',true);
    const target=summary.dashboard.find(item=>item.title==='基尔霍夫定律');
    check(groupId && target?.groupId===groupId,'所选班级与指定任务不一致');
    for (const [width,height] of sizes) {
      await layout(p,theme,width,height);
      await shot(p,theme,width);
    }
    await layout(p,theme,1440,900);
    stage=theme+' · 指定讲次、课表与日期';
    const lessonText=await card(p).innerText();
    check(lessonText.includes('第 6 讲') && lessonText.includes('正弦稳态') && lessonText.includes('08:00'),
      '授课日期或讲次未跟随所选班级');
    const slots=home(p).locator('.pc-timeline button[data-group]');
    const dates=await slots.locator('time').evaluateAll(els=>els.map(el=>Date.parse(el.dateTime)));
    check(dates.every((n,i)=>Number.isFinite(n) && (!i || dates[i-1]<=n)), '近期课表顺序错误');
    const scheduled=home(p).locator('.pc-timeline button[data-group="'+groupId+'"]');
    const opened=await read(p,'/academic/detail',()=>scheduled.click());
    check(opened.id===groupId && opened.lectureNo===6,'课表打开错误的教学班');
    await p.locator('.edu-hero').getByText('电气 2401',{exact:true}).waitFor();
    await back(p);
    await landing(p,theme);
    await button(card(p),'开始上课').waitFor();
    check(await card(p).getAttribute('data-teach-group')===groupId,'从课表返回后所选班级丢失');
    await click(card(p),'切换授课班级');
    await p.getByRole('dialog',{name:'选择授课班级'}).waitFor();
    await p.goBack();
    await p.getByRole('dialog',{name:'选择授课班级'}).waitFor({state:'hidden'});
    await landing(p,theme);
    stage=theme+' · 开课和续课';
    const launched=await read(p,'/lessons/start',()=>click(card(p),'开始上课'));
    check(launched.groups.length===1 && launched.groups[0].id===groupId && launched.total===3,'开课目标错误');
    const classroom=p.locator('.ls-teacher .ls-title');
    await classroom.getByText('电气 2401',{exact:true}).waitFor();
    await back(p);
    await landing(p,theme);
    await button(card(p),'回到课堂').waitFor();
    await rows(p).nth(4).waitFor();
    await shot(p,theme,'live');
    const resumed=await read(p,'/lessons/detail',()=>click(card(p),'回到课堂'));
    check(resumed.id===launched.id && !resumed.endedAt,'回到课堂未续接同一课次');
    await classroom.getByText('电气 2401',{exact:true}).waitFor();
    await click(classroom,'下课');
    const ended=await read(p,'/lessons/command',()=>click(p.getByRole('dialog'),'仅下课'));
    check(ended.id===launched.id && ended.endedAt,'课堂未正常结束');
    await classroom.getByText('课堂已结束',{exact:true}).waitFor();
    await back(p);
    await landing(p,theme);
    await button(card(p),'开始上课').waitFor();
    stage=theme+' · 指定任务与班级';
    const row=rows(p).filter({hasText:target.title});
    const roster=await read(p,'/grades/roster',()=>row.click());
    check(roster.items.length===target.assigned &&
      roster.items.every(r=>r.assignmentId===target.assignmentId && r.groupId===groupId),'点进批阅后名单串班或串任务');
    await title(p,'作业批阅');
    await p.locator('.rv-body .mat-label').filter({hasText:target.title}).waitFor();
    check(await p.getByLabel('批阅班级',{exact:true}).inputValue()===groupId,'批阅班级未预选');
    await back(p);
    await landing(p,theme);
    await click(grading(p),'6 份待过目');
    await p.locator('.rv-body').getByText('全部答卷',{exact:true}).waitFor();
    await back(p);
    await landing(p,theme);
    await click(grading(p),'全部批阅');
    await p.locator('.rv-body').getByText('全部答卷',{exact:true}).waitFor();
    await back(p);
    await landing(p,theme);
    stage=theme+' · 个人中心返回';
    await click(p.locator('.pc-sidebar'),'账户菜单');
    await click(p.locator('.pc-sidebar .pc-pop'),'个人中心');
    await title(p,'个人中心');
    await back(p);
    await landing(p,theme);
    await rows(p).nth(4).waitFor();
  }
  async function combinedAndLive(p) {
    const classroom=p.locator('.ls-teacher .ls-title');
    stage='合班与多堂选择';
    await layout(p,'studio',1440,900);
    await button(card(p),'开始上课').waitFor();
    await click(card(p),'切换授课班级');
    const panel=p.locator('.pc-teach-panel');
    await click(panel,'合班上课');
    await panel.getByRole('checkbox',{name:/自动化 2402/}).check();
    const joined=await read(p,'/lessons/start',()=>click(panel,'开始上课 · 2 个班'));
    check(joined.groups.length===2 && joined.total===4,'合班授课人数不正确');
    await classroom.getByText(/自动化 2402/).waitFor();
    await back(p);
    await landing(p,'studio');
    await button(card(p),'回到课堂').waitFor();
    await selectGroup(p,'studio','大学语文 · 大学语文合班','知行楼 201');
    const second=await read(p,'/lessons/start',()=>click(card(p),'开始上课'));
    check(second.id!==joined.id && second.groups.length===1,'不同班级开课混淆');
    await classroom.getByText('大学语文合班',{exact:true}).waitFor();
    await back(p);
    await landing(p,'studio');
    await click(card(p),'选择课堂');
    await panel.getByRole('button',{name:/自动化 2402/}).waitFor();
    const restore=await read(p,'/lessons/detail',()=>panel.getByRole('button',{name:/自动化 2402/}).click());
    check(restore.id===joined.id,'多堂并行时未返回所选课堂');
    async function end(id) {
      await button(classroom,'下课').waitFor();
      await click(classroom,'下课');
      const ended=await read(p,'/lessons/command',()=>click(p.getByRole('dialog'),'仅下课'));
      check(ended.id===id && ended.endedAt,'下课目标错误');
      await classroom.getByText('课堂已结束',{exact:true}).waitFor();
      await back(p);
      await landing(p,'studio');
    }
    await end(joined.id);
    const single=await read(p,'/lessons/detail',()=>card(p).getByRole('button',{name:/回到课堂/}).click());
    check(single.id===second.id,'仍在进行的另一堂课丢失');
    await end(second.id);
  }
  // Synthetic catalog boundaries only. Do not include them in the captures or start lessons here.
  async function catalogEdges(p) {
    stage='空班、任教待审核与跨页返回';
    let sample, mode='empty';
    const offsets=[];
    await p.route(origin+'/academic/catalog',async route=>{
      const body=route.request().postDataJSON();
      if (!body?.agenda) return route.continue();
      if (!sample) sample=await (await route.fetch()).json();
      const offset=body.offset || 0;
      offsets.push(offset);
      const pending=Array.from({length:100},(_,i)=>({...sample.items[0],id:'pending-'+(i+offset),
        status:'pending',nextOn:null}));
      const approved=sample.items.filter(g=>g.status==='approved').slice(0,2);
      const items=mode==='empty'?[]:mode==='pending'?pending:
        mode==='late'?(offset<200?pending:approved):approved.slice(offset,offset+1);
      const total=mode==='empty'?0:mode==='pending'?100:mode==='late'?202:2;
      await route.fulfill({json:{...sample,total,items}});
    });
    const load=async value=>{mode=value;offsets.length=0;await p.reload();await landing(p,'studio');};
    await load('empty');
    await card(p).getByText('暂无班级',{exact:true}).waitFor();
    await button(card(p),'我的课程').waitFor();
    await load('pending');
    await card(p).getByText('任教待审核',{exact:true}).waitFor();
    check(!await button(card(p),'开始上课').count(),'待审核班不得开课');
    await load('late');
    await button(card(p),'开始上课').waitFor();
    check(offsets.includes(100) && offsets.includes(200),'未继续读取待审核班之后的页面');
    await load('split');
    await button(card(p),'开始上课').waitFor();
    await click(card(p),'切换授课班级');
    const panel=p.locator('.pc-teach-panel');
    await click(panel,'查看更多班级');
    const next=sample.items.filter(g=>g.status==='approved')[1];
    await click(panel,next.name+' · '+next.groupName);
    const selected=p.locator('.pc-teach[data-teach-group="'+next.id+'"]');
    await button(selected,'开始上课').waitFor();
    await click(grading(p),'全部批阅');
    await title(p,'作业批阅');
    await back(p);
    await button(selected,'开始上课').waitFor();
    await p.unroute(origin+'/academic/catalog');
  }
  try {
    const {p,summary}=await login('teacher01');
    await teach(p,'sunny',summary);
    await click(header(p),'切换外观');
    await p.locator('.online-pc[data-theme="studio"]').waitFor();
    const studio=await read(p,'dashboard',()=>p.reload());
    await teach(p,'studio',studio);
    stage='加载失败与重试';
    await p.route(origin+'/grades/summary',route=>dashboard(route.request())?
      route.fulfill({status:500,json:{code:'INTERNAL_ERROR'}}):route.continue());
    await p.reload();
    await grading(p).getByText(/批阅进度加载失败/).waitFor();
    check(!await rows(p).count(),'失败后仍暴露过期批阅行');
    await p.unroute(origin+'/grades/summary');
    const retry=await read(p,'dashboard',()=>click(grading(p),'重新加载'));
    await verifySummary(p,'studio',retry);
    await combinedAndLive(p);
    await catalogEdges(p);
    await p.close();
    for (const [account,empty] of [['teacher02','暂无批阅权限'],['teacher04','暂无作业']]) {
      const {p:other,summary:limited}=await login(account,1024);
      stage=empty;
      await landing(other,'sunny');
      await grading(other).getByText(new RegExp(empty)).waitFor();
      await button(card(other),'开始上课').waitFor();
      check(limited.dashboardCanReview===(account==='teacher04') &&
        !limited.dashboard.length && !await rows(other).count(),'无权或空班串入其他教师批阅数据');
      await layout(other,'sunny',1024,640);
      if (account==='teacher04') check((await card(other).innerText()).includes('理学与人文通识'),'长班名错误');
    }
    check(captures===16 && !issues.length,issues[0] || '实拍数量错误');
    return 'PC03-A 教师双主题、六档尺寸、授课日期与讲次、切班开课与续课、合班及并行课堂选择、跨班前五项及指定任务批阅、个人中心返回、批阅失败重试、授课权限及长班名空态通过，模拟空班、待审和跨页返回通过。16 张工作台实拍。';
  } catch (error) {
    // Do not echo Playwright call logs, login values, rosters or lesson data.
    throw Error('PC03-A · '+stage+' · '+action+' · '+error.name);
  } finally {
    await Promise.all(contexts.map(context=>context.close()));
  }
}
