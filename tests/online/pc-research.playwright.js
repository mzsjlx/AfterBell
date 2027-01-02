async page => {
  // The CLI preview seeds a disposable school. All read/write checks below use the local API.
  const {hostname,origin}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview only');
  const mainSize={width:1440,height:900};
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const dir='output/playwright/pc-restoration/PC08-A/run/PC07-C/shots/';
  const sessions=[],issues=[],pictures=new Set();
  let stage='登录',action='';
  const peers=new Map(),dismissNext=new WeakSet();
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
    p.on('dialog',d=>dismissNext.delete(p)?d.dismiss():d.accept());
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
          const root=document.querySelector('.prc');
          if(!root) return '研学页缺失';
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
            return r.width>1 && !el.closest('.prj-projects') && (r.left < -1 || r.right>innerWidth+1);
          });
          if(out) return out.tagName+' 越界';
          const bottom=root.querySelector('.prj-agenda .prj-forum,.prf-side footer button');
          if(bottom && bottom.getBoundingClientRect().bottom>innerHeight+1 && !root.querySelector('.prf-compose,.rs-files[open]'))return '右栏底部入口超出首屏';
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
  const root=p=>p.locator('.prc');
  const readLab=(p,a,fn)=>read(p,'/community/research-'+a,fn);
  const labs=(p,fn)=>readLab(p,'projects',fn);
  const questions=(p,fn)=>readLab(p,'questions',fn);
  const choose=(p,lab,value)=>field(root(p),lab).selectOption(value);
  const title='RC 一阶电路阶跃响应在线仿真', first='换路瞬间，电容电流为什么可以跃变？';
  const entry=(p,label)=>click(nav(p),label);
  async function enter(p,teacher=false){
    const list=teacher?questions:labs;
    const data=await list(p,()=>entry(p,teacher?'同问答疑':'研学实践'));
    const id=data.groups.find(g=>g.name==='电气 2401' && g.course==='电路原理')?.id;
    check(!!id,'目标班缺失');
    action='等待教学班';
    const options=field(root(p),'研学教学班');
    await options.waitFor({timeout:4000}).catch(async()=>{
      check(false,issues[0] || '班级控件数量 '+await options.count());
    });
    return data.groupId===id?data:list(p,()=>choose(p,'研学教学班',id));
  }
  const visibleProject=p=>button(root(p),'查看项目 '+title).waitFor();
  async function failOnce(p,verb,label) {
    const path='/community/research-'+verb;
    await p.route('**'+path,r=>r.fulfill({status:503,json:{message:'服务暂时不可用',code:'SERVICE_UNAVAILABLE'}}),{times:1});
    const [r]=await Promise.all([waitFor(p,path),click(root(p),label)]);
    check(r.status()===503,'未触发 '+verb+' 失败');
    await root(p).locator('[role="alert"]').first().waitFor();
  }
  async function projects(s){
    stage='项目、最后一席与取消复核';
    const direct=await enter(s);
    await visibleProject(s);
    stage='课程侧入口';
    await read(s,'/academic/catalog',()=>click(root(s),'返回'));
    const group=await read(s,'/academic/detail',()=>click(s.locator('.pc-catalog'),'电路原理 · 电气 2401'));
    const data=await labs(s,'课程研学');
    check(group.id===direct.groupId && data.groupId===group.id,'侧栏与课程入口教学班不一致');
    await visibleProject(s);
    check(data.total===5 && data.projects[0].title===title,'项目排序或数量错误');
    const seats=data.projects[0].slots;
    check(seats.length===4 && seats.every(x=>!x.attendees.length),'学生能查看预约名单');
    const slot=n=>root(s).locator('[data-slot="'+seats[n].id+'"]');
    check(await slot(2).isDisabled(),'满员仍可预约');
    await shoot(s,'projects',true);
    const dialog=s.getByRole('dialog');
    const cancel=async()=>{await slot(1).click();await show(dialog,'取消这个预约');};
    await cancel();
    await shoot(s,'cancel');
    await click(dialog,'保留预约');
    check(await slot(1).getAttribute('aria-label')==='取消预约','取消确认误处理预约');
    await cancel();
    const cancelled=await labs(s,()=>readLab(s,'cancel',()=>click(dialog,'取消预约')));
    check(!cancelled.projects[0].slots[1].bookingId && cancelled.projects[0].slots[1].remaining===8,'取消未释放');
    await slot(1).click();
    await show(dialog,'确认预约工位');
    await shoot(s,'book');
    const reserved=await labs(s,()=>readLab(s,'book',()=>click(dialog,'确认预约')));
    check(reserved.projects[0].slots[1].remaining===7 && reserved.projects[0].slots[1].bookingId,'预约未生效');
    const only=await labs(s,()=>click(root(s),'我的预约'));
    check(only.total===1,'我的预约范围异常');
    await visibleProject(s);
    await shoot(s,'mine');
    await labs(s,()=>click(root(s),'我的预约'));
    const videos=await labs(s,()=>click(root(s),'实验视频'));
    check(videos.total===1 && videos.projects[0].kind==='video','实验视频筛选失败');
    await labs(s,()=>click(root(s),'全部'));
    stage='资源鉴权、原件和返回';
    const resource=await readLab(s,'resource',()=>click(root(s),'查看项目 '+title));
    check(resource.materialId && resource.url==='https://lab.example/rc','预习附件不匹配');
    await button(root(s),'打开预习资料').waitFor();
    await shoot(s,'project');
    const mat=await read(s,'/materials/detail','打开预习资料');
    check(mat.id===resource.materialId && !mat.manage,'预习资料权限或班级错误');
    await show(s,'参考方向');
    await readLab(s,'resource','返回');
    await button(root(s),'打开预习资料').waitFor();
    await labs(s,()=>click(root(s),'返回'));
    await visibleProject(s);
    const returned=await read(s,'/academic/detail',()=>click(root(s),'返回'));
    check(returned.id===group.id,'课程研学未回到原教学班');
    await labs(s,'课程研学');
    await visibleProject(s);
    return data;
  }
  async function student(s,data){
    stage='热度、答复和反馈';
    await questions(s,()=>click(root(s),'同问广场'));
    const hot=await questions(s,()=>click(root(s),'最热'));
    check(hot.total===5 && hot.questions[0].votes===2 && hot.questions[0].mine,'热门排序或范围异常');
    await show(root(s),first);
    await shoot(s,'questions',true);
    const row=text=>root(s).locator('.prf-row').filter({hasText:text});
    const self=(await questions(s,()=>row(first).click())).questions[0];
    check(self.mine && self.answer && self.author==='匿名同学','匿名或答复错误');
    await button(root(s),'看小铃思路').waitFor();
    await shoot(s,'detail');
    stage='带问题进入小铃并返回';
    await click(root(s),'看小铃思路');
    await s.locator('.online-pc[data-desktop-page="agent"] .ag-head').waitFor();
    await questions(s,()=>click(s.locator('.pc-head'),'返回'));
    await button(root(s),'看小铃思路').waitFor();
    const respond=verb=>questions(s,()=>readLab(s,'feedback',()=>click(root(s),verb)));
    check((await respond('仍有疑问')).questions[0].status==='confused','反馈未更新');
    check((await respond('已解决')).questions[0].status==='solved','反馈未解决');
    await questions(s,()=>click(root(s),'返回'));
    stage='他人问题同问与撤回';
    const peer=(await questions(s,()=>row('如何判断实际线圈').click())).questions[0];
    check(!peer.mine && peer.votes===1,'提问者错误');
    await button(root(s),'同问 1').waitFor();
    check(!await button(root(s),'已解决').count(),'可替他人反馈');
    const vote=name=>questions(s,()=>readLab(s,'vote',()=>click(root(s),name)));
    check((await vote('同问 1')).questions[0].votes===2,'同问未新增');
    check((await vote('已同问 2')).questions[0].votes===1,'撤回同问失败');
    await questions(s,()=>click(root(s),'返回'));
    check(await button(root(s),'最热').getAttribute('aria-pressed')==='true','详情返回丢失排序');
    stage='检索、空匹配、班级隔离';
    await fill(root(s),'搜索提问或解答','没有这条问题');
    const empty=await questions(s,()=>click(root(s),'搜索'));
    check(empty.total===0,'搜索结果不符');
    await root(s).locator('.prf-empty').waitFor();
    await shoot(s,'empty');
    const cleared=await questions(s,()=>click(root(s),'清除筛选'));
    const other=cleared.groups.find(g=>g.id!==data.groupId);
    if(other){
      const next=await questions(s,()=>choose(s,'研学教学班',other.id));
      check(next.groupId===other.id && !next.questions.some(q=>q.id===self.id),'换班后显示原班提问');
      await questions(s,()=>choose(s,'研学教学班',data.groupId));
    }
    const result=await questions(s,()=>choose(s,'筛选知识点','一阶暂态'));
    check(result.total===3 && result.questions.every(q=>q.topic==='一阶暂态'),'知识点结果不符');
    await questions(s,()=>click(root(s),'发起同问'));
    const ask=root(s).locator('.prf-ask');
    await ask.waitFor();
    await fill(ask,'问题标题','换路瞬间，电容电流为什么可以跃变？');
    const body='我知道电容电压不能突变。但开关闭合的一瞬间，电阻两端的电压会改变，电流也随之改变吗？';
    await fill(ask,'问题内容',body);
    await field(ask,'匿名提问').check();
    await s.setViewportSize({width:1023,height:768});
    await s.locator('.online-pc').waitFor({state:'detached'});
    await s.setViewportSize(mainSize);
    await s.locator('.online-pc').waitFor();
    check(await field(ask,'问题内容').inputValue()===body,'跨手机宽度丢失问题');
    await click(ask,'取消');
    await row(first).waitFor();
    check(await field(root(s),'筛选知识点').inputValue()==='一阶暂态','提问返回丢失知识点');
    stage='从消息发起同问、切班与取消返回';
    const messages=await read(s,'/community/message-list',()=>entry(s,'消息'));
    const target=messages.items.find(item=>item.kind==='class' && item.groupId===data.groupId);
    check(target,'研学教学班缺少对应的班级群');
    const directory=s.getByRole('region',{name:'会话目录'});
    await click(directory,'通讯录');
    await click(directory,'打开会话 '+target.title+' '+target.group);
    await click(s,'会话详情');
    const scope=await questions(s,()=>click(s.locator('.pmi-detail'),'发起同问'));
    check(scope.groupId===target.groupId,'从班级群发起同问时教学班错位');
    check(scope.groups.length>1,'测试身份缺不同班级');
    const alt=scope.groups.find(g=>g.id!==scope.groupId);
    await questions(s,()=>choose(s,'研学教学班',alt.id));
    await questions(s,()=>choose(s,'研学教学班',scope.groupId));
    if(scope.groupId!==data.groupId)await questions(s,()=>choose(s,'研学教学班',data.groupId));
    await fill(ask,'知识点','一阶暂态');
    await fill(ask,'问题标题',first);
    await fill(ask,'问题内容',body);
    await field(ask,'匿名提问').check();
    await shoot(s,'ask');
    check(await field(ask,'匿名提问').isChecked() && (await field(ask,'问题内容').inputValue())===body,'切换外观丢失匿名或正文');
    await click(ask,'展开编辑区');
    await click(ask,'收起编辑区');
    await failOnce(s,'post','发布问题');
    check(await field(ask,'匿名提问').isChecked() && await field(ask,'问题内容').inputValue()===body,'发布失败后丢失匿名或正文');
    await click(ask,'取消');
    await button(s,'会话详情').waitFor();
    check(await nav(s).locator('[aria-current="page"]').getAttribute('aria-label')==='消息','取消未返回消息');
  }
  async function teacher(t){
    stage='教师同问答疑与发布预览';
    const data=await enter(t,true);
    const anon=data.questions.find(q=>q.body.includes(first));
    check(anon && anon.author==='匿名同学' && !anon.mine && !anon.memberId,'教师读到匿名身份');
    await questions(t,()=>click(root(t),'待解答'));
    const row=root(t).locator('.prf-row').filter({hasText:'用三要素法时'});
    await row.waitFor();
    await shoot(t,'waiting');
    await questions(t,()=>row.click());
    const reply='先将独立电源置零，从电容两端看进去，求换路后的等效电阻。\nτ = R × C';
    await fill(root(t),'教师解答',reply);
    await shoot(t,'mentor');
    dismissNext.add(t);
    await click(root(t),'刷新答疑');
    check(!dismissNext.has(t) && await field(root(t),'教师解答').inputValue()===reply,'取消刷新未保留草稿');
    await click(root(t),'预览答复');
    const preview=t.getByRole('dialog',{name:'发布到同问广场'});
    await show(preview,'开关动作前后，电容看到的等效电阻不同。');
    await show(preview,'独立电源');
    await shoot(t,'preview');
    await click(preview,'返回修改');
    check(await field(root(t),'教师解答').inputValue()===reply,'答复草稿丢失');
    await click(root(t),'预览答复');
    const posted=await questions(t,()=>readLab(t,'answer',()=>click(preview,'确认发布')));
    check(posted.questions[0].answer===reply,'发布与预览不符');
    await click(root(t),'修改解答');
    await fill(root(t),'教师解答','放弃本次更改');
    await click(root(t),'取消修改');
    await show(root(t),'独立电源');
    await click(root(t),'修改解答');
    const nextReply=reply+'（R 为等效电阻）';
    await fill(root(t),'教师解答',nextReply);
    await click(root(t),'预览答复');
    const revised=await questions(t,()=>readLab(t,'answer',()=>click(preview,'确认发布')));
    check(revised.questions[0].revision===posted.questions[0].revision+1 && revised.questions[0].answer===nextReply,'修订版未生效');
    await questions(t,()=>click(root(t),'返回'));
    await labs(t,()=>click(root(t),'实验工坊'));
    stage='教师名单与新建项目';
    await visibleProject(t);
    await labs(t,()=>click(root(t),'查看项目 '+title));
    const roster=root(t).locator('summary').filter({hasText:'预约名单'});
    await roster.first().click();
    check(await roster.count()===2 && !(await button(t,'预约工位').count()),'名单错误或教师可代学生预约');
    await button(root(t),'打开预习资料').waitFor();
    await shoot(t,'roster');
    await labs(t,()=>click(root(t),'返回'));
    await click(root(t),'新建项目');
    await fill(root(t),'项目标题','测量正弦交流电路的功率');
    await fill(root(t),'项目说明','记录有功功率，比较仪表读数与计算结果。');
    await click(root(t),'添加时段');
    await fill(root(t),'教室','实验楼 B205');
    await fill(root(t),'工位数','8');
    await shoot(t,'editor');
    await failOnce(t,'create','发布项目');
    check(await field(root(t),'教室').inputValue()==='实验楼 B205' && await field(root(t),'工位数').inputValue()==='8','发布失败后时段或工位丢失');
    const created=await readLab(t,'create',()=>click(root(t),'发布项目'));
    check(!!created.id,'发布失败');
    await show(root(t),'实验楼 B205');
  }
  try {
    const s=await tab('student01'), t=await tab('teacher01');
    for(const p of [s,t]) peers.set(p,await tab(false,p.context()));
    const data=await projects(s);
    await student(s,data);
    await teacher(t);
    check(pictures.size===48,'实拍数 '+pictures.size);
    check(!issues.length,issues[0]);
    return 'PC07-C 双主题 14 个状态共 48 张，实验及同问两页六尺寸。最后一席并发、取消与保留、再次预约、满员、教师名单与发放、资料回跳、匿名与反馈、同问撤回、筛选、课程双入口与原班返回、小铃回跳、提问与项目发布失败保稿、答复预览与修订通过。';
  } catch(error){
    throw Error('PC07-C · '+issues.slice(0,1).join('/')+' · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  } finally {
    await Promise.all(sessions.map(c=>c.close()));
  }
}
