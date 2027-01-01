async page => {
  // prepareAttendance builds a throwaway school for this test. No Android device
  // or physical projector is implied by mobile viewports and a public popup.
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const browser = page.context().browser();
  const base = 'output/playwright/pc-restoration/PC08-B/live/';
  const contexts = [], issues = [], shots = new Set(), credentials = new Map();
  const field = (p, name) => p.getByLabel(name, { exact:true });
  const button = (p, name) => p.getByRole('button', { name, exact:true });
  const head = p => p.locator('.pc-head');
  const latest = state => state.activity.rounds.at(-1);
  const answers = ['并联的两条支路连接同一对节点。','两端电位差相同，所以电压相等。'];
  const prompt = '并联的两条支路，\n电压有什么关系？\n请说明理由。';
  let stage, action, theme, teacher, lessonId;
  const check = (ok, label) => { if (!ok) { action = label; throw Error(); } };
  const click = (p, name) => { action='点击'+name; return button(p,name).click(); };
  const tool = name => click(teacher.locator('.ia-tools'),name);
  async function login(account, width, height) {
    const context = await browser.newContext({ viewport:{width,height}, reducedMotion:'reduce' });
    contexts.push(context);
    const p = await context.newPage();
    p.setDefaultTimeout(18000);
    p.on('pageerror', () => issues.push('页面异常'));
    p.on('response', res => {
      if (new URL(res.url()).pathname.startsWith('/assets/') && res.status() >= 400) issues.push('资源异常');
    });
    await p.goto(origin);
    await p.getByText('Wi-Fi 联测 · 仅限临时密码账号',{exact:true}).waitFor();
    check(!await p.getByRole('button',{name:/手机号登录|扫码登录|忘记密码/}).count(),'联测出现不可用的登录方式');
    if (theme==='studio') await click(p,'切换外观');
    if (!credentials.has(account)) {
      const reply=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':account}});
      check(reply.ok(),'隔离身份未准备');
      credentials.set(account,await reply.text());
    }
    await field(p,'账号').fill(account);
    await field(p,'密码').fill(credentials.get(account));
    await field(p,'已阅读并同意体验须知').check();
    await click(p,'登录');
    await p.locator('main[data-state="signed-in"][data-theme="'+theme+'"]').waitFor();
    return p;
  }
  async function read(p,path,run) {
    const [res]=await Promise.all([
      p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST'), run(),
    ]);
    check(res.ok() && res.headers()['cache-control']==='no-store',path+' 响应异常 '+res.status());
    return res.json();
  }
  async function act(p,name,endpoint='interact',root=p) {
    const data=await read(p,'/lessons/'+endpoint,()=>click(root,name));
    check(data.id && (!lessonId || data.id===lessonId) && data.version>0,'课次不一致');
    if (p!==teacher) check(!('code' in data || 'roster' in data),'学生读取到教师专属字段');
    return data;
  }
  const command = name => act(teacher,name,'command');
  const sync = async (p,data) => {
    action='同步课堂';
    await p.bringToFront();
    await p.waitForFunction(v=>Number(document.querySelector('.ls-room')?.dataset.version)>=v,data.version);
  };
  async function openLesson(p) {
    await p.bringToFront();
    const course='电路原理 · 电气 2401';
    if (p===teacher) {
      await read(p,'/academic/catalog',()=>click(p.getByRole('navigation',{name:'主导航'}),'我的课程'));
      await field(p,'搜索课程').fill('电气 2401');
      await read(p,'/academic/catalog',()=>click(p,'搜索'));
      await read(p,'/academic/detail',()=>click(p.locator('.pc-catalog'),course));
      await p.locator('.pc-class-hub[data-ready=true]').waitFor();
      return act(p,'开始上课','start',p.locator('.ls-entry'));
    }
    await click(p,'查看全部课程');
    await p.getByRole('heading',{name:'全部课程',exact:true}).waitFor();
    await click(p,course);
    await p.getByRole('heading',{name:'课程详情',exact:true}).waitFor();
    return act(p,'进入课堂','detail');
  }
  async function inspect(screen,mode,value) {
    action='核对公开窗口 '+mode;
    await screen.waitForFunction(({mode,value,theme})=>{
      const b=document.body, text=document.querySelector('[data-projection-value]')?.textContent;
      return b.dataset.theme===theme && b.dataset.mode===mode && (mode==='idle'
        ? b.dataset.until==='0' && b.textContent.includes('等待投影') && !document.querySelector('[data-quiz]') &&
          !b.textContent.replace(/\s/g,'').includes(value.replace(/\s/g,''))
        : Number(b.dataset.until)>Date.now() && text===value);
    },{mode,value,theme});
    const safe=await screen.evaluate(answers=>{
      const s=document.body.textContent;
      return !window.opener && !document.querySelector('input,textarea,form,.ls-room,[data-state="signed-in"]') &&
        !performance.getEntriesByType('resource').some(r=>/^\/(auth|lessons|academic|agent|community|grades|materials|papers)\//.test(new URL(r.name).pathname)) &&
        !/林清晏|谢明川|沈知行|程墨|周明远|202401|电气\s*2401|电路原理|签到名单|学生回答|成绩|消息中心/.test(s) &&
        !answers.some(secret=>s.includes(secret));
    },answers);
    check(safe && screen.url()==='about:blank','公开字段或窗口隔离异常');
  }
  async function shot(p,key) {
    action='采集 '+key;
    const file=(theme==='studio'?'opal-':'sunny-')+key;
    check(!shots.has(file),'重复采集');
    await p.bringToFront();
    await p.mouse.move(0,0);
    await p.locator('main > .message').waitFor({state:'hidden'});
    await p.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);});
    check(await p.evaluate(()=>!document.querySelector('[data-lesson-code],.edu-code,code,input[type=password],input[aria-label="四位签到口令"],body[data-mode="code"]') &&
      document.documentElement.scrollWidth<=innerWidth+1), '拒绝采集敏感字段或溢出界面 '+key);
    await p.screenshot({path:base+file+'.png',animations:'disabled',caret:'hide'});
    shots.add(file);
  }
  async function run() {
    stage='独立登录';
    lessonId=undefined;
    teacher=await login('teacher01',1440,900);
    const a=await login('student01',390,844), b=await login('student03',360,800);
    const t=teacher;
    stage='开课和公开窗口';
    const start=await openLesson(t);
    lessonId=start.id;
    check(start.present===0 && /^\d{4}$/.test(start.code),'初始出勤异常');
    const [screen]=await Promise.all([t.waitForEvent('popup'), click(head(t),'投影口令')]);
    screen.on('pageerror',()=>issues.push('投影脚本异常'));
    screen.setDefaultTimeout(16000);
    await screen.setViewportSize({width:1920,height:1080});
    await t.bringToFront();
    await inspect(screen,'code',start.code);
    const changed=await command('更换口令');
    check(changed.code!==start.code && /^\d{4}$/.test(changed.code),'口令未更新');
    await inspect(screen,'idle',start.code);
    await click(head(t),'投影口令');
    await inspect(screen,'code',changed.code);
    stage='旧口令失效';
    for (const p of [a,b]) check((await openLesson(p)).status==='absent','课堂预填签到');
    const pin=p=>field(p,'四位签到口令');
    await pin(a).fill(start.code);
    const [denied]=await Promise.all([
      a.waitForResponse(r=>r.url()===origin+'/lessons/check-in'),click(a,'确认签到'),
    ]);
    check(denied.status()===400 && (await denied.json()).code==='CHECKIN_CODE','旧口令通过');
    await a.getByRole('alert').filter({hasText:'口令不正确'}).waitFor();
    stage='两人签到与离线恢复';
    for (const [i,p] of [a,b].entries()) {
      await pin(p).fill(changed.code);
      if (p===b) {
        await b.context().setOffline(true);
        try {
          await Promise.all([
            b.waitForEvent('requestfailed',r=>r.url()===origin+'/lessons/check-in'),click(b,'确认签到'),
          ]);
          await b.getByRole('alert').waitFor();
          check(await pin(b).inputValue()===changed.code,'断线口令丢失');
        } finally {await b.context().setOffline(false);}
      }
      const signed=await act(p,'确认签到','check-in');
      check(signed.present===i+1 && signed.status==='present','签到人数不符');
      await sync(t,signed);
      await t.locator('[data-present="'+(i+1)+'"]').first().waitFor();
    }
    const closed=await command('关闭签到');
    check(closed.present===2 && !closed.code,'签到未关闭');
    await inspect(screen,'idle',changed.code);
    await shot(screen,'standby');
    await t.bringToFront();
    stage='举手抢答、教师批准与学生确认';
    await tool('互动');
    for (const p of [a,b]) { await sync(p,closed); await click(p,'互动'); }
    const hand=await act(t,'开始抢答');
    await sync(a,hand);
    await sync(t,await act(a,'举手抢答'));
    await sync(a,await act(t,'批准抢答 林清晏'));
    const confirmed=await act(a,'确认回答');
    check(latest(confirmed).responses.some(r=>r.status==='confirmed'),'抢答确认未保存');
    await sync(t,confirmed);
    await act(t,'林清晏 本轮设为 2 分');
    const evaluated=await act(t,'思路清晰');
    check(latest(evaluated).responses.some(r=>r.points===2 && r.label==='思路清晰'),'抢答评价有误');
    await shot(t,'hand');
    await act(t,'结束抢答');
    stage='教师快问与投影授权';
    await tool('快问');
    await field(t,'快问题面').fill(prompt);
    const quiz=await act(t,'发出快问');
    const project=async()=>{
      await t.bringToFront();
      await click(head(t),'投影题面');
      await button(t.getByRole('dialog'),'确认投影').waitFor();
      await inspect(screen,'idle',prompt);
      await click(t.getByRole('dialog'),'确认投影');
      await inspect(screen,'quiz',prompt);
    };
    await project();
    stage='教师断线与重新确认投影';
    await t.context().setOffline(true);
    try {
      await inspect(screen,'idle',prompt);
      await button(t,'重连').waitFor();
    } finally {await t.context().setOffline(false);}
    await button(t,'重连').waitFor({state:'hidden'});
    await project();
    stage='学生快答与投影隔离';
    for (const [i,p] of [a,b].entries()) {
      await sync(p,quiz);
      await click(p,'快答');
      await field(p,'我的回答').fill(answers[i]);
      await shot(p,'student-'+(i+1));
      const reply=await act(p,'提交快答');
      check(latest(reply).responses.length===1 && latest(reply).responses[0].answer===answers[i] &&
        !JSON.stringify(reply).includes(answers[1-i]),'学生快答串人');
      await sync(t,reply);
      await t.getByText(answers[i],{exact:true}).waitFor();
      await inspect(screen,'quiz',prompt);
    }
    await shot(screen,'quiz');
    stage='收卷和加分';
    await t.bringToFront();
    const collection=await act(t,'收卷');
    check(latest(collection).closedAt && latest(collection).count===2,'收卷不完整');
    await inspect(screen,'idle',prompt);
    const graded=await act(t,'加分 林清晏');
    const correct=data=>latest(data).responses.some(r=>r.answer===answers[0] && r.points===1) &&
      latest(data).responses.some(r=>r.answer===answers[1] && r.points===0);
    check(correct(graded),'快答分数异常');
    await shot(t,'grading');
    stage='下课与归档';
    await click(head(t),'下课');
    const ended=await command('仅下课');
    check(ended.endedAt && ended.present===2 && correct(ended),'下课结果不完整');
    await inspect(screen,'idle',prompt);
    for(const p of [a,b]) {
      await sync(p,ended);
      await p.getByText('课堂已结束',{exact:true}).first().waitFor();
      check(!await button(p,'修改快答').count(),'下课后仍可改答');
    }
    await t.bringToFront();
    await tool('复盘');
    await click(t.locator('.pcc-main'),'往期复盘');
    const records=t.getByRole('button',{name:/^查看课堂记录/});
    const archived=await read(t,'/lessons/detail',()=>records.first().click());
    check(archived.id===lessonId && archived.endedAt===ended.endedAt && archived.present===2 &&
      correct(archived) && archived.activity.rounds.some(r=>r.kind==='hand' &&
        r.responses.some(x=>x.points===2 && x.label==='思路清晰')),'归档课次或评分异常');
    await t.locator('.ptj-detail').waitFor();
    await shot(t,'archive');
    for (const c of contexts.splice(0)) await c.close();
    return lessonId;
  }
  try {
    theme='sunny';
    const first=await run();
    theme='studio';
    const second=await run();
    check(first!==second && shots.size===14 && !issues.length,'课次、截图或静态资源异常');
    return 'PC08-B 浏览器课堂联测通过。Chrome '+browser.version()+'，教师 1440×900、学生 390×844 和 360×800、独立公共窗口 1920×1080。晴日与光序分别开课，换码及旧码拒绝、签到 0→1→2、学生断线重试、举手批准与确认、抢答评价、教师快问、教师断线清屏和重新授权、两人快答与公开字段隔离、收卷清屏、加分、下课及归档读回通过。14 张无口令截图。';
  } catch(error) {
    // Do not surface Playwright traces, form values or passcodes.
    throw Error('PC08-B live · '+theme+' · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/)?.[0]);
  } finally {
    credentials.clear();
    await Promise.all(contexts.map(c=>c.close()));
  }
}
