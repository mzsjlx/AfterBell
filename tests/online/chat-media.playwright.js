async page => {
  const {origin, hostname}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview only');
  const contexts=[],errors=[];
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const button=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'});
  const click=(p,name)=>button(p,name).click();
  const field=(p,name)=>p.getByLabel(name,{exact:true});
  const shot=async(p,name)=>{
    await p.evaluate(()=>document.fonts.ready);
    check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'横向溢出 '+name);
    await p.screenshot({path:'output/playwright/chat-'+name+'.png',animations:'disabled'});
  };
  async function login(account,teacher) {
    const context=await page.context().browser().newContext({
      viewport:teacher?{width:629,height:693}:{width:390,height:844},reducedMotion:'reduce',
    });
    contexts.push(context);
    const p=await context.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror',()=>errors.push('脚本报错'));
    await p.goto(origin);
    await p.locator('main[data-state="signed-out"]').waitFor();
    const inbox=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':account}});
    await click(p,'密码登录');
    if(!teacher)await p.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
    await field(p,'账号').fill(account);
    await field(p,'密码').fill(await inbox.text());
    await field(p,'已阅读并同意体验须知').check();
    await click(p,'登录');
    await p.locator('.fs-cover').waitFor();
    await shot(p,teacher?'home':'home-studio');
    return p;
  }
  async function open(p,other){
    const response=p.waitForResponse(r=>r.url()===origin+'/community/message-list' && !r.request().postDataJSON().alertsOnly);
    await click(p.locator('nav.fusion-dock'),'消息');
    const {items}=await (await response).json();
    const id=await other.evaluate(async()=>(await (await fetch('/auth/me')).json()).user.active.memberId);
    const peer=items.find(r=>r.peerId===id && r.group.includes('2401'));
    check(peer,'未找到对方');
    if (p.viewportSize().width===629) {
      await button(p,'系统通知').waitFor();
      await click(p,'发现');
      await button(p,'发动态').waitFor();
      await shot(p,'discover');
    }
    await click(p,'通讯录');
    const unique=new Set(items.map(r=>r.kind==='direct'?r.peerId:r.room));
    check(await p.locator('.msg-index .msg-preview').count()===unique.size,'通讯录重复或隐藏成员');
    check(!await p.locator('.sun-inbox .edu-pages,.sun-inbox .mail-actions').count(),'出现分页或底栏');
    await shot(p,p.viewportSize().width===629?'directory':'directory-studio');
    if (items.filter(r=>r.peerId===id).length>1) await click(p,'选择会话 '+peer.title);
    await click(p,'打开会话 '+peer.title+' '+peer.group);
    await field(p,'消息内容').waitFor();
    await shot(p,'room-'+p.viewportSize().width);
    const bar=await p.locator('.lt-top').evaluate(el=>({
      text:el.innerText.trim(),color:getComputedStyle(el).backgroundColor,
      river:getComputedStyle(el.parentElement.querySelector('.lt-river')).backgroundColor,
      center:el.querySelector('h2').getBoundingClientRect().x+el.querySelector('h2').clientWidth/2,
      width:innerWidth,
    }));
    check(bar.color===bar.river && bar.text===peer.title && Math.abs(bar.center-bar.width/2)<2,'会话标题错位或背景分层 '+JSON.stringify({...bar,text:bar.text===peer.title}));
    return items;
  }
  async function send(p,label){
    const response=p.waitForResponse(r=>r.url()===origin+'/community/message-send');
    await click(p,label);
    check((await response).ok(),'会话投递失败 '+label);
  }
  async function recordTone(t){
    // A synthetic test tone exercises the real recorder and transport without touching a microphone.
    await t.evaluate(async()=>{
      const audio=new AudioContext();
      await audio.resume();
      const dest=audio.createMediaStreamDestination();
      const tone=audio.createOscillator(),gain=audio.createGain();
      gain.gain.value=.001;
      tone.connect(gain).connect(dest);
      tone.start();
      const stream=dest.stream;
      Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>stream});
    });
    await click(t,'点击录音');
    await button(t,/结束录音 1″/).waitFor();
    await click(t,/结束录音/);
    await button(t,'发送语音').waitFor();
  }
  try{
    const t=await login('teacher01',true),s=await login('student01',false);
    await click(t,'我的资料');
    await t.locator('.ml-page').waitFor();
    await t.locator('.ml-page button[aria-pressed]').first().waitFor();
    await shot(t,'library');
    await click(t,'上传资料');
    const sheet=t.locator('.me-sheet');
    await field(sheet,'资料分类').waitFor();
    await shot(t,'upload');
    await sheet.locator('.me-targets summary').click();
    await sheet.locator('.me-targets button').first().click();
    await field(sheet,'资料分类').selectOption('私人草稿');
    check(!await sheet.locator('.me-targets button[aria-pressed=true]').count(),'私人草稿未清空同步班级');
    await sheet.locator('.me-targets summary').click();
    await field(sheet,'资料分类').selectOption({label:'自定义分类'});
    await field(sheet,'自定义分类').fill('课前阅读');
    await field(sheet,'选择本机文件').setInputFiles({
      name:'阅读与表达.md',mimeType:'text/markdown',buffer:Buffer.from('写下最有印象的一段话。'),
    });
    await field(sheet,'目录').fill('第一章');
    await button(sheet,'确认上传').waitFor();
    await field(sheet,'目录').blur();
    await shot(t,'upload-ready');
    t.once('dialog',dialog=>dialog.accept());
    const uploadResult=t.waitForResponse(r=>r.url()===origin+'/materials/upload');
    await click(sheet,'确认上传');
    const created=await (await uploadResult).json();
    check(created.category==='课前阅读' && created.folder==='第一章','自定义分类或目录保存错误');
    check(created.library==='personal' && !created.groupId &&
      created.grants.some(g=>g.active && !g.groupId) &&
      !created.grants.some(g=>g.active && g.groupId),'个人资料授权范围有误');
    await click(t.getByRole('dialog',{name:'资料详情'}),'返回');
    await button(t,'打开资料 阅读与表达').waitFor();
    await shot(t,'personal');
    await click(t,'返回');
    await click(t.locator('nav.fusion-dock'),'我的');
    await t.locator('.campus-links').waitFor();
    await shot(t,'profile');
    await click(t.locator('nav.fusion-dock'),'小铃');
    await field(t,'给小铃发消息').waitFor();
    await shot(t,'bell');
    await click(t,'小铃菜单');
    await shot(t,'drawer');
    await click(t,'关闭菜单');
    await click(t,'常用提问');
    await shot(t,'suggestions');
    await click(t,'核对未交作业名单');
    await t.locator('.rv-stages [aria-pressed=true]').filter({hasText:'未交'}).waitFor();
    await click(t,'返回');
    await click(t,'常用提问');
    await click(t,'查看本班课堂复盘');
    await button(t,'返回').waitFor();
    await click(t,'返回');
    await click(t,'常用提问');
    await t.locator('.bell-choices button').last().click();
    await t.locator('.bell-evidence').waitFor();
    await shot(t,'assistant');
    await click(t,'小铃菜单');
    await field(t,'搜索对话').waitFor();
    await t.locator('.bell-recent button').first().waitFor();
    await shot(t,'recent');
    check(!await t.locator('.bell-drawer select').count(),'菜单不应显示教学班');
    await click(t,'新对话');
    check(!await t.locator('.bell-evidence').count(),'新对话未清空');
    await click(t,'小铃菜单');
    await t.locator('.bell-recent button').first().click();
    await t.locator('.bell-evidence').waitFor();
    await open(t,s);
    const studentRooms=await open(s,t);
    await field(s,'消息内容').fill('老师，明天几点见？');
    await send(s,'发送');
    await t.getByText('老师，明天几点见？',{exact:true}).waitFor();
    await field(t,'消息内容').fill('十点见');
    await send(t,'发送');
    await t.getByText('十点见',{exact:true}).waitFor();
    const sizes=await t.locator('.lt-line').evaluateAll(els=>els.map(el=>
      [el.querySelector('.lt-badge').offsetHeight,el.querySelector('.lt-bubble').offsetHeight]));
    check(sizes.length===2 && sizes.every(([a,b])=>a>=40 && a===b),'头像气泡不同高 '+JSON.stringify(sizes));
    await click(t,'更多功能');
    await shot(t,'tools');
    await click(t,'表情');
    await click(t,'😊');
    check(await field(t,'消息内容').inputValue()==='😊','表情应填入草稿');
    await click(t,'更多功能');
    const upload=t.waitForEvent('filechooser');
    await click(t,'相册');
    await (await upload).setFiles('public/student-assets/hero-campus-dusk.jpg');
    await button(t,'发送图片').waitFor();
    await shot(t,'preview');
    check(!await t.locator('.chat-attachment').count(),'图片确认前已发出');
    await s.route('**/community/message-media',route=>route.fulfill({
      json:{mediaType:'image/jpeg',media:'bm90IGFuIGltYWdl'},
    }),{times:1});
    await send(t,'发送图片');
    await click(s,'重新加载图片');
    await s.locator('.chat-attachment img[alt="聊天图片"]').waitFor();
    await click(s,'查看图片');
    await field(s,'图片预览').waitFor();
    await click(s,'关闭图片');
    check(await field(t,'消息内容').inputValue()==='😊','图片投递清空了文字草稿');
    await click(t,'切换语音');
    await recordTone(t);
    await send(t,'发送语音');
    await s.waitForFunction(()=>document.querySelector('.chat-attachment audio')?.readyState>=1);
    await click(s,'播放语音');
    await s.waitForFunction(()=>document.querySelector('.chat-attachment audio')?.currentTime>0);
    await button(s,'播放语音').waitFor();
    await shot(s,'received');
    // Continue the private chat on the desktop without touching the system microphone.
    await t.setViewportSize({width:1051,height:889});
    await t.locator('.pmr-thread .chat-attachment audio').waitFor({state:'attached'});
    await button(t,'查看图片').waitFor();
    await click(t,'查看图片');
    await field(t,'图片预览').waitFor();
    await click(t,'关闭图片');
    const draft=field(t,'消息内容');
    check(await draft.inputValue()==='😊','窗口切换丢失文字草稿');
    await click(t,'更多功能');
    await click(t,'表情');
    await click(t,'😊');
    check(await draft.inputValue()==='😊😊','电脑表情没有写入草稿');
    await click(t,'更多功能');
    const desktopUpload=t.waitForEvent('filechooser');
    await click(t,'相册');
    await (await desktopUpload).setFiles('public/student-assets/hero-campus-dusk.jpg');
    await button(t,'发送图片').waitFor();
    await shot(t,'pc-preview');
    await send(t,'发送图片');
    await s.locator('.chat-attachment img[alt="聊天图片"]').nth(1).waitFor();
    await click(t,'切换语音');
    await recordTone(t);
    await send(t,'发送语音');
    await s.waitForFunction(()=>document.querySelectorAll('.chat-attachment audio')[1]?.readyState>=1);
    await button(s,'播放语音').nth(1).click();
    await s.waitForFunction(()=>document.querySelectorAll('.chat-attachment audio')[1].currentTime>0);
    await draft.waitFor();
    check(await draft.inputValue()==='😊😊','电脑端图片、语音清空了文字草稿');
    await shot(t,'pc-media');
    await s.setViewportSize({width:320,height:660});
    await click(s,'更多功能');
    await shot(s,'narrow');
    await click(s,'更多功能');
    await click(s,'切换语音');
    await click(s,'切换文字');
    await field(s,'消息内容').waitFor();
    await click(s,'返回');
    await click(s,'全部');
    await s.locator('.msg-preview').getByText('[语音]',{exact:true}).waitFor();
    await shot(s,'last');
    await click(s,'添加');
    await shot(s,'plus');
    await click(s,'添加联系人');
    const secondClass=studentRooms.find((r,i)=>r.kind==='direct' && r.peerId &&
      studentRooms.slice(0,i).some(first=>first.peerId===r.peerId && first.group!==r.group));
    check(!!secondClass,'缺少共同教学班测试数据');
    await field(s,'搜索联系人').fill(secondClass.group);
    const add=button(s,'添加 '+secondClass.title+' '+secondClass.group);
    const saved=s.waitForResponse(r=>r.url()===origin+'/community/message-update' && r.request().postDataJSON().contact===true);
    await add.click();
    const reply=await saved;
    check(reply.ok() && reply.request().postDataJSON().room===secondClass.room,'未添加搜索到的教学班联系人');
    await s.getByText('已添加到常用联系人',{exact:true}).waitFor();
    await click(s,'返回');
    await click(s,'通讯录');
    await s.getByText('常用联系人',{exact:true}).waitFor();
    await shot(s,'contacts');
    await click(s,'全部');
    check(!await s.locator('.msg-preview.is-pinned').count(),'添加联系人不能自动置顶');
    check(errors.length===0,'页面异常');
    return 'PC 和移动消息通过。双主题、1051/629/390/320、通讯录、添加联系人、单行气泡、表情草稿、图片预览、合成音录制、双向收发、最新摘要。';
  }finally{
    await Promise.all(contexts.map(c=>c.close()));
  }
}
