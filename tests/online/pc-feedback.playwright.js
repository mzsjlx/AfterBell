async page => {
  // The CLI preview seeds a disposable school. All read/write checks below use the local API.
  const {hostname,origin}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview only');
  const mainSize={width:1440,height:900};
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const dir='output/playwright/pc-restoration/PC08-A/run/PC06-D/shots/';
  const sessions=[],issues=[],pictures=new Set();
  let stage='登录',action='';
  const peers=new Map(),confirmations=[];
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
    p.on('dialog',d=>{
      if(d.type()==='confirm') confirmations.push(d.message());
      return d.accept();
    });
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
    const peer=peers.get(p);
    action='截图 '+view;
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
          for (const [selector,pseudo] of [['.pdfb-wait','::before'],['.pdfb-wait','::after'],['.pdfb-hero','::after']]) {
            const node=document.querySelector(selector);
            if(!node) continue;
            const url=getComputedStyle(node,pseudo).backgroundImage.match(/^url\("(.+)"\)$/)?.[1];
            if(!url) throw Error('批阅插图未设置 '+selector+pseudo);
            const artwork=new Image();
            artwork.src=url;
            await artwork.decode();
            if(!artwork.naturalWidth) throw Error('批阅插图未载入 '+selector+pseudo);
          }
          window.scrollTo(0,0);
          document.querySelector('.account-body')?.scrollTo(0,0);
          await Promise.all([...document.querySelectorAll('.rv-body img,.psa img')].map(image=>image.decode()));
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const panes=document.querySelector('.pdfb-panes');
          if(panes && (panes.children[1].getBoundingClientRect().left<=panes.children[0].getBoundingClientRect().left ||
            panes.getBoundingClientRect().bottom>innerHeight+2)) return '错题左右分栏';
          if(document.documentElement.scrollWidth>innerWidth+2) return '文档';
          const overflow=[...document.querySelectorAll('.pc-head,.pcr-inbox,.pcr-sheet,.pcf-feedback,.psa,:is(.rv-body,.psp-editor,.psp-info) :is(button,input,select,textarea,dialog)')].find(el=>{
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

  async function api(p,path,body={},denied=false) {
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
    if(denied) {
      check(result.status===403 || result.status===404,'非本人获得答卷或错误码异常 '+result.status);
      return;
    }
    check(result.status===200,path+' 返回 '+result.status);
    return result.data;
  }

  const sourceTitle='一阶电路课后讲义';
  const title='一阶暂态三要素法课后巩固';
  const first='先确定初始值和稳态值，再根据换路后的电路算时间常数。';
  const revised=first+'\n\n我在换路后的电路中移去电容，从电容两端向内看。将独立电压源短路，独立电流源开路。由端口看入，两个 2 kΩ 电阻并联，等效电阻为 1 kΩ。时间常数等于等效电阻与电容的乘积。';
  const reason='第 4 题请补画换路后的等效电路，标出电容两端，再写出等效电阻的计算过程。保留原来的解法，方便对照。';
  const rubric='说明两端口并给出等效电阻的计算过程。';
  const comment='少乘了功率因数\n\n电压和电流的有效值相乘，得到的是视在功率。\n\nS = UI = 440 VA\nP = S cos φ = 440 × 0.5 = 220 W';
  const feedback='这次标清了端口，等效电阻的计算也完整了。\n\n第 2 题请再想一想，电压和电流的有效值相乘，得到的是有功功率还是视在功率？';
  const correction='第 4 题未说明初值用换路定则求得，复核后扣 1 分。';
  const answer='先求初值和稳态值，再算时间常数。从电容端口看入，需使用换路后的电路。';
  const question=(kind,prompt,answer,points,options=[])=>({kind,prompt,answer,points,options,parts:[],rubric:'',extension:''});
  const questions=[
    question('choice','换路前后，理想电容两端电压通常满足什么条件？','连续',32,['连续','跳变为零','立即翻倍','反相']),
    question('choice','某负载两端电压的有效值为 220 V，电流的有效值为 2 A，功率因数为 0.5。该负载的有功功率是多少？','220 W',8,['110 W','220 W','440 W','880 W']),
    question('blank','电阻为 2 kΩ，电容为 1 μF，则时间常数为 ____ ms。','2',20),
    {...question('text','简述三要素法求解一阶电路响应的三个步骤，并指出易出错的环节。',answer,40),
      rubric,extension:'若时间常数增大一倍，电容电压到达稳态所用的时间如何变化？'},
  ];
  const item=(attempt,q=3)=>attempt.answers.find(a=>a.questionId===questions[q].id);
  const current=data=>data.attempts.at(-1).history.at(-1);
  const show=(p,part)=>p.getByText(part,{exact:false}).first().waitFor();
  const detail=(p,id)=>api(p,'/grades/detail',{recipientId:id});
  const report=p=>p.locator('.pcf-feedback');
  const view=(p,state)=>p.locator('.pcf-feedback[data-view="'+state+'"]').waitFor();
  function hidden(data,label) {
    check(data.row.score==null && !data.questions.some(q=>q.answer || q.rubric) &&
      data.attempts.every(a=>a.history.every(r=>r.state==='returned' && r.score==null && !r.marks.some(m=>m.points!=null))),
      label+'向学生泄露了分数、答案或评分标准');
  }
  async function prepare(t,s) {
    stage='一份电路作业、四道题、第一次交卷';
    const group=(await api(t,'/papers/catalog')).groups.find(g=>g.name==='电气 2401' && g.canPublish);
    check(group,'未找到测试教学班');
    const ids=await t.evaluate(()=>Array.from({length:4},()=>crypto.randomUUID()));
    questions.forEach((q,i)=>q.id=ids[i]);
    const {id,revision}=await api(t,'/materials/upload',{content:'分析初值和稳态值，画出换路后的等效电路，求时间常数。',
      meta:{title:sourceTitle,library:'course',groupId:group.id,download:true,retrieve:true,quiz:true}});
    const {versionId}=await api(t,'/papers/save',{source:'materials',materials:[{id,revision,groupId:group.id}],
      title,revision:0,minutes:0,paperType:'homework',extension:true,questions});
    const targets=[{groupId:group.id,dueAt:new Date(Date.now()+24*3600000).toISOString()}];
    const {token}=await api(t,'/papers/preview',{versionId,targets});
    const {assignmentId}=await api(t,'/papers/publish',{versionId,targets,token});
    const {recipientId}=(await api(s,'/papers/tasks')).items.find(task=>task.assignmentId===assignmentId);
    await api(s,'/papers/start',{recipientId});
    const entries=['连续','440 W','2',first].map((body,i)=>({
      questionId:ids[i],part:0,extension:false,body,fileIds:[],revision:0,
    }));
    const {drafts}=await api(s,'/papers/draft',{recipientId,entries});
    const {receipt}=await api(s,'/papers/submit',{recipientId,entries:drafts,allowMissing:false});
    const {row}=await detail(t,recipientId);
    check(receipt.attempt===1 && receipt.id===row.submissionId,'首次交卷未对应到正确学生');
    const marks=[32,0,20,36].map((points,i)=>({questionId:ids[i],points,comment:i===3?'补充等效电阻的计算过程。':''}));
    const saved=await api(t,'/grades/review',{recipientId,submissionId:row.submissionId,revision:row.revision,state:'draft',marks,feedback:'请补充第 4 题的推导。'});
    check(saved.row.score===88 && saved.row.state==='draft','首次评分草稿异常');
    hidden(await detail(s,recipientId),'批阅草稿');
    return saved.row;
  }
  async function sendBack(t,s,row) {
    stage='教师退回前取消、保稿、填写原因及截止时间';
    const review=sheet(t),list=inbox(t);
    const dialog=t.getByRole('dialog',{name:'退回订正'});
    await t.bringToFront();
    await read(t,'/grades/roster',()=>click(nav(t),'作业批阅'));
    await read(t,'/grades/roster',()=>click(list,'查看批阅 '+row.name+' '+title));
    await click(list.locator('.pcr-preview'),'查看完整答卷');
    await click(review,'第 4 题');
    await click(review,'退回订正');
    await fill(dialog,'退回原因',reason);
    const end=await field(dialog,'订正截止时间').inputValue();
    check(end,'未提供订正截止时间');
    await click(dialog,'继续批阅');
    await dialog.waitFor({state:'hidden'});
    check((await detail(t,row.recipientId)).row.state==='draft','取消退回仍改变了答卷');
    await click(review,'退回订正');
    check(await field(dialog,'退回原因').inputValue()===reason && await field(dialog,'订正截止时间').inputValue()===end,
      '取消后未保留退回草稿');
    await shoot(t,'return');
    const sent=await read(t,'/grades/review',()=>click(dialog,'确认退回'));
    check(confirmations.at(-1)?.includes(row.number) && confirmations.at(-1)?.includes(title) &&
      sent.row.state==='returned' && current(sent).score===88 && current(sent).reason===reason && !!current(sent).returnUntil,
      '未核对退回对象、理由或期限');
    const returned=await detail(s,row.recipientId);
    hidden(returned,'退回时');
    check(returned.row.state==='returned' && current(returned).reason===reason &&
      current(returned).returnUntil===current(sent).returnUntil,'学生未收到正确说明及期限');
    await click(review,'返回名单');
    await list.waitFor();
  }

  async function attachment(s) {
    // A real, local PNG goes through the editor's regular file input.
    const base64=await s.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=620;
      canvas.height=206;
      const pen=canvas.getContext('2d');
      pen.fillStyle='#fff8eb';
      pen.fillRect(0,0,620,206);
      pen.strokeStyle=pen.fillStyle='#224782';
      pen.lineWidth=3;
      pen.font='italic 27px KaiTi,serif';
      for(const x of [230,425]){
        pen.strokeRect(x-14,72,28,58);
        pen.fillText('R = 2 kΩ',x+26,110);
        for(const [y,last] of [[35,72],[168,130]]){
          pen.beginPath();pen.moveTo(98,y);pen.lineTo(x,y);pen.lineTo(x,last);pen.stroke();
        }
      }
      for(const [y,name] of [[35,'a'],[168,'b']]){
        pen.fillText(name,55,y+7);
        pen.beginPath();pen.arc(92,y,6,0,Math.PI*2);pen.stroke();
      }
      return canvas.toDataURL('image/png').split(',')[1];
    });
    return {name:'等效电路图.png',mimeType:'image/png',buffer:Buffer.from(base64,'base64')};
  }
  async function resubmit(s,row) {
    stage='学生核对待订正，保存新作答，保留原提交';
    await s.bringToFront();
    const list=s.locator('.psp-tasks');
    const tasks=await read(s,'/papers/tasks',()=>click(nav(s),'我的作业'));
    const task=tasks.items.find(r=>r.recipientId===row.recipientId);
    check(task.returned && task.status==='open' && !task.expired,'退回误记已完成或只读');
    await click(list,/^已批改/);
    check(!await button(list,'打开作业 '+title).count(),'待订正误入已批改');
    await click(list,/^全部/);
    const paper=await read(s,'/papers/view',()=>click(list,'打开作业 '+title));
    check(paper.attempt===1 && paper.returned && !paper.receipt,'待订正状态不符');
    const edit=s.locator('.psr-revision');
    await click(s,'第 4 题');
    await edit.waitFor();
    await show(edit.locator('.psr-previous'),reason);
    await show(edit.locator('.psr-previous'),first);
    check(await field(edit,'简答作答').inputValue()===first,'未恢复退回时的作答');
    const draft=await read(s,'/papers/draft',()=>fill(edit,'简答作答',revised));
    check(draft.drafts.some(d=>d.questionId===questions[3].id && d.body===revised),'未保存本次订正');
    await click(edit,'并排对照');
    await s.locator('.psr-revision[data-layout=side]').waitFor();
    await shoot(s,'returned');
    await click(edit,'返回订正');
    await s.locator('.psr-revision[data-layout=compare]').waitFor();
    check(await field(edit,'简答作答').inputValue()===revised,'切换布局或外观丢失订正内容');
    await shoot(s,'revise');
    const file=await attachment(s);
    const withImage=await read(s,'/papers/draft',()=>field(edit,'答题图片').setInputFiles(file));
    check(withImage.drafts.some(d=>d.body===revised && d.fileIds.length===1),'上传图片后未关联到本题');
    const prior=await detail(s,row.recipientId);
    check(item(prior.attempts[0]).body===first && !item(prior.attempts[0]).fileIds.length,'新草稿污染原卷');
    await click(s,'检查并提交');
    const sent=await read(s,'/papers/submit','确认交卷');
    check(sent.receipt.attempt===2 && sent.receipt.id!==row.submissionId,'未收到新一次交卷回执');
    const waiting=await read(s,'/grades/detail','批阅与历史');
    hidden(waiting,'重交后');
    check(waiting.row.state==='none' && waiting.row.attempt===2 && waiting.attempts.length===2 &&
      waiting.row.submissionId===sent.receipt.id && waiting.attempts[0].submissionId===row.submissionId &&
      item(waiting.attempts[0]).body===first && !item(waiting.attempts[0]).fileIds.length &&
      item(waiting.attempts[1]).body===revised && item(waiting.attempts[1]).fileIds.length===1,
      '重交记录、附件或批阅状态错位');
    await view(s,'waiting');
    await shoot(s,'waiting');
    return waiting.row;
  }

  async function score(t,s,row) {
    stage='第二次交卷、按题核对两份作答与只读旧卷';
    await t.bringToFront();
    const list=inbox(t),review=sheet(t);
    await read(t,'/grades/roster',()=>click(list,'刷新批阅'));
    await click(list,'待过目');
    await click(list.locator('.pcr-preview'),'查看完整答卷');
    await click(review,'第 4 题');
    const compare=review.getByRole('switch',{name:'对照上次作答'});
    check(await compare.isChecked(),'第二次答卷没有默认对照');
    await show(review.locator('[aria-label="上次作答"]'),first);
    await show(review.locator('[aria-label="上次作答"]'),reason);
    await review.locator('[aria-label="本次订正"] mark').filter({hasText:'从电容两端向内看'}).waitFor();
    await button(review,'放大附件 1').waitFor();
    await compare.click();
    check(!await review.locator('.pcr-comparison').count(),'关闭版本对照无效');
    await compare.click();
    await click(review,'第 1 次答卷');
    await show(review,first);
    check(!await button(review,'确认批阅').count() && !await field(review,'第 4 题得分').count(),'首次提交仍可评分');
    await click(review,'第 2 次答卷');
    const points=[32,0,20,40];
    for(let i=0;i<points.length;i++) {
      const label='第 '+(i+1)+' 题';
      await click(review,label);
      await fill(review,label+'得分',String(points[i]));
      if(i===1) await fill(review,label+'评语',comment);
    }
    await fill(review,'总评',feedback);
    if(!await compare.isChecked()) await compare.click();
    await button(review,'放大附件 1').waitFor();
    await shoot(t,'compare',true);
    check(await field(review,'第 4 题得分').inputValue()==='40' && await field(review,'总评').inputValue()===feedback,
      '切换尺寸或主题后丢失批阅');
    stage='确认与发布分离、未发布成绩隔离、答案授权';
    await click(review,'确认批阅');
    const confirmed=await read(t,'/grades/review',()=>click(review,'确认评分'));
    check(confirmed.row.submissionId===row.submissionId && confirmed.row.score===92 && confirmed.row.state==='confirmed' &&
      current(confirmed).feedback===feedback,'确认后分数、版本或总评异常');
    const unseen=await detail(s,row.recipientId);
    hidden(unseen,'发布前');
    check(!unseen.attempts[1].history.length && !JSON.stringify(unseen).includes('少乘了功率因数'),'确认后未发布却泄露评语');
    const reveal=field(review,'向学生开放标准答案');
    check(!await reveal.isChecked(),'发布默认公开答案');
    await click(review,'第 4 题');
    await reveal.check();
    await shoot(t,'publish');
    const published=await read(t,'/grades/review',()=>click(review,'发布成绩'));
    check(published.row.state==='published' && published.row.score===92 && current(published).revealAnswers &&
      confirmations.at(-1)?.includes('发布成绩') && confirmations.at(-1)?.includes('92 / 100'),'发布确认或答案授权异常');
    await button(review,'更正成绩').waitFor();
    await click(review,'返回名单');
    await click(list,'已批改');
    await button(list,'查看批阅 '+row.student+' '+title).waitFor();
    await shoot(t,'done');
  }

  async function inspect(s,other,row) {
    stage='学生核对批阅结果及错题、其他学生隔离';
    await s.bringToFront();
    const root=report(s);
    const results=await detail(s,row.recipientId);
    check(results.row.score===92 && results.row.state==='published' && current(results).feedback===feedback &&
      results.questions[3].answer===answer && results.questions[1].answer==='220 W' && !JSON.stringify(results).includes(rubric),
      '发布后答案、总评或评分标准范围异常');
    await api(other,'/grades/detail',{recipientId:row.recipientId},true);
    await api(other,'/grades/photo',{recipientId:row.recipientId,submissionId:row.submissionId,
      fileId:item(results.attempts[1]).fileIds[0]},true);
    await click(root,'重新读取');
    await view(s,'result');
    await show(root,'这次标清了端口');
    await shoot(s,'feedback',true);
    await click(root,'第 2 题');
    await view(s,'detail');
    await show(root,'少乘了功率因数');
    await show(root.locator('[data-mark=key]'),'220 W');
    await show(root.locator('[data-mark=wrong]'),'440 W');
    await button(root,'小铃讲解错题').waitFor();
    await show(root.locator('.pdfb-material'),sourceTitle);
    await shoot(s,'analysis');
    await click(root,'答题卡');
    await click(s.getByRole('dialog',{name:'答题卡'}),'第 4 题');
    await show(root,answer);
    await root.locator('.rv-compare summary').click();
    await show(root.locator('.rv-compare'),first);
    await show(root.locator('.rv-compare'),'补充等效电阻的计算过程');
    await click(root,'完成');
    await view(s,'result');
  }

  async function correct(t,s,row) {
    stage='教师从已批改名单更正成绩，学生核查现行成绩和退回历史';
    await t.bringToFront();
    const list=inbox(t),review=sheet(t);
    await click(list,'已批改');
    await click(list,'查看批阅 '+row.student+' '+title);
    await click(review,'第 4 题');
    await click(review,'更正成绩');
    await fill(review,'第 4 题得分','39');
    await fill(review,'更正原因',correction);
    await shoot(t,'correct');
    await fill(review,'更正原因','');
    await click(review,'确认更正');
    await show(review,'请填写更正原因');
    check((await detail(t,row.recipientId)).row.score===92,'无更正原因仍写入了分数');
    await fill(review,'更正原因',correction);
    const fixed=await read(t,'/grades/review',()=>click(review,'确认更正'));
    check(fixed.row.score===91 && fixed.row.state==='corrected' && current(fixed).reason===correction &&
      fixed.row.submissionId===row.submissionId,'更正写入了错误的分数、理由或提交版本');
    const restored=await detail(s,row.recipientId);
    const records=restored.attempts[1].history;
    check(restored.row.score===91 && records.length===2 && records[0].score===92 && records[1].score===91 &&
      records[1].reason===correction && !JSON.stringify(restored).includes(rubric),'更正未保留原发布记录或暴露内部信息');
    await s.bringToFront();
    const root=report(s);
    await click(root,'重新读取');
    await view(s,'result');
    await show(root,'91');
    await click(root,'第 1 次答卷');
    await view(s,'returned');
    await show(root,reason);
    check(!(await root.innerText()).includes(answer),'退回版本错误展示了后来开放的标准答案');
    await shoot(s,'history');
    await click(root,'第 4 题');
    await view(s,'detail');
    await show(root,first);
    check(!(await root.innerText()).includes(answer) && !await button(root,'小铃讲解错题').count() &&
      !await root.locator('.pdfb-answer img').count(),'退回卷出现最新附件、标准答案或错题讲解');
    await click(root,'第 2 次答卷');
    await show(root,answer);
    await root.locator('.pdfb-answer img').first().waitFor();
    await root.locator('summary').filter({hasText:'历次批阅'}).click();
    await show(root.locator('.rv-history'),'92 分');
    await click(root,'完成');
    await view(s,'result');
    await show(root,'91');
    const task=(await api(s,'/papers/tasks')).items.find(r=>r.recipientId===row.recipientId);
    check(task.status==='graded' && task.publishedScore===91 && !task.returned,'列表未使用已更正的最新成绩');
  }

  async function extension(t,s) {
    stage='另一份答卷的真实截止、延期与恢复订正';
    const task=(await api(s,'/papers/tasks')).items.find(r=>r.title===title);
    const {recipientId}=task;
    await api(s,'/papers/start',{recipientId});
    const entries=['连续','220 W','2',first].map((body,i)=>({
      questionId:questions[i].id,part:0,extension:false,body,fileIds:[],revision:0,
    }));
    const {drafts}=await api(s,'/papers/draft',{recipientId,entries});
    await api(s,'/papers/submit',{recipientId,entries:drafts,allowMissing:false});
    const {row,serverTime}=await detail(t,recipientId);
    const marks=questions.map(q=>({questionId:q.id,points:null,comment:''}));
    const until=new Date(Date.parse(serverTime)+2200).toISOString();
    const sent=await api(t,'/grades/review',{recipientId,submissionId:row.submissionId,revision:row.revision,
      marks,feedback:'',reason,returnUntil:until,state:'returned'});
    // Wait for the actual server clock, without changing a clock or database row.
    const start=Date.now();
    while (Date.now()-start<9000) {
      if (Date.parse((await detail(s,recipientId)).serverTime)>Date.parse(until)) break;
      await s.waitForTimeout(300);
    }
    await s.bringToFront();
    await read(s,'/papers/tasks',()=>click(nav(s),'我的作业'));
    const list=s.locator('.psp-tasks');
    await click(list,/^全部/);
    const stopped=await read(s,'/papers/view',()=>click(list,'打开作业 '+title));
    check(stopped.returned && stopped.expired,'已过期的答卷仍可编辑');
    await show(s,'订正已截止，本次不能再交卷');
    await click(s,'批阅与历史');
    await view(s,'returned');
    await show(report(s),'订正已截止');
    check(!await button(report(s),'去订正').count(),'截止后仍可跳入订正');
    await t.bringToFront();
    await read(t,'/grades/roster',()=>click(nav(t),'作业批阅'));
    const roster=inbox(t),review=sheet(t);
    await read(t,'/grades/roster',()=>click(roster,'查看批阅 '+row.name+' '+title));
    await click(roster,'待订正');
    await click(roster.locator('.pcr-preview'),'查看完整答卷');
    await click(review,'延长订正时间');
    const why='补充课堂讲义后再给一天时间';
    await fill(review,'延期原因',why);
    const changed=await read(t,'/grades/review',()=>click(review,'确认延期'));
    check(changed.row.submissionId===row.submissionId && changed.row.revision>sent.row.revision &&
      current(changed).reason===why && Date.parse(current(changed).returnUntil)>Date.parse(until),'延期修改了错误的答卷或时限');
    await s.bringToFront();
    await click(report(s),'重新读取');
    await show(report(s),reason);
    await show(report(s),why);
    await click(report(s),'去订正');
    await click(s,'第 4 题');
    const edit=s.locator('.psr-revision');
    await show(edit,why);
    check(await field(edit,'简答作答').inputValue()===first && await field(edit,'简答作答').isEditable(),
      '延期后未恢复原答或未开放编辑');
  }

  try {
    const t=await tab('teacher01'),s=await tab('student01'),other=await tab('student02');
    for(const p of [t,s]) peers.set(p,await tab(false,p.context()));
    const original=await prepare(t,s);
    await sendBack(t,s,original);
    const latest=await resubmit(s,original);
    await score(t,s,latest);
    await inspect(s,other,latest);
    await correct(t,s,latest);
    check(pictures.size===42,'截图数量 '+pictures.size+'/42');
    stage='从批阅详情按授权标题查找资料';
    await click(report(s),'第 2 题');
    const material=report(s).locator('.pdfb-material');
    await button(material,'学校资料').waitFor();
    const library=await read(s,'/materials/list',()=>click(material,'课程资料'));
    check(library.items.some(file=>file.title===sourceTitle && file.groupId===original.groupId),'来源资料未落在原教学班');
    await show(s.locator('.pc-library[data-ready=true]'),sourceTitle);
    await extension(peers.get(t),other);
    check(!issues.length,issues[0]);
    return 'PC06-D 晴日与光序 11 状态，重交对照与批阅结果各六尺寸，42 张。退回前取消及保稿、待订正与双栏对照、重交保留原答与新附件、两份答卷逐题对照、确认和发布分离、答案授权、教师更正、历史保留、学生错题、按标题查找课程资料、非本人隔离、真实截止与延期后恢复订正通过。';
  } catch(error) {
    throw Error('PC06-D · '+stage+' · '+action+' · '+error.name+' · '+error.message.split('\n')[0].slice(0,100)+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  } finally {
    for(const ctx of sessions.reverse()) await ctx.close();
  }
}
