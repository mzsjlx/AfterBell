async page => {
  // check-online creates an isolated school, a fresh teacher and four fictional recipients.
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview only');
  const mainSize={width:1440,height:900};
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const dir='output/playwright/pc-restoration/PC08-A/run/PC06-B/shots/';
  const context=await page.context().browser().newContext({viewport:mainSize,reducedMotion:'reduce'});
  const pictures=new Set(), issues=[];
  let stage='登录',action='',peer;
  const check=(ok,label)=>{if (!ok) {action=label;throw Error();}};
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const click=(root,name)=>{action='点击 '+name;return button(root,name).click();};
  const fill=(root,name,value)=>{action='填写 '+name;return field(root,name).fill(value);};
  const dialog=p=>p.getByRole('dialog');
  const review=p=>p.locator('.psa-check');
  const waitFor=(p,path)=>p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST');
  async function perform(p,path,trigger) {
    const [r]=await Promise.all([waitFor(p,path),typeof trigger==='string'?click(p,trigger):trigger()]);
    check(r.ok(),path+' 返回 '+r.status());
    return r;
  }
  const read=async(p,path,trigger)=>(await perform(p,path,trigger)).json();
  async function tab(login=false,owner=context) {
    const p=await owner.newPage();
    p.setDefaultTimeout(16000);
    p.on('dialog',d=>d.dismiss());
    p.on('pageerror',()=>issues.push('页面脚本异常'));
    p.on('response',r=>{
      const {pathname}=new URL(r.url());
      if (pathname.startsWith('/assets/') && r.status()>=400) issues.push('资源错误');
      if (pathname.startsWith('/papers/') && r.ok() && r.headers()['cache-control']!=='no-store')
        issues.push('试卷响应可缓存');
    });
    await p.goto(origin);
    if (login) {
      await click(p,'密码登录');
      const inbox=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':login}});
      check(inbox.ok(),'测试身份未创建');
      await fill(p,'账号',login);
      await fill(p,'密码',await inbox.text());
      await field(p,'已阅读并同意体验须知').check();
      await field(p,'这是我的个人设备').check();
      await click(p,'登录');
    }
    await p.locator('main[data-state="signed-in"] .online-pc').waitFor();
    return p;
  }
  // Change appearance from another real tab so a modal, request or edited answer stays open.
  async function shoot(p,view,multi=false) {
    await p.locator('main > .message').waitFor({state:'hidden'});
    for (const [width,height] of multi?sizes:[[1440,900]]) {
      await p.setViewportSize({width,height});
      for (const theme of ['sunny','studio']) {
        if (await peer.locator('.online-pc').getAttribute('data-theme')!==theme) {
          // Keep the student tab in the foreground. Focusing the peer would trigger
          // a fresh /papers/view on return and clear an unconfirmed receipt.
          await button(peer.locator('.pc-head'),'切换外观').dispatchEvent('click');
        }
        await p.bringToFront();
        await p.locator('.online-pc[data-theme="'+theme+'"]').waitFor();
        action=view+' '+theme+' '+width;
        await p.mouse.move(width-5,1);
        const overflow=await p.evaluate(async()=>{
          await document.fonts.ready;
          window.scrollTo(0,0);
          document.querySelector('.account-body')?.scrollTo(0,0);
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          if (document.documentElement.scrollWidth>innerWidth+2) return '文档';
          return [...document.querySelectorAll('.pc-head,.psp-tasks,.psp-info,.psa,:is(.psp-tasks,.psp-info,.psa) :is(button,input,select,textarea)')].find(el=>{
            const r=el.getBoundingClientRect();
            return r.width>1 && (r.left< -1 || r.right>innerWidth+1);
          })?.tagName;
        });
        check(!overflow,action+' 横向溢出 '+overflow);
        check(!await p.locator('[data-lesson-code],.edu-code,input[type=password]').count(),'截图前发现敏感字段');
        const name=(theme==='sunny'?'sunny-':'opal-')+view+(width===1440?'':'-'+width)+'.png';
        await p.screenshot({path:dir+name,animations:'disabled'});
        pictures.add(name);
      }
    }
    await p.setViewportSize(mainSize);
  }
  const teacher=await page.context().browser().newContext({viewport:mainSize,reducedMotion:'reduce'});
  const nav=p=>p.getByRole('navigation',{name:'主导航'});
  const reading='校园散文阅读作业', practice='正弦稳态电路练习', exam='电路原理期中测试';
  const essay=[
    '铃声之后',
    '铃声落下的时候，走廊像一条突然涨水的河。只有修车棚旁的老周，还在低头给一辆红色的自行车补胎。',
    '我说，明天再取吧。他摇摇头，指了指车篮里那件叠得方方正正的雨衣。“预报说，傍晚有雨。”',
    '天快黑时，我从图书馆出来。雨点打在铁皮棚上，红车已经不见了。老周正蹲在门口，把一盏小灯转了个方向。',
    '灯光越过他的肩，落在积了水的台阶上。',
    '结尾为什么写灯光照向台阶？请结合文中两处细节分析老周的形象。',
  ].join('\n\n');
  const lecture=[
    '6.3　有功功率',
    '在正弦稳态下，瞬时功率在一个周期内的平均值称为有功功率。其中 U 和 I 分别是电压与电流的有效值，φ 为两者的相位差。',
    'P = UI cos φ',
    '例 6.3　已知 U = 100 V，I = 2 A，功率因数为 0.8，则有功功率为 160 W。',
    '某负载两端电压的有效值为 220 V，电流的有效值为 2 A，功率因数为 0.5。该负载的有功功率是多少？',
  ].join('\n\n');
  const extra=[
    '1. 如果删去最后一句，你对老周的印象会变吗？',
    '2. 从骑车人的视角，写下雨中的一幕。',
    '3. 如果你是最后一段的叙述者，你会怎样写老周转动灯光的那一刻？说明理由。',
  ].join('\n\n');
  async function api(p,path,body={}) {
    action=path;
    return p.evaluate(async({path,body})=>{
      const {csrf,user}=await (await fetch('/auth/me')).json();
      const file=path==='/materials/upload';
      const form=new FormData();
      if (file) {
        form.append('file',new Blob([body.content],{type:'text/plain'}),body.meta.title+'.txt');
        form.append('meta',JSON.stringify(body.meta));
      }
      const response=await fetch(path,{method:'POST',headers:{
        ...(!file && {'Content-Type':'application/json'}),'X-CSRF-Token':csrf,
        'X-Workspace-Id':user.active.workspaceId,'Idempotency-Key':crypto.randomUUID(),
      },body:file?form:JSON.stringify(body)});
      if (!response.ok) throw Error(path);
      return response.json();
    },{path,body});
  }
  async function material(t,title,content,groupId) {
    const {id,revision}=await api(t,'/materials/upload',{content,meta:{
      title,library:'course',groupId,download:true,retrieve:true,quiz:true,
    }});
    return {id,revision,groupId};
  }
  async function seed(t) {
    stage='教师准备阅读、随堂练习与限时测试';
    const {groups}=await api(t,'/papers/catalog');
    const chinese=groups.find(g=>g.course==='大学语文' && g.canPublish && g.count);
    const circuit=groups.find(g=>g.name==='电气 2401');
    check(chinese && circuit,'缺少测试教学班');
    const text=(prompt,answer,extension='')=>({kind:'text',prompt,answer,extension,points:20});
    const blank=(prompt,answer)=>({kind:'blank',prompt,answer,points:8});
    const choice=(prompt,options,key=0)=>({kind:'choice',prompt,answer:options[key],options,points:5});
    async function send(group,title,questions,hours,materials=[]) {
      const ids=await t.evaluate(n=>Array.from({length:n},()=>crypto.randomUUID()),questions.length);
      const {versionId}=await api(t,'/papers/save',{
        source:materials.length?'materials':'manual',materials,revision:0,title,
        paperType:title===exam?'exam':'homework',minutes:title===exam?45:0,extension:title===reading,
        questions:questions.map((q,i)=>({id:ids[i],rubric:'',options:[],parts:[],extension:'',...q})),
      });
      const input={versionId,targets:[{groupId:group.id,dueAt:new Date(Date.now()+hours*3600000).toISOString()}]};
      const {token}=await api(t,'/papers/preview',input);
      await api(t,'/papers/publish',{...input,token});
    }
    const prose=await material(t,'校园散文选读',essay,chinese.id);
    const ac=await material(t,'正弦稳态电路分析讲义',lecture,circuit.id);
    await send(chinese,reading,[
      choice('《铃声之后》中的叙述者使用了哪种人称？',['第一人称','第二人称','第三人称','人称交替']),
      choice('“走廊像一条突然涨水的河”用了哪种修辞？',['比喻','排比','夸张','对偶']),
      text(essay,'他担心骑车人遇雨，赶着补好车胎，收工时又把灯转向积水的台阶，方便路人通行。',extra),
    ],32,[prose]);
    await send(circuit,practice,[
      choice('正弦量的角频率 ω 与频率 f 有怎样的关系？',['ω = 2πf','ω = f','ω = πf','ω = f / 2π']),
      choice(lecture,['110 W','220 W','440 W','880 W'],1),
      blank('已知某负载的有功功率为 80 W，视在功率为 100 VA，则功率因数为 ____。','0.8'),
      text('已知某负载的电压、电流有效值分别为 100 V 和 2 A，功率因数为 0.6。求视在功率与有功功率，并说明二者的区别。','视在功率 200 VA，有功功率 120 W。'),
    ],6,[ac]);
    await send(circuit,exam,[
      choice('电流的国际单位是？',['安培','伏特','瓦特','欧姆']),
      choice('纯电阻两端的电压与电流的相位关系是？',['同相','反相','超前 90°','滞后 90°']),
      choice('直流稳态下，理想电容等效为什么？',['开路','电阻','短路','电感']),
      choice('电阻串联时，各电阻哪项相同？',['电流','电压','功率','阻值']),
      choice('电阻并联时，各支路哪项相同？',['电压','电流','功率','阻值']),
      choice('阻抗为 3 + j4 Ω，其模为多少？',['3 Ω','4 Ω','5 Ω','7 Ω'],2),
      blank('正弦电压的峰值为 10√2 V，其有效值为 ____ V。','10'),
      blank('两个 6 Ω 的电阻串联，等效电阻是 ____ Ω。','12'),
      blank('功率为 10 W 的灯泡工作 2 秒，耗能 ____ J。','20'),
      blank('在 4 Ω 电阻两端加 8 V 电压，电流为 ____ A。','2'),
      text('两个电阻 R₁ = 6 Ω，R₂ = 3 Ω 并联，接在 12 V 的直流电源两端。求等效电阻和各支路电流，并写出计算过程。','等效电阻 2 Ω，支路电流分别为 2 A 和 4 A。'),
      text('某电阻两端电压为 12 V，通过它的电流为 0.5 A。求电阻值和消耗的功率，写出计算过程。','电阻值 24 Ω，功率 6 W。'),
    ].map((q,i)=>({...q,points:i<10?6:20})),54);
    await send(circuit,'支路电流法',[
      {...text('请以双回路电路为例说明支路电流法。','先标电流，再按节点和回路列独立方程。'),parts:['如何确定参考方向？','如何列出独立方程？']},
    ],72);
    // Publish after the gallery has been captured so a short deadline never changes the list mid-test.
    return ()=>send(circuit,'补交验证',[blank('电阻的国际单位是 ____。','欧姆')],10/3600);
  }

  const edit=p=>p.locator('.psa');
  const openTask=(p,title)=>read(p,'/papers/view',()=>click(p.locator('.sp-list'),'打开作业 '+title));
  async function start(p,title) {
    stage='开答 · '+title;
    const task=await openTask(p,title);
    check(!task.startedAt && !task.questions.length && !task.drafts.length,'开答前提前出现题面或草稿');
    await p.locator('.psp-info').waitFor();
    if (title===exam) {
      check(task.questionKinds.length===12 && task.minutes===45 && task.paperType==='exam','限时测试题目统计或时长错误');
      await shoot(p,'start');
    }
    const paper=await read(p,'/papers/start','开始作答');
    check(paper.startedAt && paper.questions.length===task.questionKinds.length &&
      paper.questions.every(q=>!('answer' in q) && !('rubric' in q)),'开答后题目缺失或暴露答案');
    await edit(p).waitFor();
    return paper;
  }
  async function goQuestion(p,number) {
    const root=edit(p);
    const item='第 '+number+' 题';
    if (!await button(root,item).isVisible() && await button(root,'展开题卡').isVisible()) await click(root,'展开题卡');
    await click(root,item);
  }
  async function collapse(p) {
    if (await button(edit(p),'收起题卡').isVisible()) await click(edit(p),'收起题卡');
  }
  const matches=(data,body,part=0,extension=false)=>data.drafts.some(d=>d.part===part && d.body===body && d.extension===extension);
  async function saved(p,label,body,part=0,extension=false) {
    const latest=await read(p,'/papers/draft',()=>fill(edit(p),label,body));
    check(matches(latest,body,part,extension),'自动保存缺少 '+label+' 第 '+(part+1)+' 项');
    return latest;
  }
  async function resume(p,notes=false) {
    return read(p,'/papers/draft',async()=>{
      await read(p,'/papers/view',()=>context.setOffline(false));
      await click(edit(p),notes?'保存笔记':'保存草稿');
    });
  }
  async function prefill(p,task,leave=[]) {
    const entries=task.questions.flatMap((q,i)=>leave.includes(i+1)?[]:[{
      questionId:q.id,part:0,extension:false,revision:0,fileIds:[],
      body:q.kind==='choice'?q.options[i===5?2:0]:({7:'10',8:'12',9:'20',10:'2'})[i+1],
    }]);
    await api(p,'/papers/draft',{recipientId:task.recipientId,entries});
    const loaded=await read(p,'/papers/view',()=>click(edit(p),'刷新状态'));
    check(loaded.drafts.length===entries.length,'另一设备已保存的答案未读回');
  }
  // Original notes, generated in the test page and uploaded as genuine PNG files.
  async function note(p,number,lines) {
    const encoded=await p.evaluate(async(lines)=>{
      await document.fonts.ready;
      const canvas=document.createElement('canvas');
      canvas.width=800;
      canvas.height=530;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fffdf8';
      ctx.fillRect(0,0,800,530);
      ctx.fillStyle='#d1dceb';
      for (let y=80;y<530;y+=65) ctx.fillRect(0,y,800,2);
      ctx.translate(56,134);
      ctx.rotate(-0.036);
      ctx.fillStyle='#293969';
      ctx.font='italic 37px KaiTi, serif';
      lines.forEach((line,i)=>ctx.fillText(line,0,i*65));
      return canvas.toDataURL().split(',')[1];
    },lines);
    return {name:'计算过程'+number+'.png',mimeType:'image/png',buffer:Buffer.from(encoded,'base64')};
  }
  async function answerPhotos(p) {
    const root=edit(p);
    const upload=field(root,'答题图片');
    const first=await note(p,1,['解：由题意可知','U = 100 V， I = 2 A','S = UI = 200 VA','P = S cos φ = 120 W']);
    const second=await note(p,2,['S 为视在功率，P 为有功功率。','P / S = cos φ = 0.6','有功功率反映能量的实际消耗。']);
    await upload.setInputFiles({name:'不支持的格式.txt',mimeType:'text/plain',buffer:Buffer.from('作答')});
    check(!await button(root,'移除图片 1').count(),'答题图片格式限制失效');
    await upload.setInputFiles([first,second,first]);
    await click(root,'移除图片 1');
    await button(root,'移除图片 3').waitFor({state:'detached'});
    await click(root,'移除图片 1');
    await upload.setInputFiles([]);
    check(await button(root,'移除图片 1').count()===1 && !await button(root,'移除图片 2').count(),
      '取消选择改变了已选作答图片');
    // Let the first upload finish. Only the interrupted second file should be sent again.
    let attempts=0;
    await p.route(origin+'/papers/image',route=>++attempts===2?route.abort('connectionreset'):route.continue(),{times:3});
    await upload.setInputFiles(second);
    await button(root,'重试保存').waitFor();
    check(await button(root,'移除图片 2').count()===1,'中断后图片预览丢失');
    const latest=await read(p,'/papers/draft',()=>click(root,'重试保存'));
    check(attempts===3 && latest.drafts.some(d=>d.fileIds.length===2 && new Set(d.fileIds).size===2),
      '重试重复上传或图片未完整保存');
    await root.locator('.psa-alert').waitFor({state:'hidden'});
    await button(root,'查看答题图片 2').waitFor();
    await click(root,'查看答题图片 2');
    await click(dialog(p),'关闭');
    const mainImage=button(root,'放大当前图片').locator('img');
    const selected=await button(root,'查看答题图片 2').locator('img').getAttribute('src');
    check(selected && await mainImage.getAttribute('src')===selected,'大图与选中缩略图不一致');
    await click(root,'放大当前图片');
    await dialog(p).getByAltText('答题图片 2').waitFor();
    await click(dialog(p),'关闭');
    await click(root,'查看答题图片 1');
    await click(dialog(p),'关闭');
    await shoot(p,'photos',true);
  }
  async function practiceTest(p) {
    const paper=await start(p,practice);
    const root=edit(p);
    stage='电路原理 · 单选、资料与多图简答';
    await read(p,'/papers/draft',()=>click(root,'选项 A'));
    await click(root,'下一题');
    const first=await read(p,'/papers/draft',()=>click(root,'选项 C'));
    check(matches(first,paper.questions[1].options[2]),'单选保存错误');
    await shoot(p,'choice');
    await goQuestion(p,4);
    await collapse(p);
    const response='视在功率 S = UI = 100 × 2 = 200 VA。\n有功功率 P = UI cos φ = 200 × 0.6 = 120 W。\n\n视在功率是电压与电流有效值的乘积，有功功率表示负载实际消耗的平均功率。';
    await saved(p,'简答作答',response);
    await answerPhotos(p);
    stage='电路原理 · 复核定位、填空补答与交卷';
    await click(root,'检查并提交');
    await review(p).waitFor();
    await shoot(p,'review');
    await click(review(p),'第 3 题');
    await saved(p,'填空作答','0.8');
    if (await button(root,'展开题卡').isVisible()) await click(root,'展开题卡');
    await shoot(p,'blank');
    await click(root,'上一题');
    await read(p,'/papers/draft',()=>click(root,'选项 B'));
    await click(root,'检查并提交');
    await click(review(p),'返回作答');
    await click(root,'检查并提交');
    const submitted=await read(p,'/papers/submit','确认交卷');
    check(submitted.receipt && submitted.drafts.length===4 && matches(submitted,response) &&
      matches(submitted,'0.8') && matches(submitted,'220 W') && submitted.drafts.some(d=>d.fileIds.length===2),
      '交卷后图片、填空、选择或长答缺失');
    await p.locator('.sp-receipt').waitFor();
    await click(p.locator('.psp-info'),'查看答卷');
    await goQuestion(p,4);
    check(!await button(root,'检查并提交').count() && !await button(root,'移除图片 1').count(),'提交后仍可编辑');
    await button(root,'查看答题图片 2').waitFor();
    await click(root,'返回');
    await click(p.locator('.psp-info'),'返回');
  }

  async function timedTest(p) {
    const task=await start(p,exam);
    const root=edit(p);
    stage='限时测试 · 倒计时与答题卡';
    await prefill(p,task,[7,11,12]);
    await goQuestion(p,11);
    const parallel='并联电阻两端的电压相同，均为 12 V。\n\n等效电阻 R = R₁R₂ / (R₁ + R₂) = 6 × 3 / (6 + 3) = 2 Ω。\n\n由欧姆定律可得：\nI₁ = 12 / 6 = 2 A，I₂ = 12 / 3 = 4 A。';
    await saved(p,'简答作答',parallel);
    await p.getByRole('timer').waitFor();
    await shoot(p,'timed');
    await goQuestion(p,7);
    await saved(p,'填空作答','10');
    await goQuestion(p,12);
    stage='限时测试 · 断网填写与上传';
    const solution='由欧姆定律 R = U / I = 12 / 0.5 = 24 Ω。\n电阻消耗的功率 P = UI = 12 × 0.5 = 6 W。';
    const image=await note(p,3,['已知 U = 12 V，I = 0.5 A','R = U / I = 24 Ω','P = UI = 6 W']);
    await context.setOffline(true);
    await fill(root,'简答作答',solution);
    await field(root,'答题图片').setInputFiles(image);
    await button(root,'移除图片 1').waitFor();
    await shoot(p,'offline');
    check(await field(root,'简答作答').inputValue()===solution,'离线切换外观时正文丢失');
    const synced=await resume(p);
    check(synced.drafts.length===12 && synced.drafts.some(d=>d.body===solution && d.fileIds.length===1) &&
      matches(synced,parallel),'恢复网络后丢失附件、题目或正文');
    await click(root,'检查并提交');
    await review(p).waitFor();
    await shoot(p,'check');
    stage='限时测试 · 实际提交后丢回包，查询确认';
    let submits=0;
    const count=r=>{if (r.url()===origin+'/papers/submit') submits++;};
    p.on('request',count);
    await p.evaluate(()=>{
      const send=window.fetch;
      window.fetch=async(...args)=>{
        if (new URL(args[0],location.href).pathname!=='/papers/submit') return send(...args);
        window.fetch=send;
        const response=await send(...args);
        if (!response.ok) return response;
        await response.arrayBuffer();
        throw new TypeError('模拟提交回包丢失');
      };
    });
    const received=await read(p,'/papers/submit','确认交卷');
    await p.locator('.psp-pending').waitFor();
    check(!await p.locator('.sp-receipt').count(),'回执未知时误报成功');
    await shoot(p,'pending');
    const confirmed=await read(p,'/papers/view','查询回执');
    check(submits===1 && received.receipt && received.receipt.id===confirmed.receipt?.id &&
      confirmed.drafts.length===12 && matches(confirmed,solution),'交卷重复、回执或答卷不一致');
    p.off('request',count);
    await p.locator('.sp-receipt').waitFor();
    await shoot(p,'receipt');
    await click(p.locator('.psp-info'),'完成返回');
  }
  async function readingTest(p) {
    const task=await start(p,reading);
    const root=edit(p);
    stage='大学语文 · 阅读简答与原文';
    await prefill(p,task,[3]);
    await goQuestion(p,3);
    await collapse(p);
    const answer='老周细心，也愿意为别人多做一点。\n\n看到车篮里叠好的雨衣，他想到傍晚有雨，坚持赶在变天前补好车。到了天黑，车已经取走，他又把灯转向积水的台阶，让路人看得清脚下。\n\n两处细节都只写动作。结尾不直接评价老周，却让读者从那束灯光里感受到他的善意。';
    await saved(p,'简答作答',answer);
    await shoot(p,'reading');
    await click(root,'检查并提交');
    const original=await read(p,'/papers/submit','确认交卷');
    await click(p.locator('.sp-receipt'),'去做拓展');
    stage='大学语文 · 三道拓展独立保存';
    const first='会。前文让我觉得老周是一个做事认真的人，末句让我看到他在工作之外仍牵挂陌生人的安全。';
    const second='雨是拐过教学楼才下起来的。\n\n我推着车，绕过一排湿漉漉的梧桐树。轮胎压过细小的石子，稳稳当当的。车篮里的雨衣还和中午一样，叠得方方正正。';
    const third='我想让镜头停在灯光照亮的台阶上。这样可以留下想象的空间，让每个人想起自己曾遇到的善意。';
    await click(root,'拓展 1');
    await saved(p,'拓展作答',first,0,true);
    await click(root,'拓展 2');
    await saved(p,'拓展作答',second,1,true);
    await shoot(p,'extend');
    await click(root,'专注书写');
    await shoot(p,'writing');
    await click(root,'退出专注');
    await click(root,'拓展 3');
    await saved(p,'拓展作答',third,2,true);
    await click(root,'拓展 2');
    check(await field(root,'拓展作答').inputValue()===second,'切换拓展时覆盖正文');
    await click(root,'收起原文');
    const story=second+'\n\n走到校门前，我才想起少说了一句谢谢。回头看去，修车棚已经远了，灯光从一把把伞之间透出来，斜斜地照在台阶上。\n\n一个抱着作业本的同学放慢脚步，低头避开那洼水。我忽然明白，老周转动那盏灯的时候，大概也看见了他。';
    await saved(p,'拓展作答',story,1,true);
    await shoot(p,'long');
    await click(root,'专注书写');
    await shoot(p,'focus');
    stage='大学语文 · 长文断网及未保存退出';
    const offline=story+'\n\n我把车停在廊下，撑开伞，又往那盏小灯走去。';
    await context.setOffline(true);
    await fill(root,'拓展作答',offline);
    await click(root,'退出专注');
    await click(root,'返回');
    await button(p,'暂不退出').waitFor();
    await shoot(p,'leave');
    await click(p,'暂不退出');
    await shoot(p,'local');
    await p.setViewportSize({width:390,height:844});
    check(await p.locator('#writing-draft').inputValue()===offline,'切到手机宽度后离线正文丢失');
    await p.setViewportSize(mainSize);
    check(await field(root,'拓展作答').inputValue()===offline,'取消退出后正文丢失');
    const result=await resume(p,true);
    check(matches(result,offline,1,true) && matches(result,first,0,true) && matches(result,third,2,true),
      '恢复连接后拓展记录被覆盖');
    const huge=(story+'\n\n').repeat(200).slice(0,30000);
    await saved(p,'拓展作答',huge,1,true);
    const final=await api(p,'/papers/view',{recipientId:task.recipientId});
    check(matches(final,huge,1,true) && final.receipt.id===original.receipt.id && matches(final,answer),
      '三万字长答回读不完整或拓展改动了原始提交');
    await saved(p,'拓展作答',offline,1,true);
    await fill(root,'拓展作答',offline+'（保存退出）');
    await click(root,'返回');
    await click(p,'保存后退出');
    await p.locator('.sp-receipt').waitFor();
    const left=await api(p,'/papers/view',{recipientId:task.recipientId});
    check(matches(left,offline+'（保存退出）',1,true),'保存退出后正文未同步');
    await click(p.locator('.psp-info'),'完成返回');
  }
  async function multipartTest(p) {
    const task=await start(p,'支路电流法');
    const root=edit(p);
    stage='小问独立保存与重新打开';
    const first='先任意指定每条支路的电流方向，结果为负时表示实际电流与参考方向相反。';
    const second='先按节点列独立的 KCL 方程，再选择独立回路列 KVL 方程。';
    await click(root,'第 1 小问');
    await saved(p,'简答作答',first,1);
    await click(root,'第 2 小问');
    await saved(p,'简答作答',second,2);
    await click(root,'返回');
    const reopened=await openTask(p,task.title);
    check(reopened.recipientId===task.recipientId && matches(reopened,first,1) && matches(reopened,second,2),
      '小问分栏重入后错位');
  }
  try {
    const t=await tab('teacher01',teacher);
    const publishLate=await seed(t);
    const p=await tab('student01');
    peer=await tab();
    await p.bringToFront();
    stage='我的作业 · 筛选与课程练习';
    const assignments=await read(p,'/papers/tasks',()=>click(nav(p),'我的作业'));
    check(assignments.items.length===4 && assignments.items.some(item=>item.sourceTitle==='正弦稳态电路分析讲义'),
      '学生作业数量或来源资料错误');
    const list=p.locator('.psp-tasks');
    await list.locator('.sp-list').waitFor();
    await shoot(p,'tasks',true);
    await fill(list,'搜索作业或课程','校园散文');
    await click(list,'搜索');
    check(await list.locator('.sp-list button').count()===1,'作业搜索错误');
    await fill(list,'搜索作业或课程','');
    await field(list,'任务来源').selectOption('materials');
    check(await list.locator('.sp-list button').count()===2,'任务来源筛选错误');
    await field(list,'任务来源').selectOption('');
    await field(list,'作业类型').selectOption('exam');
    check(await list.locator('.sp-list button').count()===1,'作业类型筛选错误');
    await field(list,'作业类型').selectOption('');
    await read(p,'/papers/tasks',()=>click(list,'刷新作业'));
    await read(p,'/papers/tasks',()=>click(list,'课程练习'));
    await p.locator('.psp-tasks[data-course="true"] .sp-list').waitFor();
    await list.locator('.psp-file').waitFor();
    await shoot(p,'source');
    await click(list,'我的作业');
    await p.locator('.psp-tasks[data-course="false"] .sp-list').waitFor();
    await practiceTest(p);
    await timedTest(p);
    await readingTest(p);
    await multipartTest(p);
    stage='短时任务 · 核实过期、补交申请、批准与重新提交';
    await click(edit(p),'返回');
    await publishLate();
    await read(p,'/papers/tasks',()=>click(list,'刷新作业'));
    const expiring=await start(p,'补交验证');
    const response='欧姆';
    await saved(p,'填空作答',response);
    await p.waitForFunction(deadline=>Date.now()>deadline+150,Date.parse(expiring.deadline));
    const expired=await read(p,'/papers/view',()=>click(edit(p),'刷新状态'));
    check(expired.expired && !expired.receipt && matches(expired,response),'到期后答卷或状态错误');
    const info=p.locator('.psp-info');
    await fill(info,'补交原因','测试网络中断');
    const request=await read(p,'/papers/request',()=>click(info,'申请补交'));
    check(request.exception==='requested','补交申请没有生效');
    await api(t,'/papers/decide',{recipientId:expiring.recipientId,approve:true,
      extraUntil:new Date(Date.now()+600000).toISOString()});
    const resumed=await read(p,'/papers/view',()=>click(info,'刷新状态'));
    check(resumed.exception==='approved' && !resumed.expired && await field(edit(p),'填空作答').inputValue()===response,
      '批准补交后未能接续原答');
    await click(edit(p),'检查并提交');
    const late=await read(p,'/papers/submit','确认交卷');
    check(late.receipt?.late && matches(late,response),'补交回执或作答错误');
    await p.locator('.sp-receipt').getByText('补交时间（北京时间）').waitFor();
    check(pictures.size===58,'截图数 '+pictures.size+'/58');
    check(!issues.length,issues[0]);
    return 'PC06-B 晴日与光序 19 个状态，作业与多图六尺寸，共 '+pictures.size+' 张。课程与来源筛选、开答隔离、单选、多图、复核补答、填空、限时练习、断网恢复、提交回包丢失后单次交卷、查询回执、长文三万字、三项拓展与原卷隔离、离线跨布局保稿、保存退出、分小问重入、真实到期补交和回执通过。';
  } catch(error) {
    throw Error('PC06-B · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/)?.[0]);
  } finally {
    await context.close();
    await teacher.close();
  }
}
