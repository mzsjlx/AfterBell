async page => {
  // The CLI preview seeds a disposable school. All read/write checks below use the local API.
  const {hostname,origin}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview only');
  const mainSize={width:1440,height:900};
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const dir='output/playwright/pc-restoration/PC08-A/run/PC07-E/shots/';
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
    if(identity==='student01') await p.addInitScript(()=>{
      for(const key of ['SpeechRecognition','webkitSpeechRecognition'])
        Object.defineProperty(window,key,{value:undefined,configurable:true});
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
          const root=document.querySelector('.online-pc .acc-root');
          if(!root)return '找不到工作台';
          const editor=root.querySelector('textarea[aria-label="给小铃的要求"]');
          if(editor && editor.getBoundingClientRect().bottom>innerHeight+1)return '提问输入超出首屏';
          const sheet=root.querySelector('.db-outline:has(.db-timeline)');
          const handoff=sheet?.querySelector('.db-primary');
          if(handoff && handoff.getBoundingClientRect().bottom>sheet.getBoundingClientRect().bottom-8)
            return '复讲提纲的带入出题未完整露出';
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

  const show=(p,text)=>p.getByText(text,{exact:false}).first().waitFor();
  const agent=(p,key,trigger)=>read(p,'/agent/'+key,trigger);
  const prompt=p=>field(p,'给小铃的要求');
  const answer=p=>p.locator('.ag-answer');
  const select=(p,name,value)=>field(p,name).selectOption(value);
  const drawer=p=>p.locator('dialog.db-drawer');
  async function openMenu(p) {
    await click(p,'小铃菜单');
    await drawer(p).waitFor();
  }
  async function menu(p,name) {
    await openMenu(p);
    await click(drawer(p),name);
    await drawer(p).waitFor({state:'hidden'});
  }
  async function group(p,id) {
    await openMenu(p);
    const current=field(drawer(p),'当前教学班');
    if(await current.inputValue()===id) await click(drawer(p),'关闭菜单');
    else await current.selectOption(id);
    await drawer(p).waitFor({state:'hidden'});
  }
  async function choose(p,kind,source) {
    await openMenu(p);
    await select(drawer(p),'任务类型',kind);
    if(source)await select(drawer(p),'参考来源',source);
    await click(drawer(p),'关闭菜单');
  }
  async function checkHome(p,teacher) {
    stage='首屏精简、菜单与本机文件导入';
    const home=p.locator('.desk-bell[data-welcome=true]');
    await button(home,'上传文件').waitFor();
    check(!await home.locator('.db-links,.db-suggest,.db-previous,.db-home select,.pc-head select,.db-home .db-quota').count() &&
      !await button(home,'对话历史').isVisible() && !await button(home,'切换外观').isVisible() &&
      !await button(home,'常用提问').isVisible(),'首屏仍有多余操作');
    await openMenu(p);
    const panel=drawer(p);
    await field(panel,'参考来源').waitFor();
    await button(panel,'对话历史').waitFor();
    check(await button(panel,'审批执行').isVisible()===teacher && await button(panel,'私有周报').isVisible()===teacher &&
      await button(panel,'课堂结束').isVisible()===teacher && (await home.locator('.db-files').count()>0)===teacher &&
      !!await field(panel,'任务类型').locator('option[value="quiz"]').count()===teacher,'师生操作权限错误');
    if(teacher)await button(panel,'核对未交作业名单').waitFor();
    await shoot(p,teacher?'teacher-menu':'student-menu');
    await p.keyboard.press('Escape');
    await panel.waitFor({state:'hidden'});
    const draft=teacher?'拟一道题':'解释下文';
    const file=teacher?'课堂笔记.md':'读书笔记.txt';
    const excerpt=teacher?'# 参考方向\n支路电流法':'为什么故事停在这里？';
    const requests=[];
    const count=r=>{if(['/agent/start','/materials/upload'].includes(new URL(r.url()).pathname))requests.push(r);};
    p.on('request',count);
    await prompt(p).fill(draft);
    if(teacher) {
      await click(home,'上传文件');
      await button(home,'上传到我的资料').waitFor();
      await p.screenshot({path:'output/playwright/pc-bell-files.png',animations:'disabled'});
    }
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),teacher?
      home.locator('.db-files button').filter({hasText:'导入文字'}).click():click(home,'上传文件')]);
    await chooser.setFiles({name:file,mimeType:teacher?'text/markdown':'text/plain',buffer:Buffer.from(excerpt)});
    await show(home,'已将「'+file+'」');
    const expected=draft+'\n'+excerpt;
    check(await prompt(p).inputValue()===expected,'文件内容未追加至原草稿');
    await shoot(p,teacher?'teacher-import':'student-import');
    await prompt(p).fill(expected+'。');
    for(const [name,content,warning] of [['空.txt','  ','正文'],['超长.md','字'.repeat(1500),'1500'],['异常.txt','a\x00b','正文'],['错误.pdf','abc','TXT 或 MD']]) {
      await field(home,'选择本机文件').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(content)});
      await home.locator('[role=alert]').filter({hasText:warning}).waitFor();
      check(await prompt(p).inputValue()===expected+'。','错误文件覆盖了草稿');
    }
    check(!requests.length,'文件导入未经确认即发出请求');
    p.off('request',count);
    await prompt(p).fill('');
  }
  const wrong='为什么我选的 440 W 不对？';
  const planText='请帮我梳理电压、电流参考方向的复习步骤。';
  const article='铃声之后';
  const line='灯光越过他的肩，落在积了水的台阶上。';
  const entry='「'+line+'」为什么故事停在灯光这里？';
  const paragraph=[
    '铃声落下的时候，走廊像一条突然涨水的河。只有修车棚旁的老周，还在低头给一辆红色的自行车补胎。',
    '我问，明天再来取。他摇摇头，指了指车筐里那件叠得方方正正的雨衣。“孩子说，傍晚有雨。”',
    '天快黑时，我又从车棚出来。雨点打在铁皮棚上，红车已经不见了。老周正站在门前，把一盏小灯转了个方向。',
    line,
  ].join('\n\n');

  async function coursework(s,t,groupId,arts) {
    stage='错题与授权阅读正文';
    const questionId=await t.evaluate(()=>crypto.randomUUID());
    const {versionId}=await api(t,'/papers/save',{source:'manual',title:'正弦稳态功率练习',revision:0,minutes:0,
      paperType:'homework',extension:false,questions:[{id:questionId,kind:'choice',
        prompt:'某负载两端电压的有效值为 220 V，电流的有效值为 2 A，功率因数为 0.5。该负载的有功功率是多少？',
        options:['110 W','220 W','440 W','880 W'],answer:'220 W',points:10,knowledge:'有功功率',rubric:'',extension:'',parts:[]} ]});
    const targets=[{groupId,dueAt:new Date(Date.now()+3*86400000).toISOString()}];
    const {token}=await api(t,'/papers/preview',{versionId,targets});
    const {assignmentId}=await api(t,'/papers/publish',{versionId,targets,token});
    const tasks=(await api(s,'/papers/tasks',{groupId})).items;
    const {recipientId}=tasks.find(item=>item.assignmentId===assignmentId);
    await api(s,'/papers/start',{recipientId});
    const entries=[{questionId,part:0,extension:false,body:'440 W',fileIds:[],revision:0}];
    const {drafts}=await api(s,'/papers/draft',{recipientId,entries});
    await api(s,'/papers/submit',{recipientId,entries:drafts,allowMissing:false});
    const {row}=await api(t,'/grades/detail',{recipientId});
    const ref={recipientId,submissionId:row.submissionId};
    const confirmed=await api(t,'/grades/review',{...ref,revision:row.revision,state:'confirmed',
      marks:[{questionId,points:0,comment:'请区分视在功率和有功功率。'}]});
    await api(t,'/grades/review',{...ref,revision:confirmed.row.revision,state:'published',revealAnswers:true});
    const {id}=await api(t,'/materials/upload',{content:paragraph,meta:{
      title:article,library:'course',groupId:arts,download:true,retrieve:true,quiz:true}});
    const practice=(await api(s,'/agent/sources',{groupId,kind:'plan'})).items.find(x=>x.title.includes('电路基本概念'));
    check(practice?.recipientId,'未找到第一章练习');
    return {id,recipientId,practice:practice.recipientId};
  }

  async function generate(p,kind,source,text) {
    await choose(p,kind,source);
    await prompt(p).fill(text);
    const item=await agent(p,'start','生成草稿');
    check(item.kind===kind && item.state==='completed' && item.mode==='template','生成结果类型或状态异常');
    await show(answer(p),text);
    return item;
  }

  async function student(s,t,groupId,arts) {
    const {id,recipientId,practice}=await coursework(s,t,groupId,arts);
    await s.bringToFront();
    stage='从搜索转入，仅带草稿';
    let starts=0;
    const count=r=>{if(r.url()===origin+'/agent/start')starts++;};
    s.on('request',count);
    const query='如何区分有功功率和视在功率？';
    const result=s.getByRole('group',{name:'搜索结果',exact:true});
    await fill(s,'搜索课程、作业或资料',query);
    for(let i=0;i<8;i++) {
      await result.waitFor();
      await result.getByText('正在查找…').waitFor({state:'hidden'});
      if(!await button(result,'继续查找').isVisible()) break;
      await click(result,'继续查找');
    }
    await click(result,'带到小铃提问');
    check(await prompt(s).inputValue()===query,'搜索内容丢失');
    await shoot(s,'student-search');
    check(!starts,'搜索自行发送了问题');
    await prompt(s).fill('');
    await menu(s,'查询我的课程');
    await button(s,'小铃工作台').waitFor();
    await show(s,'电路原理');
    await shoot(s,'student-courses');
    const ctx=await agent(s,'context','小铃工作台');
    check(ctx.mode==='template' && ctx.groups.some(g=>g.id===groupId),'不在本地模板或课程错误');
    await group(s,arts);
    await checkHome(s,false);
    stage='听写不可用与班级草稿隔离';
    const draft='请帮我比较一下这两段里，灯光的描写有什么变化？';
    await prompt(s).fill(draft);
    await click(s,'开始听写');
    await show(s,'可以继续打字问我');
    await shoot(s,'student-voice');
    check(!starts && await prompt(s).inputValue()===draft,'听写失败时发送或丢失草稿');
    await group(s,groupId);
    check(!(await prompt(s).inputValue()),'跨班读到提问');
    await group(s,arts);
    check(await prompt(s).inputValue()===draft,'切回原班未恢复问题');
    s.off('request',count);
    await prompt(s).fill('');
    stage='资料讨论与跨班切换';
    const reading=await generate(s,'ask',id,entry);
    check(reading.source.materialId===id && reading.groupId===arts,'引用来源不正确');
    await show(s.locator('.dbs-reading mark'),line);
    await shoot(s,'student-reading');
    await group(s,groupId);
    check(!await answer(s).count() && !(await prompt(s).inputValue()),'上班回答串入');
    stage='错题、原题并读与问答';
    const problem=await generate(s,'explain',recipientId,wrong);
    check(problem.original.includes('440 W') && problem.source.recipientId===recipientId,'原题或作答不正确');
    await show(s.locator('.dbs-paper'),'220 W');
    await show(s.locator('.dbs-paper'),'440 W');
    await prompt(s).fill('那就是 440 VA，对吗？');
    await shoot(s,'student-wrong');
    await prompt(s).fill('');
    await menu(s,'新对话');
    stage='等待、勾选与保留';
    await choose(s,'plan',practice);
    await prompt(s).fill(planText);
    // Hold only the client delivery of the real server response while inspecting the waiting state.
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    const endpoint=origin+'/agent/start';
    await s.route(endpoint,async route=>{
      const response=await route.fetch();
      await gate;
      await route.fulfill({response});
    });
    try {
      await click(s,'生成草稿');
      await button(s,'取消生成').waitFor();
      await shoot(s,'student-wait');
    } finally {release();}
    await show(answer(s),planText);
    await s.unroute(endpoint);
    await agent(s,'check',()=>answer(s).locator('.ag-list input').first().click());
    await answer(s).locator('.ag-list input:checked').first().waitFor();
    await shoot(s,'student-plan');
    await menu(s,'新对话');
    await button(s,'上传文件').waitFor();
    await shoot(s,'student-home',true);
    await menu(s,'常用提问');
    await s.locator('.db-examples button').first().waitFor();
    await shoot(s,'student-prompts');
    await menu(s,'问小铃');
    stage='对话历史和检索';
    await menu(s,'对话历史');
    const rows=s.locator('.db-record');
    await rows.filter({hasText:wrong}).waitFor();
    check(!await rows.filter({hasText:entry}).count(),'错误班级对话');
    await shoot(s,'student-history');
    await fill(s,'搜索对话','参考方向');
    await rows.filter({hasText:wrong}).waitFor({state:'hidden'});
    await rows.filter({hasText:planText}).click();
    await answer(s).locator('.ag-list input:checked').first().waitFor();
    stage='个人偏好保存、隔离、删除';
    await menu(s,'个人记忆');
    const memo='先举一个生活里的例子，再解释原理。遇到公式时请标明单位。';
    await fill(s,'学习与教学偏好',memo);
    await agent(s,'memory-save','保存记忆');
    await button(s,'删除记忆').waitFor();
    check((await api(s,'/agent/memory')).body===memo && !(await api(t,'/agent/memory')).body,'个人记忆跨身份泄漏');
    await shoot(s,'student-memory');
    await agent(s,'memory-delete','删除记忆');
    check(!(await api(s,'/agent/memory')).body,'记忆未删除');
  }


  const doubts=['实际线圈为什么会发热？','有功功率为什么要乘功率因数？','电容电流能否跃变？'];
  async function prepareClass(t,people,first,second) {
    const live=await api(t,'/lessons/start',{groupIds:[first,second]});
    const act=(p,action,extra={})=>api(p,'/lessons/interact',{lessonId:live.id,action,...extra});
    for(const p of people) await api(p,'/lessons/check-in',{lessonId:live.id,code:live.code});
    const prompt='为什么理想电感的平均功率为零，实际线圈却会发热？';
    const task=(await act(t,'launch',{kind:'quiz',prompt})).activity.rounds.at(-1);
    for(const [i,p] of people.entries()){
      const q=(await act(p,'ask',{round:task.round,body:doubts[i],anonymous:false})).activity.questions.at(-1);
      for(const peer of people.slice(i+1)) await act(peer,'vote',{questionId:q.id});
    }
    await act(t,'collect',{activityId:task.id});
    await act(t,'recap',{kind:'讲授课',revision:0,summary:[
      '下节建议：对照实际线圈和理想线圈，先找到发热的部分。',
      '串联电阻和理想电感，找出发热的部分。',
      '电流有效值 2 A，电阻 3 Ω，计算发热功率。',
      '如果电流减半，发热功率会怎样变化？',
    ].join('\n')});
    return live;
  }

  // Abort the response only after the API has committed. The UI must query the original receipt.
  async function uncertain(t,family,preview,button) {
    const endpoint=origin+'/agent/'+family+'-confirm';
    let attempts=0,sent;
    await t.route(endpoint,async route=>{
      attempts++;
      const response=await route.fetch();
      sent=await response.json();
      await route.abort();
    });
    try {
      const receipt=await agent(t,family+'-receipt',button);
      check(attempts===1 && receipt.status==='completed' && sent?.approvalId===preview.approvalId &&
        receipt.approvalId===preview.approvalId,'丢包后重复确认或回执错误');
      return receipt;
    } finally {await t.unroute(endpoint);}
  }
  async function teacher(t,people,groupId,second) {
    stage='三人签到、提问与同问';
    const live=await prepareClass(t,people,groupId,second);
    await t.bringToFront();
    await click(nav(t),'小铃');
    await group(t,groupId);
    await t.locator('.db-welcome p').filter({hasText:/3 人/}).waitFor();
    await checkHome(t,true);
    stage='教师从加号上传到个人资料库并返回';
    await click(t,'上传文件');
    await click(t,'上传到我的资料');
    const localFile=field(t,'选择本机文件');
    await localFile.waitFor({state:'attached'});
    check((await localFile.getAttribute('accept')).includes('.pptx'),'未到达教师原件上传页');
    await click(t,'取消');
    await prompt(t).waitFor();
    await group(t,groupId);
    await shoot(t,'teacher-home',true);
    stage='合班下课核对及回执';
    await menu(t,'课堂结束');
    const preview=await agent(t,'finish-preview','预览下课');
    check(preview.targets.length===2 && preview.present===3 && preview.lessonId===live.id && !preview.endedAt,'下课预览范围错误');
    await button(t,'确认下课').waitFor();
    await shoot(t,'teacher-closing');
    const ended=await uncertain(t,'finish',preview,'确认下课');
    check(ended.lessonId===live.id && !!ended.endedAt,'课堂未结束');
    await show(t,'课堂已结束');
    await shoot(t,'teacher-closed');

    stage='课堂疑问高频卡点与复讲提纲';
    await menu(t,'问小铃');
    await menu(t,'汇总最近课堂复盘高频卡点');
    const points=t.locator('.db-points');
    await show(points,doubts[0]);
    await shoot(t,'teacher-points');
    await click(points,'看 10 分钟复讲提纲');
    await openMenu(t);
    check(await field(t,'任务类型').inputValue()==='outline' && await field(t,'参考来源').inputValue()===live.id,
      '卡点带入提纲课次错误');
    await click(drawer(t),'关闭菜单');
    const outline=await agent(t,'start','生成草稿');
    check(outline.kind==='outline' && outline.state==='completed' && outline.source.lessonId===live.id,
      '提纲生成失败或课次错误');
    await button(t,'带入出题').waitFor();
    await t.locator('.db-timeline').waitFor();
    await shoot(t,'teacher-outline');

    stage='名单选择、预览与返回保稿';
    await menu(t,'新对话');
    await menu(t,'核对未交作业名单');
    const missing=t.locator('.db-missing');
    const job='电阻的串联与并联';
    const option=missing.locator('option').filter({hasText:job}).first();
    await select(missing,'选择任务',await option.getAttribute('value'));
    const student=missing.getByRole('checkbox').first();
    await student.check();
    const note='《'+job+'》即将截止，记得按时提交。有疑问可以私信我。';
    await fill(missing,'提醒草稿',note);
    await shoot(t,'teacher-roster');
    await click(missing,'预览提醒');
    await button(missing,'分别发送').waitFor();
    await click(missing,'返回修改');
    check(await field(missing,'提醒草稿').inputValue()===note,'返回丢失提醒草稿');

    stage='命题草稿和历史记录';
    await menu(t,'问小铃');
    const quiz=await generate(t,'quiz',live.id,'根据本讲疑问，围绕实际线圈的发热功率拟两道练习。');
    await button(t,'审阅并改题').waitFor();
    check(!!quiz.versionId,'小铃未保存试卷版本');
    await menu(t,'对话历史');
    await t.locator('.db-record').filter({hasText:quiz.prompt}).waitFor();
    check(await t.locator('.db-record').filter({hasText:outline.prompt}).count()===1,'本班提纲未保存');
    await shoot(t,'teacher-history');
    return quiz;
  }

  async function publish(t,s,quiz,groupId,second) {
    stage='两班发卷与丢包查回执';
    const tasks=async()=> (await api(s,'/papers/tasks',{groupId})).items;
    const before=(await tasks()).length;
    await menu(t,'审批执行');
    await select(t,'选择试卷版本',quiz.versionId);
    await field(t,'选择班级 电气 2401').check();
    await field(t,'选择班级 自动化 2402').check();
    const end=days=>new Date(Date.now()+days*86400000).toISOString().slice(0,10)+'T20:00';
    await fill(t,'截止时间 电气 2401',end(2));
    await fill(t,'截止时间 自动化 2402',end(3));
    const preview=await agent(t,'approval-preview','预览操作');
    check(preview.versionId===quiz.versionId && preview.total===4 && preview.targets.length===2 &&
      preview.targets.some(r=>r.groupId===groupId && r.count===3) && preview.targets.some(r=>r.groupId===second && r.count===1),
      '发卷对象与实际范围不一致');
    check((await tasks()).length===before,'预览提前发放');
    await button(t,'确认发放').waitFor();
    await shoot(t,'teacher-publish');
    const receipt=await uncertain(t,'approval',preview,'确认发放');
    await show(t,'作业已发放');
    await shoot(t,'teacher-receipt');
    const after=await tasks();
    check(after.length===before+1 && after.some(r=>r.assignmentId===receipt.assignmentId),'发卷未送达或重复发放');
  }

  async function direct(t,s,groupId) {
    stage='定向私信同人数换人拦截和真实确认';
    await click(t,'定向私信');
    await field(t,'选择学生 林清晏').check();
    const text='请再检查一次有功功率的单位，写清楚计算过程。有疑问可以私信我。';
    await fill(t,'消息正文',text);
    await shoot(t,'teacher-select');
    const path=origin+'/agent/approval-preview';
    await t.route(path,async route=>{
      const response=await route.fetch();
      const data=await response.json();
      await route.fulfill({response,json:{...data,memberIds:[groupId]}});
    },{times:1});
    await agent(t,'approval-preview','预览操作');
    await show(t,'接收范围已变更');
    check(await button(t,'确认发送').isDisabled(),'同人数不同收件人仍可确认');
    await click(t,'返回定向私信');
    check(await field(t,'消息正文').inputValue()===text,'修改收件人时草稿丢失');
    const preview=await agent(t,'approval-preview','预览操作');
    const incoming=async()=> (await api(s,'/community/message-list')).items.filter(r=>r.lastText===text);
    check(preview.total===1 && preview.kind==='direct' && !(await incoming()).length,'未确认就已送达');
    await button(t,'确认发送').waitFor();
    await shoot(t,'teacher-direct');
    await uncertain(t,'approval',preview,'确认发送');
    await show(t,'私信已发送');
    const actual=await incoming();
    check(actual.length===1 && actual[0].kind==='direct' && actual[0].groupId===groupId,'私信未按范围送达');
  }


  async function notice(t,s,c,groupId) {
    stage='通知预览后退课，原确认应失效';
    const msg='下节课请带好实验记录本，课前复习线圈的等效电路。';
    await click(t,'班级通知');
    await fill(t,'消息正文',msg);
    const preview=await agent(t,'approval-preview','预览操作');
    const room=(await api(t,'/community/message-list')).items.find(r=>r.groupId===groupId && r.kind==='class').room;
    const {members}=await api(t,'/community/message-detail',{room,limit:1});
    check(members.filter(m=>m.role==='student').length===3 && preview.total===members.length-1 && preview.kind==='notice' && preview.targets[0].groupId===groupId,'通知范围错误');
    await button(t,'确认发送').waitFor();
    await shoot(t,'teacher-notice');
    await api(c,'/academic/drop',{groupId});
    const [denied]=await Promise.all([waitFor(t,'/agent/approval-confirm'),click(t,'确认发送')]);
    check(denied.status()===409,'班级人数变化未阻断通知');
    check(!(await api(s,'/community/message-list')).items.some(item=>item.lastText===msg),'旧通知仍被发送');
    await click(t,'更新范围');
    check(await field(t,'消息正文').inputValue()===msg,'更新范围未保留文字');
    const fresh=await agent(t,'approval-preview','预览操作');
    check(fresh.total===preview.total-1 && fresh.approvalId!==preview.approvalId,'名单更新后预览错误');
    await click(t,'返回修改');
  }

  async function weekly(t,groupId) {
    stage='每周教学周报明确授权、暂停恢复和取消';
    await menu(t,'私有周报');
    const box=t.locator('.weekly-panel');
    const enable=button(box,'授权并开启周报');
    await enable.waitFor();
    check(await enable.isDisabled(),'未经授权即可开启周报');
    await box.getByRole('checkbox').check();
    await box.getByLabel('生成上限').selectOption('3');
    check(await enable.isDisabled(),'调整授权后没有重新征求同意');
    await box.getByRole('checkbox').check();
    await agent(t,'weekly-create','授权并开启周报');
    await show(box,'已开启');
    await box.locator('.weekly-run').first().waitFor({timeout:30000});
    await shoot(t,'teacher-weekly');
    const history=(await api(t,'/agent/weekly-list',{groupId})).runs;
    check(history.length===1 && history[0].status==='ready','周报生成异常');
    await agent(t,'weekly-pause','暂停');
    await show(box,'已暂停');
    await shoot(t,'teacher-paused');
    await agent(t,'weekly-resume','恢复');
    await show(box,'已开启');
    await click(box,'取消计划');
    await agent(t,'weekly-cancel','确认取消');
    await show(box,'已取消');
    await shoot(t,'teacher-canceled');
    const result=await api(t,'/agent/weekly-list',{groupId});
    check(result.schedule.state==='cancelled' && result.runs[0].id===history[0].id,'取消周报丢失历史');
  }

  // Exercise browser and transport failures only after all real captures are complete.
  async function extraChecks(s,t,arts) {
    stage='模拟听写停止、迟到、追加和拒绝，中文组词';
    await s.bringToFront();
    await menu(s,'问小铃');
    await group(s,arts);
    await s.evaluate(()=>{
      Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:class {
        start(){window.testVoice=this;}
        abort(){this.stopped=true;}
      }});
    });
    let sent=0;
    const count=r=>{if(r.url()===origin+'/agent/start')sent++;};
    s.on('request',count);
    const draft='文中的雨衣';
    await prompt(s).fill(draft);
    await prompt(s).dispatchEvent('keydown',{key:'Enter',code:'Enter',isComposing:true,keyCode:229});
    await click(s,'开始听写');
    await click(s,'停止听写');
    const stopped=await s.evaluate(()=>{
      window.testVoice.onresult({results:[[{transcript:'不应写入'}]]});
      return window.testVoice.stopped;
    });
    check(stopped && await prompt(s).inputValue()===draft,'停用听写后迟到结果污染原文');
    await click(s,'开始听写');
    await s.evaluate(()=>{
      window.testVoice.onresult({results:[[{transcript:'有什么作用？'}]]});
      window.testVoice.onend();
    });
    await click(s,'开始听写');
    await s.evaluate(()=>window.testVoice.onerror({error:'not-allowed'}));
    await show(s,'可以继续打字问我');
    check(!sent && await prompt(s).inputValue()===draft+'有什么作用？','组词或听写自动发送，或听写失败后内容丢失');
    s.off('request',count);
    await prompt(s).fill('');
    await menu(s,'问小铃');

    stage='模拟历史来源失权和复制拒绝';
    await menu(s,'对话历史');
    const row=s.locator('.db-record').filter({hasText:entry}).first();
    await row.waitFor();
    await s.route(origin+'/agent/result',route=>route.fulfill({status:403,
      json:{code:'FORBIDDEN',message:'来源已不可访问'}}),{times:1});
    const [denied]=await Promise.all([waitFor(s,'/agent/result'),row.click()]);
    await s.locator('.db-library [role="alert"]').waitFor();
    check(denied.status()===403 && !await answer(s).count() && !await s.locator('.dbs-source').count(),
      '撤权后仍展示原文或回答');
    await row.click();
    await s.locator('.dbs-reading').waitFor();
    await s.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
      value:{writeText:()=>Promise.reject(new Error('denied'))}}));
    await click(s,'复制回答');
    await show(s,'请选中回答文字后复制');

    stage='教师资料提纲并读';
    await t.bringToFront();
    await group(t,arts);
    const file=(await api(t,'/agent/sources',{groupId:arts,kind:'outline'})).items.find(r=>r.title===article);
    check(!!file?.materialId,'未找到教师可读的课堂资料');
    await generate(t,'outline',file.materialId,'列出这篇课文的教学重点。');
    const source=t.locator('.db-split .dbs-reading');
    await source.waitFor();
    const [left,right]=await Promise.all([source.boundingBox(),answer(t).boundingBox()]);
    check(left && right && left.x+left.width<=right.x+1 && left.height>0 && right.height>0 &&
      !await t.locator('.db-outline').count(),'资料与回答重叠或出现多余第三栏');

    stage='模拟无可用教学班，仍可查课、检索和管理个人记忆';
    const empty=peers.get(s);
    await empty.bringToFront();
    await empty.route(origin+'/agent/context',async route=>{
      const response=await route.fetch();
      await route.fulfill({response,json:{...await response.json(),groups:[]}});
    });
    await click(nav(empty),'小铃');
    await field(empty,'学习与教学偏好').waitFor();
    await openMenu(empty);
    await button(empty,'检索资料').waitFor();
    await button(empty,'查询我的课程').waitFor();
    const shell=empty.locator('.online-pc');
    const appearance=await shell.getAttribute('data-theme')==='sunny'?'studio':'sunny';
    await click(empty.locator('.desk-bell'),'切换外观');
    await empty.locator('.online-pc[data-theme="'+appearance+'"] .desk-bell').waitFor();
    await field(empty,'学习与教学偏好').waitFor();
    check(!await button(empty,'生成草稿').count(),'无班级仍能发起生成');
  }

  try {
    const s=await tab('student01'), t=await tab('teacher01');
    for(const p of [s,t]) peers.set(p,await tab(false,p.context()));
    const {groups}=await api(t,'/agent/context');
    const find=name=>groups.find(g=>g.name===name).id;
    const first=find('电气 2401'), second=find('自动化 2402');
    await student(s,t,first,find('大学语文合班'));
    const b=await tab('student02'), c=await tab('student03');
    const quiz=await teacher(t,[s,b,c],first,second);
    await publish(t,s,quiz,first,second);
    await direct(t,s,first);
    await notice(t,s,c,first);
    await weekly(t,first);
    await extraChecks(s,t,find('大学语文合班'));
    check(pictures.size===80,'实拍数 '+pictures.size+'/80');
    check(!issues.length,issues[0]);
    return 'PC07-E 双主题 30 态共 80 张，师生首页六尺寸。抽屉、TXT/MD 导入与错误保稿、搜索仅预填、课程查询、语音不可用、草稿隔离、错题与正文并读、复习清单、等待、历史检索与个人记忆，课堂疑问、提纲、未交核对、合班下课、两班发卷、私信同人数换人拦截、丢包读回执、退课后拒绝旧通知及周报授权、暂停恢复取消与历史通过。另测教师资料提纲并读，以及模拟中文组词、听写停止与拒绝、复制失败、历史失权和无班切换外观。';
  } catch(error) {
    throw Error('PC07-E · '+issues.slice(0,1).join('/')+' · '+stage+' · '+action+' · 实拍 '+pictures.size+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  } finally {
    await Promise.all(sessions.map(context=>context.close()));
  }
}
