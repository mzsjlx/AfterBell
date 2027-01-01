async page => {
  // Only use the temporary school created by prepareAttendance.
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview required');
  const shots='output/playwright/pc-restoration/PC08-A/run/PC05-B/shots/';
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
          return [...document.querySelectorAll('.pc-head,.pc-room,.ls-digits,.ls-person,.pc-room button,.pc-room input,.pc-room select,.pc-room textarea')].find(el=>{
            const r=el.getBoundingClientRect();
            return r.width && (r.left< -1 || r.right>innerWidth+1);
          })?.tagName;
        });
        check(!overflow,action+' 越界 '+overflow);
        if(view==='answer' || view==='collect') {
          const primary=await p.locator('.pcq-actions .pcq-primary').boundingBox();
          check(primary && primary.y>=0 && primary.y+primary.height<=height+1,action+' 主按钮首屏显示不完整 '+Math.ceil(primary?.y+primary?.height)+'/'+height);
        }
        if(view==='answer') {
          const full=await p.locator('.pcq-answer').evaluate(panel=>{
            const pad=panel.querySelector('.pcq-pad');
            const css=getComputedStyle(panel);
            const available=panel.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
            return pad && pad.clientWidth>=available*.85;
          });
          check(full,action+' 快答编辑区未铺满内容列');
        }
        check(!await p.locator('[data-lesson-code],.ls-digits,.edu-code,input[type=password],dialog[open]').count(),'截图前发现敏感字段');
        const name=(theme==='sunny'?'sunny-':'opal-')+view+(width===1440?'':'-'+width)+'.png';
        await p.mouse.move(width-5,1);
        await p.screenshot({path:shots+name,animations:'disabled'});
        captures++;
      }
    }
    await p.setViewportSize({width:1440,height:900});
  }

  async function sync(p,state) {
    action='同步版本 '+state.version;
    await p.bringToFront();
    await p.waitForFunction(v=>Number(document.querySelector('.pc-room')?.dataset.version)>=v,state.version);
  }
  const tool=(p,name)=>click(p.locator('.ia-tools'),name);
  const latest=s=>s.activity.rounds.at(-1);
  const answer=p=>field(p,'我的回答');
  async function submit(p,name,run=()=>click(p,name)) {
    await p.bringToFront();
    const s=await read(p,'/lessons/interact',run);
    await sync(p,s);
    return s;
  }
  async function enter(p) {
    await visit(p);
    return student(await read(p,'/lessons/detail',()=>click(entry(p),'进入课堂')));
  }
  async function oldLabels(select) {
    const values=await select.locator('option').allTextContents();
    check(['流畅','需引导','思路清晰','继续努力'].every(value=>values.includes(value)),'旧版评价选项遗漏');
  }
  // Isolate the extra row in a read-only tab. This is not a fourth live submission
  // and must never be used to capture screenshots or to mutate the live lesson.
  async function simulatePaging(teacher,collection) {
    stage='独立模拟四份快答翻页';
    const tab=await teacher.context().newPage();
    tab.setDefaultTimeout(16000);
    tab.on('pageerror',()=>issues.push('模拟翻页异常'));
    try {
      await tab.goto(origin);
      await visit(tab,true);
      const fixture=JSON.parse(JSON.stringify(collection));
      fixture.endedAt=fixture.serverTime;
      const round=latest(fixture);
      const extra=fixture.roster.find(person=>person.status==='absent');
      round.responses.push({...round.responses[0],memberId:extra.memberId,id:extra.memberId,name:extra.name,answer:'翻页样例'});
      round.count=round.responses.length;
      await tab.route(origin+'/lessons/interact',r=>r.abort());
      await tab.route(origin+'/lessons/detail',r=>r.fulfill({json:fixture}));
      await read(tab,'/lessons/detail',()=>click(entry(tab),'继续课堂'));
      await tool(tab,'快问');
      const list=tab.locator('.pcq-response');
      await label(tab,'翻页样例');
      check(await list.count()===3 && await button(tab,'上一页').isDisabled(),'模拟首屏数量或上一页异常');
      await click(tab,'下一页');
      check(await list.count()===1 && await button(tab,'下一页').isDisabled(),'模拟尾页数量或下一页异常');
      await click(tab,'上一页');
      await label(tab,'翻页样例');
      await click(tab,'下一页');
      await field(tab,'搜索姓名或关键词').fill('翻页样例');
      await label(tab,'翻页样例');
      check(await list.count()===1 && await button(tab,'上一页').isDisabled(),'模拟翻页后检索未复位');
    } finally {
      await tab.close();
    }
  }

  try {
    const t=await login('teacher01'),a=await login('student01'),b=await login('student02'),c=await login('student03');
    stage='同班三人签到并关闭口令';
    await visit(t,true);
    const start=await read(t,'/lessons/start',()=>click(entry(t),'开始上课'));
    for (const p of [a,b,c]) {
      check((await enter(p)).id===start.id,'学生进入错误课次');
      await pin(p).fill(start.code);
      student(await read(p,'/lessons/check-in',()=>click(p,'确认签到')));
    }
    await count(t,3);
    const closed=await command(t,'关闭签到');
    check(!closed.code && closed.present===3,'签到未关闭');
    for (const p of [t,a,b,c]) {
      await sync(p,closed);
      await tool(p,'互动');
    }
    stage='零反馈';
    await click(t,'反馈');
    await t.locator('.pcf-zero').waitFor();
    await shoot(t,'empty');
    await click(t,'抢答');

    stage='撤回重举、批准、确认、点名与评价';
    const hand=await submit(t,'开始抢答');
    await sync(a,hand);
    await submit(a,'举手抢答');
    await sync(t,await submit(a,'撤回举手'));
    check(!await button(t,'批准抢答 林清晏').count(),'撤回后仍能批准');
    await sync(t,await submit(a,'举手抢答'));
    await sync(a,await submit(t,'批准抢答 林清晏'));
    await button(a,'确认回答').waitFor();
    await shoot(a,'hand-student');
    await sync(t,await submit(a,'确认回答'));
    await submit(t,'林清晏 本轮设为 2 分');
    const evaluated=await submit(t,'思路清晰');
    check(latest(evaluated).responses.some(r=>r.points===2 && r.label==='思路清晰'),'抢答评价异常');
    for (const p of [b,c]) {
      await sync(p,evaluated);
      await sync(t,await submit(p,'举手抢答'));
    }
    check(await t.locator('.pch-queue .pch-line').count()===2,'待批准学生数不符');
    await shoot(t,'hand-teacher');
    stage='更正出勤后，抢答队列和互动记录都不能批准未到学生';
    async function mark(present) {
      await tool(t,'签到');
      await field(t,'筛选出勤状态').selectOption(present?'absent':'present');
      await field(t,'查找出勤成员').fill('20240108');
      t.once('dialog',d=>d.accept());
      const snapshot=await command(t,(present?'设为已到 ':'设为未到 ')+'沈知行');
      check(snapshot.present===(present?3:2),'修正出勤人数不符');
      await sync(t,snapshot);
      await tool(t,'互动');
      await t.locator('.pch-queue').waitFor();
    }
    await mark(false);
    check(await button(t,'批准抢答 沈知行').isDisabled(),'缺勤学生仍可从队列批准');
    await t.locator('.pch-history').click();
    check(await button(t,'批准抢答 沈知行').isDisabled(),'缺勤学生仍可从历史批准');
    await mark(true);
    check(await button(t,'批准抢答 沈知行').isEnabled(),'恢复出勤后未恢复批准');
    stage='逆序批准后点名，讲台和评价对象同步';
    await sync(c,await submit(t,'批准抢答 谢明川'));
    await sync(t,await submit(c,'确认回答'));
    const podium=t.locator('.pch-speaker strong');
    check(await podium.textContent()==='谢明川','批准时讲台姓名错误');
    await field(t,'点名学生').selectOption({label:'沈知行 · 20240108'});
    await sync(b,await submit(t,'指定点名'));
    check(await podium.textContent()==='沈知行','指定点名后显示了较晚举手的同学');
    await sync(t,await submit(b,'确认回答'));
    check(await podium.textContent()==='沈知行' && await field(t,'评价 沈知行').isVisible(),'讲台和评价对象不符');
    await oldLabels(field(t,'评价 沈知行'));
    const grade=await submit(t,'旧版评价',()=>field(t,'评价 沈知行').selectOption('需引导'));
    check(latest(grade).responses.some(r=>r.name==='沈知行' && r.label==='需引导' && r.points===0),'旧版评价改变分数');
    stage='无人可选和新轮随机点名';
    check(await button(t,'随机点名').isDisabled() && await button(t,'指定点名').isDisabled() &&
      await field(t,'点名学生').isDisabled(),'所有到场学生均已发言后仍可点名');
    await submit(t,'结束抢答');
    await submit(t,'开始抢答');
    const random=await submit(t,'随机点名');
    const picked=latest(random).responses.find(reply=>reply.status==='approved');
    const invited=new Map([['林清晏',a],['沈知行',b],['谢明川',c]]).get(picked?.name);
    check(invited && await podium.textContent()===picked.name,'随机点到未到学生或讲台不符');
    await sync(invited,random);
    await sync(t,await submit(invited,'确认回答'));
    await submit(t,'结束抢答');

    stage='教师快问与三人快答';
    await tool(t,'快问');
    const prompt='在正弦稳态下，纯电感两端有电压，也有电流，为什么它的平均功率为零？';
    const text='纯电感中的电流滞后电压 90°，所以功率因数为零。\n从能量看，电感把能量暂时存在磁场里，再把它还给电源。一个周期内，吸收和释放的能量相等。';
    const example=t.locator('.pcq-template').filter({hasText:'戴维南外加电源法'});
    await example.click();
    check((await field(t,'快问题面').inputValue()).includes('外加测试电源'),'常用提问未预填');
    await field(t,'快问题面').fill(prompt);
    let replaceAsked=false;
    t.once('dialog',d=>{replaceAsked=true;return d.dismiss();});
    await example.click();
    check(replaceAsked && await field(t,'快问题面').inputValue()===prompt,'取消替换仍覆盖已编辑题面');
    await shoot(t,'compose');
    check(await field(t,'快问题面').inputValue()===prompt,'切换外观丢失题面');
    const quiz=await submit(t,'发出快问');
    const first=latest(quiz);
    for(const p of [a,b,c]) {
      await sync(p,quiz);
      await tool(p,'快答');
      await answer(p).waitFor();
    }
    await answer(c).fill('理想电感只储存和释放能量，不消耗能量。');
    await submit(c,'提交快答');
    await answer(b).fill('电压和电流相差 90°，一个周期内瞬时功率的正负部分相互抵消。');
    const second=await submit(b,'提交快答');
    check(latest(second).responses.length===1 && !JSON.stringify(second).includes('不消耗能量'),'学生看到他人原文');
    await answer(a).fill('电压和电流相差四分之一个周期。');
    await submit(a,'提交快答');
    await click(a,'修改快答');
    await answer(a).fill(text);
    await click(a,'展开编辑');
    await click(a,'收起编辑');
    await shoot(a,'answer',true);
    check(await answer(a).inputValue()===text,'跨尺寸或切换外观丢失回答');

    stage='同账号另一标签提交、冲突保护与保留草稿';
    const other=await a.context().newPage();
    other.setDefaultTimeout(16000);
    other.on('pageerror',()=>issues.push('脚本异常'));
    await other.goto(origin);
    check((await enter(other)).id===start.id,'另一标签进入错误课次');
    await tool(other,'快答');
    await click(other,'修改快答');
    await answer(other).fill('电压超前电流 90°，因此平均功率为零。');
    await sync(a,await submit(other,'提交快答'));
    await label(a,'已提交的回答有更新');
    check(await button(a,'提交快答').isDisabled() && await answer(a).inputValue()===text,'冲突草稿被覆盖');
    await other.close();
    await click(a,'保留我的草稿');
    const third=await submit(a,'提交快答');
    const edited=latest(third);
    check(edited.responses.length===1 && edited.responses[0].revision===3 && edited.responses[0].answer===text,'修改版次错误');
    await sync(t,third);

    stage='三人收集中、搜索与评分限制';
    const rows=t.locator('.pcq-response');
    check(await rows.count()===3 && !await button(t,'加分 林清晏').count(),'收卷前回答数或评分权限不符');
    await shoot(t,'collect',true);
    const search=field(t,'搜索姓名或关键词');
    for (const [term,n] of [['林清晏',1],['磁场',1],['不存在的关键词',0],['',3]]) {
      await search.fill(term);
      check(await rows.count()===n,'快答检索不符');
    }
    stage='断线重连保留本地草稿';
    const unsent='如果电感线圈有内阻，平均功率就不再为零。';
    await a.bringToFront();
    await click(a,'修改快答');
    await answer(a).fill(unsent);
    await a.context().setOffline(true);
    try {
      await button(a,'重连').waitFor();
      check(await button(a,'提交快答').isDisabled(),'断线时仍可提交');
    } finally {
      await a.context().setOffline(false);
    }
    await button(a,'重连').waitFor({state:'hidden'});
    check(await answer(a).inputValue()===unsent,'重连丢失草稿');
    stage='收卷、未发送草稿、加分撤分与评价';
    const collection=await submit(t,'收卷');
    check(latest(collection).count===3 && latest(collection).responses.some(r=>r.answer===text) &&
      !JSON.stringify(collection).includes(unsent),'未交文本泄漏或收卷数量错误');
    await sync(a,collection);
    await label(a,unsent);
    check(!await button(a,'修改快答').count(),'收卷后仍可修改');
    await shoot(a,'draft');
    const points=s=>latest(s).responses.find(r=>r.answer===text)?.points;
    await oldLabels(field(t,'评价 林清晏'));
    check(points(await submit(t,'加分 林清晏'))===1,'加分失败');
    check(points(await submit(t,'撤分 林清晏'))===0,'撤分失败');
    await submit(t,'评价',()=>field(t,'评价 林清晏').selectOption('流畅'));
    check(points(await submit(t,'加分 林清晏'))===1,'再次加分失败');
    await shoot(t,'scored');

    stage='第二轮快问、历史轮次与草稿隔离';
    await click(t,'新问题');
    const longPrompt='实际线圈的电阻会怎样影响平均功率？'.repeat(30).slice(0,500);
    const longAnswer='电阻消耗有功功率。'.repeat(670).slice(0,6000);
    await field(t,'快问题面').fill(longPrompt+'溢');
    check(await field(t,'快问题面').inputValue()===longPrompt,'500 字题面上限异常');
    const next=await submit(t,'发出快问');
    check(latest(next).id!==first.id && latest(next).count===0 && latest(next).prompt===longPrompt,'串轮或长题面截断');
    await sync(a,next);
    check(await answer(a).inputValue()==='','混入上轮草稿');
    for (const p of [a,t]) {
      await field(p,'查看轮次').selectOption(first.id);
      if (p===a) await label(p,unsent);
      await click(p,'返回当前轮');
    }
    await answer(a).fill(longAnswer+'溢');
    check(await answer(a).inputValue()===longAnswer,'6000 字回答上限异常');
    await sync(t,await submit(a,'提交快答'));
    const done=await submit(t,'收卷');
    check(latest(done).count===1 && latest(done).responses[0].answer===longAnswer,'第二轮人数错误或长回答截断');

    stage='节奏反馈、匿名提问、同问与讲解';
    for(const p of [t,a,b,c]) {
      await sync(p,done);
      await tool(p,'互动');
      await click(p,'反馈');
    }
    const question='实际线圈有电阻，平均功率还会是零吗？';
    const earlier='平均功率为零，瞬时功率也一直是零吗？';
    for (const [p,pace,q] of [[a,'刚刚好',earlier],[c,'刚刚好','电感把能量还给电源时，电流方向也变了吗？'],[b,'太快了',question]]) {
      await submit(p,pace);
      await field(p,'我的问题').fill(q);
      await field(p,'匿名提问').setChecked(p===a);
      await submit(p,'提交问题');
    }
    const row=p=>p.locator('.pcf-question').filter({hasText:question});
    const vote=p=>submit(p,'同问',()=>click(row(p),'同问'));
    await vote(c);
    const votes=await vote(a);
    check(await button(row(a),'已同问').isDisabled(),'重复同问');
    await sync(t,votes);
    const oldRow=t.locator('.pcf-question').filter({hasText:earlier});
    check((await oldRow.innerText()).includes('匿名同学'),'匿名失效');
    await sync(a,await submit(t,'标记已讲',()=>click(oldRow,'标记已讲')));
    await field(a,'我的问题').fill('纯电容也会把能量还给电源吗？');
    await shoot(a,'ask');
    await field(t,'提问排序').selectOption('votes');
    check((await t.locator('.pcf-question').first().innerText()).includes(question),'同问排序错误');
    await shoot(t,'discuss');
    const resolved=await submit(t,'标记已讲',()=>click(row(t),'标记已讲'));
    await click(t,'待讲');
    check(!await row(t).count(),'待讲筛选未生效');
    await click(t,'已讲');
    await row(t).waitFor();
    await sync(a,resolved);
    await row(a).getByText(/已讲/).waitFor();

    stage='小铃自测预填与原课堂返回';
    await click(a,'小铃自测');
    const request=field(a,'给小铃的要求');
    await request.waitFor();
    check((await request.inputValue()).includes('理解自测题'),'自测预填缺失');
    await click(header(a),'返回');
    await sync(a,resolved);
    await tool(a,'快答');
    check(await a.locator('.pcq-pad p').textContent()===longAnswer,'从小铃返回后回答异常');
    await simulatePaging(t,collection);
    await a.bringToFront();
    stage='下课后学生节奏统计只读';
    await tool(a,'互动');
    await click(a,'反馈');
    await field(a,'我的问题').waitFor();
    check(await field(a,'我的问题').inputValue()==='纯电容也会把能量还给电源吗？','离开课堂再返回后提问草稿丢失');
    await click(t,'下课');
    const ended=await command(t,'仅下课');
    check(ended.endedAt && ended.id===start.id,'未结束原课堂');
    await sync(a,ended);
    const tempo=a.locator('.pcf-tempo');
    await tempo.waitFor();
    check((await tempo.innerText()).includes('3 人反馈') && !await a.locator('.pcf-choices button').count() &&
      !await button(a,'提交问题').count(),'课后节奏空白或仍可提交');
    await field(a,'反馈轮次').selectOption('0');
    await label(tempo,'暂无反馈');
    await field(a,'反馈轮次').selectOption('');
    await label(tempo,'3 人反馈');
    check(!issues.length,'脚本或静态资源异常');
    check(captures===40,'双主题截图遗漏');
    return 'PC05-B 四会话双主题六尺寸 '+captures+' 张。举手撤回、缺勤禁批、逆序点名、随机点名与无人可选、旧评价、快问快答、500 字题面和 6000 字回答、跨标签冲突、断线草稿、搜索、收卷加撤分、历史轮次、匿名同问、节奏反馈、小铃自测预填与返回、课后只读通过。另行模拟四份回答翻页通过，未计入联网截图。';
  } catch(error) {
    // Never forward raw Playwright call logs, which may include input values.
    throw Error('PC05-B · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/)?.[0]);
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
}
