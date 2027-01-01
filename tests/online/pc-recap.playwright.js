async page => {
  // Only use the temporary school created by prepareAttendance.
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview required');
  const shots='output/playwright/pc-restoration/PC08-A/run/PC05-C/shots/';
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const contexts=[],issues=[];
  let stage='准备',action='',captures=0;
  const check=(ok,label)=>{if (!ok) {action=label;throw Error();}};
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const click=(root,name)=>{action='点击'+name;return button(root,name).click();};
  const header=p=>p.locator('.pc-head');
  async function read(p,path,run) {
    const [reply]=await Promise.all([
      p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST'),
      run(),
    ]);
    check(reply.ok(),'接口异常 '+path);
    return reply.json();
  }
  async function login(account) {
    stage='虚构身份登录';
    const context=await page.context().browser().newContext({
      viewport:{width:1440,height:900},reducedMotion:'reduce',
    });
    contexts.push(context);
    const p=await context.newPage();
    p.setDefaultTimeout(16000);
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
    return p;
  }
  const circuit='电路原理 · 电气 2401';
  const nav=p=>read(p,'/academic/catalog',()=>click(p.getByRole('navigation',{name:'主导航'}),'我的课程'));
  const course=p=>p.locator('.pc-catalog');
  async function useTheme(p,theme) {
    if (await p.locator('.online-pc').getAttribute('data-theme')!==theme) await click(header(p),'切换外观');
    await p.locator('.online-pc[data-theme="'+theme+'"]').waitFor();
  }

  const room=p=>p.locator('.online-pc .ls-room.pc-room');
  const entry=p=>p.locator('.ls-entry');
  const pin=p=>field(p,'四位签到口令');
  const count=async(p,n)=>{
    action='等待 '+n+' 人';
    await p.bringToFront();
    await room(p).locator('[data-present="'+n+'"]').first().waitFor();
  };
  const label=(p,text)=>p.getByText(text,{exact:true}).first().waitFor();
  const command=(p,name)=>read(p,'/lessons/command',()=>click(p,name));
  const student=data=>{
    check(!('roster' in data || 'code' in data),'学生收到教师字段');
    return data;
  };
  async function visit(p,teacher=false) {
    await p.bringToFront();
    await nav(p);
    if(teacher) {
      await field(p,'搜索课程').fill('电气 2401');
      await read(p,'/academic/catalog',()=>click(p,'搜索'));
    }
    const details=await read(p,'/academic/detail',()=>click(course(p),circuit));
    if(teacher) await p.locator('.pc-class-hub[data-ready=true]').waitFor();
    return details;
  }

  async function shoot(p,view,all=false,peer) {
    await p.bringToFront();
    await p.locator('main > .message').waitFor({state:'hidden'});
    for(const [width,height] of all?sizes:[[1440,900]]) {
      await p.setViewportSize({width,height});
      for(const theme of ['sunny','studio']) {
        if (peer) {
          await peer.bringToFront();
          await useTheme(peer,theme);
          await p.bringToFront();
          await p.locator('.online-pc[data-theme="'+theme+'"]').waitFor();
        } else await useTheme(p,theme);
        action=view+' '+theme+' '+width;
        const overflow=await p.evaluate(async()=>{
          await document.fonts.ready;
          window.scrollTo(0,0);
          document.querySelector('.account-body')?.scrollTo(0,0);
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          if(document.documentElement.scrollWidth>innerWidth+2) return '文档';
          return [...document.querySelectorAll('.pc-head,.pc-room,.ls-digits,.ls-person,.pc-room button,.pc-room input,.pc-room select,.pc-room textarea')].find(el=>{
            const r=el.getBoundingClientRect();
            return r.width && (r.left< -1 || r.right>innerWidth+1);
          })?.tagName;
        });
        check(!overflow,action+' 越界 '+overflow);
        if (all) {
          const bottom=await p.locator(view==='teacher'?'.pcc-cover .pcc-action':'.pcc-rhythm').evaluate(el=>el.getBoundingClientRect().bottom);
          check(bottom<=height+1,action+' 主操作被裁切 '+Math.ceil(bottom)+'/'+height);
          const compact=await p.locator('[data-rail=small] .pcr-resources button').evaluateAll(items=>
            items.every(el=>getComputedStyle(el).fontSize==='0px' && el.getBoundingClientRect().height<60));
          check(compact,action+' 折叠导航挤压了资源按钮');
        }
        check(!await p.locator('[data-lesson-code],.ls-digits,.edu-code,input[type=password]').count(),'截图前发现敏感字段');
        const name=(theme==='sunny'?'sunny-':'opal-')+view+(width===1440?'':'-'+width)+'.png';
        await p.mouse.move(width-5,1);
        await p.screenshot({path:shots+name,animations:'disabled'});
        captures++;
      }
    }
    await p.setViewportSize({width:1440,height:900});
  }

  async function sync(p,state) {
    action='同步版本 '+state.version;
    await p.bringToFront();
    await p.waitForFunction(v=>Number(document.querySelector('.pc-room')?.dataset.version)>=v,state.version);
  }
  const tool=(p,name)=>click(p.locator('.ia-tools'),name);
  async function submit(p,name,run=()=>click(p,name)) {
    await p.bringToFront();
    const s=await read(p,'/lessons/interact',run);
    await sync(p,s);
    return s;
  }
  async function enter(p) {
    await visit(p);
    return student(await read(p,'/lessons/detail',()=>click(entry(p),'进入课堂')));
  }
  const main=p=>p.locator('.pcc-main');
  const review=p=>p.locator('.pcc-review');
  const editor=p=>field(p,'复盘内容');
  const dialog=p=>p.getByRole('dialog');
  const recap=(p,teacher=true)=>tool(p,teacher?'复盘':'小结');
  async function edit(p,text) {
    if (!await editor(p).isVisible()) await click(p,'编辑复盘');
    await editor(p).fill(text);
  }
  async function expectText(p,text) {
    action='核对文字 '+text;
    await p.getByText(text,{exact:false}).first().waitFor();
  }
  const fail=route=>route.fulfill({
    status:503,json:{code:'SERVICE_UNAVAILABLE',message:'复盘保存失败，请重试。'},
  });
  const path=origin+'/lessons/interact';
  const commandPath=origin+'/lessons/command';
  async function failArchive(p,press) {
    await p.route(path,fail,{times:1});
    const [response]=await Promise.all([
      p.waitForResponse(r=>r.url()===path && r.status()===503),press(),
    ]);
    check(response.status()===503,'未触发归档失败');
    await button(dialog(p),'重新保存').waitFor();
  }
  try {
    const t=await login('teacher01'),a=await login('student01'),b=await login('student02'),c=await login('student03');
    stage='三个独立学生签到';
    await visit(t,true);
    const start=await read(t,'/lessons/start',()=>click(entry(t),'开始上课'));
    for (const p of [a,b,c]) {
      check((await enter(p)).id===start.id,'学生进入错误课次');
      await pin(p).fill(start.code);
      student(await read(p,'/lessons/check-in',()=>click(p,'确认签到')));
    }
    await count(t,3);
    const closed=await command(t,'关闭签到');
    check(!closed.code && closed.present===3,'签到未关闭');
    for (const p of [t,a,b,c]) {
      await sync(p,closed);
      await tool(p,'互动');
    }
    stage='确认发言与加分';
    await sync(a,await submit(t,'开始抢答'));
    await sync(t,await submit(a,'举手抢答'));
    await sync(a,await submit(t,'批准抢答 林清晏'));
    await sync(t,await submit(a,'确认回答'));
    await submit(t,'林清晏 本轮设为 2 分');
    await submit(t,'结束抢答');

    stage='真实快答与三条疑问';
    const prompt='在正弦稳态下，纯电感的平均功率为什么为零？';
    const answer='一个周期内吸收和释放的能量正好相等。';
    await tool(t,'快问');
    await field(t,'快问题面').fill(prompt);
    const sent=await submit(t,'发出快问');
    for(const [p,text] of [[a,answer],[b,'相位相差 90°。'],[c,'电感只储能，不消耗能量。']]) {
      await sync(p,sent);
      await tool(p,'快答');
      await field(p,'我的回答').fill(text);
      await sync(t,await submit(p,'提交快答'));
    }
    const collected=await submit(t,'收卷');
    check(collected.activity.rounds.at(-1).count===3,'收卷人数错误');
    await tool(t,'互动');
    await click(t,'反馈');
    for(const [p,pace,question] of [[a,'刚刚好','平均功率为零，瞬时功率也一直为零吗？'],[b,'刚刚好','电感向电源返还能量时电流方向会变吗？'],[c,'太快了','实际线圈有电阻，平均功率还会是零吗？']]) {
      await sync(p,collected);
      await tool(p,'互动');
      await click(p,'反馈');
      await submit(p,pace);
      await field(p,'我的问题').fill(question);
      await sync(t,await submit(p,'提交问题'));
    }
    for (const i of [1,2]) await submit(t,'标记已讲',()=>button(t,'标记已讲').first().click());
    await recap(t);
    await recap(a,false);
    await expectText(main(a),'老师还未发布小结');
    await shoot(a,'empty');

    stage='按课型生成、重新生成与未发布隔离';
    const peer=await t.context().newPage();
    peer.setDefaultTimeout(16000);
    peer.on('pageerror',()=>issues.push('第二标签脚本异常'));
    await peer.goto(origin);
    await peer.locator('.online-pc').waitFor();
    await t.bringToFront();
    const teacherNotes='课堂亮点：同学们能从相位差和能量交换两个角度解释平均功率。\n薄弱点：有同学把平均功率为零理解成瞬时功率始终为零。\n下节建议：对照理想电感和实际线圈，标出一个周期内的储能和放能过程。';
    const publicNotes='相位关系：纯电感的电流滞后电压 90°。\n瞬时功率：功率为正时储能，为负时向电源返还能量。\n平均功率：一个周期内储能的变化量为零，因此平均功率为零。';
    const notes='复讲建议：比较纯电感与实际线圈，再请学生用电流有效值和内阻计算发热功率。\n下节课：复习相量法，回看本节课的 3 个课堂疑问。';
    await click(t,'生成复盘');
    const kind=field(t,'复盘课型');
    await kind.selectOption('讨论课');
    const limit='课堂笔记'.repeat(500);
    await editor(t).fill(limit+'超限');
    check(await editor(t).inputValue()===limit,'2000 字上限异常');
    await editor(t).fill(teacherNotes);
    t.once('dialog',d=>d.accept());
    await click(t,'重新生成');
    const generated=await editor(t).inputValue();
    check(generated && !generated.includes(answer) && !generated.includes('林清晏') &&
      generated!==teacherNotes,'统计复盘含原文、姓名或没有重新生成');
    check(await kind.inputValue()==='讨论课','重生成丢失课型');
    await edit(t,notes);
    await review(t).waitFor();
    await shoot(t,'review',false,peer);
    check(await editor(t).inputValue()===notes,'复核切换外观丢失内容');
    await t.context().setOffline(true);
    try {
      await button(t,'重连').waitFor();
      check(await button(t,'保存复盘').isDisabled(),'断线仍可保存');
    } finally { await t.context().setOffline(false); }
    await button(t,'重连').waitFor({state:'hidden'});
    check(await editor(t).inputValue()===notes,'断线恢复丢失复盘');
    await a.bringToFront();
    await expectText(main(a),'老师还未发布小结');
    check(!(await main(a).innerText()).includes('比较纯电感'),'教师草稿提前发布');

    stage='归档失败、返回检查、原文保留';
    await t.bringToFront();
    await failArchive(t,()=>click(t,'保存复盘'));
    await shoot(t,'retry',false,peer);
    await click(dialog(t),'返回检查');
    check(await editor(t).inputValue()===notes,'归档失败后丢失原文');
    await edit(t,publicNotes);
    const trace=[];
    t.on('request',req=>{
      if(req.method()!=='POST') return;
      const name=req.url().slice(origin.length);
      if(['/lessons/detail','/lessons/interact','/lessons/command'].includes(name))
        trace.push([name,req.headers()['idempotency-key']]);
    });
    const countWrites=(name='/lessons/interact')=>trace.filter(r=>r[0]===name).length;
    const retried=()=>{
      const names=trace.map(([name])=>name);
      const write=names.indexOf('/lessons/interact');
      const retry=names.lastIndexOf('/lessons/interact');
      return retry>write && names.slice(write+1,retry).includes('/lessons/detail');
    };
    await failArchive(t,()=>click(t,'保存复盘'));
    const published=await submit(t,'重新保存',()=>click(dialog(t),'重新保存'));
    check(published.activity.recap?.summary===publicNotes && published.activity.recap.kind==='讨论课' &&
      published.activity.recap.revision===1,'首次保存内容或版次错误');
    const saves=trace.filter(r=>r[0]==='/lessons/interact');
    check(retried() && saves.length===2 && saves[0][1] && saves[0][1]===saves[1][1],'重试前未重读或未复用请求标识');
    await main(t).waitFor();

    stage='已发布小结、学生收藏隔离与取消';
    await sync(a,published);
    await expectText(main(a),'相位关系');
    const starred=student(await submit(a,'收藏本节'));
    check(starred.activity.saved && starred.activity.score===2,'收藏或本人积分错误');
    await shoot(a,'student',true);
    await sync(b,starred);
    await recap(b,false);
    await button(b,'收藏本节').waitFor();
    const unstarred=await submit(a,'取消收藏');
    check(!unstarred.activity.saved,'取消收藏未入库');
    await sync(t,unstarred);
    stage='双教师标签冲突与采用最新';
    await edit(t,teacherNotes);
    await visit(peer,true);
    const current=await read(peer,'/lessons/detail',()=>click(entry(peer),'继续课堂'));
    check(current.id===start.id && current.activity.recap.summary===publicNotes,'另一窗口课次错误');
    await recap(peer);
    await edit(peer,notes);
    // Simulate a replay that returns the latest snapshot after another tab saved.
    await failArchive(t,()=>click(t,'保存复盘'));
    let updated;
    await t.route(path,async route=>{
      updated=await submit(peer,'保存复盘');
      await route.fulfill({status:200,json:updated});
    },{times:1});
    await click(dialog(t),'重新保存');
    await dialog(t).waitFor({state:'hidden'});
    check(updated.activity.recap.revision===2,'另一标签更新失败');
    await sync(t,updated);
    await button(t,'保留我的草稿').waitFor();
    check(await editor(t).inputValue()===teacherNotes && await button(t,'保存复盘').isDisabled(),'冲突覆盖了本地草稿或允许直接发布');
    await shoot(t,'conflict',false,peer);
    await click(t,'采用最新复盘');
    await edit(t,teacherNotes);
    await edit(peer,publicNotes);
    const next=await submit(peer,'保存复盘');
    await sync(t,next);
    await click(t,'保留我的草稿');
    check(await editor(t).inputValue()===teacherNotes && next.activity.recap.revision===3,'保留冲突稿失效');

    stage='教师已写入但响应丢失，不得二次写入';
    trace.length=0;
    let committed;
    await t.route(path,async route=>{
      const response=await route.fetch();
      if (response.ok()) committed=await response.json();
      await route.abort('failed');
    },{times:1});
    await click(t,'保存复盘');
    await button(dialog(t),'重新保存').waitFor();
    check(committed?.activity.recap?.summary===teacherNotes && committed.activity.recap.revision===4,'未真正写入复盘');
    await click(dialog(t),'重新保存');
    await main(t).waitFor();
    check(countWrites()===1 && trace.some(([p])=>p==='/lessons/detail'),'未查询最新复盘或重复发布');
    await sync(a,committed);
    await expectText(main(a),'课堂亮点');

    stage='待发布复盘、取消结课与双外观';
    const finalNotes=teacherNotes.replace('一个周期内','一个完整周期内');
    await t.bringToFront();
    await edit(t,finalNotes);
    await click(t,'保留草稿');
    await main(t).waitFor();
    await expectText(main(t),'课堂亮点');
    await shoot(t,'teacher',true,peer);
    trace.length=0;
    await click(header(t),'下课');
    await t.locator('.pcc-finish').waitFor();
    await button(dialog(t),'仅保存复盘并下课').waitFor();
    await button(dialog(t),'下课并去布置巩固练习').waitFor();
    await shoot(t,'finish',false,peer);
    await click(dialog(t),'取消');
    check(!countWrites() && !countWrites('/lessons/command'),'取消下课产生了写入');
    await click(t,'编辑复盘');
    check(await editor(t).inputValue()===finalNotes,'取消下课丢失草稿');
    await click(t,'保留草稿');

    stage='未收快问提醒、保存并下课，两阶段重试';
    await tool(t,'快问');
    await click(t,'新问题');
    await field(t,'快问题面').fill('实际线圈的电阻会怎样影响平均功率？');
    const pending=await submit(t,'发出快问');
    check(!pending.activity.rounds.at(-1).closedAt,'快问已收卷');
    await recap(t);
    await click(header(t),'下课');
    await button(dialog(t),'仅保存复盘并下课').waitFor();
    const warn=await dialog(t).innerText();
    check(/未收卷|收集中|还没收卷|尚未收卷|快问/.test(warn) && /复盘/.test(warn),'没有提示当前快问或草稿');
    trace.length=0;
    await failArchive(t,()=>click(dialog(t),'仅保存复盘并下课'));
    check(countWrites('/lessons/command')===0,'复盘失败后仍下课');
    await t.route(commandPath,fail,{times:1});
    const combined=await submit(t,'重新保存',()=>click(dialog(t),'重新保存'));
    check(combined.activity.recap?.summary===finalNotes && combined.activity.recap.revision===5,'下课前没有保存最新版');
    await button(dialog(t),'重新下课').waitFor();
    check(countWrites('/lessons/command')===1 && countWrites()===2 && retried(),'合并操作失败时重读或写入次数错误');
    stage='下课已成功但回执丢失';
    let ended;
    await t.route(commandPath,async route=>{
      const response=await route.fetch();
      if(response.ok()) ended=await response.json();
      await route.abort('failed');
    },{times:1});
    await click(dialog(t),'重新下课');
    await dialog(t).getByText('下课结果待确认').waitFor();
    await button(dialog(t),'重新下课').waitFor();
    check(!!ended?.endedAt,'下课写入未成功');
    await sync(t,ended);
    const verified=await read(t,'/lessons/detail',()=>click(dialog(t),'重新下课'));
    check(verified.endedAt===ended.endedAt,'丢失回执后未读回已结束课次');
    await dialog(t).waitFor({state:'hidden'});
    check(ended.id===start.id && ended.endedAt && ended.activity.recap.revision===5 &&
      ended.activity.rounds.every(r=>r.closedAt),'课次、复盘或归档状态异常');
    check(countWrites()===2 && countWrites('/lessons/command')===2,'下课重试重复保存');
    const paths=trace.map(r=>r[0]);
    check(paths.slice(paths.indexOf('/lessons/command')+1,paths.lastIndexOf('/lessons/command')).includes('/lessons/detail'),
      '重试下课前未核对本节状态');
    stage='已结束的课堂入口';
    await sync(t,ended);
    await main(t).waitFor();
    await button(t,'生成课后巩固').waitFor();
    await button(t,'课后答疑').waitFor();
    await button(t,'小铃课后出题').waitFor();
    check(!await button(header(t),'下课').count(),'已下课仍有重复下课按钮');
    await shoot(t,'ended',false,peer);
    await sync(a,ended);
    await button(a,'课后答疑').waitFor();
    await button(a,'小铃回顾本课').waitFor();
    await click(main(a),'让小铃出一道自测题');
    const request=field(a,'给小铃的要求');
    await request.waitFor();
    check((await request.inputValue()).includes('理解自测题'),'小结自测未预填');
    await click(header(a),'返回');
    await sync(a,ended);
    stage='往期入口定位本节与最终发布版';
    for (const p of [a,t]) {
      await p.bringToFront();
      const isHistory=r=>r.url()===origin+'/lessons/list' && r.method()==='POST' && r.postDataJSON().history;
      const failHistory=async route=>{
        if(!isHistory(route.request())) return route.continue();
        return route.fulfill({status:503,json:{code:'SERVICE_UNAVAILABLE',message:'记录加载失败'}});
      };
      if(p===t) await t.route(origin+'/lessons/list',failHistory);
      // Students enter a scoped list without the teacher's group selector.
      const [query]=await Promise.all([
        p.waitForRequest(isHistory),
        click(main(p),p===a?'往期小结':'往期复盘'),
      ]);
      check(query.postDataJSON().groupId===start.groups[0].id,'往期请求未按原班筛选');
      if(p===t) {
        check((await query.response())?.status()===503,'历史读取失败未触发');
        await t.unroute(origin+'/lessons/list',failHistory);
        await button(t,'重试').waitFor();
        const writes=countWrites()+countWrites('/lessons/command');
        // Active rooms refresh independently on the same endpoint.
        const [reply]=await Promise.all([t.waitForResponse(r=>isHistory(r.request())),click(t,'重试')]);
        check(reply.ok() && reply.request().postDataJSON().groupId===start.groups[0].id &&
          (await reply.json()).items.some(item=>item.id===start.id),'重读未找到同班原课次');
        check(countWrites()+countWrites('/lessons/command')===writes,'历史重读不应触发再次归档');
      }
      const records=p.getByRole('button',{name:/^查看课堂记录/});
      await records.first().waitFor();
      if (p===t) check(await field(p,'筛选教学班').inputValue()===start.groups[0].id,'往期页面未定位原班');
      check(await records.count()===1,'同课次重复归档');
      const archived=await read(p,'/lessons/detail',()=>records.first().click());
      check(archived.id===start.id && archived.activity.recap.revision===5 &&
        archived.activity.recap.summary===finalNotes,'往期未定位正确课次或发布版本');
      const journal=p.locator(p===t?'.ptj-detail':'.psj-detail');
      await journal.waitFor();
      const original=await read(p,'/lessons/detail',()=>click(journal,p===t?'课堂详情':'查看课堂记录'));
      check(original.id===start.id && original.activity.recap.summary===finalNotes,'档案返回课堂串课次');
      await expectText(main(p),'课堂亮点');
    }
    stage='同班再开课，下课并去布置巩固练习';
    await peer.goto(origin);
    await visit(peer,true);
    const second=await read(peer,'/lessons/start',()=>click(entry(peer),'开始上课'));
    check(second.id!==start.id && !second.activity.recap,'同班第二课次继承了旧复盘');
    await click(header(peer),'下课');
    const [source,finished]=await Promise.all([
      peer.waitForResponse(r=>r.url()===origin+'/lessons/detail' && r.request().method()==='POST' &&
        r.request().postDataJSON().lessonId===second.id),
      read(peer,'/lessons/command',()=>click(dialog(peer),'下课并去布置巩固练习')),
    ]);
    check(finished.id===second.id && finished.endedAt,'下课并布置未结束新课次');
    await field(peer,'试卷标题').waitFor();
    check(source.ok() && (await source.json()).id===second.id,'组卷未使用新课次');

    stage='待审补签阻止下课，处理后只下课不发布草稿';
    await t.goto(origin);
    await visit(t,true);
    const third=await read(t,'/lessons/start',()=>click(entry(t),'开始上课'));
    check(third.id!==second.id && !third.activity.recap,'新开课次混入旧记录');
    await a.goto(origin);
    check((await enter(a)).id===third.id,'补签学生进入错误课次');
    await t.bringToFront();
    await sync(a,await command(t,'关闭签到'));
    const waiting=student(await command(a,'申请补签'));
    await sync(t,waiting);
    await recap(t);
    await click(t,'手动填写');
    const privateDraft='这段待核实的课程安排仅供教师复核';
    await editor(t).fill(privateDraft);
    await click(t,'保留草稿');
    await click(header(t),'下课');
    await button(dialog(t),'处理补签').waitFor();
    check(!await dialog(t).getByRole('button',{name:/仅下课|保存复盘|巩固练习/}).count(),'补签未处理仍可结课');
    await click(dialog(t),'处理补签');
    await click(t,'补签申请');
    const approved=await read(t,'/lessons/command',()=>t.getByRole('button',{name:/^批准补签 /}).click());
    check(approved.id===third.id && approved.present===1,'补签未生效');
    await sync(t,approved);
    trace.length=0;
    await click(header(t),'下课');
    const only=await command(t,'仅下课，不发布草稿');
    check(only.id===third.id && only.endedAt && !only.activity.recap && !countWrites() &&
      countWrites('/lessons/command')===1,'仅下课误发草稿或重复结课');
    await recap(t);
    await expectText(main(t),privateDraft);
    await sync(a,only);
    await recap(a,false);
    await expectText(main(a),'老师还未发布小结');
    check(!(await main(a).innerText()).includes(privateDraft),'未发布的草稿对学生可见');
    check(captures===36 && !issues.length,'截图或资源异常');
    return 'PC05-C 四会话、教师双标签、双主题六尺寸 '+captures+' 张。签到抢答、快答、提问、复核与 2000 字上限、未发布隔离、收藏、冲突取舍、取消与保存并下课、自测预填、历史读取失败重试、师生往期原课次及版本、第二节下课并进入巩固组卷、第三节待审补签拦截与仅下课保稿通过。模拟断网、503、复盘和下课均在写入后丢包并重试，重查课次且未重复发布。';
  } catch(error) {
    throw Error('PC05-C · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/)?.[0]);
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
}
