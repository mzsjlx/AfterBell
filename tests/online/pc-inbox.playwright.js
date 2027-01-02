async page => {
  // The CLI preview seeds a disposable school. All read/write checks below use the local API.
  const {hostname,origin}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview only');
  const mainSize={width:1440,height:900};
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const dir='output/playwright/pc-restoration/PC08-A/run/PC07-D/shots/';
  const sessions=[],issues=[],pictures=new Set();
  let stage='登录',action='';
  const peers=new Map();
  const check=(ok,label)=>{if(!ok){action=label;throw Error();}};
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const click=(root,name)=>{action='点击 '+name;return button(root,name).click();};
  const fill=(root,name,value)=>{action='填写 '+name;return field(root,name).fill(value);};
  const nav=p=>p.getByRole('navigation',{name:'主导航'});
  const waitFor=(p,path)=>p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST' && !r.request().postDataJSON()?.alertsOnly);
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
          if(!root) return '当前页面缺失';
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
          const editor=root.querySelector('.pmr-thread textarea');
          if(editor && editor.getBoundingClientRect().bottom>innerHeight+1)return '输入框超出首屏';
          const detail=root.querySelector('.pmi-detail'), index=root.querySelector('.pmi-list');
          if(detail && index?.getBoundingClientRect().width>0)return '详情未隐藏左侧会话栏';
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

  const show=(root,text)=>root.getByText(text,{exact:false}).first().waitFor();

  const list=p=>p.locator('.pmi-list');
  const room=p=>p.locator('.pmi-room');
  const side=p=>p.locator('.pmi-detail');
  const log=p=>room(p).locator('.msg-log');
  const mail=action=>'/community/message-'+action;
  const course='电路原理 · 电气 2401';
  const job='一阶暂态三要素法课后巩固';
  const notice='本周一阶暂态课后巩固与实验讲义已同步，请按时完成。';
  const answer='先画出换路瞬间的等效图，再用欧姆定律算一下。';
  const draft={student:'我明白了，换路后电阻两端的电压也会变。',teacher:'你可以把等效图发给我，我们一起看看。'};
  const row=(p,name)=>button(list(p),'打开会话 '+name+' '+course);
  const peer=role=>role==='student'?'周明远':'林清晏';
  async function enter(p,role) {
    stage=role+' 读取当前班级和私信';
    const data=await read(p,mail('list'),()=>click(nav(p),'消息'));
    const group=data.items.find(r=>r.kind==='class' && r.group===course);
    check(group && group.pinned && group.lastText===notice,'班级群或最近通知不匹配');
    check(data.items.some(r=>r.title==='沈知行' && r.group===course && r.unread===1),'未读样本缺失');
    await row(p,peer(role)).click();
    await show(log(p),answer);
    return group;
  }
  async function directory(p,role) {
    stage=role+' 通讯录、加号、发现和会话草稿';
    await p.setViewportSize({width:1051,height:889});
    const capture=view=>p.screenshot({path:'output/playwright/messages-'+role+'-'+view+'.png',animations:'disabled'});
    const inbox=list(p);
    check((await inbox.locator('nav button').allTextContents()).map(t=>t.replace(/\d+\+?/g,'')).join('/')==='全部/通讯录/发现','消息导航异常');
    await click(inbox,'通讯录');
    await inbox.locator('.mail-heading').first().waitFor();
    check(!await button(inbox,'系统通知').count(),'通讯录包含系统通知');
    await click(inbox,'添加');
    await button(inbox,'新建小组').waitFor();
    await capture('contacts');
    await click(inbox,'添加联系人');
    const add=p.locator('.mail-add');
    await fill(add,'搜索联系人',peer(role));
    check(await add.locator('.mail-contact').count()===1,'联系人姓名查找或跨班去重异常');
    await click(add,'返回');
    await show(log(p),answer);
    await read(p,mail('feed'),()=>click(list(p),'发现'));
    check(!await button(list(p),'系统通知').count(),'发现包含系统通知');
    await click(p,'发动态');
    const sheet=p.locator('.moment-sheet');
    await button(sheet,'关闭').waitFor();
    await capture('discover');
    await click(sheet,'关闭');
    await click(list(p),'全部');
    await button(list(p),'系统通知').waitFor();
    await show(log(p),answer);
    check(await field(room(p),'消息内容').inputValue()===draft[role],'离开会话后草稿丢失');
    await capture('chat');
    await p.setViewportSize(mainSize);
  }
  async function unread(p,role) {
    stage=role+' 未读、清词与无匹配';
    await click(list(p),'搜索会话');
    await field(list(p),'筛选类型').selectOption('unread');
    await row(p,'沈知行').waitFor();
    check(await list(p).locator('.msg-preview').count()===1,'未读范围错误');
    await shoot(p,role+'-unread');
    await fill(list(p),'搜索会话或最新消息','期末安排');
    await show(list(p),'没有匹配的会话');
    await shoot(p,role+'-empty');
    await click(list(p),'清空搜索');
    await row(p,'沈知行').waitFor();
    check(await field(list(p),'筛选类型').inputValue()==='unread','清词丢失未读类型');
    await click(list(p),'全部');
  }
  async function conversation(p,role) {
    const student=role==='student';
    const group=await enter(p,role);
    stage=role+' 私信与快捷工具';
    const editor=field(room(p),'消息内容');
    await editor.fill(draft[role]);
    await directory(p,role);
    await shoot(p,role+'-chat',student);
    check(await editor.inputValue()===draft[role],'换肤后输入丢失');
    const composing=await editor.evaluate(input=>{
      let submitted=false;
      const observe=()=>{submitted=true;};
      const form=input.closest('form');
      form?.addEventListener('submit',observe);
      input.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Enter',isComposing:true}));
      form?.removeEventListener('submit',observe);
      return submitted;
    });
    await editor.press('End');
    await editor.press('Shift+Enter');
    check(!composing && (await editor.inputValue()).includes('\n'),'输入法或换行意外发送');
    await editor.fill(draft[role]);
    await click(room(p),'更多功能');
    check(await room(p).locator('.chat-tray button').count()===4,'聊天工具入口数量异常');
    await shoot(p,role+'-tools');
    await click(room(p),'更多功能');
    if(student) await unread(p,role);
    check(await editor.inputValue()===draft[role],'筛选或工具覆盖编辑内容');
    stage=role+' 班群消息';
    await row(p,course).click();
    await show(log(p),notice);
    check(await editor.inputValue()==='','班群串入私信草稿');
    await shoot(p,role+'-class',!student);
    if(!student) await unread(p,role);
    await show(log(p),notice);

    stage=role+' 群聊详情与成员';
    await click(room(p),'会话详情');
    await button(side(p),'会话成员').waitFor();
    check(await button(side(p),'置顶会话').getAttribute('aria-pressed')==='true','置顶未同步');
    await shoot(p,role+'-info');
    await click(side(p),'会话成员');
    const target='查看成员 '+peer(role);
    await button(side(p),target).waitFor();
    await shoot(p,role+'-members');
    await fill(side(p),'搜索成员姓名',peer(role));
    check(await side(p).locator('.pmr-members button').count()===1,'成员查找范围异常');
    await click(side(p),target);
    await button(side(p),'发私信').waitFor();
    if(!student)await shoot(p,'recipient');
    await click(side(p),'返回成员列表');
    stage=role+' 从成员私信并返回原班成员';
    await click(side(p),target);
    await click(side(p),'发私信');
    await show(log(p),answer);
    check(await row(p,peer(role)).getAttribute('aria-current')==='true' &&
      await editor.inputValue()===draft[role],'从群成员打开的私信身份或班级不符');
    await click(room(p),'返回');
    await show(log(p),notice);
    await side(p).waitFor();
    if(await button(side(p),'返回成员列表').isVisible()) await click(side(p),'返回成员列表');
    await button(side(p),target).waitFor();
    check(await field(side(p),'搜索成员姓名').inputValue()===peer(role),'返回成员列表时筛选丢失');
    await click(side(p),'关闭详情');

    stage=role+' 群内检索和原消息定位';
    const query=student?'实验':'巩固';
    await click(room(p),'查找聊天记录');
    await fill(side(p),'搜索聊天记录',query);
    await click(side(p),'搜索');
    await show(side(p),'找到 '+(student?1:2)+' 条消息');
    await shoot(p,role+'-find');
    await button(side(p),'定位原消息').first().click();
    await show(log(p).locator('article[data-found="true"]'),notice);
    await click(room(p),'返回查找结果');
    check(await field(side(p),'搜索聊天记录').inputValue()===query,'返回后检索词丢失');
    await side(p).locator('[data-last-match=true]').waitFor();
    await click(side(p),'关闭详情');
    await click(room(p),'回到最新消息');
    await button(room(p),'回到最新消息').waitFor({state:'hidden'});
    await click(room(p),'会话详情');
    await click(side(p),'通知与分享');
    await show(side(p),notice);
    check(await button(side(p),'定位原消息').count()===1,'分享混入普通消息');
    await shoot(p,role+'-share');
    await click(side(p),'关闭详情');

    stage=role+' 清空确认与取消';
    await click(room(p),'会话详情');
    await click(side(p),'清空聊天记录');
    const dialog=p.getByRole('dialog',{name:'清空聊天记录？'});
    await dialog.waitFor();
    await shoot(p,role+'-clear');
    await click(dialog,'取消');
    if(student){
      stage='设置失败重读与重试';
      const update=mail('update');
      await p.route(origin+update,r=>r.fulfill({status:503,json:{code:'SERVICE_UNAVAILABLE',message:'服务暂时不可用'}}),{times:1});
      await click(side(p),'消息免打扰');
      await show(side(p),'未能确认操作结果');
      check(await button(side(p),'消息免打扰').getAttribute('aria-pressed')==='false','未确认设置不应生效');
      for(const muted of [true,false]){
        const [ack]=await Promise.all([
          p.waitForResponse(r=>r.url()===origin+update && r.request().postDataJSON()?.muted===muted),
          click(side(p),'消息免打扰'),
        ]);
        check(ack.ok(),'重试设置未成功');
        await side(p).locator('[aria-label="消息免打扰"][aria-pressed="'+muted+'"]').waitFor();
      }
    }
    await click(side(p),'关闭详情');
    check(await log(p).locator('article').count()===3,'取消清空后记录数量错误');
    return group;
  }

  async function studentActions(s,group) {
    stage='班群发起同问、匿名和返回';
    await click(room(s),'会话详情');
    const data=await read(s,'/community/research-questions',()=>click(side(s),'发起同问'));
    check(data.groupId===group.groupId,'同问丢失班级');
    const ask=s.locator('.prf-ask');
    await fill(ask,'知识点','一阶暂态');
    await fill(ask,'问题标题','换路瞬间，电容的电流为什么可以改变？');
    const question='我知道电容电压不能突变。但开关闭合的一瞬间，电阻两端的电压会改变，电流也随之改变吗？';
    await fill(ask,'问题内容',question);
    await field(ask,'匿名提问').check();
    await shoot(s,'student-ask');
    check(await field(ask,'匿名提问').isChecked() && await field(ask,'问题内容').inputValue()===question,'跨外观丢失提问');
    await click(ask,'取消');
    await show(log(s),notice);

    stage='系统通知、检索与原消息';
    await click(list(s),'系统通知');
    const alert=s.locator('.pmi-alert-row').filter({hasText:notice});
    await alert.waitFor();
    await shoot(s,'notifications');
    await fill(s,'搜索通知内容','无此通知');
    await click(s.locator('.pmi-alerts'),'搜索');
    await show(s.locator('.pmi-alerts'),'没有匹配的通知');
    await fill(s,'搜索通知内容','巩固');
    await click(s.locator('.pmi-alerts'),'搜索');
    await alert.click();
    await show(log(s).locator('article[data-found="true"]'),notice);
    await click(room(s),'回到最新消息');
    await show(log(s),notice);
  }

  async function failedMessage(s) {
    stage='私信中断、留稿与重试';
    await row(s,'周明远').click();
    await show(log(s),answer);
    const editor=field(room(s),'消息内容');
    check(await editor.inputValue()===draft.student,'离开班群后私信草稿丢失');
    const body='明白了，我先自己画一遍等效图。';
    await editor.fill(body);
    let key;
    await s.route(origin+mail('send'),route=>{
      key=route.request().headers()['idempotency-key'];
      return route.abort('failed');
    },{times:1});
    await click(room(s),'发送');
    await button(room(s),'重试发送').waitFor();
    await shoot(s,'failed');
    check(!!key && await editor.inputValue()===body,'发送失败后内容丢失');
    const [retry]=await Promise.all([waitFor(s,mail('send')),click(room(s),'重试发送')]);
    check(retry.ok() && retry.request().headers()['idempotency-key']===key,'重复发送凭据变化');
    await show(log(s),body);
    check(await editor.inputValue()==='' && await log(s).getByText(body,{exact:true}).count()===1,'消息重试状态错误');
  }

  async function compose(t) {
    stage='新建小组、筛选成员与取消';
    await click(list(t),'添加');
    await click(list(t),'新建小组');
    const panel=t.locator('.pmc');
    await click(panel,course);
    await fill(panel,'小组名称','阶跃响应实验组');
    const people=panel.locator('.msg-members label');
    for(const name of ['林清晏','沈知行']) await people.filter({hasText:name}).getByRole('checkbox').check();
    check(await panel.locator('.msg-members input:checked').count()===2,'小组范围错误');
    await shoot(t,'team');
    await click(panel,'返回');
    await show(log(t),notice);
    stage='班级通知与预览';
    await click(room(t),'会话详情');
    await click(side(t),'发通知');
    await click(panel,course);
    const body='明天 14:00 在实验楼 B204 做 RC 阶跃响应实验，请提前读完实验讲义第 3 页。';
    await fill(panel,'通知内容',body);
    await shoot(t,'notice');
    await click(panel,'预览通知');
    const preview=t.getByRole('dialog',{name:'确认班级通知'});
    await show(preview,body);
    await shoot(t,'notice-preview');
    await click(preview,'返回修改');
    check(await field(panel,'通知内容').inputValue()===body,'返回丢失通知');
    await click(panel,'返回');
    await show(log(t),notice);
  }

  async function reminders(t,group) {
    stage='未交名单与筛选收件人';
    const data=await read(t,'/grades/roster',()=>click(nav(t),'作业批阅'));
    const selected=data.items.filter(r=>r.title===job && r.groupId===group.groupId && !r.submissionId);
    check(selected.length===2,'未交人数错误');
    const inbox=t.locator('.pcr-inbox');
    await click(inbox,'查看批阅 '+selected[0].name+' '+job);
    await click(inbox,'未提交');
    const boxes=selected.map(r=>field(inbox,'选择 '+r.student+' '+r.number));
    for(const box of boxes)await box.check();
    await shoot(t,'overdue');
    check((await Promise.all(boxes.map(box=>box.isChecked()))).every(Boolean),'跨外观丢失名单');
    stage='定向提醒与提交身份隔离';
    await click(nav(t),'首页');
    await click(t,'题库与作业');
    await click(t,'已发作业');
    await read(t,'/papers/assignment','查看发放 '+job);
    const preview=await read(t,mail('preview'),'提醒未交');
    check(preview.items.length===2 && preview.items.every(r=>selected.some(s=>s.recipientId===r.recipientId)),'定向私信的名单与未交不符');
    const text='一阶暂态三要素法课后巩固即将截止，记得按时提交。有困难可以私信我。';
    await fill(t,'私信内容',text);
    await shoot(t,'targeted');
    check(await field(t,'私信内容').inputValue()===text,'跨外观丢失提醒');
    const sent=await read(t,mail('remind'),'确认提醒 2 人');
    check(sent.sent===2,'逐人私信数量异常');
    await show(t,'已分别私信 2 人');
  }

  async function clearWhileReceiving(s,t) {
    stage='清空确认期间另一端送达新消息';
    await t.bringToFront();
    await click(nav(t),'消息');
    await row(t,course).click();
    await show(log(t),notice);
    await s.bringToFront();
    await row(s,course).click();
    await show(log(s),notice);
    await fill(room(s),'消息内容','保留我的未发草稿');
    await click(room(s),'会话详情');
    await click(side(s),'清空聊天记录');
    const modal=s.getByRole('dialog',{name:'清空聊天记录？'});
    await modal.waitFor();
    const changed='工位已确认，下周实验课前请带好记录本。';
    await fill(room(t),'消息内容',changed);
    const incoming=await read(t,mail('send'),()=>click(room(t),'发送'));
    await show(log(t),changed);
    // Let the student's actual room poll catch up before accepting the old dialog.
    await s.bringToFront();
    await show(log(s),changed);
    const [cleared]=await Promise.all([
      s.waitForResponse(r=>r.url()===origin+mail('update') && r.request().postDataJSON()?.clearSeq),
      click(modal,'清空'),
    ]);
    check(cleared.ok() && cleared.request().postDataJSON().clearSeq===incoming.seq-1,'清空越过原确认位置');
    await log(s).getByText(notice,{exact:true}).waitFor({state:'hidden'});
    await show(log(s),changed);
    check(await log(s).locator('article').count()===1,'未仅保留新消息');
    check(await field(room(s),'消息内容').inputValue()==='保留我的未发草稿','清空会话影响草稿');
    await t.bringToFront();
    await click(room(t),'会话详情');
    await click(side(t),'刷新会话');
    await click(side(t),'关闭详情');
    await show(log(t),notice);
    check(await log(t).locator('article').count()===4,'清空影响其他成员');
  }

  async function direct(t,group) {
    stage='小铃预览、核对与定向私信';
    await t.bringToFront();
    await click(nav(t),'小铃');
    await click(t,'小铃菜单');
    await field(t,'当前教学班').selectOption(group.groupId);
    if(!await t.locator('.db-drawer').isVisible()) await click(t,'小铃菜单');
    await click(t,'审批执行');
    await click(t,'定向私信');
    const targets=['沈知行','谢明川'];
    for(const name of targets) await field(t,'选择学生 '+name).check();
    const text='请把实验记录里的两组读数再核对一次，有疑问可以私信我。';
    await fill(t,'消息正文',text);
    const receipt=await read(t,'/agent/approval-preview','预览操作');
    check(receipt.kind==='direct' && receipt.targets.length===1 && receipt.targets[0].groupId===group.groupId
      && receipt.total===targets.length,'实际审批范围不是选定的两人');
    const preview=t.locator('.pmc-confirm-direct');
    await show(preview,text);
    const names=await preview.innerText();
    check(targets.every(name=>names.includes(name)) && !names.includes('林清晏'),'意外包含未选中学生');
    await shoot(t,'direct');
    const sent=await read(t,'/agent/approval-confirm',()=>click(preview,'确认发送'));
    check(sent.status==='completed' && sent.total===2,'小铃私信回执有误');
    const threads=await read(t,mail('list'),()=>click(nav(t),'消息'));
    const actual=threads.items.filter(r=>r.lastText===text);
    check(actual.length===2 && targets.every(n=>actual.some(r=>r.title===n && r.groupId===group.groupId && r.kind==='direct')),
      '投递超出两位选定对象或发错群');
    await row(t,course).click();
    await button(room(t),'会话详情').waitFor();
  }

  async function changedRoster(s,t,group) {
    stage='通知预览后退课必须重新核对';
    await click(room(t),'会话详情');
    await click(side(t),'发通知');
    const panel=t.locator('.pmc');
    await click(panel,course);
    const text='实验分组调整后再通知。';
    await fill(panel,'通知内容',text);
    await click(panel,'预览通知');
    const preview=t.getByRole('dialog',{name:'确认班级通知'});
    await show(preview,text);
    let sent=false;
    const observe=r=>{if(r.url()===origin+mail('send')) sent=true;};
    t.on('request',observe);
    try {
      const dropped=await s.evaluate(async groupId=>{
        const me=await (await fetch('/auth/me')).json();
        return (await fetch('/academic/drop',{
          method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':me.csrf,
            'X-Workspace-Id':me.user.active.workspaceId,'Idempotency-Key':crypto.randomUUID()},
          body:JSON.stringify({groupId}),
        })).ok;
      },group.groupId);
      check(dropped,'测试身份未退课');
      const confirm=button(preview,'发送班级通知');
      // Polling may have already disabled it. A disabled control ignores native click().
      await confirm.evaluate(node=>node.click());
      await show(preview,'班级成员已更新');
      check(await confirm.isDisabled() && !sent,'旧预览仍可发送');
      await click(preview,'返回修改');
      check(await field(panel,'通知内容').inputValue()===text,'名单更新丢失草稿');
    } finally {
      t.off('request',observe);
    }
  }

  try {
    const s=await tab('student01'),t=await tab('teacher01');
    for(const p of [s,t]) peers.set(p,await tab(false,p.context()));
    const studentGroup=await conversation(s,'student');
    await studentActions(s,studentGroup);
    const teacherGroup=await conversation(t,'teacher');
    check(studentGroup.groupId===teacherGroup.groupId,'双端班级不一致');
    await compose(t);
    await failedMessage(s);
    await reminders(t,teacherGroup);
    await clearWhileReceiving(s,t);
    await direct(t,teacherGroup);
    await changedRoster(s,t,teacherGroup);
    check(pictures.size===80,'实拍数 '+pictures.size+'/80');
    check(!issues.length,issues[0]);
    return 'PC07-D 双主题 30 个状态共 80 张，私信与班群六尺寸，另有批注尺寸 6 张，通讯录、添加联系人、发现和草稿返回通过。检索词与定位返回、开关失败重试、中文组词与换行、成员私信及返回、未读与无匹配、清空取消及保留新消息、通知定位、班群同问、失败重试、小组选择、班级通知预览后退课阻断、两人催交与小铃按名单投递通过。';
  } catch(error) {
    throw Error('PC07-D · '+issues.slice(0,1).join('/')+' · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  } finally {
    await Promise.all(sessions.map(context=>context.close()));
  }
}
