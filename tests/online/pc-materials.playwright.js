async page => {
  // Only use the temporary school created by prepareCourseScreens.
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview required');
  const shots='output/playwright/pc-restoration/PC08-A/run/PC04-C/shots/';
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const contexts=[],issues=[];
  let stage='准备',action='',captures=0;
  const check=(ok,label)=>{if (!ok) {action=label;throw Error();}};
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const click=(root,name)=>{action='点击'+name;return button(root,name).click();};
  const header=p=>p.locator('.pc-head');
  const back=p=>click(header(p),'返回');
  async function read(p,path,run) {
    const [reply]=await Promise.all([
      p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST'),
      run(),
    ]);
    check(reply.ok(),'接口异常 '+path);
    return reply.json();
  }
  async function login(account,width=1440) {
    stage='虚构身份登录';
    const context=await page.context().browser().newContext({
      viewport:{width,height:900},reducedMotion:'reduce',
    });
    contexts.push(context);
    const p=await context.newPage();
    p.setDefaultTimeout(8500);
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
    return {p};
  }
  const circuit='电路原理 · 电气 2401';
  const nav=p=>read(p,'/academic/catalog',()=>click(p.getByRole('navigation',{name:'主导航'}),'我的课程'));
  const course=p=>p.locator('.pc-catalog');
  async function useTheme(p,theme) {
    if (await p.locator('.online-pc').getAttribute('data-theme')!==theme) await click(header(p),'切换外观');
    await p.locator('.online-pc[data-theme="'+theme+'"]').waitFor();
  }

  const ready=p=>p.locator('.pc-library[data-ready=true]').waitFor();
  const personal=p=>read(p,'/materials/list',()=>click(p.getByRole('navigation',{name:'主导航'}),'我的资料'));
  const primary='正弦稳态与相量法',pdf='戴维南定理与等效电路',locked='实验室观察记录';
  const other='电路原理 · 自动化 2402';
  const assignment='打开作业 相量法随堂练习';
  const change=async(p,name)=>read(p,'/materials/list',()=>click(p,name));
  const open=async(p,name)=>read(p,'/materials/detail',()=>click(p,'打开资料 '+name));
  const peek=async(p,name)=>read(p,'/materials/detail',()=>click(p,'预览资料 '+name));
  async function library(p,teacher) {
    await nav(p);
    const group=await read(p,'/academic/detail',()=>click(course(p),circuit));
    if(teacher) await p.locator('.pc-class-hub[data-ready=true]').waitFor();
    else await button(p,'全部资料').waitFor();
    await click(p,'课程资料');
    await ready(p);
    check(await field(p,'选择教学班').inputValue()===group.id,'教学班定位');
  }
  async function shoot(p,view,all=false) {
    await p.locator('main > .message').waitFor({state:'hidden'});
    for(const [width,height] of all?sizes:[[1440,900]]) {
      await p.setViewportSize({width,height});
      for(const theme of ['sunny','studio']) {
        action=view+' '+theme+' '+width;
        await useTheme(p,theme);
        await p.evaluate(async()=>{
          await document.fonts.ready;
          window.scrollTo(0,0);
          document.querySelector('.account-body')?.scrollTo(0,0);
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        });
        const name=(theme==='sunny'?'sunny-':'opal-')+view+(width===1440?'':'-'+width)+'.png';
        await p.mouse.move(width-5,1);
        await p.screenshot({path:shots+name,animations:'disabled'});
        const overflow=await p.evaluate(()=>{
          const zones='.pc-head,.pcl-slot,.pc-library,.pcl-list,.pcl-line,.pcl-grid,.pcl-file,.pc-mp,.pc-mr,.pc-mr-side,.pc-mat-upload,.pc-mat-column,.me-delivery,.pc-mat-management';
          if (document.documentElement.scrollWidth>innerWidth+2) return '文档';
          return [...document.querySelectorAll(zones)].find(el=>{
            const r=el.getBoundingClientRect();
            return r.width && (r.left< -1 || r.right>innerWidth+1 || el.scrollWidth>el.clientWidth+2);
          })?.classList[0];
        });
        check(!overflow,action+' 越界 '+overflow);
        captures++;
      }
    }
    await p.setViewportSize({width:1440,height:900});
  }
  const uploadName='相量法课堂讨论';
  const input=p=>field(p,'选择本机文件');
  const file={name:uploadName+'.txt',mimeType:'text/plain',buffer:Buffer.from('复习同频交流电的相位差，讨论相量表示。')};
  const confirm=(p,yes=true)=>p.once('dialog',d=>yes?d.accept():d.dismiss());
  try {
    const {p:t}=await login('teacher01');
    stage='班级资料';
    await library(t,true);
    await button(t,'打开资料 '+primary).waitFor();
    const groups=t.locator('.pcl-section');
    check(await groups.count()===4,'真实课次与未关联课次分组');
    for(const group of (await groups.all()).slice(1)) await group.locator('summary').click();
    await shoot(t,'course',true);
    await click(t,'全部收起');
    check(!await button(t,'打开资料 '+primary).isVisible(),'全部收起失效');
    await click(t,'全部展开');
    const cats=await change(t,'按分类');
    check(cats.total===12 && cats.categories.length===5,'类别或总数变化');
    await click(t,'筛选');
    await read(t,'/materials/list',()=>field(t,'筛选格式').selectOption('pdf'));
    await button(t,'打开资料 '+pdf).waitFor();
    await shoot(t,'filter');
    stage='教师个人库与班级共享';
    const files=await change(t,'个人资料');
    check(files.total===8 && files.items.length===6,'个人库页数不符');
    const first=files.items[0];
    const share=field(t,'分享到 '+circuit);
    await share.waitFor();
    check(await share.isChecked(),'首份应已共享');
    await shoot(t,'personal',true);
    confirm(t,false);
    await share.click();
    check(await share.isChecked(),'取消时误解除了共享');
    confirm(t);
    await read(t,'/materials/grant',()=>share.click());
    await ready(t);
    check(!await share.isChecked(),'未解除共享');
    confirm(t);
    await read(t,'/materials/grant',()=>share.click());
    await ready(t);
    check(await share.isChecked(),'未恢复共享');
    confirm(t);
    const updated=await read(t,'/materials/grant',()=>field(t,'允许小铃检索').click());
    check(!updated.retrieve && updated.grants.some(g=>g.groupId && g.active && g.retrieve),'修改个人检索污染班级权限');
    await ready(t);
    confirm(t);
    await read(t,'/materials/grant',()=>field(t,'允许小铃检索').click());
    await ready(t);
    stage='个人库多选';
    await click(t,'多选');
    for(const item of files.items.slice(0,2)) await field(t,'选择资料 '+item.title).check();
    const page2=await change(t,'下一页');
    await field(t,'选择资料 '+page2.items[0].title).check();
    await change(t,'上一页');
    await t.locator('.pcl-picked>div').nth(2).waitFor();
    await shoot(t,'pick');
    await click(t,'移除 '+page2.items[0].title);
    await t.locator('.pcl-picked>div').nth(1).waitFor();
    await click(t,'取消多选');
    await button(t,'查看详情').waitFor();
    await click(t,'查看详情');
    await button(t,'保存权限').waitFor();
    await shoot(t,'detail');
    const quiz=await read(t,'/materials/quiz',()=>click(t,'检查出题权限'));
    check(quiz.items.length===1 && quiz.items[0].id===first.id,'单份出题定位');
    confirm(t,false);
    await click(t,'撤回资料');
    await button(t,'保存权限').waitFor();
    await back(t);
    await ready(t);
    stage='上传取消与下发失败';
    await click(t,'上传资料');
    await input(t).waitFor({state:'attached'});
    await input(t).setInputFiles({...file,name:'不支持的格式.xyz'});
    await t.getByText('文件不完整或格式不符，请检查原件。',{exact:true}).waitFor();
    await input(t).setInputFiles({...file,buffer:Buffer.alloc(12*1024*1024+1)});
    await t.getByText('单个文件不能超过 12 MiB。',{exact:true}).waitFor();
    await input(t).setInputFiles(file);
    confirm(t,false);
    await click(t,'取消');
    check(await field(t,'资料名称').inputValue()===uploadName,'取消离开后文件丢失');
    confirm(t);
    await click(t,'取消');
    await ready(t);
    await click(t,'上传资料');
    await input(t).setInputFiles(file);
    await field(t,'目录').fill('第六章');
    await field(t,'摘要').fill('从同频正弦量的表示方法入手，讨论相位差与时间参考点的关系。');
    await click(t,circuit);
    await click(t,other);
    const submit='上传并下发 2 个班';
    await button(t,submit).waitFor();
    await t.setViewportSize({width:1023,height:768});
    await button(t,submit).waitFor();
    check(await input(t).evaluate(e=>e.files.length===1) && await field(t,'目录').inputValue()==='第六章','跨断点丢失上传表单');
    await shoot(t,'upload',true);
    let sent=0,grants=[];
    t.on('request',r=>{
      if(r.url()===origin+'/materials/upload') sent++;
      if(r.url()===origin+'/materials/grant') grants.push([r.postDataJSON().groupId,r.headers()['idempotency-key']]);
    });
    let release;
    const pending=new Promise(resolve=>{release=resolve;});
    await t.route('**/materials/upload',async r=>{
      await pending;
      await r.fulfill({status:503,json:{code:'SERVICE_UNAVAILABLE',message:'网络中断，请重试。'}});
    },{times:1});
    confirm(t);
    try {
      const request=t.waitForRequest(r=>r.url()===origin+'/materials/upload');
      await click(t,submit);
      await request;
      const busy=t.locator('.pc-mat-upload button[type=submit]');
      await busy.filter({hasText:'正在上传'}).waitFor();
      check(await busy.isDisabled(),'上传中仍可重复提交');
      await shoot(t,'uploading');
      check(sent===1,'换肤重复上传');
    } finally { release(); }
    await t.locator('.pc-mat-notice[role=alert]').waitFor();
    await shoot(t,'error');
    let nth=0;
    await t.route('**/materials/grant',async r=>{
      if(++nth!==2) return r.continue();
      const receipt=await r.fetch();
      check(receipt.ok(),'未成功模拟回执丢失');
      await r.fulfill({status:503,json:{code:'SERVICE_UNAVAILABLE',message:'共享回执未收到，请重试。'}});
    });
    confirm(t);
    await click(t,submit);
    await button(t,'重试并继续下发').waitFor();
    await shoot(t,'retry');
    await click(t,'重试并继续下发');
    await button(t,'保存权限').waitFor();
    check(sent===2 && grants.length===3 && grants[0][0]!==grants[1][0] && grants[1][1] &&
      grants[1][1]===grants[2][1] && grants[1][0]===grants[2][0],'下发重试重复上传或重发已完成班级');
    await t.unroute('**/materials/grant');
    const after=await read(t,'/materials/list',()=>back(t));
    check(after.total===9 && after.items.find(item=>item.title===uploadName)?.sharedCount===2,'重试后共享范围不符');
    stage='学生资料';
    const {p:s}=await login('student01');
    await library(s,false);
    await field(s,'每页资料').selectOption('12');
    await button(s,'打开资料 '+pdf).waitFor();
    await open(s,pdf);
    await s.locator('.pc-mr-copy').waitFor();
    await shoot(s,'pdf');
    await back(s);
    await ready(s);
    stage='关联作业异常恢复';
    await s.route('**/papers/tasks',r=>r.fulfill({status:503,json:{code:'SERVICE_UNAVAILABLE',message:'暂时无法读取练习'}}),{times:1});
    const currentFile=await open(s,primary);
    await click(s,'重新加载关联作业');
    await button(s,assignment).waitFor();
    await shoot(s,'read',true);
    await click(s,'小铃导读');
    await click(s,'小铃菜单');
    await field(s,'参考来源').waitFor();
    check(await field(s,'任务类型').inputValue()==='outline' &&
      await field(s,'参考来源').inputValue()===currentFile.id,'导读来源');
    await click(s,'关闭菜单');
    await back(s);
    await button(s,assignment).waitFor();
    await click(s,'放大字号');
    check((await button(s,'还原字号').innerText())!=='100%','未放大');
    await click(s,'还原字号');
    const [download]=await Promise.all([s.waitForEvent('download'),click(s,'下载原件')]);
    check(download.suggestedFilename()===primary+'.txt' && !await download.failure(),'下载原件');
    await read(s,'/materials/bookmark',()=>click(s,'收藏'));
    await button(s,'取消收藏').waitFor();
    await back(s);
    await ready(s);
    await field(s,'每页资料').selectOption('4');
    await button(s,'继续阅读 '+primary).waitFor();
    await shoot(s,'student',true);
    await peek(s,primary);
    await button(s,assignment).waitFor();
    await shoot(s,'preview');
    await click(s,'关闭预览');
    await change(s,'已收藏');
    await button(s,'打开资料 '+primary).waitFor();
    await shoot(s,'saved');
    await change(s,'全部资料');
    await click(s,'筛选');
    await read(s,'/materials/list',()=>field(s,'资料排序').selectOption('lesson'));
    await s.locator('.pcl-section').first().waitFor();
    await read(s,'/materials/list',()=>field(s,'资料排序').selectOption('category'));
    await s.locator('.pcl-section').first().waitFor();
    await read(s,'/materials/list',()=>field(s,'资料排序').selectOption(''));
    await click(s,'筛选');
    await field(s,'每页资料').selectOption('24');
    await open(s,locked);
    await button(s,'未开放原件下载').waitFor();
    check(await button(s,'未开放原件下载').isDisabled() && !await button(s,'小铃导读').count()
      && !await button(s,'按资料出题').count(),'只读权限');
    await shoot(s,'restricted');
    await back(s);
    await ready(s);
    const school=await change(s,'学校资料');
    check(!school.canUpload && school.total===1 && !await button(s,'个人资料').count(),'学校资料权限');
    await button(s,'打开资料 本科生课程学习指南').waitFor();
    await shoot(s,'school');
    stage='资料检索和关联作业';
    await click(s.getByRole('navigation',{name:'主导航'}),'小铃');
    await click(s,'小铃菜单');
    await click(s,'检索资料');
    await field(s,'检索关键词').fill('有效值');
    const hits=await read(s,'/materials/retrieve',()=>click(s,'检索'));
    check(hits.items.some(i=>i.title===primary),'正文检索未返回课件');
    await button(s,'打开资料 '+primary).waitFor();
    await shoot(s,'tool');
    await open(s,primary);
    const exercise=await read(s,'/papers/view',()=>click(s,assignment));
    check(!!exercise.recipientId,'未定位关联作业');
    stage='最后一份撤回与过期选择';
    // An independent list remains open when a teacher withdraws the only file on its last page.
    const peer=await t.context().newPage();
    peer.setDefaultTimeout(10000);
    peer.on('pageerror',()=>issues.push('脚本异常'));
    await peer.goto(origin);
    await peer.locator('main[data-state="signed-in"]').waitFor();
    await personal(peer);
    await ready(peer);
    await field(peer,'每页资料').selectOption('4');
    await ready(peer);
    await change(peer,'下一页');
    const last=await change(peer,'下一页');
    check(last.items.length===1 && last.total===9,'末页数量');
    const end=last.items[0];
    await field(peer,'选择资料 '+end.title).check();
    await field(t,'搜索资料').fill(end.title);
    await change(t,'搜索');
    await open(t,end.title);
    confirm(t);
    await read(t,'/materials/withdraw',()=>click(t,'撤回资料'));
    const [denied]=await Promise.all([peer.waitForResponse(origin+'/materials/quiz'),click(peer,'检查出题权限')]);
    check([403,404,409,410].includes(denied.status()),'失效选择已拒绝');
    await peer.getByText('本页已无资料',{exact:true}).waitFor();
    check(!await button(peer,'按资料出题').count(),'失效选择未清理');
    const restored=await change(peer,'回到首页');
    check(restored.total===8 && restored.items.length===4,'空末页返回');
    check(!issues.length,'脚本或静态资源错误');
    return 'PC04-C 双主题 '+captures+' 张。范围与分组、预览、共享与检索隔离、跨页、取消、上传中双主题及防重、断网及多班回执重试、收藏、导读定位、练习加载重试和跳转、原件下载、只读、撤回后拒绝出题与空末页返回通过。';
  }catch(error){
    throw Error('PC04-C · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.split('\n').find(s=>s.includes('<anonymous>')));
  }finally{await Promise.all(contexts.map(c=>c.close()));}
}
