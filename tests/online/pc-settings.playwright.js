async page => {
  // The CLI preview seeds a disposable school. All read/write checks below use the local API.
  const {hostname,origin}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview only');
  const mainSize={width:1440,height:900};
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const dir='output/playwright/pc-restoration/PC08-A/run/PC07-F/shots/';
  const sessions=[],issues=[],pictures=new Set();
  let stage='登录',action='';
  let rejectLeave=false;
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
  async function credential(identity) {
    const proof=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':identity}});
    check(proof.ok(),'未获取隔离身份');
    return proof.text();
  }
  async function tab(identity,ctx,proof) {
    if (!ctx) {
      ctx=await page.context().browser().newContext({viewport:mainSize,reducedMotion:'reduce'});
      sessions.push(ctx);
    }
    const p=await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror',()=>issues.push('页面脚本异常'));
    p.on('dialog',d=>rejectLeave?d.dismiss():d.accept());
    p.on('response',r=>{
      const {pathname}=new URL(r.url());
      if (pathname.startsWith('/assets/') && r.status()>=400) issues.push('资源错误');
    });
    await p.goto(origin);
    if (identity) {
      await click(p,'密码登录');
      await fill(p,'账号',identity);
      await fill(p,'密码',proof ?? await credential(identity));
      await field(p,'已阅读并同意体验须知').check();
      await field(p,'这是我的个人设备').check();
      await click(p,'登录');
    }
    await p.locator('main[data-state="signed-in"] .online-pc').waitFor();
    return p;
  }

  const root=p=>p.locator('.pcf');
  const pane=p=>p.locator('.pcf-body');
  const side=p=>p.locator('.pc-sidebar');
  const dialog=p=>p.getByRole('dialog',{name:'个性化'});
  const back=p=>click(p.locator('.pc-head'),'返回');
  const open=(p,name)=>click(root(p),name);
  const setTab=(p,name)=>click(p.locator('.pcf-menu'),name);
  const sub=(p,name)=>click(pane(p),name);
  const ready=(p,id)=>p.locator('.pcf[data-view="'+id+'"]').waitFor();
  const theme=async(p,key)=>{
    if(await p.locator('.online-pc').getAttribute('data-theme')!==key)
      await button(peers.get(p).locator('.pc-head'),'切换外观').dispatchEvent('click');
    await p.locator('.online-pc[data-theme="'+key+'"]').waitFor();
  };
  async function shoot(p,view) {
    const full=/-home$|-settings$|-goal$/.test(view);
    await p.bringToFront();
    await p.locator('main > .message').waitFor({state:'hidden'});
    for(const [width,height] of full?sizes:[[1440,900]]) {
      await p.setViewportSize({width,height});
      for(const key of ['sunny','studio']) {
        action=view+' '+key+' '+width;
        await theme(p,key);
        if(view.endsWith('appearance')) await click(dialog(p),key==='studio'?'光序':'晴日');
        await p.mouse.move(width-4,1);
        const problem=await p.evaluate(async()=>{
          await document.fonts.ready;
          await new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res)));
          if(document.documentElement.scrollWidth>innerWidth+1)return '文档横向溢出';
          const sheet=document.querySelector('dialog[open]')||document.querySelector('.account-body');
          if(document.querySelector('[data-lesson-code],.edu-code,code,.qr-match,.ls-qr')||
            [...document.querySelectorAll('input[type=password],input[autocomplete="one-time-code"],input[type=tel]')].some(e=>e.value))
            return '敏感字段';
          const sources=new Set();
          for(const el of [sheet,...sheet.querySelectorAll('*')]){
            const rect=el.getBoundingClientRect();
            if(rect.width<1||rect.height<1) continue;
            for(const which of [null,'::before','::after']){
              for(const part of getComputedStyle(el,which).backgroundImage.matchAll(/url\("([^"]+)"\)/g)) sources.add(part[1]);
            }
            if(el.matches('button,select,textarea,input,summary') && (rect.left< -1||rect.right>innerWidth+1)) return el.tagName+'越界';
            if(el.matches('.pe-bottom .pe-save') && rect.bottom>innerHeight+1) return '底栏遮挡';
          }
          await Promise.all([...sources].map(async src=>{const i=new Image();i.src=src;await i.decode();}));
          await Promise.all([...sheet.querySelectorAll('img')].map(img=>img.decode()));
          return '';
        });
        check(!problem,action+' '+problem);
        const file=(key==='sunny'?'sunny-':'opal-')+view+(width===1440?'':'-'+width)+'.png';
        await p.screenshot({path:dir+file,animations:'disabled',caret:'hide'});
        pictures.add(file);
      }
    }
    await p.setViewportSize(mainSize);
  }
  async function exercise(p,role) {
    const staff=role==='teacher';
    const id=staff?'rules':'goal';
    const label=staff?'评分权重与助教规则':'学习目标与偏好';
    const shot=name=>shoot(p,role+'-'+name);
    stage=role+'个人中心';
    await click(side(p),'账户菜单');
    await click(side(p),'个人中心');
    await root(p).locator('.pcf-board').waitFor();
    await root(p).locator('.pcf-hero p').filter({hasText:'班'}).waitFor();
    await shot('home');
    if(staff) {
      stage='教师个人中心快捷入口和教学班';
      const picker=field(root(p),'当前教学班');
      const initial=await picker.inputValue();
      const [selected]=await picker.selectOption({index:1});
      check(selected!==initial,'未切换教学班');
      for(const [name,dest,path] of [
        ['班级成员','roster','/academic/members'],['班级数据','ledger','/grades/ledger'],
        ['我的课程','courses'],['我的资料','materials'],['作业与批阅','reviews'],['课堂复盘','history']
      ]) {
        if(path) {
          const [result]=await Promise.all([waitFor(p,path),open(p,name)]);
          check(result.ok()&&result.request().postDataJSON().groupId===selected,name+' 未跟随教学班');
        } else await open(p,name);
        await p.locator('.online-pc[data-desktop-page="'+dest+'"]').waitFor();
        await p.goBack();
        await ready(p,'home');
        await picker.waitFor();
      }
      await open(p,'评分权重与助教规则');
      await ready(p,'rules');
      const active=field(p,'选择教学班');
      await active.waitFor();
      check(await active.inputValue()===selected,'权重试算未跟随所选教学班');
      await back(p);
      await ready(p,'home');
      await picker.selectOption(initial);
    }
    await open(p,'个人资料');
    await ready(p,'personal');
    await shot('personal');
    await back(p);
    await ready(p,'home');
    await open(p,'切换身份');
    await p.locator('.acc-root').getByText('我的空间',{exact:true}).waitFor();
    await shot('spaces');
    await back(p);
    await ready(p,'home');
    await open(p,'全部设置');
    await button(root(p),'消息通知').getByText(/已开启|已关闭|仅保留课堂|\d+:\d+/).waitFor();
    await shot('settings');
    stage=role+'个性化与预览';
    await open(p,'个性化');
    await dialog(p).waitFor();
    await shot('appearance');
    await click(dialog(p),'查看大图');
    await p.keyboard.press('Escape');
    await click(dialog(p),'晴日');
    await p.keyboard.press('Escape');
    await dialog(p).waitFor({state:'hidden'});
    check(await p.locator('.online-pc').getAttribute('data-theme')==='studio','取消预览写入正式外观');
    stage=role+'偏好';
    await open(p,label);
    await ready(p,id);
    const control=field(p,staff?'选择教学班':'每日自习时长');
    await control.waitFor();
    await shot('goal');
    if(staff) {
      const bars=pane(p).locator('input[type=range]');
      const original=await bars.first().inputValue();
      const prior=await field(p,'允许助教提供初审建议').isChecked();
      await bars.first().press(original==='0'?'ArrowRight':'ArrowLeft');
      await button(p,'恢复原权重').waitFor();
      await shot('long');
      await sub(p,'恢复原权重');
      check(original===await bars.first().inputValue(),'试算恢复失败');
      await field(p,'允许助教提供初审建议').click();
      await read(p,'/grades/preference','保存偏好');
      await pane(p).locator('form:not([data-paper-leave])').waitFor();
      check(prior!==await field(p,'允许助教提供初审建议').isChecked(),'初审偏好未保存');
    } else {
      await control.fill('601');
      check(await control.inputValue()==='601','首次编辑未生效');
      check(!await control.evaluate(el=>el.validity.valid),'未保护越界时长');
      await sub(p,'45 分钟');
      await read(p,'/grades/preference','保存偏好');
      await pane(p).locator('form:not([data-paper-leave])').waitFor();
      check(await control.inputValue()==='45','时长未保留');
    }
    stage=role+'通知和阅读';
    await setTab(p,'消息通知');
    await field(p,'新消息提醒').waitFor();
    await shot('notices');
    await sub(p,'免打扰时段');
    await button(p,'自定义时段').waitFor();
    await shot('quiet');
    await sub(p,'23:00 – 08:00');
    await read(p,'/community/preference-save','保存设置');
    await pane(p).locator('form:not([data-paper-leave])').waitFor();
    await back(p);
    await pane(p).getByText('23:00 – 08:00',{exact:true}).waitFor();
    await setTab(p,'通用设置');
    await button(p,'设备与缓存').waitFor();
    await shot('reading');
    await sub(p,'设备与缓存');
    await button(p,'清理静态缓存').waitFor();
    await shot('device');
    stage=role+'账号与安全';
    await setTab(p,'账号与安全');
    await button(p,'修改登录密码').waitFor();
    await shot('security');
    for(const [name,key] of [['绑定手机','bind'],['修改登录密码','password'],['登录设备管理','devices'],['申请注销','remove']]){
      await sub(p,name);
      await ready(p,key);
      if(key==='devices') await pane(p).getByText('当前设备',{exact:true}).waitFor();
      else await pane(p).locator('form[data-draft]').waitFor();
      await shot(key);
      await back(p);
      await ready(p,'security');
    }
    stage=role+'隐私';
    await setTab(p,'隐私与协议');
    await field(p,'学情同步').waitFor();
    await shot('privacy');
    await sub(p,'隐私政策摘要');
    await ready(p,'policy');
    await shot('policy');
    await sub(p,'登录设备管理');
    await ready(p,'sessions');
    await pane(p).getByText('当前设备',{exact:true}).waitFor();
    await back(p);
    await ready(p,'policy');
    await back(p);
    await ready(p,'privacy');
    stage=role+'帮助与反馈';
    await setTab(p,'帮助与反馈');
    await pane(p).locator('details[open] summary').first().waitFor();
    await shot('help');
    await sub(p,'有帮助');
    await button(p,'已标记有帮助').first().waitFor();
    await sub(p,'去反馈');
    await field(p,'反馈内容').waitFor();
    const sample='课堂资料列表很长时，希望能按课程收起。';
    await sub(p,'界面体验');
    await field(p,'反馈内容').fill(sample);
    await shot('feedback');
    await p.setViewportSize({width:960,height:800});
    await p.setViewportSize(mainSize);
    check(await field(p,'反馈内容').inputValue()===sample,'跨尺寸反馈丢失');
    rejectLeave=true;
    await setTab(p,'消息通知');
    check(await field(p,'反馈内容').inputValue()===sample,'取消离开丢失反馈');
    rejectLeave=false;
    await read(p,'/community/preference-submit','提交反馈');
    await sub(p,'查看受理记录');
    await pane(p).locator('details.pf-ticket summary').first().click();
    await pane(p).getByText(sample,{exact:true}).waitFor();
    await shot('tickets');
    stage=role+'关于';
    await setTab(p,'关于铃后');
    await ready(p,'about');
    await shot('about');
    await sub(p,'检查新版本');
    await pane(p).getByText(/内测版暂未接入/).waitFor();
    for(const [name,key] of [['功能介绍','features'],['版本更新日志','changelog'],['用户服务协议','terms']]){
      await sub(p,name);
      await ready(p,key);
      await shot(key);
      await back(p);
      await ready(p,'about');
    }
  }
  // A second pair of independent logins keeps the screenshot school free of
  // stale revisions. Test both conflict decisions without touching real users.
  async function concurrency(){
    stage='双窗口偏好冲突';
    const ticket=await credential('student02');
    const main=await tab('student02',undefined,ticket);
    const remote=await tab('student02',undefined,ticket);
    const openReading=async p=>{
      await click(side(p),'账户菜单');
      await click(side(p).locator('.pc-pop'),'设置');
      await open(p,'通用设置');
      await button(p,'舒适').waitFor();
    };
    const commit=async p=>{
      await read(p,'/community/preference-save','保存设置');
      await pane(p).locator('form:not([data-paper-leave])').waitFor();
    };
    const stale=async p=>{
      const [r]=await Promise.all([waitFor(p,'/community/preference-save'),sub(p,'保存设置')]);
      check(r.status()===409,'冲突未阻断');
      await button(p,'保留我的修改').waitFor();
    };
    await openReading(main);
    await openReading(remote);
    await sub(main,'舒适');
    await field(remote,'护眼阅读模式').check();
    await commit(remote);
    await stale(main);
    await sub(main,'保留我的修改');
    await button(main,'保存设置').waitFor();
    check(await field(main,'护眼阅读模式').isChecked() && await button(main,'舒适').getAttribute('aria-pressed')==='true','合并丢失本地或远端设置');
    await commit(main);
    await sub(remote,'紧凑');
    await stale(remote);
    await sub(remote,'重新读取');
    await button(remote,'保存设置').waitFor();
    check(await button(remote,'舒适').getAttribute('aria-pressed')==='true','重读未采用远端设置');
    stage='保存失败与保稿';
    await sub(main,'紧凑');
    await main.route('**/community/preference-save',r=>r.abort(),{times:1});
    await sub(main,'保存设置');
    await pane(main).getByText('未能确认保存').waitFor();
    check(await button(main,'紧凑').getAttribute('aria-pressed')==='true','离线丢失偏好');
    await commit(main);
    stage='帮助和空结果';
    await setTab(main,'帮助与反馈');
    await field(main,'问题分类').selectOption('作业与成绩');
    await field(main,'搜索帮助').fill('测试无此问题999');
    await sub(main,'搜索');
    await pane(main).getByText('没有找到相关问题').waitFor();
    await field(main,'搜索帮助').fill('草稿');
    await sub(main,'搜索');
    await pane(main).locator('.pf-faq').first().waitFor();
    stage='剪贴板和快捷入口';
    await click(side(main),'账户菜单');
    await click(side(main),'个人中心');
    await main.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('denied');};});
    await open(main,'复制编号');
    await main.getByText(/复制失败，请选中/).waitFor();
    for (const [name,dest] of [['我的课程','courses'],['课程资料','materials'],['我的作业','papers'],['往期小结','history'],['已批改答卷','papers'],['平时分与学情','ledger']]) {
      await open(main,name);
      await main.locator('.online-pc[data-desktop-page="'+dest+'"]').waitFor();
      await main.goBack();
      await ready(main,'home');
    }
    stage='安全草稿保护';
    await open(main,'账号与安全');
    await sub(main,'修改登录密码');
    const proof=pane(main).locator('input[type=password]').first();
    await proof.fill('编辑保护测试');
    await main.setViewportSize({width:958,height:780});
    await main.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await main.setViewportSize(mainSize);
    rejectLeave=true;
    await setTab(main,'帮助与反馈');
    check(await proof.inputValue()==='编辑保护测试','跨断点或取消离开时丢失输入');
    rejectLeave=false;
    await back(main);
    await ready(main,'security');
  }
  try {
    await concurrency();
    for(const role of ['student','teacher']){
      const p=await tab(role+'01');
      peers.set(p,await tab(false,p.context()));
      await exercise(p,role);
    }
    check(pictures.size===158,'截图数量 '+pictures.size);
    check(!issues.length,issues[0]);
    return 'PC07-F 师生双主题 49 个页面状态，158 张实拍。个人中心与资料、身份入口、外观预览取消、学习目标越界及保存、教师权重试算与恢复、初审建议、免打扰跨夜、缓存与阅读、账号安全空表、登录设备、隐私政策、关联反馈与回执、版本与协议。另查双会话冲突合并与重读、断网重试、帮助空结果、复制失败、师生快捷入口、教师换班与安全草稿保护。';
  } catch(error) {
    throw Error('PC07-F · '+stage+' · '+action+' · 实拍 '+pictures.size+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  } finally {
    await Promise.all(sessions.map(context=>context.close()));
  }
}
