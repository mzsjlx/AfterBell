async page => {
  // Only the two isolated identities of the disposable prepareAttendance school.
  const {origin,hostname}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview required');
  const root='output/playwright/pc-restoration/PC08-A/run/PC05-D/shots/';
  const original=[1672,941];
  const sizes=[original,[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const contexts=[],issues=[];
  let stage='准备',action='',captures=0;
  const check=(ok,label)=>{ if(!ok){action=label;throw Error();} };
  const field=(p,name)=>p.getByLabel(name,{exact:true});
  const button=(p,name)=>p.getByRole('button',{name,exact:true});
  const click=(p,name)=>{action='点击'+name;return button(p,name).click();};
  const header=p=>p.locator('.pc-head');
  const dialog=p=>p.getByRole('dialog');
  const tool=(p,name)=>click(p.locator('.ia-tools'),name);
  async function read(p,path,run) {
    const [response]=await Promise.all([
      p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST'),run(),
    ]);
    check(response.ok(),'接口异常 '+path);
    return response.json();
  }
  const lesson=(p,endpoint,name)=>read(p,'/lessons/'+endpoint,()=>click(p,name));
  const command=(p,name)=>lesson(p,'command',name);
  const submit=(p,name)=>lesson(p,'interact',name);
  async function sync(p,state) {
    action='等待课堂更新';
    await p.bringToFront();
    await p.waitForFunction(v=>Number(document.querySelector('.pc-room')?.dataset.version)>=v,state.version);
  }
  async function login(account) {
    const context=await page.context().browser().newContext({
      viewport:{width:1440,height:900},reducedMotion:'reduce',
    });
    contexts.push(context);
    const p=await context.newPage();
    p.setDefaultTimeout(16000);
    p.on('pageerror',()=>issues.push('课堂脚本异常'));
    p.on('response',r=>{
      if(new URL(r.url()).pathname.startsWith('/assets/') && r.status()>=400) issues.push('静态资源失效');
    });
    await p.goto(origin);
    await click(p,'密码登录');
    const inbox=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':account}});
    check(inbox.ok(),'虚构身份未创建');
    await field(p,'账号').fill(account);
    await field(p,'密码').fill(await inbox.text());
    await field(p,'已阅读并同意体验须知').check();
    await field(p,'这是我的个人设备').check();
    await click(p,'登录');
    await p.locator('main[data-state="signed-in"]').waitFor();
    return p;
  }
  async function enter(p,teacher=false) {
    await p.bringToFront();
    await read(p,'/academic/catalog',()=>click(p.getByRole('navigation',{name:'主导航'}),'我的课程'));
    if(teacher) {
      await field(p,'搜索课程').fill('电气 2401');
      await read(p,'/academic/catalog',()=>click(p,'搜索'));
    }
    await read(p,'/academic/detail',()=>click(p.locator('.pc-catalog'),'电路原理 · 电气 2401'));
    if(teacher) await p.locator('.pc-class-hub[data-ready=true]').waitFor();
    return read(p,teacher?'/lessons/start':'/lessons/detail',()=>click(p.locator('.ls-entry'),teacher?'开始上课':'进入课堂'));
  }
  async function popup(t,open) {
    const [win]=await Promise.all([t.waitForEvent('popup'),open()]);
    win.setDefaultTimeout(14000);
    win.on('pageerror',()=>issues.push('投影脚本异常'));
    await t.bringToFront();
    return win;
  }
  const answer='每个周期的净能量变化为零，这是学生自己的回答。';
  async function inspect(win) {
    action='核对公开窗口';
    check(win.url()==='about:blank','投影未使用独立空白文档');
    const safe=await win.evaluate(secret=>{
      const body=document.body.textContent;
      const requests=performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname);
      return !window.opener && !document.querySelector('input,textarea,form,.ls-room,[data-state="signed-in"]') &&
        !requests.some(path=>/^\/(auth|lessons|academic|agent|community|grades|materials|papers)\//.test(path)) &&
        !/林清晏|谢明川|沈知行|程墨|周明远|铃后演示大学|202401|电气\s*2401|电路原理|签到名单|学生回答|个人成绩|消息中心/.test(body) &&
        !body.includes(secret);
    },answer);
    check(safe,'公开窗口出现非公开字段、业务请求或教师窗口引用');
  }
  async function live(win,mode,value) {
    action='等待公开内容 '+mode;
    await win.waitForFunction(({mode,value})=>{
      const node=document.querySelector('[data-projection-value]');
      return document.body.dataset.mode===mode && node?.textContent===value &&
        (mode!=='quiz'||document.querySelector('[data-quiz]')?.textContent===value);
    },{mode,value});
    const life=await win.evaluate(()=>Number(document.body.dataset.until)-Date.now());
    check(life>0 && life<=7500,'公开内容未设置有效期限');
    await inspect(win);
  }
  async function idle(win,previous) {
    action='等待清屏';
    await win.getByText('等待投影',{exact:true}).first().waitFor();
    await win.waitForFunction(()=>document.body.dataset.mode==='idle' && document.body.dataset.until==='0');
    check(!await win.locator('[data-quiz]').count() &&
      !await win.evaluate(value=>document.body.textContent.replace(/\s/g,'').includes(value.replace(/\s/g,'')),previous),
      '清屏后仍保留上次课堂内容');
    await inspect(win);
  }
  async function shoot(t,win,name,value) {
    const all=name==='code'||name==='quiz';
    const mode=name==='long'?'quiz':name;
    for(const theme of ['sunny','studio']) {
      await t.bringToFront();
      if(await t.locator('.online-pc').getAttribute('data-theme')!==theme) await click(header(t),'切换外观');
      action='同步投影外观 '+name+' '+theme;
      await win.locator('body[data-theme="'+theme+'"][data-mode="'+mode+'"]').waitFor();
      await win.bringToFront();
      for(const [width,height] of all?sizes:[original]) {
        await win.setViewportSize({width,height});
        action='核对布局 '+name+' '+theme+' '+width;
        const fits=await win.evaluate(async()=>{
          await document.fonts.ready;
          await Promise.all([...document.images].map(img=>img.decode()));
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const doc=document.documentElement;
          const elements=[...document.querySelectorAll('[data-projection-title],[data-projection-value]')];
          return doc.scrollWidth<=innerWidth+1 && doc.scrollHeight<=innerHeight+1 &&
            elements.every(el=>{
              const box=el.getBoundingClientRect();
              return box.left>=-1 && box.right<=innerWidth+1 && box.top>=-1 && box.bottom<=innerHeight+1 &&
                el.scrollWidth<=el.clientWidth+2 && el.scrollHeight<=el.clientHeight+2;
            });
        });
        if(!fits) {
          const sizes=await win.evaluate(()=>[document.documentElement,...document.querySelectorAll('[data-projection-title],[data-projection-value]')].map(el=>{
            const {x,y,right,bottom}=el.getBoundingClientRect();
            return [x,y,right,bottom,el.clientWidth,el.scrollWidth,el.clientHeight,el.scrollHeight].map(Math.round).join('/');
          }));
          check(false,action+' 越界或截断 '+sizes.join(' '));
        }
        if(name==='quiz') {
          const rows=await win.locator('[data-quiz]').evaluate(el=>{
            const range=document.createRange();
            range.selectNodeContents(el);
            return new Set(Array.from(range.getClientRects()).filter(r=>r.width>0).map(r=>Math.round(r.top))).size;
          });
          check(rows===3,action+' 三行原稿被重新折行');
        }
        if(mode==='idle') await idle(win,value);
        else await live(win,mode,value);
        const file=(theme==='sunny'?'sunny-':'opal-')+name+(width===original[0]?'':'-'+width)+'.png';
        // Match PC05-A: inspect the live digits, but capture only a confirmed
        // different example. A tabular typeface keeps the original metrics.
        const sample=value==='4829'?'7246':'4829';
        const mask=mode==='code' && await win.addStyleTag({content:
          '[data-projection-value]{color:transparent!important;-webkit-text-stroke-color:transparent!important}'+
          '[data-projection-value]::after{position:absolute;inset:0;color:var(--ink);-webkit-text-stroke-color:currentColor;content:"'+sample+'"}'
        });
        try {
          if(mask) check(await win.locator('[data-projection-value]').evaluate((el,sample)=>
            getComputedStyle(el).color==='rgba(0, 0, 0, 0)' &&
            getComputedStyle(el,'::after').content===JSON.stringify(sample) && sample!==el.textContent,sample),'口令脱敏失败');
          await win.screenshot({path:root+file,animations:'disabled'});
        } finally { if(mask) await mask.evaluate(el=>el.remove()); }
        captures++;
      }
    }
    await t.bringToFront();
  }
  async function review(t,prompt) {
    await t.bringToFront();
    const n=t.context().pages().length;
    await click(header(t),'投影题面');
    await button(dialog(t),'确认投影').waitFor();
    check(t.context().pages().length===n,'核对前已打开题面窗口');
    check((await dialog(t).textContent()).includes(prompt),'教师没有看到完整待投题面');
  }
  try {
    stage='师生虚构身份登录与开课';
    const t=await login('teacher01'),a=await login('student01');
    const start=await enter(t,true);
    check(/^\d{4}$/.test(start.code),'未收到四位口令');
    const codeButton=()=>click(header(t),'投影口令');
    stage='窗口被拦截';
    await t.evaluate(()=>{
      const open=window.open;
      window.open=()=>{window.open=open;return null;};
    });
    await codeButton();
    await t.getByText('请允许此站点打开投影窗口').waitFor();
    check(t.context().pages().length===1,'被拦截后意外出现独立窗口');

    stage='独立保护脚本加载失败';
    // Prevent the watchdog from starting before the popup receives any content.
    await t.evaluate(()=>{
      const open=window.open;
      window.open=function(...args) {
        window.open=open;
        const win=open.apply(window,args);
        const head=win.document.head;
        const append=head.append.bind(head);
        head.append=(...nodes)=>{
          for(const node of nodes) if(node.tagName==='SCRIPT' && node.src.includes('projection-watch'))
            node.src='data:text/javascript,void%200';
          append(...nodes);
        };
        return win;
      };
    });
    const failed=await popup(t,codeButton);
    await t.getByText('投影保护未就绪，请重试').waitFor();
    await idle(failed,start.code);
    await failed.close();

    stage='签到口令双主题七尺寸、暂停、关闭与重开';
    const code=await popup(t,codeButton);
    await live(code,'code',start.code);
    await shoot(t,code,'code',start.code);
    await click(t,'暂停投影');
    await idle(code,start.code);
    await shoot(t,code,'idle',start.code);
    await click(t,'投影预览');
    await live(code,'code',start.code);
    check(t.context().pages().length===2,'预览没有复用已打开的窗口');
    await code.keyboard.press('Escape');
    await idle(code,start.code);
    await code.close();
    // Hold the guard's ready notification until the code changes. The pending
    // projection must not flash the obsolete slide even after the guard loads.
    stage='保护脚本就绪前换码';
    await t.evaluate(()=>{
      const open=window.open;
      window.open=function(...args){
        window.open=open;
        const win=open.apply(window,args);
        const head=win.document.head, append=head.append.bind(head);
        head.append=(...nodes)=>{
          for(const node of nodes) if(node.tagName==='SCRIPT' && node.src.includes('projection-watch')) {
            const notify=node.onload;
            node.onload=()=>{window.releaseProjectionGuard=()=>notify.call(node);};
          }
          append(...nodes);
        };
        return win;
      };
    });
    const late=await popup(t,codeButton);
    await t.waitForFunction(()=>!!window.releaseProjectionGuard);
    await idle(late,start.code);
    const swap=await command(t,'更换口令');
    await sync(t,swap);
    await t.evaluate(()=>{window.releaseProjectionGuard();delete window.releaseProjectionGuard;});
    await late.bringToFront();
    await late.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await idle(late,start.code);
    check(!(await late.locator('body').textContent()).includes(swap.code),'迟到的保护信号自动公开新口令');
    await late.close();
    const reopened=await popup(t,codeButton);
    await live(reopened,'code',swap.code);
    stage='换码须重新授权，学生使用新口令签到';
    const rotated=await command(t,'更换口令');
    check(rotated.code && rotated.code!==swap.code,'口令未更换');
    await idle(reopened,swap.code);
    check(!(await reopened.locator('body').textContent()).includes(rotated.code),'自动公开了新口令');
    await codeButton();
    await live(reopened,'code',rotated.code);
    const student=await enter(a);
    check(student.id===start.id && !('code' in student || 'roster' in student),'学生数据或课次错误');
    await field(a,'四位签到口令').fill(rotated.code);
    const present=await lesson(a,'check-in','确认签到');
    check(present.status==='present','新口令签到失败');
    await sync(t,present);
    await live(reopened,'code',rotated.code);
    const closed=await command(t,'关闭签到');
    check(closed.present===1 && !closed.code,'关闭签到失败');
    await idle(reopened,rotated.code);
    await reopened.close();

    stage='题面必须经教师核对后公开';
    const prompt='在正弦稳态下，\n纯电感两端有电压，也有电流，\n为什么它的平均功率为零？';
    await tool(t,'快问');
    await field(t,'快问题面').fill(prompt);
    const sent=await submit(t,'发出快问');
    check(sent.activity.rounds.at(-1)?.prompt===prompt,'服务器未保留原题面换行');
    await review(t,prompt);
    await click(dialog(t),'取消');
    await dialog(t).waitFor({state:'hidden'});
    check(t.context().pages().length===1,'取消后仍打开了投影');
    await review(t,prompt);
    const quiz=await popup(t,()=>click(dialog(t),'确认投影'));
    await live(quiz,'quiz',prompt);
    stage='快答投影、实交回答与收卷清屏';
    await sync(a,sent);
    await tool(a,'快答');
    await field(a,'我的回答').fill(answer);
    const replied=await submit(a,'提交快答');
    await sync(t,replied);
    await t.getByText(answer,{exact:true}).waitFor();
    await live(quiz,'quiz',prompt);
    await shoot(t,quiz,'quiz',prompt);
    const collected=await submit(t,'收卷');
    check(collected.activity.rounds.at(-1)?.closedAt && collected.activity.rounds.at(-1).count===1,'新回答未随收卷保留');
    await idle(quiz,prompt);
    check(!await button(header(t),'投影题面').count(),'收卷后仍能投出已结束题面');

    stage='第二轮长题面与独立窗口断网';
    const longPrompt=[
      '一只实际线圈可以等效为电阻 R 与理想电感 L 串联。将它接到正弦交流电源上，电源电压有效值为 220 V，频率为 50 Hz。测得电流有效值为 2 A，电流滞后电压 60°。忽略导线电阻，假定线圈温度不变。',
      '（1）画出等效电路。以电流为参考相量，在同一张图上标出电阻电压、电感电压和电源电压，说明各相量之间的几何关系。',
      '（2）计算线圈的阻抗模、电阻、电感及功率因数。写出电压与电流的瞬时表达式，注明你选取的时间起点。',
      '（3）分别求出一个周期内电阻与理想电感吸收的平均功率。结合瞬时功率的正负，说明磁场储能在哪些区间增加，哪些区间减少。电感两端的电压与通过它的电流都不为零时，它的平均功率为什么仍然为零？',
      '（4）保持电源电压有效值不变，将频率提高到 100 Hz。判断电流、相位差及有功功率如何变化，并计算新的数值。假如仅依据电流大小变化来判断耗电情况，可能会忽略什么条件？',
      '（5）最后，请用能量守恒解释线圈从电源吸收的能量去了哪里，并说明在实际测量中，仪表精度和温度变化可能对结论产生怎样的影响。',
      '作答要求：请保留必要的推导过程，所有计算结果均标注单位，并用一句话概括理想电感与实际线圈的主要区别。',
    ].join('\n');
    await click(t,'新问题');
    await field(t,'快问题面').fill(longPrompt);
    const second=await submit(t,'发出快问');
    check(second.activity.rounds.at(-1)?.prompt===longPrompt && longPrompt.length===500,'长题正文或换行丢失');
    await idle(quiz,prompt);
    await review(t,longPrompt);
    await click(dialog(t),'确认投影');
    await live(quiz,'quiz',longPrompt);
    await shoot(t,quiz,'long',longPrompt);
    await quiz.bringToFront();
    for(const [width,height] of [[1024,640],...sizes]) {
      await quiz.setViewportSize({width,height});
      const fits=await quiz.locator('[data-quiz]').evaluate(async el=>{
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        return el.scrollWidth<=el.clientWidth+2 && el.scrollHeight<=el.clientHeight+2;
      });
      check(fits,'长题未完整显示 '+width+'×'+height);
    }
    await t.bringToFront();
    await t.context().setOffline(true);
    try {
      await idle(quiz,longPrompt);
      await button(t,'重连').waitFor();
    } finally {await t.context().setOffline(false);}
    await button(t,'重连').waitFor({state:'hidden'});
    await idle(quiz,longPrompt);

    stage='通信停滞时独立窗口超时清屏';
    await review(t,longPrompt);
    await click(dialog(t),'确认投影');
    await live(quiz,'quiz',longPrompt);
    // Stall only the teacher's subscription. No offline event or error response
    // reaches the app. The public document must invalidate the last snapshot.
    const watch=origin+'/lessons/watch';
    let resume;
    const gate=new Promise(resolve=>{resume=resolve;});
    const hold=async route=>{await gate;await route.continue();};
    await t.route(watch,hold);
    try {
      await Promise.all([t.waitForRequest(watch),t.evaluate(()=>window.dispatchEvent(new Event('online')))]);
      await quiz.bringToFront();
      await idle(quiz,longPrompt);
      check(!await button(t,'重连').count(),'未验证无断网事件的独立清屏');
    } finally {
      const restored=t.waitForResponse(r=>r.url()===watch && r.ok());
      resume();
      await restored;
      await t.unroute(watch,hold);
    }
    await idle(quiz,longPrompt);
    stage='重新核对后投影、下课清屏';
    await review(t,longPrompt);
    await click(dialog(t),'确认投影');
    await live(quiz,'quiz',longPrompt);
    await click(header(t),'下课');
    const ended=await command(t,'仅下课');
    check(ended.id===start.id && ended.endedAt && ended.activity.rounds.every(r=>r.closedAt),'下课未结束进行中的题目');
    await idle(quiz,longPrompt);
    check(!await button(header(t),'投影口令').count() && !await button(header(t),'投影题面').count(),'下课后仍有投影入口');
    check(captures===32 && !issues.length,'截图或静态资源异常');
    return 'PC05-D 师生两会话与独立公开窗口，双主题七尺寸 32 张。拦截、保护脚本未启动及迟到、暂停、Esc、关闭重开、换码后新码签到、教师取消及确认、学生快答与公开字段隔离、收卷、500 字长题、断网重连、订阅停滞超时清屏及下课清屏通过。';
  } catch(error) {
    throw Error('PC05-D · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/)?.[0]);
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
}
