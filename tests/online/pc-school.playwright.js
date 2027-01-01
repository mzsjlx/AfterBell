async page => {
  const {origin,hostname}=new URL(page.url());
  if(hostname!=='127.0.0.1')throw Error('Local preview only');
  const contexts=[],faults=[];
  let step='登录',cancel=false,dialogs=0;
  const check=(pass,label)=>{if(!pass)throw Error(label);};
  const button=(p,name)=>p.getByRole('button',{name,exact:true});
  const click=(p,name)=>button(p,name).click();
  const field=(p,name)=>p.getByLabel(name,{exact:true});
  const respond=(p,path)=>p.waitForResponse(r=>r.url()===origin+path&&r.request().method()==='POST');
  async function action(p,path,trigger){
    const [r]=await Promise.all([respond(p,path),typeof trigger==='string'?click(p,trigger):trigger()]);
    check(r.ok(),path+' '+r.status());
    return r.json();
  }
  async function login(identity){
    const ctx=await page.context().browser().newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    contexts.push(ctx);
    const p=await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror',()=>faults.push('页面错误'));
    p.on('dialog',d=>{dialogs++;return cancel?d.dismiss():d.accept();});
    await p.goto(origin);
    await click(p,'密码登录');
    const inbox=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':identity}});
    check(inbox.ok(),'隔离身份未就绪');
    await field(p,'账号').fill(identity);
    await field(p,'密码').fill(await inbox.text());
    await field(p,'已阅读并同意体验须知').check();
    await click(p,'登录');
    await p.locator('main[data-state="signed-in"]').waitFor();
    return p;
  }
  async function dismiss(p,name){
    const count=dialogs;
    cancel=true;
    try{await click(p,name);}finally{cancel=false;}
    check(dialogs===count+1,'缺少取消确认');
  }
  try{
    const p=await login('schooladmin01');
    await button(p,'学校资料').waitFor();
    check(!await button(p,'创建课程').count(),'教务出现授课入口');
    await action(p,'/materials/list','学校资料');
    await click(p,'返回');
    const overview=await action(p,'/academic/admin-overview','学校管理');
    const area=p.locator('div.school-admin');
    const ready=()=>p.locator('div.school-admin[aria-busy=false]').waitFor();
    const save=async(key,name,parent=p)=>{
      const [fresh,result]=await Promise.all([respond(p,'/academic/admin-overview'),
        action(p,'/academic/admin-'+key,()=>click(parent,name))]);
      await ready();
      check(fresh.ok(),'重读失败');
      return [await fresh.json(),result];
    };
    step='院系与行政班';
    await click(p,'教务设置');
    await field(p,'学院').fill('测试文学院');
    await dismiss(p,'成员邀请');
    await dismiss(p,'返回');
    check(await field(p,'学院').inputValue()==='测试文学院','放弃切换后丢输入');
    await field(p,'专业').fill('汉语言');
    await field(p,'行政班名称').fill('校验班 01');
    let release;
    const wait=new Promise(resolve=>{release=resolve;});
    await p.route('**/academic/admin-class',async route=>{await wait;await route.continue();},{times:1});
    const started=p.waitForRequest(req=>req.url()===origin+'/academic/admin-class');
    const saved=save('class','创建行政班');
    try{
      await started;
      check(await field(p,'学院').isDisabled()&&await field(p,'学期名称').isDisabled(),'保存时仍能继续误改');
    }finally{release();}
    const [classes,created]=await saved;
    check(classes.classes.some(c=>c.id===created.id&&c.name==='校验班 01'&&c.college==='测试文学院'&&c.major==='汉语言'),'行政班未保存');
    check(classes.groups.length===overview.groups.length,'新增行政班误改教学班');
    step='学期创建和日期冲突';
    const term=async name=>{
      await field(p,'学期名称').fill(name);
      await field(p,'开始日期').fill('2001-02-01');
      await field(p,'结束日期').fill('2001-06-30');
    };
    await term('验收学期');
    const [terms]=await save('term','创建学期');
    check(terms.terms.some(t=>t.name==='验收学期'),'未读回学期');
    await term('时间重叠');
    const [conflict]=await Promise.all([respond(p,'/academic/admin-term'),click(p,'创建学期')]);
    check(conflict.status()===409,'重叠学期未拒绝');
    await area.locator('[role=alert]').waitFor();
    await click(p,'成员邀请');
    step='成员邀请、复制和撤销';
    await field(p,'姓名').fill('测试同学');
    await field(p,'学号').fill('REVIEW0801');
    await area.locator('select[name=classId]').selectOption(created.id);
    const [people,issued]=await save('invite','生成邀请');
    check(people.invitations.some(i=>i.id===issued.id),'邀请列表未更新');
    await p.evaluate(()=>{navigator.clipboard.writeText=async text=>{
      if(!text||document.querySelector('.school-note code')?.textContent!==text)throw Error();
    };});
    await click(p,'复制邀请码');
    await button(p,'已复制').waitFor();
    const item=area.getByRole('listitem').filter({hasText:'REVIEW0801'});
    await dismiss(item,'撤销邀请');
    const [after]=await save('revoke','撤销邀请',item);
    check(!after.invitations.some(i=>i.id===issued.id)&&!await area.locator('code').count(),'撤销后邀请残留');
    step='文件读取与粘贴竞态';
    await click(p,'名单导入');
    await p.evaluate(()=>{
      const text=File.prototype.text;
      File.prototype.text=function(){
        if(this.name!=='wait.csv')return text.call(this);
        return new Promise(resolve=>{window.finishReading=()=>resolve('OLD01,旧行');});
      };
    });
    const file=area.locator('input[type=file]');
    const rows=area.locator('textarea');
    await file.setInputFiles({name:'wait.csv',mimeType:'text/csv',buffer:Buffer.from('OLD01,旧行')});
    await button(p,'读取中…').waitFor();
    check(await area.locator('select').first().isDisabled(),'文件读取期间可切到另一班');
    await rows.fill('NEW01,新行');
    await p.evaluate(async()=>{
      window.finishReading();
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    check(await rows.inputValue()==='NEW01,新行','旧文件覆盖粘贴');
    await file.setInputFiles({name:'limit.csv',mimeType:'text/csv',buffer:Buffer.alloc(64001)});
    await area.locator('[role=alert]').waitFor();
    check(await button(p,'预览名单').isDisabled(),'超限文件可误提交上一份名单');
    await rows.fill('');
    step='拒绝待审核申请';
    const oldTeacher=await login('teacher02');
    await action(oldTeacher,'/academic/catalog','查看全部课程');
    await oldTeacher.locator('.online-pc[data-desktop-page=courses]').waitFor();
    await click(oldTeacher,'创建课程');
    await field(oldTeacher,'课程名称').fill('课程序号校验');
    await field(oldTeacher,'课程编号').fill('QA801');
    await field(oldTeacher,'教学班名称').fill('待审核测试班');
    await field(oldTeacher,'上课地点').fill('知行楼 209');
    const pending=await action(oldTeacher,'/academic/create','提交审核');
    await click(p,'任教审核');
    const updated=await action(p,'/academic/admin-overview',()=>click(area,'刷新'));
    check(updated.assignments.some(a=>a.groupId===pending.groupId&&a.status==='pending'),'申请未出现');
    await dismiss(p,'拒绝');
    const [rejected]=await save('review','拒绝');
    check(!rejected.assignments.some(a=>a.groupId===pending.groupId),'拒绝未生效');
    step='指定授课、发放与收回';
    const group=overview.groups.find(g=>g.name==='大学语文合班');
    const find=number=>overview.teachers.find(t=>t.number===number).memberId;
    const first=find('T002'),second=find('T003');
    const assigned=(data,id)=>data.assignments.find(a=>a.groupId===group.id&&a.memberId===id&&a.status==='approved');
    const teacherRow=number=>area.getByRole('listitem').filter({hasText:number});
    await area.locator('select').first().selectOption(group.id);
    await area.locator('select[name=memberId]').selectOption(first);
    await dismiss(p,'返回');
    await dismiss(p,'名单导入');
    await dismiss(p,'指定任教');
    const [assignedData]=await save('assign','指定任教');
    check(assigned(assignedData,first)?.canPublish===false,'默认发放权异常');
    const [allowed]=await save('review','授予发放权',teacherRow('T002'));
    check(assigned(allowed,first)?.canPublish,'授权失败');
    const [withdrawn]=await save('review','收回发放权',teacherRow('T002'));
    check(assigned(withdrawn,first)?.canPublish===false,'收回失败');
    const catalog=async tab=>{
      await tab.reload();
      return action(tab,'/academic/catalog','查看全部课程');
    };
    const found=list=>list.items.find(g=>g.id===group.id);
    check(found(await catalog(oldTeacher))?.canPublish===false,'原任教人名单异常');
    step='换教师、取消与权限重读';
    await click(teacherRow('T002'),'换教师');
    await area.locator('select[name=memberId]').selectOption(second);
    await field(p,'授予该班发放权').check();
    const classPicker=area.locator('select').first();
    const count=dialogs;
    cancel=true;
    try{await classPicker.selectOption(overview.groups.find(g=>g.id!==group.id).id);}
    finally{cancel=false;}
    check(dialogs===count+1&&await classPicker.inputValue()===group.id,'切班未保护接任教师');
    await dismiss(p,'确认换教师');
    const [changed]=await save('assign','确认换教师');
    check(!assigned(changed,first)&&assigned(changed,second)?.canPublish,'换教师结果不符');
    check(!found(await catalog(oldTeacher)),'旧任教人仍看到课程');
    const teacher=await login('teacher03');
    const next=await action(teacher,'/academic/catalog','查看全部课程');
    check(found(next)?.canPublish&&next.items.every(g=>changed.assignments.some(a=>a.groupId===g.id&&a.memberId===second&&a.status==='approved')),'新教师范围错误');
    step='撤销任教';
    await dismiss(teacherRow('T003'),'撤销任教');
    const [removed]=await save('review','撤销任教',teacherRow('T003'));
    check(!assigned(removed,second)&&!found(await catalog(teacher)),'撤销后仍可访问');
    step='连续指派不会携带发放权';
    await area.locator('select[name=memberId]').selectOption(second);
    await field(p,'授予该班发放权').check();
    await save('assign','指定任教');
    check(!await field(p,'授予该班发放权').isChecked()&&await area.locator('select[name=memberId]').inputValue()==='','下一位继承发放权');
    check(!faults.length,'脚本异常');
    return 'PC08-A 管理员资料与教务分流、取消切换与返回保稿、院系行政班与学期读回、日期冲突、隔离邀请及模拟复制和撤销、拒绝申请、指定任教、发放权收回、换教师与取消、原教师和接任教师权限重读、撤销任教、切班保稿、保存期间锁定、文件晚到、超限文件和连续指派发放权重置通过。';
  }catch(error){
    throw Error('PC08-A · '+step+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  }finally{await Promise.all(contexts.map(ctx=>ctx.close()));}
}
