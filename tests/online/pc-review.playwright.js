async page => {
  // The CLI preview seeds a disposable school. All read/write checks below use the local API.
  const {hostname,origin}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview only');
  const mainSize={width:1440,height:900};
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const dir='output/playwright/pc-restoration/PC08-A/run/PC06-C/shots/';
  const sessions=[],issues=[],pictures=new Set();
  let stage='登录',action='',peer;
  const check=(ok,label)=>{if(!ok){action=label;throw Error();}};
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const click=(root,name)=>{action='点击 '+name;return button(root,name).click();};
  const fill=(root,name,value)=>{action='填写 '+name;return field(root,name).fill(value);};
  const nav=p=>p.getByRole('navigation',{name:'主导航'});
  const inbox=p=>p.locator('.pcr-inbox');
  const sheet=p=>p.locator('.pcr-sheet');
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
      if (/^\/(grades|papers)\//.test(pathname) && r.ok() && r.headers()['cache-control']!=='no-store')
        issues.push('答卷响应允许缓存');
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
  // Use the same user's appearance switch in another tab, preserving dialogs and dirty marks.
  async function shoot(p,view,allSizes=false) {
    await p.locator('main > .message').waitFor({state:'hidden'});
    for (const [width,height] of allSizes?sizes:[[1440,900]]) {
      await p.setViewportSize({width,height});
      for (const theme of ['sunny','studio']) {
        if (await peer.locator('.online-pc').getAttribute('data-theme')!==theme)
          await button(peer.locator('.pc-head'),'切换外观').dispatchEvent('click');
        await p.bringToFront();
        await p.locator('.online-pc[data-theme="'+theme+'"]').waitFor();
        action=view+' '+theme+' '+width;
        await p.mouse.move(width-6,1);
        const overflow=await p.evaluate(async()=>{
          await document.fonts.ready;
          window.scrollTo(0,0);
          document.querySelector('.account-body')?.scrollTo(0,0);
          await Promise.all([...document.querySelectorAll('.rv-body img')].map(image=>image.decode()));
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          if(document.documentElement.scrollWidth>innerWidth+2) return '文档';
          const overflow=[...document.querySelectorAll('.pc-head,.pcr-inbox,.pcr-sheet,.rv-body :is(button,input,select,textarea,dialog)')].find(el=>{
            const r=el.getBoundingClientRect();
            return r.width>1 && (r.left< -1 || r.right>innerWidth+1);
          });
          return overflow?.tagName;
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

  async function api(p,path,body={}) {
    action=path;
    const result=await p.evaluate(async({path,body})=>{
      const auth=await (await fetch('/auth/me',{cache:'no-store'})).json();
      const file=path==='/papers/image';
      const form=new FormData();
      if (file) {
        const canvas=document.createElement('canvas');
        canvas.width=960;
        canvas.height=392;
        const pen=canvas.getContext('2d');
        pen.fillStyle='#fcf6ea';
        pen.fillRect(0,0,960,392);
        pen.fillStyle='#c4cbe1';
        for(let y=79;y<=392;y+=80) pen.fillRect(0,y,960,2);
        pen.translate(112,71);
        pen.rotate(-.018);
        pen.fillStyle='#243772';
        pen.font='italic 44px KaiTi, serif';
        body.lines.forEach((line,i)=>pen.fillText(line,0,i*80));
        form.append('file',await new Promise(resolve=>canvas.toBlob(resolve,'image/png')),'作答.png');
        form.append('meta',JSON.stringify(body.meta));
      }
      const response=await fetch(path,{method:'POST',headers:{
        ...(!file && {'Content-Type':'application/json'}),'X-CSRF-Token':auth.csrf,
        'X-Workspace-Id':auth.user.active.workspaceId,'Idempotency-Key':crypto.randomUUID()
      },body:file?form:JSON.stringify(body)});
      return {status:response.status,data:await response.json()};
    },{path,body});
    check(result.status===200,path+' 返回 '+result.status);
    return result.data;
  }

  const rc='一阶暂态三要素法课后巩固', chinese='校园散文阅读作业', batch='电路原理基础测验', empty='电路原理 · 第 18 讲课后巩固';
  const essay=[
    '铃声之后',
    '铃声落下的时候，走廊像一条突然涨水的河。只有修车棚旁的老周，还在低头给一辆红色的自行车补胎。',
    '我说，明天再取吧。他摇摇头，指了指车篮里那件叠得方方正正的雨衣。“预报说，傍晚有雨。”',
    '天快黑时，我从图书馆出来。雨点打在铁皮棚上，红车已经不见了。老周正蹲在门口，把一盏小灯转了个方向。',
    '灯光越过他的肩，落在积了水的台阶上。',
    '结尾为什么写灯光照向台阶？请结合文中两处细节分析老周的形象。',
  ].join('\n\n');
  const extra=[
    '1. 如果删去最后一句，你对老周的印象会变吗？',
    '2. 从骑车人的视角，写下雨中的一幕。',
    '3. 找出文中两处写光的细节，谈谈它们的作用。',
  ].join('\n\n');
  const comment='初值和时间常数判断正确。第 2 题请再看看电阻与时间常数的关系，第 4 题补上等效电阻的计算过程。';
  const prose='老周没有直接说自己在替别人着想。他拍了拍车篮里的雨衣，又说傍晚有雨，说明他想赶在雨前把车修好。\n\n最后他也没有招呼谁，只把灯转了个方向。读到“落在积了水的台阶上”，我才明白，这道灯光是在给路过的人照路。';
  const revised='先求换路初值和稳态值，再计算等效电阻。独立源置零后从电容端看入，等效电阻为 1.08 kΩ，时间常数为 1.08 ms。';
  const choice=(prompt,options,key,points)=>({kind:'choice',prompt,options,answer:options[key],points});
  const blank=(prompt,answer,points)=>({kind:'blank',prompt,answer,points});
  const text=(prompt,answer,points,extension='')=>({kind:'text',prompt,answer,points,extension});
  async function publish(t,group,title,content,hours) {
    const ids=await t.evaluate(n=>Array.from({length:n},()=>crypto.randomUUID()),content.length);
    const questions=content.map((q,i)=>({id:ids[i],options:[],parts:[],extension:'',rubric:'',...q}));
    const {versionId}=await api(t,'/papers/save',{source:'manual',title,revision:0,minutes:0,paperType:title===batch?'quiz':'homework',
      extension:title===chinese,questions});
    const targets=[{groupId:group.id,dueAt:new Date(Date.now()+hours*3600000).toISOString()}];
    const {token}=await api(t,'/papers/preview',{versionId,targets});
    const {assignmentId}=await api(t,'/papers/publish',{versionId,targets,token});
    return {assignmentId,groupId:group.id,name:group.name,title,questions};
  }
  const version=({recipientId,submissionId,revision})=>({recipientId,submissionId,revision});
  async function turnIn(t,s,paper,bodies,scores) {
    const {assignmentId,questions,title}=paper;
    const {recipientId}=(await api(s,'/papers/tasks')).items.find(task=>task.assignmentId===assignmentId);
    await api(s,'/papers/start',{recipientId});
    const ids=[];
    if(title===rc) {
      for (const lines of [
        ['uᶜ (0⁺) = uᶜ (0⁻)','τ = R_eq C ≈ 1.08 ms','','初值 → 稳态值 → 时间常数'],
        ['uᶜ (∞) = 6 V','uᶜ (0⁺) = 2 V','uᶜ (t) = 6 − 4 exp(−t / τ)','τ ≈ 1.08 ms'],
      ]) {
        const {fileId}=await api(s,'/papers/image',{lines,meta:{recipientId,questionId:questions[3].id,
          part:0,extension:false,attempt:0}});
        ids.push(fileId);
      }
    }
    const entries=questions.map((q,i)=>({questionId:q.id,part:0,extension:false,revision:0,
      body:bodies[i],fileIds:i===3?ids:[]}));
    const {drafts}=await api(s,'/papers/draft',{recipientId,entries});
    const submitted=await api(s,'/papers/submit',{recipientId,entries:drafts,allowMissing:false});
    check(submitted.receipt?.attempt===1,'学生交卷失败');
    const {row}=await api(t,'/grades/detail',{recipientId});
    if (!scores) {
      const checked=await api(t,'/grades/precheck',version(row));
      check(checked.row.state==='objective','未生成客观题初核');
      return checked.row;
    }
    // Mixed papers have no automatic grade. Save a genuine teacher draft to compare revisions.
    const marks=questions.map((q,i)=>({questionId:q.id,points:scores[i],comment:''}));
    const draft=await api(t,'/grades/review',{...version(row),state:'draft',marks,feedback:title===rc?'手写推导清晰，请核对等效电阻的计算。':''});
    check(draft.row.state==='draft','教师草稿状态错误');
    return draft.row;
  }
  async function seed(t,a,b) {
    stage='准备两门课程与四份任务';
    const {groups}=await api(t,'/papers/catalog');
    const circuit=groups.find(g=>g.name==='电气 2401' && g.canPublish);
    const language=groups.find(g=>g.course==='大学语文' && g.canPublish && g.count);
    check(circuit && language,'缺少隔离教学班');
    const unsubmitted=await publish(t,circuit,empty,[blank('阻抗的单位为 ____。','欧姆',100)],84);
    const reading=await publish(t,language,chinese,[
      choice('文中的叙述者使用了哪种人称？',['第一人称','第二人称','第三人称','人称交替'],0,20),
      choice('“走廊像一条突然涨水的河”用了哪种修辞？',['比喻','排比','夸张','对偶'],0,20),
      text(essay,'老周担心骑车人遇雨，赶着补好车胎。收工时又把灯转向积水的台阶，方便路人通行。这两个动作写出他的细心和体贴。',60,extra),
    ],72);
    const objective=await publish(t,circuit,batch,[
      choice('电流的国际单位是？',['安培','伏特','欧姆','瓦特'],0,50),
      blank('某电阻两端电压为 12 V，电流为 0.5 A，则电阻值为 ____ Ω。','24',50),
    ],48);
    const mixed=await publish(t,circuit,rc,[
      choice('换路前后，理想电容两端电压通常满足什么条件？',['连续','跳变为零','立即翻倍','反相'],0,30),
      choice('一阶 RC 电路中，电阻增大为原来的 2 倍，电容不变，时间常数如何变化？',
        ['减为原来的一半','保持不变','增大为原来的 2 倍','增大为原来的 4 倍'],2,10),
      blank('电阻为 2 kΩ，电容为 1 μF，则时间常数为 ____ ms。','2',20),
      text('请简述用三要素法求解换路后一阶电路响应的三个核心步骤，并指出最容易出错的环节。',
        '求初值、稳态值与换路后的时间常数。易错点是忽略受控源或看错换路后的电路结构。',40),
    ],24);
    await turnIn(t,a,reading,['第一人称','比喻',prose],[20,20,46]);
    await turnIn(t,a,objective,['安培','24']);
    await turnIn(t,b,objective,['安培','12']);
    const pairs=[];
    for(const student of [a,b]) {
      const row=await turnIn(t,student,mixed,['连续','减为原来的一半','2','先用换路定则确定初始电压，再算稳态值和时间常数，示波器测得约 1.08 ms。'],[30,0,20,29]);
      pairs.push({student,row});
    }
    return {unsubmitted,reading,objective,mixed,pairs};
  }

  async function openAssignment(t,paper) {
    const name='查看批阅 '+paper.name+' '+paper.title;
    await button(inbox(t),name).waitFor();
    const data=await read(t,'/grades/roster',()=>click(inbox(t),name));
    check(data.items.length && data.items.every(r=>r.assignmentId===paper.assignmentId && r.groupId===paper.groupId),'名单混入其他任务');
    return data;
  }
  async function returnToInbox(t,paper) {
    await click(inbox(t),'返回');
    await button(inbox(t),'查看批阅 '+paper.name+' '+paper.title).waitFor();
  }
  async function previewReady(t) {
    const preview=inbox(t).locator('.pcr-preview');
    await button(preview,'查看完整答卷').waitFor();
    return preview;
  }
  async function openPaper(t) {
    const preview=await previewReady(t);
    await click(preview,'查看完整答卷');
    await sheet(t).waitFor();
  }

  async function emptyTask(t,paper) {
    stage='零份提交、未交名单与选择提醒对象';
    const list=inbox(t);
    const {items}=await openAssignment(t,paper);
    check(items.length>=2 && items.every(r=>!r.submissionId),'零提交任务异常');
    await button(list,'未提交').waitFor();
    await shoot(t,'empty');
    await click(list,'未提交');
    // Class titles must not cause a mass selection in the student-only field.
    await fill(list,'搜索学生姓名或学号',paper.name);
    await field(list,'搜索学生姓名或学号').press('Enter');
    await list.getByText('暂无匹配的答卷',{exact:true}).waitFor();
    check(await list.getByRole('checkbox').count()===0,'按班级名称意外选中未交学生');
    const query=items[0].number;
    const expected=items.filter(r=>r.number.includes(query)||r.student.includes(query));
    check(expected.length>0 && expected.length<items.length,'学号筛选样本不满足条件');
    await fill(list,'搜索学生姓名或学号',query);
    await field(list,'搜索学生姓名或学号').press('Enter');
    await list.getByText('选择全部 '+expected.length+' 人').waitFor();
    check(await list.getByRole('checkbox').count()===expected.length,'姓名学号误匹配班级名称');
    await fill(list,'搜索学生姓名或学号','');
    await list.getByText('选择全部 '+items.length+' 人').waitFor();
    const candidates=items.slice(0,2).map(r=>field(list,'选择 '+r.student+' '+r.number));
    await Promise.all(candidates.map(c=>c.waitFor()));
    for (const box of candidates) await box.check();
    check((await Promise.all(candidates.map(c=>c.isChecked()))).every(Boolean),'未交筛选或勾选失效');
    await t.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await shoot(t,'remind');
    check((await Promise.all(candidates.map(c=>c.isChecked()))).every(Boolean),'切窗丢失勾选');
    // No notices are sent. Only the recipients and reminder preview are inspected.
    await returnToInbox(t,paper);
  }

  async function batchTask(t,a,paper) {
    stage='初核候选、单人范围、批量范围与确认后可见性';
    const list=inbox(t);
    const {items}=await openAssignment(t,paper);
    const eligible=items.filter(r=>r.state==='objective');
    check(eligible.length===2,'客观题初核名单错误');
    const preview=await previewReady(t);
    const adopt=preview.getByRole('button',{name:/^采纳\s*\d+\s*分$/});
    await adopt.click();
    const dialog=t.locator('dialog.pcr-batch');
    await dialog.waitFor();
    check(!await button(dialog,'确认采纳').isDisabled(),'单份采纳没有选中当前答卷');
    await click(dialog,'取消');
    const unchanged=await api(t,'/grades/roster',{assignmentId:paper.assignmentId});
    check(unchanged.items.filter(r=>r.state==='objective').length===2,'取消单份采纳仍更改成绩');
    await click(list,'批量采纳');
    await click(dialog,'客观题初核');
    await click(dialog,'全选可采纳项');
    await shoot(t,'batch');
    await click(dialog,'查看名单');
    const scope=t.locator('dialog.pcr-scope');
    await scope.waitFor();
    await shoot(t,'scope');
    const result=await read(t,'/grades/batch',()=>click(scope,'确认采纳'));
    check(result.accepted.length===2 && !result.skipped.length && eligible.every(r=>result.accepted.includes(r.recipientId)),
      '批量确认超出或遗漏应采纳名单');
    const after=await api(t,'/grades/roster',{assignmentId:paper.assignmentId});
    check(after.items.filter(r=>r.state==='confirmed').length===2 && !after.items.some(r=>r.state==='published'),
      '确认初核后已发布成绩');
    const self=(await api(a,'/papers/tasks')).items.find(r=>r.assignmentId===paper.assignmentId);
    const privateDetail=await api(a,'/grades/detail',{recipientId:self.recipientId});
    check(privateDetail.row.score==null && !privateDetail.attempts[0].history.length,'学生可见未发布的初核记录');
    await returnToInbox(t,paper);
  }

  async function longClass(t,paper) {
    stage='大班与长标题模拟';
    const title='《正弦稳态电路的相量分析、平均功率与功率因数校正》跨章节综合训练及实验数据处理报告（含拓展问答）';
    const pattern='**/grades/roster';
    // Only enlarge this read-only roster. The preview remains the first real submission.
    const expand=async route=>{
      const input=route.request().postDataJSON();
      if (input.assignmentId!==paper.assignmentId) return route.continue();
      const response=await route.fetch();
      const data=await response.json();
      const submitted=data.items.filter(r=>r.submissionId);
      const items=Array.from({length:180},(_,i)=>{
        if (submitted[i]) return {...submitted[i],title};
        const row=submitted[0];
        const missing=i>=160;
        const id='6ca90000-0000-4000-8000-'+String(i).padStart(12,'0');
        return {...row,title,recipientId:id,student:'练习成员 '+(i+1),number:String(90250000+i),
          submissionId:missing?null:'7'+id.slice(1),attempt:missing?0:1,revision:missing?0:1,
          submittedAt:missing?null:new Date(Date.parse(row.submittedAt)-i*60000).toISOString(),
          score:missing?null:78+i%20,state:missing?'none':i<24?'draft':'confirmed',
          feedback:'请核对相量表示。',previewFileId:null};
      });
      await route.fulfill({response,json:{...data,items}});
    };
    await t.route(pattern,expand);
    try {
      const result=await openAssignment(t,paper);
      check(result.items.length===180,'大班夹具未命中');
      await previewReady(t);
      await shoot(t,'large');
      await click(inbox(t),'下一页');
      await inbox(t).locator('.pcr-roster').getByText('练习成员 7',{exact:true}).waitFor();
      await click(inbox(t),'上一页');
      await previewReady(t);
    } finally {await t.unroute(pattern,expand);}
    await returnToInbox(t,paper);
  }

  async function writingTask(t,a,paper) {
    stage='大学语文、原题与三项拓展、教师长评';
    await openAssignment(t,paper);
    await openPaper(t);
    const review=sheet(t);
    await click(review,'第 3 题');
    await click(review,'查看原题');
    await button(t,'返回答卷').waitFor();
    await t.getByText('铃声之后',{exact:true}).first().waitFor();
    await shoot(t,'source');
    await click(t,'返回答卷');
    const longComment='你抓住了“拍了拍”和“转了个方向”两个很小的动作。把它们放在一起读，老周的体贴就有了具体的样子。\n\n我尤其喜欢你写的“给路过的人照路”。再往前读一句，红车已经不见了，车主走了，灯还亮着。试着把这个变化也写进分析里。';
    await fill(review,'第 3 题得分','51');
    await click(review,'展开评语');
    await fill(review,'总评',longComment);
    await shoot(t,'writing');
    await click(review,'收起评语');
    check(await field(review,'总评').inputValue()===longComment,'收起评语后丢失总评');
    await click(review,'确认批阅');
    const saved=await read(t,'/grades/review',()=>click(review,'确认并返回名单'));
    check(saved.row.state==='confirmed' && saved.row.score===91 &&
      saved.attempts[0].history.at(-1).feedback===longComment,'语文总评、评分或确认状态错误');
    const hidden=await api(a,'/grades/detail',{recipientId:saved.row.recipientId});
    check(!JSON.stringify(hidden).includes(longComment.slice(0,10)) && hidden.row.score==null,'学生提前读到教师总评');
    await returnToInbox(t,paper);
  }

  async function resubmit(t,s,row) {
    const {recipientId}=row;
    const latest=await api(t,'/grades/detail',{recipientId});
    const draft=latest.attempts[0].history.at(-1);
    const result=await api(t,'/grades/review',{...version(latest.row),state:'returned',marks:draft.marks,feedback:draft.feedback,
      reason:'请补充等效电阻的推导。',returnUntil:new Date(Date.now()+12*3600000).toISOString()});
    check(result.row.state==='returned','另一会话退回未成功');
    const task=await api(s,'/papers/view',{recipientId});
    const slot=task.drafts.find(d=>d.questionId===task.questions[3].id);
    const correction={recipientId,attempt:task.attempt};
    const change=await api(s,'/papers/draft',{...correction,entries:[{...slot,body:revised}]});
    const submitted=await api(s,'/papers/submit',{...correction,entries:change.drafts,allowMissing:false});
    check(submitted.receipt?.attempt===2 && submitted.receipt.id!==row.submissionId,'学生没有取得订正回执');
  }

  async function mixedTask(t,other,paper,pairs) {
    stage='电路原理 · 名单预览与客观题对照';
    const list=inbox(t),review=sheet(t);
    const {items}=await openAssignment(t,paper);
    check(items.filter(r=>r.submissionId).length===2 && items.filter(r=>r.previewFileId).length===2,'真实答卷预览缺少手写附件');
    const preview=await previewReady(t);
    const first=list.getByRole('button',{name:/^预览 /}).first();
    const label=await first.getAttribute('aria-label');
    const current=pairs.find(pair=>label==='预览 '+pair.row.student+' '+paper.title);
    check(current,'预览没有对应到实际学生');
    const next=pairs.find(pair=>pair!==current);
    await first.click();
    await preview.locator('img').first().waitFor();
    await shoot(t,'roster',true);
    await click(list,'查看原题');
    await click(t,'返回提交名单');
    await previewReady(t);
    check(await first.getAttribute('aria-current')==='true','原卷返回未保留所选学生');
    await openPaper(t);
    await review.locator('.pcr-block[data-selected=false] h3').click();
    check(await field(review,'第 2 题得分').inputValue()==='0','第二题串分');
    await shoot(t,'objective');

    stage='手写过程 · 两张附件放大、旋转与恢复';
    await click(review,'第 4 题');
    await fill(review,'第 4 题评语','初值判断正确。请补充等效电阻的推导过程。');
    await click(review,'放大附件 1');
    const viewer=review.locator('.pcr-viewer');
    await viewer.getByAltText('答题图片 1',{exact:true}).waitFor();
    await click(viewer,'放大');
    await viewer.getByText('125%',{exact:true}).waitFor();
    await shoot(t,'photo');
    await click(viewer,'下一张');
    await viewer.getByAltText('答题图片 2',{exact:true}).waitFor();
    await click(viewer,'旋转 90°');
    await viewer.locator('[data-turned="true"]').waitFor();
    await click(viewer,'适合窗口');
    await viewer.locator('[data-turned="false"]').waitFor();
    await click(viewer,'返回第 4 题');

    stage='逐题调分、总评和连续批阅';
    check(await field(review,'第 4 题评语').inputValue()==='初值判断正确。请补充等效电阻的推导过程。','附件切换后评语丢失');
    await fill(review,'第 4 题得分','34');
    await fill(review,'总评',comment);
    await click(review,'确认批阅');
    await button(review,'确认并批下一份').waitFor();
    await shoot(t,'marks',true);
    check(await field(review,'总评').inputValue()===comment,'切换外观或窗口尺寸导致评语丢失');
    const saved=await read(t,'/grades/review',()=>click(review,'确认并批下一份'));
    const record=saved.attempts.at(-1).history.at(-1);
    check(saved.row.recipientId===current.row.recipientId && saved.row.state==='confirmed' &&
      saved.row.score===84 && record.feedback===comment && record.marks[3].points===34 && record.marks[3].comment.includes('推导过程'),
      '逐题得分、评语、整卷评分或连续批阅对象不符');
    const hidden=await api(current.student,'/grades/detail',{recipientId:current.row.recipientId});
    check(hidden.row.score==null && !hidden.attempts[0].history.length && !JSON.stringify(hidden).includes('手写推导'),
      '确认评分即向学生发布');
    await review.getByText(next.row.student,{exact:true}).first().waitFor();
    await click(review,'第 4 题');
    check(await field(review,'第 4 题得分').inputValue()==='29' &&
      await field(review,'总评').inputValue()!==comment,'连续批阅串入上一份修改');

    stage='批阅中收到学生新版、旧稿保护';
    const unsaved='初值判断正确。请再解释一下电容电压为什么不能突变。';
    await fill(review,'第 4 题得分','34');
    await fill(review,'总评',unsaved);
    await resubmit(other,next.student,next.row);
    action='切回教师批阅并读取新版';
    await t.bringToFront();
    const refreshed=await read(t,'/grades/detail',()=>t.evaluate(()=>document.dispatchEvent(new Event('visibilitychange'))));
    action='核对重交状态及教师旧稿';
    check(refreshed.row.attempt===2 && refreshed.row.submissionId!==next.row.submissionId,'收到的答卷版本不对');
    await button(review,'查看新版').waitFor();
    check(await field(review,'总评').inputValue()===unsaved,'另一台设备的作答覆盖未保存评语');
    await review.getByText(next.row.student+'　·　'+next.row.number,{exact:true}).first().waitFor();
    check(await button(review,'无法确认旧版本').isDisabled(),'仍可提交过期评分');
    await shoot(t,'stale');
    await click(review,'查看新版');
    await click(review,'第 4 题');
    await review.getByText(revised,{exact:true}).first().waitFor();
    const latest=await api(other,'/grades/detail',{recipientId:next.row.recipientId});
    check(latest.attempts.length===2 && !latest.attempts[1].history.length && !JSON.stringify(latest).includes(unsaved),
      '教师旧稿覆盖新版作答');
    await click(review,'返回名单');
    await previewReady(t);
  }

  try {
    const t=await tab('teacher01');
    peer=await tab(false,t.context());
    const a=await tab('student01'),b=await tab('student02');
    const {unsubmitted,objective,reading,mixed,pairs}=await seed(t,a,b);
    await t.bringToFront();
    stage='全班作业批阅总览';
    const data=await read(t,'/grades/roster',()=>click(nav(t),'作业批阅'));
    check(new Set(data.items.map(r=>r.assignmentId)).size===4 &&
      data.items.every(r=>!('feedback' in r) && !('previewFileId' in r)),'总览任务数量或明细范围错误');
    const list=inbox(t);
    await button(list,'查看批阅 '+mixed.name+' '+mixed.title).waitFor();
    await shoot(t,'inbox');
    await emptyTask(t,unsubmitted);
    await batchTask(t,a,objective);
    await writingTask(t,a,reading);
    await longClass(t,mixed);
    await mixedTask(t,peer,mixed,pairs);
    check(pictures.size===46,'实拍数量 '+pictures.size+'/46');
    check(!issues.length,issues[0]);
    return 'PC06-C 晴日、光序 13 状态，名单与整卷各六尺寸，共 '+pictures.size+' 张。两门课程四份任务、零提交与未交提醒预览、客观初核单份取消和批量确认、语文原题与拓展、长评、两张手写附件缩放旋转、逐题调分与连续批阅、评分期间另一窗口退回并由学生重交、保护未保存评语及未发布分数通过。另用浏览器模拟 180 人长标题名单。';
  } catch(error) {
    throw Error('PC06-C · '+stage+' · '+action+' · '+error.name+' · '+error.message.split('\n')[0].slice(0,105)+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  } finally {
    for (const ctx of sessions.reverse()) await ctx.close();
  }
}
