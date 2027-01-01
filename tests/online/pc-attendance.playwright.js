async page => {
  // Only use the temporary school created by prepareAttendance.
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview required');
  const shots='output/playwright/pc-restoration/PC08-A/run/PC05-A/shots/';
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const contexts=[],issues=[];
  let stage='准备',action='',captures=0;
  const check=(ok,label)=>{if (!ok) {action=label;throw Error();}};
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const click=(root,name)=>{action='点击'+name;return button(root,name).click();};
  const header=p=>p.locator('.pc-head');
  async function read(p,path,run) {
    const [reply]=await Promise.all([
      p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST'),
      run(),
    ]);
    check(reply.ok(),'接口异常 '+path);
    return reply.json();
  }
  async function login(account) {
    stage='虚构身份登录';
    const context=await page.context().browser().newContext({
      viewport:{width:1440,height:900},reducedMotion:'reduce',
    });
    contexts.push(context);
    const p=await context.newPage();
    p.setDefaultTimeout(16000);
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
    await click(p,'登录');
    await p.locator('main[data-state="signed-in"]').waitFor();
    return p;
  }
  const circuit='电路原理 · 电气 2401';
  const nav=p=>read(p,'/academic/catalog',()=>click(p.getByRole('navigation',{name:'主导航'}),'我的课程'));
  const course=p=>p.locator('.pc-catalog');
  async function useTheme(p,theme) {
    if (await p.locator('.online-pc').getAttribute('data-theme')!==theme) await click(header(p),'切换外观');
    await p.locator('.online-pc[data-theme="'+theme+'"]').waitFor();
  }

  const room=p=>p.locator('.online-pc .ls-room.pc-room');
  const entry=p=>p.locator('.ls-entry');
  const pin=p=>field(p,'四位签到口令');
  const displayed=p=>p.locator('.ls-digits[data-lesson-code]');
  const count=async(p,n)=>{
    action='等待 '+n+' 人';
    await p.bringToFront();
    await room(p).locator('[data-present="'+n+'"]').first().waitFor();
  };
  const label=(p,text)=>p.getByText(text,{exact:true}).first().waitFor();
  const command=(p,name)=>read(p,'/lessons/command',()=>click(p,name));
  const student=data=>{
    check(!('roster' in data || 'code' in data),'学生收到教师字段');
    return data;
  };
  async function visit(p,teacher=false) {
    await p.bringToFront();
    await nav(p);
    if(teacher) {
      await field(p,'搜索课程').fill('电气 2401');
      await read(p,'/academic/catalog',()=>click(p,'搜索'));
    }
    const details=await read(p,'/academic/detail',()=>click(course(p),circuit));
    if(teacher) await p.locator('.pc-class-hub[data-ready=true]').waitFor();
    return details;
  }

  // Replace the four teacher digits only while screenshotting. Students only
  // enter a known invalid sample during captures. Never print a lesson code.
  let sample='';
  async function shoot(p,view,all=false) {
    await p.bringToFront();
    await p.locator('main > .message').waitFor({state:'hidden'});
    for(const [width,height] of all?sizes:[[1440,900]]) {
      await p.setViewportSize({width,height});
      for(const theme of ['sunny','studio']) {
        await useTheme(p,theme);
        action=view+' '+theme+' '+width;
        const overflow=await p.evaluate(async()=>{
          await document.fonts.ready;
          window.scrollTo(0,0);
          document.querySelector('.account-body')?.scrollTo(0,0);
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          if(document.documentElement.scrollWidth>innerWidth+2) return '文档';
          return [...document.querySelectorAll('.pc-head,.pc-room,.ls-digits,.ls-person,.pc-room button,.pc-room input,.pc-room select')].find(el=>{
            const r=el.getBoundingClientRect();
            return r.width && (r.left< -1 || r.right>innerWidth+1);
          })?.tagName;
        });
        check(!overflow,action+' 越界 '+overflow);
        const safe=await p.evaluate(({view,sample})=>{
          if(document.querySelector('input[type=password],.edu-code,dialog[open]')) return false;
          const panels=document.querySelectorAll('[data-lesson-code]');
          if(view==='teacher') {
            const digits=panels[0]?.querySelectorAll(':scope > span');
            return panels.length===1 && digits.length===4 && [...digits].every(el=>/^\d$/.test(el.textContent)) &&
              panels[0].textContent!==sample;
          }
          if(panels.length) return false;
          const expected=['student','error'].includes(view)?sample:'';
          return (document.querySelector('.ls-input input')?.value||'')===expected &&
            [...document.querySelectorAll('.ls-input > span')].map(s=>s.textContent).join('')===expected;
        },{view,sample});
        check(safe,'截图前发现未脱敏字段或输入不符');
        const style='[data-lesson-code] > span { position:relative!important;visibility:hidden!important } '+
          [...sample].map((n,i)=>'[data-lesson-code] > span:nth-child('+(i+1)+')::after { content:"'+n+
            '"!important; position:absolute;inset:0; display:grid;place-items:center;visibility:visible!important }').join('\n');
        const name=(theme==='sunny'?'sunny-':'opal-')+view+(width===1440?'':'-'+width)+'.png';
        await p.mouse.move(width-5,1);
        await p.screenshot({path:shots+name,animations:'disabled',style});
        captures++;
      }
    }
    await p.setViewportSize({width:1440,height:900});
  }

  async function expectInvalid(p,value) {
    await pin(p).fill(value);
    const [r]=await Promise.all([p.waitForResponse(origin+'/lessons/check-in'),click(p,'确认签到')]);
    check(r.status()===400 && (await r.json()).code==='CHECKIN_CODE','未拒绝无效口令');
    await p.getByRole('alert').filter({hasText:'口令不正确'}).waitFor();
  }
  async function conflict(t,name,current) {
    stage=name+'遇版本冲突时重新查询';
    await t.route(origin+'/lessons/command',r=>r.fulfill({
      status:409,json:{code:'LESSON_CONFLICT',message:'课堂已有更新，请核对最新状态。'},
    }),{times:1});
    const [failure,snapshot]=await Promise.all([
      t.waitForResponse(origin+'/lessons/command'),
      t.waitForResponse(r=>r.url()===origin+'/lessons/watch' && r.request().postDataJSON().version===0),
      click(t,name),
    ]);
    const refreshed=await snapshot.json();
    check(failure.status()===409 && refreshed.id===current.id && refreshed.present===current.present &&
      refreshed.version===current.version && await displayed(t).textContent()===refreshed.code,'版本冲突后课次、口令或出勤不符');
  }
  async function returnToClass(p,teacher,group) {
    stage='师生专用课堂导航、折叠和原班返回';
    const rail=p.getByRole('navigation',{name:'课堂导航'});
    const expected=teacher?'签到 互动 快问 复盘':'签到 互动 快答 小结';
    const order=()=>rail.locator('.ia-tools button').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')).join(' '));
    check(await order()===expected && !await p.getByRole('navigation',{name:'主导航'}).count(),'课堂导航顺序或角色不符');
    await button(rail,teacher?'本节课件':'本节资料').waitFor();
    await button(rail,'本节练习').waitFor();
    await click(p,'折叠导航');
    await p.locator('.pc-sidebar[data-rail=small]').waitFor();
    check(await order()===expected && await button(rail,'签到').getAttribute('aria-current')==='page','折叠后导航项改变');
    await click(p,'展开导航');
    await p.locator('.pc-sidebar[data-rail=large]').waitFor();
    const detail=await read(p,'/academic/detail',()=>click(rail,teacher?'班级主页':'课程主页'));
    check(detail.id===group.id,'离开课堂未返回原班');
    await p.getByRole('navigation',{name:'主导航'}).waitFor();
  }
  async function project(t,code) {
    stage='投影预览和暂停';
    const [popup]=await Promise.all([t.waitForEvent('popup'),click(t,'投影预览')]);
    popup.setDefaultTimeout(12000);
    await t.bringToFront();
    await popup.waitForFunction(s=>document.body.textContent.replace(/\s/g,'').includes(s),code);
    check(await popup.evaluate(()=>!window.opener && !document.querySelector('input,.ls-room') &&
      !/林清晏|谢明川|程墨|202401/.test(document.body.textContent)),'投影不应暴露名册或教师窗口');
    await click(t,'暂停投影');
    await label(popup,'等待投影');
    check(!(await popup.locator('body').textContent()).replace(/\s/g,'').includes(code),'暂停残留口令');
    check(await displayed(t).textContent()===code,'暂停改变了当前签到口令');
    await popup.close();
  }

  // Distinguish network loss, an outdated reply, and loss of access. Inject
  // only into this disposable teacher page, never write fabricated attendance.
  async function recovery(t,latest,old) {
    stage='断网与重新读取同课快照';
    const watch=origin+'/lessons/watch';
    const privateFields=t.locator('[data-lesson-code],.ls-person');
    await t.context().setOffline(true);
    try {
      await button(t,'重连').waitFor();
      check(!await privateFields.count(),'断网仍保留教师口令或名单');
    } finally {
      await t.context().setOffline(false);
    }
    await displayed(t).waitFor();
    check(await displayed(t).textContent()===latest.code,'重连后口令变化');
    await count(t,2);
    stage='过期响应不能回滚新出勤';
    const resume=()=>t.evaluate(()=>window.dispatchEvent(new Event('online')));
    await t.route(watch,r=>r.fulfill({json:old}),{times:1});
    const stale=await read(t,'/lessons/watch',resume);
    await t.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    check(stale.version<latest.version && Number(await room(t).getAttribute('data-version'))===latest.version &&
      await displayed(t).textContent()===latest.code,'过期响应覆盖新出勤');
    stage='课堂授权失效与重试';
    await t.route(watch,r=>r.fulfill({status:404,json:{code:'NOT_FOUND'}}),{times:1});
    await resume();
    const retry=t.locator('.ls-retry');
    await button(retry,'重试').waitFor();
    check(!await privateFields.count(),'失权仍展示教师口令或学生名单');
    const restored=await read(t,'/lessons/detail',()=>click(retry,'重试'));
    check(restored.id===latest.id && restored.version===latest.version &&
      restored.present===2 && restored.code===latest.code,'重试恢复了错误的课次或出勤');
    await count(t,2);
  }

  async function combined(t) {
    stage='同开课项跨页合班和二十班上限';
    const extra=t.locator('.ls-extra');
    const expand=async()=>{
      await extra.waitFor();
      if(!await extra.evaluate(el=>el.open)) await extra.locator('summary').click();
      check(await extra.locator('input:disabled:checked').count()===1 &&
        !/大学语文|重修班/.test(await extra.innerText()),'主班或可选班错误');
    };
    const chosen=['电气 2401'];
    async function choose() {
      const box=extra.locator('input:not(:disabled):not(:checked)').first();
      chosen.push(await box.evaluate(el=>el.parentNode.childNodes[1].textContent.trim()));
      await box.check();
    }
    await expand();
    await choose();
    await read(t,'/academic/schedule',()=>click(extra,'下一页'));
    await expand();
    await choose();
    await read(t,'/academic/schedule',()=>click(extra,'上一页'));
    await expand();
    check(await extra.locator('input:checked').count()===2,'翻页丢失首选班');
    while(chosen.length<20) await choose();
    check(!await extra.locator('input:not(:disabled):not(:checked)').count(),'仍可选择第二十一个班');
    const lesson=await read(t,'/lessons/start',()=>click(entry(t),'开始上课'));
    check(lesson.groups.length===20 && lesson.groups.every(g=>chosen.includes(g.groupName)) &&
      lesson.present===0,'合班结果和选择不符');
    await count(t,0);
    await click(t,'下课');
    const ended=await command(t,'仅下课');
    check(ended.id===lesson.id && ended.endedAt,'合班下课异常');
  }

  try {
    const t=await login('teacher01'),a=await login('student01'),b=await login('student03');
    stage='等待开课、单班开课';
    await visit(a);
    await label(entry(a),'等待老师上课');
    const group=await visit(t,true);
    const start=await read(t,'/lessons/start',()=>click(entry(t),'开始上课'));
    check(start.groups.length===1 && start.groups[0].id===group.id && start.total===28 && start.present===0 &&
      start.roster.length===28 && /^\d{4}$/.test(start.code),'单班课次或人数异常');
    await count(t,0);
    const scheduled = p=>header(p).getByText('第 6 讲 · 正弦稳态',{exact:true}).waitFor();
    await scheduled(t);
    check(await displayed(t).textContent()===start.code,'教师口令显示异常');
    await visit(b);
    for(const p of [a,b]) {
      await p.bringToFront();
      const live=student(await read(p,'/lessons/detail',()=>click(entry(p),'进入课堂')));
      check(live.id===start.id && live.status==='absent' && live.present===0,'等待开课后未进入同一课堂');
      await pin(p).waitFor();
      await scheduled(p);
      await button(p,'快答').waitFor();
    }
    await t.bringToFront();
    await button(t,'快问').waitFor();
    await project(t,start.code);
    await conflict(t,'更换口令',start);

    stage='换码、学生明确提交与错误口令';
    const changed=await command(t,'更换口令');
    check(/^\d{4}$/.test(changed.code) && changed.code!==start.code && changed.version>start.version,'换码失败');
    const examples=['1281','0128','0000','0042'].filter(x=>x!==start.code && x!==changed.code);
    sample=examples[0];
    await a.bringToFront();
    let submissions=0;
    a.on('request',r=>{if(r.url()===origin+'/lessons/check-in') submissions++;});
    await pin(a).pressSequentially('0A1');
    check(await pin(a).inputValue()==='01' && await button(a,'确认签到').isDisabled(),'四位校验或前导零错误');
    await pin(a).fill(sample);
    await shoot(a,'student',true);
    check(submissions===0 && await pin(a).inputValue()===sample,'切换主题时丢失输入或自动签到');
    await expectInvalid(a,start.code);
    sample=examples[1];
    await expectInvalid(a,sample);
    await shoot(a,'error');
    check(submissions===2,'错误口令触发重复请求');
    stage='两人签到、人数同步和防重复';
    await pin(a).fill(changed.code);
    const first=student(await read(a,'/lessons/check-in',()=>click(a,'确认签到')));
    check(first.present===1 && first.status==='present' && first.id===start.id,'第一人签到异常');
    await label(a,'已签到');
    await shoot(a,'present');
    await count(t,1);
    await count(b,1);
    let repeated=0;
    b.on('request',r=>{if(r.url()===origin+'/lessons/check-in') repeated++;});
    await pin(b).fill(changed.code);
    const second=student(await read(b,'/lessons/check-in',()=>button(b,'确认签到').evaluate(el=>{el.click();el.click();})));
    check(second.present===2 && second.status==='present' && second.id===start.id && repeated===1,'连续点击重复提交');
    await count(a,2);
    await count(t,2);
    sample=examples[0];
    check(await displayed(t).textContent()===changed.code,'教师口令未同步');
    await shoot(t,'teacher',true);

    stage='未签已签、搜索学号、同名学生和分页';
    const query=field(t,'查找出勤成员'),status=field(t,'筛选出勤状态');
    const rows=t.locator('.ls-person');
    await click(t,'未签');
    check(await rows.count()===20,'未签首屏数量');
    await t.locator('.ls-more').click();
    check(await rows.count()===26,'未签分页数量');
    await query.fill('程墨');
    check(await rows.count()===2,'同名成员搜索');
    const twins=start.roster.filter(r=>r.name==='程墨');
    await query.fill(twins[0].number);
    check(await rows.count()===1,'学号过滤');
    let confirmed=false;
    t.once('dialog',d=>{
      confirmed=d.message().includes(twins[0].number);
      return d.dismiss();
    });
    await click(t,'设为已到 程墨');
    check(confirmed && await button(t,'设为已到 程墨').isVisible(),'同名学生未按学号确认或取消失效');
    await query.fill('');
    await click(t,'已签');
    check(await rows.count()===2,'已签筛选');
    await status.selectOption('');
    await query.fill('20240103');
    await button(t,'设为未到 林清晏').waitFor();
    check(await rows.count()===1,'学生学号定位');
    t.once('dialog',d=>d.accept());
    await conflict(t,'设为未到 林清晏',second);

    stage='教师刷新继续、关闭和重开';
    await t.reload();
    await t.locator('main[data-state="signed-in"]').waitFor();
    await visit(t,true);
    const resumed=await read(t,'/lessons/detail',()=>click(entry(t),'继续课堂'));
    check(resumed.id===start.id && resumed.present===2 && resumed.version===second.version && resumed.code===changed.code,
      '刷新丢失课次、口令或出勤');
    await recovery(t,resumed,start);
    const closed=await command(t,'关闭签到');
    check(!closed.code && closed.present===2,'关闭签到仍有口令或人数异常');
    await button(t,'开启签到').waitFor();
    await shoot(t,'closed');
    const reopened=await command(t,'开启签到');
    check(/^\d{4}$/.test(reopened.code) && reopened.present===2,'重开签到异常');
    await command(t,'关闭签到');
    await button(t,'开启签到').waitFor();

    for(const [p,name,approve] of [[a,'林清晏',true],[b,'谢明川',false]]) {
      stage=approve?'教师修正、学生申请与批准补签':'学生再次申请、拒绝和教师修正';
      await t.bringToFront();
      await status.selectOption('present');
      t.once('dialog',d=>d.accept());
      const marked=await command(t,'设为未到 '+name);
      check(marked.present===1,'教师设为未到失败');
      await status.selectOption('absent');
      await count(p,1);
      const pending=student(await command(p,'申请补签'));
      check(pending.status==='pending' && pending.present===1,'待审计入已到');
      await label(p,'待审批');
      check(!await button(p,'申请补签').count(),'待审仍能重复申请');
      if(approve) await shoot(p,'pending');
      await t.bringToFront();
      await click(t,'补签申请');
      await button(t,'批准补签 '+name).waitFor();
      check(await rows.count()===1,'待审列表数量');
      if(approve) await shoot(t,'approval');
      const result=await command(t,(approve?'批准补签 ':'拒绝补签 ')+name);
      check(result.present===(approve?2:1),'审批人数不符');
      await p.bringToFront();
      await label(p,approve?'已签到':'补签未通过');
      if(!approve) {
        await shoot(p,'rejected');
        await t.bringToFront();
        await status.selectOption('rejected');
        t.once('dialog',d=>d.accept());
        const fixed=await command(t,'设为已到 '+name);
        check(fixed.present===2,'人工修正失败');
        await count(p,2);
      }
    }
    stage='下课及最终人数';
    await count(t,2);
    await click(t,'下课');
    const ended=await command(t,'仅下课');
    check(ended.endedAt && !ended.code && ended.present===2 && ended.id===start.id &&
      ended.roster.filter(r=>r.status==='present').length===2,'归档出勤状态不符');
    for(const p of [a,b,t]) {
      await p.bringToFront();
      await label(p,'课堂已结束');
      await returnToClass(p,p===t,group);
    }
    await combined(t);
    check(!issues.length,'脚本或静态资源异常');
    check(captures===36,'双主题截图遗漏');
    return 'PC05-A 三会话双主题六尺寸 '+captures+' 张。等待、单班与合班、投影暂停、换码和错码、人数 0→1→2、重复提交、搜索与分页、刷新继续、关闭重开、补签批准与拒绝、教师修正和下课通过。';
  } catch(error) {
    // Never forward raw Playwright call logs, which may include input values.
    throw Error('PC05-A · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/)?.[0]);
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
}
