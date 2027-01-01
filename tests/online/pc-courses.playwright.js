async page => {
  // Only use the temporary school created by prepareCourseScreens.
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview required');
  const shots='output/playwright/pc-restoration/PC08-A/run/PC04-A/shots/';
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const contexts=[],issues=[];
  let stage='准备',action='',captures=0;
  const check=(ok,label)=>{if (!ok) {action=label;throw Error();}};
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const click=(root,name)=>{action='点击'+name;return button(root,name).click();};
  const header=p=>p.locator('.pc-head');
  const back=p=>click(header(p),'返回');
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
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
  const circuit='电路原理 · 电气 2401';
  const nav=p=>read(p,'/academic/catalog',()=>click(p.getByRole('navigation',{name:'主导航'}),'我的课程'));
  const course=p=>p.locator('.pc-catalog');
  async function useTheme(p,theme) {
    if (await p.locator('.online-pc').getAttribute('data-theme')!==theme) await click(header(p),'切换外观');
    await p.locator('.online-pc[data-theme="'+theme+'"]').waitFor();
  }
  async function edges(p,selector) {
    const original=p.viewportSize();
    for (const [width,height] of [...sizes,[1024,640],[1199,860],[1200,860],[1399,860],[1400,860],
      [1799,860],[1800,860],[2209,860],[2210,860],[1536,864]]) {
      action=selector+' 布局 '+width;
      await p.setViewportSize({width,height});
      check(await p.locator(selector).first().evaluate(async el=>{
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const box=el.getBoundingClientRect();
        return box.width>0 && box.left>=-1 && box.right<=innerWidth+1 &&
          document.documentElement.scrollWidth<=innerWidth+1 &&
          el.scrollWidth<=el.clientWidth+2;
      }),action+' 横向溢出');
    }
    await p.setViewportSize(original);
  }
  async function shot(p,theme,role,view) {
    const width=p.viewportSize().width;
    action=role+' '+view+' '+theme+' '+width;
    await p.locator('main > .message').waitFor({state:'hidden'});
    await p.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all(Array.from(document.images,i=>i.decode()));
      const cover=document.querySelector('.pc-tc-volume');
      if(cover){
        const bg=getComputedStyle(cover,'::after').backgroundImage.match(/url\(["']?([^"')]+)/);
        if(!bg) throw Error('封面背景缺失');
        const image=new Image();
        image.src=bg[1];
        await image.decode();
      }
      window.scrollTo(0,0);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    });
    const fits=await p.evaluate(()=>{
      const items=[...document.querySelectorAll('.pcc-volume,.pc-tc,.pcc-tools,.pcd-banner,.pcd-columns,.pc-catalog-slot,.pcc-days,.pc-tc-table')];
      return document.documentElement.scrollWidth<=innerWidth+1 && items.every(e=>{
        const r=e.getBoundingClientRect();
        return r.width>0 && r.left>=-1 && r.right<=innerWidth+1;
      }) && !document.querySelector('input[type="password"],.edu-code,dialog[open]');
    });
    check(fits,action+' 横向越界或显示凭据');
    if(view==='shelf') {
      const books=await p.locator('.pcc-shelf button').evaluateAll(es=>es.map(el=>el.getBoundingClientRect().y));
      check(books.length===8 && books[0]===books[3] && books[4]>books[0] && books[4]===books[7],action+' 书架未按四列排布 '+books.join(','));
    }
    if(view==='course') {
      const ratio=await p.locator('.pc-tc-cover').evaluate(el=>el.offsetWidth/el.nextElementSibling.offsetWidth);
      check(ratio>.48 && ratio<.82,'授课安排占比 '+ratio);
    }
    await p.screenshot({path:shots+[role,theme,view,width].join('-')+'.png',animations:'disabled'});
    captures++;
  }
  const search=async(p,q)=>{
    await field(p,'搜索课程').fill(q);
    if (q) await click(p,'搜索');
  };
  async function timetable(p,theme,role) {
    stage=role+' '+theme+' 日程';
    await click(course(p),'课表');
    const cal=p.locator('.pcc-calendar');
    const days=cal.locator('.pcc-days button');
    await button(cal,circuit).waitFor();
    await shot(p,theme,role,'schedule');
    await edges(p,'.pcc-calendar');
    await click(cal,'今天');
    const date=field(cal,'选择日期');
    check(await date.inputValue()===today && (await button(cal,circuit).innerText()).includes('正弦稳态'),'当日讲次缺失');
    await click(cal,circuit);
    await p.locator('.edu-hero').getByText('电气 2401',{exact:true}).waitFor();
    await back(p);
    await button(cal,circuit).waitFor();
    check(await button(cal,'按日').getAttribute('aria-pressed')==='true','从课程详情返回日期丢失');
    await click(cal,'按周');
    const from=await date.getAttribute('min'),to=await date.getAttribute('max');
    await date.fill(from);
    check(!await button(cal,'上一周').isEnabled(),'越过开学日');
    await date.fill(to);
    check(!await button(cal,'下一周').isEnabled(),'越过学期末');
    await click(cal,'今天');
    await click(cal,'按周');
    const direction=await button(cal,'下一周').isEnabled()?'下一周':'上一周';
    if(await button(cal,direction).isEnabled()){
      await click(cal,direction);
      check(await date.inputValue()!==today && !(await cal.innerText()).includes('正弦稳态'),'跨周串讲次');
    }
    check(await days.count()===7,'日历不完整');
  }
  async function learner(p,theme,teacher) {
    stage=theme+' 学生课程书架';
    await useTheme(p,theme);
    await nav(p);
    const books=p.locator('.pcc-shelf button');
    await books.nth(7).waitFor();
    for(const [width,height] of sizes){
      await p.setViewportSize({width,height});
      await shot(p,theme,'student','shelf');
    }
    await p.setViewportSize({width:1440,height:900});
    await click(p,'下一页');
    check(await books.count()===1,'分页数量');
    const id=await books.first().getAttribute('data-group');
    const g=await read(p,'/academic/detail',()=>books.first().click());
    check(g.id===id,'第二页教学班定位');
    await button(p,'退课').waitFor();
    await back(p);
    await books.first().waitFor();
    check(await books.first().getAttribute('data-group')===id && await books.count()===1,'返回页码不符');
    await click(p,'上一页');
    await click(course(p),'列表');
    await button(p.locator('.pcc-list'),circuit).waitFor();
    await search(p,'周明远');
    await button(course(p),circuit).waitFor();
    await search(p,'无此课程');
    await click(p,'清除搜索');
    await click(course(p),'书架');
    stage=theme+' · 开课后的学习入口';
    await nav(teacher);
    await click(course(teacher),circuit);
    const live=await read(teacher,'/lessons/start',()=>click(teacher,'开始上课'));
    await teacher.locator('.ls-teacher .ls-title').waitFor();
    await p.bringToFront();
    const lessonGroup=await read(p,'/academic/detail',()=>click(course(p),circuit));
    check(live.groups.length===1 && live.groups[0].id===lessonGroup.id,'学生课程与教师开课班不匹配');
    await button(p.locator('.ls-entry'),'进入课堂').waitFor();
    await p.locator('.pcd-recent').waitFor();
    await p.locator('.pcd-task').first().waitFor();
    await shot(p,theme,'student','detail');
    await edges(p,'.pc-course-detail');
    const entered=await read(p,'/lessons/detail',()=>click(p.locator('.ls-entry'),'进入课堂'));
    check(entered.id===live.id && !('code' in entered),'课堂入口或权限不符');
    await p.locator('.ls-room[data-active=attendance]').waitFor();
    await back(p);
    await teacher.bringToFront();
    await click(teacher.locator('.ls-teacher .ls-title'),'下课');
    await read(teacher,'/lessons/command',()=>click(teacher.getByRole('dialog'),'仅下课'));
    await teacher.getByText('课堂已结束',{exact:true}).waitFor();
    await click(teacher.getByRole('navigation',{name:'课堂导航'}),'班级主页');
    await teacher.locator('.pc-class-hub[data-ready=true]').waitFor();
    await teacher.getByRole('navigation',{name:'主导航'}).waitFor();
    await p.bringToFront();
    await p.getByText('等待老师上课',{exact:true}).waitFor();
    await p.locator('.pcd-recent').click();
    await p.locator('.online-pc[data-desktop-page=material]').waitFor();
    await back(p);
    await click(p,'课程讲次');
    await p.locator('.pcd-lectures').getByText(/正弦稳态/).waitFor();
    await click(p,'继续学习');
    await click(header(p),'切换课程');
    await p.locator('.pcd-options button').first().waitFor();
    await click(p,'关闭');
    await back(p);
    await button(course(p),circuit).waitFor();
    const terms=field(p,'选择学期');
    const current=await terms.inputValue();
    await terms.selectOption('all');
    await p.locator('.pcc-count').getByText('10 门').waitFor();
    const other=await terms.locator('option').evaluateAll((es,v)=>es.find(e=>e.value!==v&&e.value!=='all').value,current);
    await terms.selectOption(other);
    await p.locator('.pcc-shelf button').filter({hasText:'电路原理'}).waitFor();
    check(await books.count()===1,'跨学期数据错误');
    await terms.selectOption(current);
    await button(course(p),circuit).waitFor();
    await timetable(p,theme,'student');
  }
  async function instructor(p,theme) {
    stage=theme+' 教师课程与单科';
    await useTheme(p,theme);
    await nav(p);
    const list=p.locator('.pc-tc-catalog');
    const plan=p.locator('.pc-tc-plan');
    await button(list,'查看整门课程 电路原理').waitFor();
    await list.locator('.pc-tc-pending').first().waitFor();
    await shot(p,theme,'teacher','catalog');
    await edges(p,'.pc-tc-catalog');
    await search(p,'电气 2401');
    await button(list,circuit).waitFor();
    await button(list,'电路原理 · 自动化 2402').waitFor({state:'detached'});
    await click(list,'查看整门课程 电路原理');
    await button(plan,'电路原理 · 自动化 2402').waitFor();
    await back(p);
    await button(list,circuit).waitFor();
    check(await field(p,'搜索课程').inputValue()==='电气 2401','从整门课程返回未恢复搜索条件');
    await click(list,'查看整门课程 电路原理');
    await button(plan,'电路原理 · 自动化 2402').waitFor();
    await button(plan,circuit).waitFor();
    await plan.locator('.pc-tc-pending').first().waitFor();
    check((await plan.innerText()).includes('换路定则复讲') && (await plan.innerText()).includes('正弦稳态'),'未恢复本课程双班讲次');
    for(const [width,height] of sizes){
      await p.setViewportSize({width,height});
      await shot(p,theme,'teacher','course');
    }
    await p.setViewportSize({width:1440,height:900});
    const target=await read(p,'/academic/detail',()=>click(plan,circuit));
    await read(p,'/academic/invite',()=>click(p,'邀请学生'));
    await p.locator('.edu-code').waitFor();
    await click(header(p),'切换班级');
    const next=await read(p,'/academic/detail',()=>p.locator('.pcd-options button').filter({hasText:'自动化 2402'}).click());
    check(target.id!==next.id && target.offeringId===next.offeringId,'切班错误');
    await button(p,'邀请学生').waitFor();
    check(!await p.locator('.edu-code').count(),'切班遗留邀请码');
    await back(p);
    await click(plan,'切换课程');
    await button(list,circuit).waitFor();
    await timetable(p,theme,'teacher');
  }
  async function additional() {
    // Keep the school used for the gallery unchanged. All writes use a second disposable school.
    stage='第二学校长课名与授课安排';
    const {p:t}=await login('teacher04');
    const {p:s}=await login('student05');
    const nav=(p,name)=>click(p.getByRole('navigation',{name:'主导航'}),name);
    const courses=async p=>{
      if(!await p.locator('.online-pc[data-desktop-page=courses]').count())
        await read(p,'/academic/catalog',()=>nav(p,'我的课程'));
      await field(p,'选择学期').waitFor();
    };
    const foreign=async p=>{
      await courses(p);
      const item=p.locator('.pc-catalog').getByRole('button',{name:/^跨学科研究方法/});
      const row=await read(p,'/academic/detail',()=>item.click());
      check(row.code==='CIR101' && row.groupName.includes('理学与人文'),'第二学校定位错误');
      return row;
    };
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
    const original=await foreign(t);
    await click(t,'编辑授课安排');
    const edit=t.getByRole('dialog',{name:'编辑授课安排'});
    for (const theme of ['sunny','studio']) {
      await edges(t,'.mc-editor');
      if(theme==='sunny') {
        await click(edit,'取消');
        await useTheme(t,'studio');
        await click(t,'编辑授课安排');
      }
    }
    await field(edit,'上课地点').fill('致远楼 302');
    await field(edit,'讲次').fill('7');
    await field(edit,'本讲标题').fill('教学安排测试');
    await click(edit,'保存修改');
    await edit.getByRole('alert').filter({hasText:'请选择授课日期'}).waitFor();
    await field(edit,'授课日期').fill(today);
    const updated=await read(t,'/academic/edit',()=>click(edit,'保存修改'));
    check(updated.groupId===original.id,'编辑错误的教学班');
    await t.locator('.edu-hero').getByText('致远楼 302').waitFor();
    const {invite}=await read(t,'/academic/invite',()=>click(t,'邀请学生'));
    const openJoin=async value=>{
      await courses(s);
      await click(s,'加入课程');
      await field(s,'选课邀请码').fill(value);
    };
    const rejected=async()=>{
      const [reply]=await Promise.all([
        s.waitForResponse(r=>new URL(r.url()).pathname==='/academic/enroll' && r.request().method()==='POST'),
        click(s,'确认选课'),
      ]);
      check(reply.status()===409,'重复或已使用的邀请未被拒绝');
      await field(s,'选课邀请码').fill('');
      await back(s);
      await s.locator('.pc-catalog').waitFor();
    };
    stage='同校重复加入、退课取消与确认';
    await openJoin(invite);
    await rejected();
    const current=await foreign(s);
    check(current.id===original.id && current.room==='致远楼 302' && current.lectureOn===today &&
      current.lectureNo===7 && current.lectureTitle==='教学安排测试','学生未读到授课变更');
    let warned=false;
    s.once('dialog',async d=>{warned=d.message().includes('确认退出');await d.dismiss();});
    await click(s,'退课');
    check(warned && await button(s,'退课').isVisible(),'取消退课未留在原班');
    s.once('dialog',d=>d.accept());
    await read(s,'/academic/drop',()=>click(s,'退课'));
    await s.locator('.pcc-blank').waitFor();
    for (const theme of ['sunny','studio']) {
      await useTheme(s,theme);
      await shot(s,theme,'student','empty');
    }
    stage='重新选课与拒绝已使用的邀请码';
    await click(s,'加入课程');
    await field(s,'选课邀请码').fill(invite);
    const joined=await read(s,'/academic/enroll',()=>click(s,'确认选课'));
    check(joined.groupId===original.id,'重新加入课程进入错误的教学班');
    await button(s,'退课').waitFor();
    await openJoin(invite);
    await rejected();
    const create=async personal=>{
      await courses(t);
      await click(t,'创建课程');
      await field(t,'课程名称').fill(personal?'个人写作课':'艺术设计');
      await field(t,'课程编号').fill(personal?'PCW101':'PCA102');
      await field(t,'教学班名称').fill('创意一班');
      await field(t,'上课地点').fill('知行楼 303');
      return read(t,'/academic/create',()=>click(t,personal?'确认创建':'提交审核'));
    };
    stage='建课时长校验';
    await courses(t);
    await click(t,'创建课程');
    await edges(t,'.edu-body form');
    await field(t,'课程名称').fill('独立阅读');
    await field(t,'课程编号').fill('BOOK123');
    await field(t,'教学班名称').fill('阅读班');
    await field(t,'上课地点').fill('教学楼 208');
    await field(t,'结束时间').fill('07:30');
    await click(t,'提交审核');
    await t.getByText('结束时间需晚于开始时间',{exact:true}).waitFor();
    check(await field(t,'教学班名称').inputValue()==='阅读班','校验后输入未保留');
    t.once('dialog',d=>d.accept());
    await back(t);
    await t.locator('.pc-catalog').waitFor();
    stage='学校开课申请与待审限制';
    const pending=await create(false);
    await t.getByText('等待学校审核',{exact:true}).waitFor();
    check(pending.status==='pending' && !(await button(t,'邀请学生').count()) &&
      !(await button(t,'编辑授课安排').count()),'待审班可操作');
    stage='个人课程跨空间选课与草稿取消';
    await click(t,'账户菜单');
    await click(t,'身份管理');
    t.once('dialog',d=>d.accept());
    const {user}=await read(t,'/auth/personal',()=>click(t,'创建个人空间'));
    await t.getByRole('heading',{name:'教学工作台',exact:true}).waitFor();
    const own=await create(true);
    check(own.status==='approved','个人课程未自动批准');
    const personal=await read(t,'/academic/invite',()=>click(t,'邀请学生'));
    await nav(s,'消息');
    await s.locator('.msg-preview').first().click();
    await field(s,'消息内容').fill('仅用于检验选课前的草稿保护');
    await openJoin(personal.invite);
    let cancelled=false;
    s.once('dialog',async d=>{cancelled=d.message().includes('未发送的消息');await d.dismiss();});
    await click(s,'确认选课');
    check(cancelled && await field(s,'选课邀请码').inputValue()===personal.invite,'取消跨空间选课时未保护输入');
    s.once('dialog',d=>d.accept());
    const accepted=await read(s,'/academic/enroll',()=>click(s,'确认选课'));
    check(accepted.groupId===own.groupId && accepted.workspaceId===user.active.workspaceId &&
      accepted.memberId!==joined.memberId,'个人课程切换空间错误');
    await s.getByRole('heading',{name:'学习首页',exact:true}).waitFor();
    await courses(s);
    await button(s,'个人写作课 · 创意一班').waitFor();
    check(await s.locator('.pcc-shelf button').count()===1,'切换空间后课程混入');
  }
  try {
    const {p:t}=await login('teacher01');
    const {p:s}=await login('student01');
    for(const theme of ['sunny','studio']){
      await learner(s,theme,t);
      await instructor(t,theme);
    }
    stage='课程加载失败与重试';
    const url=origin+'/academic/catalog';
    await s.route(url,r=>r.fulfill({status:503,json:{message:'临时不可用'}}),{times:1});
    await click(s.getByRole('navigation',{name:'主导航'}),'我的课程');
    await click(course(s),'重试');
    await button(course(s),circuit).waitFor();
    stage='第 101 项同名排课与跨页定位';
    const path=origin+'/academic/schedule';
    const pages=new Set();
    let schedule;
    await s.route(path,async r=>{
      const offset=r.request().postDataJSON().offset||0;
      pages.add(offset);
      if(!schedule) schedule=await (await r.fetch()).json();
      const data={...schedule};
      const real=data.items.find(g=>g.groupName==='电气 2401');
      if (!real) return r.fulfill({json:schedule});
      data.total=101;
      data.items=offset?[real]:Array.from({length:100},(_,i)=>({...real,id:'local-'+i,room:'测试教室 '+i}));
      await r.fulfill({json:data});
    });
    await click(course(s),'课表');
    await click(s.locator('.pcc-week'),'今天');
    const real=s.locator('.pcc-session').filter({hasText:'明理楼 301'});
    await real.waitFor();
    check(pages.has(100) && await s.locator('.pcc-session').count()===101,'遗漏日程后页');
    const chosen=await read(s,'/academic/detail',()=>real.click());
    check(chosen.groupName==='电气 2401' && chosen.room==='明理楼 301','同名教学班定位错误');
    await s.unroute(path);
    await additional();
    check(captures===34 && !issues.length,issues[0]||'截图数量错误');
    return 'PC04-A 双主题六档 34 张，课程书架、分页返回、搜索、跨学期、讲次、课表边界、开课进课、切班和邀请码、编辑日程、建课待审及跨空间选课通过。另模拟失败重试和 101 项同名排课。';
  } catch(error) {
    throw Error('PC04-A · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.split('\n').find(s=>s.includes('<anonymous>')));
  } finally {await Promise.all(contexts.map(c=>c.close()));}
}
