async page => {
  // check-online creates an isolated school, a fresh teacher and four fictional recipients.
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview only');
  const mainSize={width:1440,height:900};
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const dir='output/playwright/pc-restoration/PC08-A/run/PC06-A/shots/';
  const context=await page.context().browser().newContext({viewport:mainSize,reducedMotion:'reduce'});
  const pictures=new Set(), issues=[];
  let stage='登录',action='',peer;
  const check=(ok,label)=>{if (!ok) {action=label;throw Error();}};
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const click=(root,name)=>{action='点击 '+name;return button(root,name).click();};
  const fill=(root,name,value)=>{action='填写 '+name;return field(root,name).fill(value);};
  const dialog=p=>p.getByRole('dialog');
  const review=p=>p.locator('.pcs-review');
  const waitFor=(p,path)=>p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST');
  async function perform(p,path,trigger) {
    const [r]=await Promise.all([waitFor(p,path),typeof trigger==='string'?click(p,trigger):trigger()]);
    check(r.ok(),path+' 返回 '+r.status());
    return r;
  }
  const read=async(p,path,trigger)=>(await perform(p,path,trigger)).json();
  async function tab(login=false) {
    const p=await context.newPage();
    p.setDefaultTimeout(16000);
    p.on('dialog',d=>d.type()==='confirm' && d.message().includes('试卷尚未保存') ? d.dismiss() : d.accept());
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
      const inbox=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':'teacher01'}});
      check(inbox.ok(),'测试身份未创建');
      await fill(p,'账号','teacher01');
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
          await peer.bringToFront();
          await click(peer.locator('.pc-head'),'切换外观');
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
          return [...document.querySelectorAll('.pc-head,.pc-papers,.pc-papers :is(button,input,select,textarea)')].find(el=>{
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
  async function compose(p,titles,title,focus,quotas) {
    stage='选材与出题设置 · '+title;
    await p.bringToFront();
    await read(p,'/materials/list',()=>click(p.getByRole('navigation',{name:'主导航'}),'我的资料'));
    for (const name of titles) {
      await click(p,'上传资料');
      await field(p,'选择本机文件').setInputFiles({
        name:name+'.txt',mimeType:'text/plain',buffer:Buffer.from(name+'\n'+focus),
      });
      await fill(p,'资料名称',name);
      await read(p,'/materials/upload','确认上传');
      await button(p,'按资料出题').waitFor();
      await read(p,'/materials/list','返回');
    }
    for (const name of titles) {
      action='勾选 '+name;
      await field(p,'选择资料 '+name).check();
    }
    const checked=await read(p,'/materials/quiz','检查出题权限');
    check(checked.items.length===titles.length,'多选资料缺失');
    await click(p,'按资料出题');
    await p.locator('.pcs-setup').waitFor();
    await fill(p,'试卷标题',title);
    await fill(p,'命题重点',focus);
    await fill(p,'作答时长','0');
    await field(p,'选做拓展').check();
    for (const [i,label] of ['选择题题量','填空题题量','简答题题量'].entries()) await fill(p,label,String(quotas[i]));
    const deadline=new Date(Date.now()+3*86400000).toISOString().slice(0,10)+'T23:59';
    await fill(p,'默认截止时间',deadline);
    return new Date(deadline+'+08:00').toISOString();
  }
  async function edit(p,n) {
    await click(p,'查看第 '+n+' 题');
    await click(p,'编辑第 '+n+' 题');
    await field(p,'第 '+n+' 题题干').waitFor();
  }
  const done=p=>click(p,'完成修改');
  const regenerate=p=>click(p,'整卷重新生成');
  const generate='/papers/generate';
  async function slowGeneration(p) {
    // Hold the request only until the loading screen is captured, then use the API's reply.
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    await p.route(origin+generate,async route=>{await gate;await route.continue();},{times:1});
    return read(p,generate,async()=>{
      try {
        await click(p,'生成题目');
        await p.locator('.pcs-progress').waitFor();
        await shoot(p,'generating');
      } finally {
        release();
      }
    });
  }
  async function failGeneration(p) {
    await p.route(origin+generate,r=>r.fulfill({
      status:503,json:{code:'SERVICE_UNAVAILABLE',message:'生成服务暂时不可用，请稍后重试。'},
    }),{times:1});
    await regenerate(p);
    const [r]=await Promise.all([waitFor(p,generate),click(dialog(p),'重新生成')]);
    check(r.status()===503,'未进入生成失败状态');
    await p.locator('.pcs-error').waitFor();
  }
  async function readingTest(p) {
    await compose(p,['记叙散文阅读讲义','校园散文选读'],'校园散文阅读作业','人物描写与细节，围绕结尾设计一道赏析题。',[2,0,2]);
    stage='大学语文 · 生成与长文阅读';
    const draft=await slowGeneration(p);
    check(draft.questions.map(q=>q.kind).join(',')==='choice,choice,text,text','大学语文题型分布错误');
    const prompt=[
      '铃声之后',
      '铃声落下的时候，走廊像一条突然涨水的河。只有修车棚旁的老周，还在低头给一辆红色的自行车补胎。',
      '我说，明天再取吧。他摇摇头，指了指车篮里那件叠得方方正正的雨衣。“预报说，傍晚有雨。”',
      '天快黑时，我从图书馆出来。雨点打在铁皮棚上，红车已经不见了。老周正蹲在门口，把一盏小灯转了个方向。',
      '灯光越过他的肩，落在积了水的台阶上。',
      '结尾为什么写灯光照向台阶？请结合文中两处细节分析老周的形象。',
    ].join('\n\n');
    const answer='老周担心骑车人遇雨，赶着补好车胎。收工时，他又把灯转向积水的台阶，方便路人通行。';
    await edit(p,3);
    await fill(p,'第 3 题题干',prompt);
    await fill(p,'第 3 题标准答案',answer);
    await fill(p,'第 3 题评分标准','结尾用一个小动作，写出他细心、体贴，默默替他人着想的性格。');
    await fill(p,'第 3 题选做拓展','为什么写雨衣叠得方方正正？\n文中的雨有什么作用？\n请从老周的视角改写结尾。');
    await done(p);
    await click(p,'阅读模式');
    await button(p,'退出阅读').waitFor();
    await p.getByText('结尾为什么写灯光照向台阶', {exact:false}).first().waitFor();
    await shoot(p,'reading');
    stage='大学语文 · 切换实际资料正文与题干原文';
    const pick=field(p,'切换阅读材料');
    const detail=await read(p,'/materials/detail',()=>pick.selectOption({index:1}));
    check(!!detail.body && detail.body.includes('人物描写与细节'),'原资料正文缺失');
    await p.locator('.pcs-passage').getByText('人物描写与细节',{exact:false}).first().waitFor();
    await pick.selectOption({index:0});
    await p.locator('.pcs-passage').getByText('铃声之后',{exact:true}).waitFor();
    await click(p,'退出阅读');
    stage='生成失败保稿、继续审阅与重试';
    await failGeneration(p);
    await shoot(p,'error');
    await click(p,'继续审阅');
    await edit(p,3);
    check(await field(p,'第 3 题题干').inputValue()===prompt && await field(p,'第 3 题标准答案').inputValue()===answer,
      '生成失败后题干或标准答案被覆盖');
    await done(p);
    await failGeneration(p);
    const retried=await read(p,generate,'重试');
    check(retried.questions.length===4 && retried.questions[2].id!==draft.questions[2].id,'重试未生成新卷');
    await review(p).waitFor();
    // The immutable long-form answer in 4-12 must use the published text, not the latest library.
    stage='大学语文 · 只读原卷与选做拓展';
    await edit(p,3);
    await fill(p,'第 3 题题干',prompt);
    await fill(p,'第 3 题标准答案',answer);
    await fill(p,'第 3 题评分标准','');
    await fill(p,'第 3 题选做拓展','如果删去最后一句，读者的印象会变吗？\n从另一个角度写出修车棚的雨声。\n找出文中两处动作描写。');
    await done(p);
    await edit(p,4);
    await fill(p,'第 4 题题干','老周为什么要叠好雨衣？');
    await fill(p,'第 4 题标准答案','为骑车人冒雨返程做好准备。');
    await done(p);
    const library=await read(p,'/papers/catalog','选择发放班级');
    const language=library.groups.find(g=>g.course==='大学语文' && g.canPublish && g.count);
    check(language,'语文班缺失');
    await field(p,'选择 '+language.name).check();
    await read(p,'/papers/preview','整批预检');
    const sent=await read(p,'/papers/publish','确认发放');
    const original=await read(p,'/papers/assignment','查看发放详情');
    check(sent.paper.versionId===original.paper.versionId && original.paper.questions[2].prompt===prompt,'原卷变化');
    await click(p,'查看已发原题');
    await click(p,'第 3 题');
    await click(p,'阅读模式');
    await p.locator('.pcrl-passage').getByText('铃声之后',{exact:true}).waitFor();
    await p.locator('.pcrl-reading').getByText(answer,{exact:true}).waitFor();
    await shoot(p,'issued');
  }
  const title='正弦稳态分析专题作业';
  const impedance='某串联电路的复阻抗为 Z = (3 + j4) Ω，该电路的阻抗模为多少？';
  const explanation='阻抗的模等于电阻与电抗平方和的平方根。\n|Z| = √(3² + 4²) = 5 Ω';
  const extra='如何从复平面上看出阻抗的模？\n电抗变为负值，模会改变吗？\n电阻不变时，电抗如何影响电流？';
  async function circuitTest(p) {
    const due=await compose(p,['正弦稳态电路分析讲义','相量法与复阻抗','正弦交流电路习题集'],
      title,'侧重相量法与复阻抗，包含一道生活应用题。',[3,1,1]);
    await field(p,'默认截止时间').blur();
    await shoot(p,'setup');
    stage='电路原理 · 题目审阅、目录与编辑';
    const draft=await read(p,generate,'生成题目');
    check(draft.questions.map(q=>q.kind).join(',')==='choice,choice,choice,blank,text','电路题型分布错误');
    for (const [i,[topic,prompt,options,key]] of [
      ['正弦量','正弦量的角频率 ω 与频率 f 有怎样的关系？',['ω = 2πf','ω = f','ω = πf','ω = f / 2π'],0],
      ['阻抗的模',impedance,['3 Ω','4 Ω','5 Ω','7 Ω'],2],
      ['相位关系','电阻两端的电压与流过电阻的电流有怎样的相位关系？',['同相','反相','超前 90°','滞后 90°'],0],
    ].entries()) {
      await edit(p,i+1);
      const prefix='第 '+(i+1)+' 题';
      await fill(p,prefix+'题干',prompt);
      for (const [j,text] of options.entries()) await fill(p,prefix+'选项 '+'ABCD'[j],text);
      await field(p,prefix+'标准答案').selectOption(options[key]);
      await fill(p,prefix+'知识点',topic);
      if (i===1) await fill(p,prefix+'评分标准',explanation);
      await fill(p,prefix+'选做拓展',i===1?extra:'');
      await done(p);
    }
    await edit(p,4);
    await fill(p,'第 4 题题干','正弦电压的峰值为 10√2 V，其有效值为 ____ V。');
    await fill(p,'第 4 题标准答案','10');
    await fill(p,'第 4 题知识点','有效值');
    await fill(p,'第 4 题选做拓展','');
    await done(p);
    await edit(p,5);
    await fill(p,'第 5 题题干',[
      '一台单相电动机接在 220 V 的交流电源上，输入有功功率为 880 W，功率因数为 0.8。',
      '在电源电压和有功功率不变的前提下，将功率因数提高到 1。',
      '求补偿前后的电源电流有效值，并说明线路损耗为什么会减小。',
    ].join('\n\n'));
    await fill(p,'第 5 题知识点','功率因数');
    await fill(p,'第 5 题标准答案',[
      '由 P = UI cos φ 可得',
      '补偿前　I₁ = 880 / (220 × 0.8) = 5 A',
      '补偿后　I₂ = 880 / 220 = 4 A',
      '线路电阻不变时，损耗与电流的平方成正比。变为原来的 64%，降低了 36%。',
    ].join('\n'));
    await fill(p,'第 5 题选做拓展','功率因数越低，电流一定越大吗？\n线路损耗与电流有什么关系？\n为什么常用并联电容改善功率因数？');
    const rubric='列式正确，计算准确，说明损耗变化的原因。';
    await fill(p,'第 5 题评分标准',rubric);
    const [warning]=await Promise.all([
      p.waitForEvent('dialog'),click(p.getByRole('navigation',{name:'主导航'}),'我的课程'),
    ]);
    check(warning.message().includes('试卷尚未保存') && await field(p,'第 5 题评分标准').inputValue()===rubric,
      '未保存离开未拦截或取消后失稿');
    await shoot(p,'edit');
    await p.setViewportSize({width:390,height:844});
    await field(p,'第 5 题评分标准').waitFor();
    check(await field(p,'第 5 题评分标准').inputValue()===rubric,'切换窄屏丢失评分标准');
    await p.setViewportSize(mainSize);
    await button(p,'完成修改').waitFor();
    check(await field(p,'第 5 题评分标准').inputValue()===rubric,'回到宽屏丢失评分标准');
    await done(p);
    await click(p,'收起目录');
    await click(p,'展开目录');
    await click(p,'查看第 2 题');
    await review(p).getByText(impedance,{exact:true}).first().waitFor();
    await shoot(p,'review',true);
    await regenerate(p);
    await dialog(p).waitFor();
    await shoot(p,'regenerate');
    await click(dialog(p),'保留原稿');
    stage='添加、改题型、排序与删除';
    await click(p,'添加题目');
    await field(p,'第 6 题题型').selectOption('blank');
    await fill(p,'第 6 题题干','容抗随频率升高而____。');
    await fill(p,'第 6 题标准答案','减小');
    await click(p,'上移第 6 题');
    check(await field(p,'第 5 题标准答案').inputValue()==='减小','上移后未保留当前题');
    await click(p,'下移第 5 题');
    await click(p,'删除第 6 题');
    const saved=await read(p,'/papers/save','保存试卷');
    check(saved.count===5 && saved.minutes===0 && saved.extension && saved.defaultDueAt===due &&
      saved.materials.length===3 && saved.source==='materials' && saved.questions[1].answer==='5 Ω' &&
      saved.questions[1].prompt===impedance && saved.questions[1].rubric===explanation && saved.questions[1].extension===extra &&
      saved.questions[4].rubric===rubric && saved.questions.every(q=>!!q.knowledge) &&
      saved.questions.every((q,i)=>q.id===draft.questions[i].id),'保存后设置、来源或题目丢失');
    return saved;
  }
  // A newly delivered paper is not overdue. Simulate overdue recipients only for the
  // browser controls. P07 separately runs both decisions against real expired records.
  async function checkLateRequests(p,details) {
    stage='模拟补交审批、失败重查和接收名单筛选';
    const [first,second]=details.recipients;
    const pending=new Set([first.recipientId,second.recipientId]);
    const decisions=new Map();
    let fail=true;
    await p.route(origin+'/papers/assignment',async route=>{
      const response=await route.fetch();
      const reply=await response.json();
      for (const person of reply.recipients) {
        if (!pending.has(person.recipientId)) continue;
        const decision=decisions.get(person.recipientId);
        person.expired=!decision?.approve;
        person.exception=decision ? decision.approve?'approved':'rejected':'requested';
        person.extraUntil=decision?.extraUntil;
        person.reason='练习补交';
      }
      await route.fulfill({response,json:reply});
    });
    await p.route(origin+'/papers/decide',async route=>{
      const body=route.request().postDataJSON();
      if (fail) {
        fail=false;
        return route.fulfill({status:503,json:{code:'SERVICE_UNAVAILABLE',message:'暂时无法处理申请'}});
      }
      decisions.set(body.recipientId,body);
      await route.fulfill({status:200,headers:{'cache-control':'no-store'},json:{}});
    });
    await read(p,'/papers/assignment','刷新名单');
    await field(p,'提交状态').selectOption('pending');
    const approve='批准补交 '+first.student;
    const until='补交截止时间 '+first.student;
    await fill(p,until,'2000-01-01T12:00');
    check(await button(p,approve).isDisabled(),'允许过期补交日期');
    const future=new Date(Date.parse(details.serverTime)+7*86400000).toISOString().slice(0,10)+'T23:59';
    await fill(p,until,future);
    await read(p,'/papers/assignment',approve);
    await button(p,approve).waitFor();
    check(!decisions.size && await p.locator('.tp-person').count()===2,'失败重读未保留补交申请');
    await fill(p,until,future);
    await read(p,'/papers/assignment',approve);
    await button(p,approve).waitFor({state:'hidden'});
    check(decisions.get(first.recipientId)?.approve && decisions.get(first.recipientId).extraUntil===
      new Date(future+'+08:00').toISOString() && decisions.size===1,'批准对象或补交时限错误');
    await read(p,'/papers/assignment','拒绝补交 '+second.student);
    await p.getByText('没有匹配的学生',{exact:true}).waitFor();
    check(decisions.get(second.recipientId)?.approve===false && decisions.size===2,'拒绝目标错误');
    await p.unroute(origin+'/papers/decide');
    await p.unroute(origin+'/papers/assignment');
    await field(p,'提交状态').selectOption('open');
    await read(p,'/papers/assignment','刷新名单');
    const target=details.targets[0];
    await field(p,'接收班级').selectOption(target.groupId);
    check(await p.locator('.tp-person').count()===target.count,'目标班名单错误');
    await field(p,'提交状态').selectOption('');
    await field(p,'接收班级').selectOption('');
  }
  async function distribute(p,saved) {
    stage='选择教学班、搜索、分班截止与预检';
    const catalog=await read(p,'/papers/catalog','选择班级');
    const first='电气 2401',second='自动化 2402';
    const date=days=>new Date(Date.parse(catalog.serverTime)+(days*24+8)*3600000).toISOString().slice(0,10)+'T23:59';
    const selected=name=>field(p,'选择 '+name);
    const due=name=>field(p,'截止时间 '+name);
    // Only this one catalog response contains extra rows. No synthetic target is submitted.
    stage='跨页保留与刷新后失效班拦截';
    const sample=catalog.groups.find(g=>g.canPublish && g.count);
    await p.route(origin+'/papers/catalog',async r=>{
      const reply=await r.fetch();
      const result=await reply.json();
      for (let i=1;i<=6;i++) result.groups.push({...sample,id:'paging-'+i,name:'跨页班 '+i});
      await r.fulfill({response:reply,json:result});
    },{times:1});
    await read(p,'/papers/catalog','重新读取班级');
    await selected(first).check();
    await click(p,'下一页');
    await selected('跨页班 6').check();
    await click(p,'上一页');
    check(await selected(first).isChecked(),'跨页后原选择丢失');
    await read(p,'/papers/catalog','重新读取班级');
    await button(p,'移除失效班级').waitFor();
    check(await button(p,'整批预检').isDisabled(),'班级失效仍可发放');
    await click(p,'移除失效班级');
    await selected(first).uncheck();
    stage='筛选、预检、跨班去重';
    await field(p,'筛选课程').selectOption('电路原理');
    await click(p,'全选');
    check(await selected(first).isChecked() && await selected(second).isChecked(),'全选漏班');
    // The third circuit group contains a student already enrolled in 电气 2401.
    // Inspect the deduplicated plan, then reset it before the two-class release.
    const overlap=await read(p,'/papers/preview','整批预检');
    check(overlap.total===4 && overlap.targets.length===3 && overlap.targets.every(t=>t.course==='电路原理') &&
      overlap.targets.reduce((sum,t)=>sum+t.count,0)===5,'筛选范围或重修班跨班去重错误');
    await click(p,'修改班级与时间');
    await click(p,'取消全选');
    await selected(first).check();
    await fill(p,'搜索班级',second);
    await selected(first).waitFor({state:'hidden'});
    await selected(second).check();
    await fill(p,'搜索班级','');
    check(await selected(first).isChecked(),'搜索后丢失原先选择');
    await fill(p,'截止时间 '+first,date(-1));
    await click(p,'整批预检');
    await p.getByText('请为每个班设置有效的未来截止时间。',{exact:true}).waitFor();
    check(!await button(p,'确认发放').count(),'过期截止时间允许确认发放');
    await fill(p,'截止时间 '+first,date(2));
    await fill(p,'截止时间 '+second,date(4));
    await read(p,'/papers/catalog','重新读取班级');
    check(await due(first).inputValue()===date(2) && await due(second).inputValue()===date(4),'重新读班覆盖分班截止');
    await shoot(p,'select',true);
    const preview=await read(p,'/papers/preview','整批预检');
    check(preview.total===4 && preview.targets.length===2 && preview.targets.some(t=>t.name===first && t.count===3) &&
      preview.targets.some(t=>t.name===second && t.count===1) && preview.targets[0].dueAt!==preview.targets[1].dueAt,
      '预检人数或时间错误');
    await click(p,'预览原题');
    await click(p,'第 2 题');
    await p.locator('.pcrl-reading').getByText(impedance,{exact:true}).waitFor();
    await click(p,'返回发放');
    await click(p,'修改班级与时间');
    check(await due(first).inputValue()===date(2) && await due(second).inputValue()===date(4),'返回修改丢失分班截止');
    const recheck=await read(p,'/papers/preview','整批预检');
    check(recheck.total===preview.total && recheck.targets.length===2 &&
      preview.targets.every(a=>recheck.targets.some(b=>a.groupId===b.groupId && a.count===b.count && a.dueAt===b.dueAt)),
      '重复预检改变接收范围或分班截止');
    await button(p,'确认发放').waitFor();
    await shoot(p,'confirm');
    stage='发放已提交但回包丢失、重试与去重';
    // Lose the reply only after the real server has committed the assignment.
    await p.evaluate(()=>{
      const send=window.fetch;
      window.fetch=async(...args)=>{
        if (new URL(args[0],location.href).pathname!=='/papers/publish') return send(...args);
        window.fetch=send;
        const response=await send(...args);
        if (!response.ok) return response;
        await response.arrayBuffer();
        throw new TypeError('模拟发放回包丢失');
      };
    });
    const sent=await perform(p,'/papers/publish','确认发放');
    const retry=await perform(p,'/papers/publish','重试本次发放');
    const result=await retry.json();
    check((await sent.json()).assignmentId===result.assignmentId && result.recipients.length===4 &&
      result.paper.versionId===saved.versionId && sent.request().headers()['idempotency-key'] &&
      sent.request().headers()['idempotency-key']===retry.request().headers()['idempotency-key'],'发放重试重复提交或版本错误');
    await p.locator('.pcrl-receipt').waitFor();
    await shoot(p,'receipt');
    await read(p,'/materials/list','返回来源');
    await p.locator('.pcrl-banner').getByText('《'+title+'》已发放',{exact:true}).waitFor();
    check(await field(p,'选择资料 正弦稳态电路分析讲义').isChecked(),'发放返回资料时选择丢失');
    await shoot(p,'result');
    stage='接收名单、已发原题与题库更新隔离';
    const details=await read(p,'/papers/assignment','查看发放详情');
    check(details.assignmentId===result.assignmentId && details.recipients.length===4,'回执未关联原发放');
    await p.locator('.pcrl-issued').waitFor();
    await fill(p,'搜索接收人',details.recipients[0].number);
    await read(p,'/papers/assignment','刷新名单');
    check(await field(p,'搜索接收人').inputValue()===details.recipients[0].number,'刷新丢失名单检索');
    await fill(p,'搜索接收人','');
    await checkLateRequests(p,details);
    stage='已发原卷与新版隔离';
    await click(p,'查看已发原题');
    await click(p,'第 2 题');
    await p.locator('.pcrl-reading').getByText(impedance,{exact:true}).waitFor();
    await click(p,'第 5 题');
    await p.locator('.pcrl-reading').getByText('一台单相电动机',{exact:false}).first().waitFor();
    await shoot(p,'original');
    const current=await read(p,'/papers/paper','打开题库最新版');
    check(current.versionId===saved.versionId,'未打开原卷题库');
    await click(p,'编辑试卷');
    await edit(p,2);
    await fill(p,'第 2 题题干','串联阻抗 Z = (4 + j3) Ω，阻抗模为多少？');
    await done(p);
    const revised=await read(p,'/papers/save','保存试卷');
    check(revised.revision===2 && revised.versionId!==saved.versionId && revised.questions[1].prompt!==impedance,
      '编辑未形成新的题库版本');
    const frozen=await read(p,'/papers/assignment','返回来源');
    check(frozen.assignmentId===details.assignmentId && frozen.paper.versionId===saved.versionId &&
      frozen.paper.questions[1].prompt===impedance && frozen.paper.questions[1].answer==='5 Ω','更新题库覆盖已发原卷');
  }
  try {
    const language=await tab(true);
    peer=await tab();
    await readingTest(language);
    await language.close();
    const circuit=await tab();
    const saved=await circuitTest(circuit);
    await distribute(circuit,saved);
    check(pictures.size===46,'截图数 '+pictures.size+'/46');
    check(!issues.length,issues[0]);
    return 'PC06-A 晴日与光序六尺寸共 '+pictures.size+' 张。大学语文长文及已发原题、模拟跨页选班、失效班与补交审批重查、生成等待与失败保稿、重试、电路原理三资料组卷、题型与移序、分班截止、预览、整批预检、两班四人发放、回包丢失后重试、回执、返回资料及原选材、已发原卷与新版隔离通过。';
  } catch(error) {
    throw Error('PC06-A · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/)?.[0]);
  } finally {
    await context.close();
  }
}
