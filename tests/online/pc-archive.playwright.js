async page => {
  // The CLI preview seeds a disposable school. All read/write checks below use the local API.
  const {hostname,origin}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview only');
  const mainSize={width:1440,height:900};
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const dir='output/playwright/pc-restoration/PC08-A/run/PC07-A/shots/';
  const sessions=[],issues=[],pictures=new Set();
  let stage='登录',action='';
  const peers=new Map();
  const check=(ok,label)=>{if(!ok){action=label;throw Error();}};
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const click=(root,name)=>{action='点击 '+name;return button(root,name).click();};
  const fill=(root,name,value)=>{action='填写 '+name;return field(root,name).fill(value);};
  const nav=p=>p.getByRole('navigation',{name:'主导航'});
  const waitFor=(p,path)=>p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST');
  async function read(p,path,trigger) {
    const [r]=await Promise.all([waitFor(p,path),typeof trigger==='string'?click(p,trigger):trigger()]);
    check(r.ok(),path+' 返回 '+r.status());
    return r.json();
  }
  async function tab(identity,ctx) {
    if (!ctx) {
      ctx=await page.context().browser().newContext({viewport:mainSize,reducedMotion:'reduce'});
      sessions.push(ctx);
    }
    const p=await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror',()=>issues.push('页面脚本异常'));
    p.on('dialog',d=>d.accept());
    p.on('response',r=>{
      const {pathname}=new URL(r.url());
      if (pathname.startsWith('/assets/') && r.status()>=400) issues.push('资源错误');
    });
    await p.goto(origin);
    if (identity) {
      const proof=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':identity}});
      check(proof.ok(),'未获取隔离身份');
      await click(p,'密码登录');
      await fill(p,'账号',identity);
      await fill(p,'密码',await proof.text());
      await field(p,'已阅读并同意体验须知').check();
      await field(p,'这是我的个人设备').check();
      await click(p,'登录');
    }
    await p.locator('main[data-state="signed-in"] .online-pc').waitFor();
    return p;
  }
  async function api(p,path,body={}) {
    action=path;
    const result=await p.evaluate(async({path,body})=>{
      const auth=await (await fetch('/auth/me',{cache:'no-store'})).json();
      const upload=path==='/materials/upload';
      const form=new FormData();
      if(upload){
        form.append('file',new Blob([body.content],{type:'text/plain'}),body.meta.title+'.txt');
        form.append('meta',JSON.stringify(body.meta));
      }
      const response=await fetch(path,{method:'POST',headers:{
        ...(!upload && {'Content-Type':'application/json'}),'X-CSRF-Token':auth.csrf,
        'X-Workspace-Id':auth.user.active.workspaceId,'Idempotency-Key':crypto.randomUUID()
      },body:upload?form:JSON.stringify(body)});
      return {status:response.status,data:response.ok ? await response.json():null};
    },{path,body});
    check(result.status===200,path+' 返回 '+result.status);
    return result.data;
  }


  async function shoot(p,view,multiple=false) {
    const peer=peers.get(p);
    await p.bringToFront();
    await p.locator('main > .message').waitFor({state:'hidden'});
    for(const [width,height] of multiple?sizes:[[1440,900]]) {
      await p.setViewportSize({width,height});
      for(const theme of ['sunny','studio']) {
        action=view+' '+theme+' '+width;
        if(await peer.locator('.online-pc').getAttribute('data-theme')!==theme)
          await button(peer.locator('.pc-head'),'切换外观').dispatchEvent('click');
        await p.locator('.online-pc[data-theme="'+theme+'"]').waitFor();
        await p.mouse.move(width-4,1);
        const error=await p.evaluate(async()=>{
          await document.fonts.ready;
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          if(document.documentElement.scrollWidth>innerWidth+1) return '文档横向溢出';
          const root=document.querySelector('.psj-list,.psj-detail,.ptj-list,.ptj-detail');
          if(!root) return '档案页面缺失';
          const tabs=[...root.querySelectorAll('.ptj-tabs button')];
          if(tabs.some(b=>Math.abs(b.getBoundingClientRect().top-tabs[0].getBoundingClientRect().top)>2))return '复盘标签未同排';
          const ask=root.querySelector('.psj-assist button');
          if(ask && ask.getBoundingClientRect().bottom>innerHeight+1) return '小铃入口超出首屏';
          const sources=new Set();
          for(const el of [root,...root.querySelectorAll('*')]){
            if(el.getBoundingClientRect().width<1) continue;
            for(const pseudo of [null,'::before','::after']){
              const background=getComputedStyle(el,pseudo).backgroundImage;
              for(const part of background.matchAll(/url\("([^"]+)"\)/g)) sources.add(part[1]);
            }
          }
          for(const src of sources){
            const img=new Image();
            img.src=src;
            await img.decode();
          }
          for(const img of root.querySelectorAll('img')) await img.decode();
          const out=[...root.querySelectorAll('button,input,select')].find(el=>{
            const r=el.getBoundingClientRect();
            return r.width>1 && (r.left < -1 || r.right>innerWidth+1);
          });
          if(out) return out.tagName+' 越界';
          return '';
        });
        check(!error,action+' '+error);
        check(!await p.locator('[data-lesson-code],.edu-code,.ls-digits,input[type=password]').count(),'检测到敏感字段');
        const name=(theme==='sunny'?'sunny-':'opal-')+view+(width===1440?'':'-'+width)+'.png';
        await p.screenshot({path:dir+name,animations:'disabled'});
        pictures.add(name);
      }
    }
    await p.setViewportSize(mainSize);
  }
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  const title='正弦稳态与平均功率',article='散文中的细节描写';
  const summary=[
    '从相位差出发\n纯电感中，电流滞后电压 90°。\nP = UI cos 90° = 0',
    '能量去了哪里\n电感先把能量存进磁场，再还给电源。一个周期内两者正好抵消。',
    '留意瞬时功率\n瞬时功率有正有负，平均功率为零。\np(t) = u(t) i(t)',
  ].join('\n\n');
  const chinese=[
    '老周正蹲在门口，把一盏小灯转了个方向。\n——《铃声之后》',
    '一处动作\n灯光从自己脚下移向台阶，写出老周对路人的关照。',
    '前后照应\n前文的雨衣和结尾的灯光，都把目光放在普通人身上。',
  ].join('\n\n');
  const prompt='在正弦稳态下，纯电感两端有电压，也有电流，为什么它的平均功率为零？';
  const mine='纯电感中电流滞后电压 90°，所以平均功率为零。从能量看，电感把能量暂存在磁场里，再把它还给电源。一个周期内，吸收和释放的能量相等。';
  const other='电感只储能，不消耗能量。';
  const earlier='电阻上电压与电流同相。';
  const doubts=['实际线圈有电阻，平均功率还会是零吗？','电感把能量还给电源时，电流方向会变吗？','平均功率为零，瞬时功率也一直是零吗？'];
  const show=(root,text)=>root.getByText(text,{exact:false}).first().waitFor();
  const listStudent=p=>p.locator('.psj-list'),listTeacher=p=>p.locator('.ptj-list');
  const stu=p=>p.locator('.psj-detail'),tea=p=>p.locator('.ptj-detail');
  const row=(root,id)=>root.locator('button[data-lesson="'+id+'"]');
  const interaction=(p,lessonId,action,extra={})=>api(p,'/lessons/interact',{lessonId,action,...extra});
  async function resources(t,groupId,lessonId,files,name) {
    const uploaded=[];
    for(const title of files) {
      const file=await api(t,'/materials/upload',{content:title+'\n'+(name==='校园散文阅读作业'?chinese:summary),
        meta:{title,library:'course',groupId,lessonId,download:true,retrieve:true,quiz:true}});
      uploaded.push(file.id);
    }
    const id=await t.evaluate(()=>crypto.randomUUID());
    const {versionId}=await api(t,'/papers/save',{source:'lesson',lessonId,title:name,revision:0,
      minutes:0,paperType:'homework',extension:false,questions:[{id,kind:'text',prompt:'结合本讲内容，举例说明你的理解。',
        answer:'结合课堂要点，说明理由。',points:10,rubric:'',extension:'',parts:[],options:[]}]});
    const targets=[{groupId,dueAt:new Date(Date.now()+3*86400000).toISOString()}];
    const {token}=await api(t,'/papers/preview',{versionId,targets});
    await api(t,'/papers/publish',{versionId,targets,token});
    return {uploaded,questionId:id};
  }

  async function seed(t,a,b,c) {
    stage='建立课次与归档';
    const {items}=await api(t,'/academic/catalog');
    const groupId=items.find(g=>g.groupName==='电气 2401').id;
    const artsId=items.find(g=>g.code==='CHN101').id;
    const plan=async(id,lectureNo,lectureTitle)=>{
      const {groupName,room,weekday,startMin,endMin,scheduleVersion}=await api(t,'/academic/detail',{groupId:id});
      await api(t,'/academic/edit',{groupId:id,groupName,room,weekday,startMin,endMin,scheduleVersion,
        lectureOn:today,lectureNo,lectureTitle});
      const lesson=await api(t,'/lessons/start',{groupIds:[id]});
      check(lesson.groups[0].lectureTitle===lectureTitle,'课次主题未写入快照');
      return lesson;
    };
    const finish=async(lessonId,kind,text)=>{
      if(text) await interaction(t,lessonId,'recap',{kind,summary:text,revision:0});
      await api(t,'/lessons/command',{lessonId,command:'finish'});
    };
    const arts=await plan(artsId,12,article);
    await api(a,'/lessons/check-in',{lessonId:arts.id,code:arts.code});
    await finish(arts.id,'讲授课',chinese);
    const {questionId}=await resources(t,artsId,arts.id,[article],'校园散文阅读作业');
    const history=[];
    for(const [no,name,kind,text] of [[15,'RC 电路实验','实验课',''],[16,'一阶暂态响应','讲授课','换路前后电容电压连续。'],
      [17,'相量与复阻抗','习题课','相量法简化正弦稳态电路的求解。']]) {
      const item=await plan(groupId,no,name);
      await api(a,'/lessons/check-in',{lessonId:item.id,code:item.code});
      await finish(item.id,kind,text);
      history.push(item.id);
    }
    const active=await plan(groupId,18,title),id=active.id;
    const act=(p,action,data)=>interaction(p,id,action,data);
    const launch=async(kind,prompt)=>(await act(t,'launch',{kind,prompt})).activity.rounds.at(-1);
    const ref=r=>({responseId:r.id,revision:r.revision});
    const people=[a,b,c];
    for(const p of people) await api(p,'/lessons/check-in',{lessonId:id,code:active.code});
    stage='三位学生确认发言与分轮交卷';
    for(const [n,p] of people.entries()) {
      const {id:activityId}=await launch('hand');
      const raised=(await act(p,'raise',{activityId})).activity.rounds.at(-1).responses[0];
      const approved=(await act(t,'approve',ref(raised))).activity.rounds.at(-1).responses[0];
      const reply=(await act(p,'confirm',ref(approved))).activity.rounds.at(-1).responses[0];
      await act(t,'evaluate',{...ref(reply),points:n?1:2,label:['思路清晰','回答准确','表达清楚'][n]});
      await act(t,'collect',{activityId});
    }
    const first=await launch('quiz','纯电阻两端电压与电流有什么相位关系？');
    await act(a,'answer',{activityId:first.id,revision:0,answer:earlier});
    await act(t,'collect',{activityId:first.id});
    const last=await launch('quiz',prompt);
    for(const [n,p] of people.entries()) {
      await act(p,'answer',{activityId:last.id,revision:0,answer:[mine,other,'周期内瞬时功率的正负面积相等。'][n]});
      await act(p,'pace',{round:last.round,pace:n===2?'fast':'good'});
      const q=(await act(p,'ask',{round:last.round,body:doubts[n],anonymous:false})).activity.questions.at(-1);
      for(const peer of people.slice(n+1)) await act(peer,'vote',{questionId:q.id});
      if(n===2) await act(t,'resolve',{questionId:q.id});
    }
    await act(t,'collect',{activityId:last.id});
    await finish(id,'讲授课',summary);
    const {uploaded:files}=await resources(t,groupId,id,['正弦稳态电路分析讲义','相量法与复阻抗','正弦交流电路典型例题'],'电路原理阶段巩固');
    const tasks=await api(a,'/papers/tasks',{groupId,lessonId:id});
    check(tasks.items.length===1,'本讲作业跨课次');
    return {id,groupId,artsId,arts:arts.id,history,files,questionId,first:first.id,last:last.id,recipient:tasks.items[0].recipientId};
  }

  async function filters(p,root,groupId) {
    const select=field(root,'筛选教学班');
    await select.locator('option[value="'+groupId+'"]').waitFor({state:'attached'});
    if(await select.inputValue()!==groupId) await select.selectOption(groupId);
    await root.locator('button[data-lesson]').first().waitFor();
    await field(root,'筛选月份').fill(today.slice(0,7));
    await field(root,'筛选月份').blur();
    await root.locator('button[data-lesson]').first().waitFor();
  }

  async function student(s,otherPage,info) {
    const {id,groupId,artsId,arts,history,first,last,files,recipient}=info;
    const root=listStudent(s),detail=stu(s);
    const state=value=>s.locator('.psj-list[data-state="'+value+'"]').waitFor();
    await s.bringToFront();
    stage='学生按班级和日期查看小结';
    await click(nav(s),'往期小结');
    await state('ready');
    await button(root,'下一页').waitFor();
    check(await root.locator('.psj-record').evaluateAll(rows=>rows.length>0 && rows.every(row=>
      row.querySelector('time') && row.querySelector('strong') && !row.querySelector('small'))),
      '小结列表缺少日期、标题或仍显示班级与时长等小字');
    await shoot(s,'archive',true);
    await click(root,'下一页');
    await row(root,arts).waitFor();
    check(!await row(root,id).count(),'第二页重复最新一讲');
    await click(root,'上一页');
    await row(root,id).waitFor();
    await filters(s,root,groupId);
    await row(root,id).waitFor();
    await show(root,title);
    await click(root,'已收藏');
    await state('empty');
    await shoot(s,'empty');
    await click(root,'全部');
    await state('ready');
    await click(root,'按时间');
    await s.waitForFunction(lesson=>document.querySelector('.psj-record')?.dataset.lesson===lesson,history[0]);
    await click(root,'按时间');
    await s.waitForFunction(lesson=>document.querySelector('.psj-record')?.dataset.lesson===lesson,id);

    stage='搜索小结时模拟等待和失败，原条件重试';
    let release;
    const paused=new Promise(resolve=>{release=resolve;});
    const intercept=async route=>{
      const query=route.request().postDataJSON();
      if(!query.journal || query.q!=='磁场') return route.continue();
      await paused;
      await route.fulfill({status:503,json:{code:'SERVICE_UNAVAILABLE',message:'网络未连接，请稍后重试。'}});
    };
    const path=origin+'/lessons/list';
    await s.route(path,intercept);
    try {
      await fill(root,'搜索小结','磁场');
      await field(root,'搜索小结').press('Enter');
      await state('loading');
      await shoot(s,'loading');
    } finally { release(); }
    await state('failed');
    await s.unroute(path,intercept);
    await shoot(s,'failure');
    await click(root,'重新加载');
    await state('ready');
    check(await field(root,'筛选教学班').inputValue()===groupId &&
      await field(root,'筛选月份').inputValue()===today.slice(0,7) &&
      await field(root,'搜索小结').inputValue()==='磁场' &&
      await root.locator('.psj-record').count()===1,'重试丢失筛选或未按正文搜索');
    stage='查看小结、收藏与个人快答隔离';
    const lesson=await read(s,'/lessons/detail',()=>row(root,id).click());
    check(lesson.id===id && !lesson.roster && !JSON.stringify(lesson).includes(other) &&
      lesson.activity.score===2 && lesson.activity.questions.length===3,'学生看见他人快答、名单或分数错误');
    await show(detail,'从相位差出发');
    const bookmark=await read(s,'/lessons/interact',()=>click(detail,'收藏笔记'));
    check(bookmark.activity.saved,'收藏未提交');
    const saved=await api(otherPage,'/lessons/list',{history:true,journal:true,savedOnly:true});
    check(!saved.savedCount,'收藏跨学生可见');
    await button(detail,'已收藏，取消收藏笔记').waitFor();
    const resource=detail.locator('.psj-material[data-material="'+files[0]+'"]');
    const task=detail.locator('.psj-task[data-recipient="'+recipient+'"]');
    await resource.waitFor();
    await task.waitFor();
    check(await detail.locator('.psj-material').count()===3,'配套课件数错误');
    await shoot(s,'summary');
    await click(detail,'我的快答');
    const rounds=field(detail,'选择快答轮次');
    await rounds.selectOption(first);
    await show(detail,earlier);
    await rounds.selectOption(last);
    await show(detail,'纯电感中电流滞后电压');
    check(!(await detail.innerText()).includes(other),'本页出现其他学生作答');
    await shoot(s,'answers');
    await click(detail,'课堂答疑');
    await show(detail,doubts[0]);
    await click(detail,'我的快答');
    await rounds.selectOption(first);
    stage='从小结进入原课堂并返回所选轮次';
    const room=await read(s,'/lessons/detail',()=>click(detail,'查看课堂记录'));
    check(room.id===id,'跳转错误的课堂');
    await click(s.locator('.pc-room'),'返回');
    await rounds.waitFor();
    check(await rounds.inputValue()===first,'从原课堂返回未保留快答轮次');
    await click(detail,'课堂要点');
    stage='课件和本讲巩固的来源与返回';
    const file=await read(s,'/materials/detail',()=>resource.click());
    check(file.id===files[0] && file.lessonId===id && file.groupId===groupId,'课件来源不符');
    await s.locator('.pc-mr').waitFor();
    await click(s.locator('.pc-head'),'返回');
    const linked=await read(s,'/papers/view',()=>task.click());
    check(linked.recipientId===recipient,'本讲练习与学生不匹配');
    await click(s.locator('.psp-info'),'返回');
    await show(detail,title);
    await click(detail,'返回');
    await row(root,id).waitFor();
    check(await field(root,'搜索小结').inputValue()==='磁场','回到列表未保留关键词');
    await click(root,'已收藏');
    await row(root,id).waitFor();
    await row(root,id).click();
    const removed=await read(s,'/lessons/interact',()=>click(detail,'已收藏，取消收藏笔记'));
    check(!removed.activity.saved,'未取消收藏');
    await click(detail,'返回');
    await state('empty');
    await click(root,'全部');
    await state('ready');
    await fill(root,'搜索小结','不存在的主题');
    await field(root,'搜索小结').press('Enter');
    await state('empty');
    await show(root,'没有符合条件的课堂');
    await fill(root,'搜索小结','');
    await field(root,'搜索小结').press('Enter');
    await row(root,history[0]).waitFor();
    await row(root,history[0]).click();
    await show(detail,'老师还未发布小结');
    await click(detail,'返回');
    stage='大学语文课次核对';
    await field(root,'筛选教学班').selectOption(artsId);
    await row(root,arts).click();
    await show(detail,article);
    await show(detail,'一处动作');
    await detail.locator('.psj-material').first().waitFor();
    await detail.locator('.psj-task').first().waitFor();
    await show(detail.locator('.psj-cover'),'老周');
    await shoot(s,'chinese');
    const shelf=await api(s,'/materials/list',{library:'course',groupId:artsId,lessonId:arts,shelf:true,orderBy:'category',limit:12});
    check(shelf.total===1 && shelf.items[0].opened===false,'课件封面误记为已读');
  }

  async function teacher(t,info,s) {
    const {id,groupId,history,first,last}=info;
    stage='语文课后巩固批阅发布后，从同一小结查看反馈';
    const {questionId}=info;
    const {recipientId}=(await api(s,'/papers/tasks',{groupId:info.artsId,lessonId:info.arts})).items[0];
    await api(s,'/papers/start',{recipientId});
    const entries=[{questionId,part:0,extension:false,body:'把灯转向台阶的动作写出了关心。',fileIds:[],revision:0}];
    const {drafts}=await api(s,'/papers/draft',{recipientId,entries});
    await api(s,'/papers/submit',{recipientId,entries:drafts,allowMissing:false});
    const {row:work}=await api(t,'/grades/detail',{recipientId});
    const ref={recipientId,submissionId:work.submissionId};
    const confirmed=await api(t,'/grades/review',{...ref,revision:work.revision,state:'confirmed',marks:[{questionId,points:9,comment:''}],feedback:'理解细致。'});
    await api(t,'/grades/review',{...ref,revision:confirmed.row.revision,state:'published',revealAnswers:false});
    await click(stu(s),'返回');
    await row(listStudent(s),info.arts).click();
    const task=stu(s).locator('.psj-task[data-recipient="'+recipientId+'"]');
    await show(task,'查看批阅');
    const graded=await read(s,'/grades/detail',()=>task.click());
    check(graded.row.recipientId===recipientId && graded.row.score===9,'巩固反馈错人或未按已发布成绩取值');
    await s.locator('.pcf-feedback').waitFor();
    stage='教师修订同一课次的复盘';
    // Exercise the supported structured recap format, without invoking a model.
    const teacherNotes=[
      '课堂亮点：同学们能从相位差和能量交换两个角度解释平均功率。',
      '薄弱点：有同学把平均功率为零理解成瞬时功率始终为零。',
      '下节建议：对照理想电感和实际线圈，标出一个周期内的储能与放能过程。',
    ].join('\n');
    await interaction(t,id,'recap',{kind:'讲授课',summary:teacherNotes,revision:1});
    await t.bringToFront();
    const root=listTeacher(t),detail=tea(t);
    const select=name=>click(detail.locator('.ptj-tabs'),name);
    await click(nav(t),'课堂复盘');
    await click(root,'下一页');
    await row(root,info.arts).waitFor();
    check(!await row(root,id).count(),'教师手记跨页重复最新一讲');
    await click(root,'上一页');
    await row(root,id).waitFor();
    await filters(t,root,groupId);
    await row(root,id).waitFor();
    await show(root.locator('.ptj-cover'),'2 个疑问待跟进');
    await shoot(t,'journal');
    stage='按课型、讲次与主题定位';
    await field(root,'筛选课型').selectOption('习题课');
    await row(root,history[2]).waitFor();
    check(!await row(root,id).count(),'课型筛选混入其他课次');
    await field(root,'筛选课型').selectOption('');
    await row(root,id).waitFor();
    await fill(root,'搜索课次或主题','正弦稳态');
    await field(root,'搜索课次或主题').press('Enter');
    await row(root,history[2]).waitFor({state:'hidden'});
    const data=await read(t,'/lessons/detail',()=>row(root,id).click());
    check(data.id===id && data.activity.score===4 && data.activity.recap.summary===teacherNotes,'教师复盘课次、加分或内容不符');
    await show(detail,'课堂亮点');
    await show(detail,'67');
    await shoot(t,'recap',true);
    stage='教师复盘跨宽度保留讲次';
    await t.setViewportSize({width:390,height:844});
    await show(t.locator('.tr-record'),title);
    await t.setViewportSize(mainSize);
    await t.locator('.ptj-detail[data-lesson="'+id+'"]').waitFor();
    stage='教师原文、分轮和原课堂返回';
    await select('快问');
    const rounds=field(detail,'选择快问轮次');
    await rounds.selectOption(last);
    const replies=detail.locator('.ptj-replies button[data-reply]');
    await replies.filter({hasText:'林清晏'}).click();
    await show(detail.locator('.ptj-answer'),mine);
    check(await replies.count()===3,'教师未收到三份快答');
    await shoot(t,'rounds');
    stage='从快答原文回看学习档案';
    await click(detail,'查看学习档案');
    await show(t.locator('.pc-member-profile'),'林清晏');
    await click(t.locator('.pc-head'),'返回');
    await show(detail.locator('.ptj-answer'),mine);
    await fill(detail,'搜索姓名或回答','不消耗能量');
    await show(detail.locator('.ptj-answer'),other);
    check(await replies.count()===1,'搜索快答原文不符');
    await rounds.selectOption(first);
    await show(detail.locator('.ptj-answer'),earlier);
    const room=await read(t,'/lessons/detail',()=>click(detail,'课堂详情'));
    check(room.id===id,'教师课堂详情跳错讲次');
    await click(t.locator('.pc-room'),'返回');
    await show(detail.locator('.ptj-answer'),earlier);
    check(await rounds.inputValue()===first,'教师未保留所选轮次');
    await rounds.selectOption(last);
    stage='教师按人查看加分及课堂疑问';
    await select('互动');
    const rows=detail.locator('.ptj-points button[data-point]');
    check(await rows.count()===3,'课堂参与记录重复或遗漏');
    await rows.filter({hasText:'林清晏'}).click();
    await show(detail.locator('.ptj-points footer'),'林清晏');
    await shoot(t,'points');
    stage='从互动加分回看个人台账';
    await click(detail,'查看个人台账');
    await show(t.locator('.pgd'),'林清晏');
    await click(t.locator('.pgd'),'返回');
    await show(detail.locator('.ptj-points footer'),'林清晏');
    await select('疑问');
    const questions=detail.locator('.ptj-doubts button[data-question]');
    check(await questions.count()===3,'课堂疑问不完整');
    await questions.filter({hasText:doubts[0]}).click();
    await show(detail.locator('.ptj-thread'),'对照理想电感和实际线圈');
    await show(detail.locator('.ptj-thread'),'等 3 份');
    await shoot(t,'doubts');
    stage='疑问带入小铃，确认后才能发送';
    await click(detail,'请小铃分析');
    const assistant=field(t,'给小铃的要求');
    await assistant.waitFor();
    check((await assistant.inputValue()).includes(doubts[0]),'没有带入所选疑问');
    await click(t.locator('.pc-head'),'返回');
    await show(detail.locator('.ptj-thread'),doubts[0]);
    stage='课堂提问带入命题草稿，返回原问题';
    await click(detail,'用这道问题出题');
    const focus=field(t,'命题重点');
    await focus.waitFor();
    check(await focus.inputValue()===doubts[0],'命题侧重点偏离课堂问题');
    await click(t.locator('.pcs-head'),'返回');
    await questions.filter({hasText:doubts[0]}).waitFor();
    await select('AI 复盘');
    await click(detail,'上一讲');
    await t.locator('.ptj-detail[data-lesson="'+history[2]+'"]').waitFor();
    await show(detail,'暂无反馈');
    await click(detail,'返回');
    await row(root,id).waitFor();
    check(await field(root,'搜索课次或主题').inputValue()==='正弦稳态' &&
      await field(root,'筛选教学班').inputValue()===groupId,'上一讲返回丢失筛选');
  }

  try {
    const t=await tab('teacher01'),a=await tab('student01'),b=await tab('student02'),c=await tab('student03');
    for(const p of [t,a]) peers.set(p,await tab(false,p.context()));
    const info=await seed(t,a,b,c);
    await student(a,b,info);
    await teacher(t,info,a);
    check(pictures.size===44,'实拍数量错误 '+pictures.size);
    check(!issues.length,issues[0]);
    return 'PC07-A 晴日与光序 12 个状态，学生列表与教师复盘各六尺寸，44 张。跨页、课型、班级、月份、关键词、时间及收藏筛选，模拟加载与失败后重试，语文与电路小结、分轮快答、个人隔离、讲义和练习、跨宽度恢复讲次、无反馈、课件封面未误记阅读、巩固批阅发布后直达反馈、快答到学习档案、加分到台账、疑问带入小铃与命题、原课堂及上一讲返回通过。';
  } catch(error) {
    throw Error('PC07-A · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  } finally {
    for(const ctx of sessions.reverse()) await ctx.close();
  }
}
