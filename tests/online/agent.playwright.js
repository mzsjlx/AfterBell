async page => {
  const { origin, hostname } = new URL(page.url());
  if (hostname !== '127.0.0.1') throw Error('Local preview only');
  const contexts = [], issues = [], events = [];
  let stage = '登录', step = '';
  const check = (ok, reason) => {
    if (!ok) { step = reason; throw Error(); }
  };
  const size = width => ({ width, height: ({ 320: 660, 390: 844, 1024: 768, 1440: 960 })[width] });
  const button = (tab, name) => tab.getByRole('button', { name, exact: true });
  const field = (tab, name) => tab.getByLabel(name, { exact: true });
  const show = (tab, value) => {
    step = '显示 ' + value;
    return tab.getByText(value, { exact: true }).first().waitFor();
  };
  const click = (tab, name) => {
    step = '点击 ' + name;
    return button(tab, name).click();
  };
  const fill = (tab, name, value) => {
    step = '填写 ' + name;
    return field(tab, name).fill(value);
  };
  const takeProof = async identity => {
    const inbox = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': identity } });
    check(inbox.ok(), '未收到临时测试身份');
    return inbox.text();
  };
  const login = async (identity, widths) => {
    const proof = await takeProof(identity);
    const tabs = [];
    for (const [width, studio] of widths) {
      const context = await page.context().browser().newContext({ viewport: size(width), reducedMotion: 'reduce' });
      contexts.push(context);
      const tab = await context.newPage();
      tab.setDefaultTimeout(15000);
      tab.on('pageerror', () => issues.push('页面脚本异常'));
      tab.on('request', request => {
        const url = new URL(request.url());
        if (/^\/(auth|academic|materials|lessons|papers|grades|community|agent)\//.test(url.pathname) && (url.origin !== origin || url.search))
          issues.push('业务请求跨来源或带查询参数');
      });
      tab.on('response', response => {
        const path = new URL(response.url()).pathname;
        if (!/^\/(materials|papers|lessons|grades|community|agent)\//.test(path)) return;
        events.push(path.split('/').at(-1) + ' ' + response.status());
        if (events.length > 7) events.shift();
        if (path.startsWith('/agent/') && response.ok() && response.headers()['cache-control'] !== 'no-store')
          issues.push('小铃响应允许缓存');
      });
      await tab.goto(origin);
      await click(tab, '密码登录');
      if (studio) await tab.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
      await fill(tab, '账号', identity);
      await fill(tab, '密码', proof);
      await field(tab, '已阅读并同意体验须知').check();
      await click(tab, '登录');
      await tab.locator('main[data-state="signed-in"][data-theme="' + (studio ? 'studio' : 'sunny') + '"]').waitFor();
      tabs.push(tab);
    }
    return tabs;
  };
  const shot = async (tab, name, width) => {
    step = '截图 ' + name;
    await tab.setViewportSize(size(width));
    await tab.mouse.move(0, 0);
    await tab.locator('main > .message').waitFor({ state: 'hidden' });
    const fits = await tab.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
      return document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('button,select,textarea,input')].filter(el => el.offsetWidth).every(el => {
          const box = el.getBoundingClientRect();
          return box.left >= -1 && box.right <= innerWidth + 1;
        });
    });
    check(fits, name + ' 在 ' + width + 'px 横向溢出');
    check(!await tab.locator('[data-lesson-code],.edu-code,code,input[type=password]').count(), '拒绝拍摄敏感字段');
    const overlay = await tab.getByRole('dialog').count() > 0;
    await tab.screenshot({ path: 'output/playwright/p10-agent-' + name + '-' + width + '.png', fullPage: !overlay, animations: 'disabled' });
  };
  const perform = async (tab, action, trigger) => {
    const path = action.startsWith('/') ? action : '/agent/' + action;
    const [response] = await Promise.all([
      tab.waitForResponse(r => r.url() === origin + path && r.request().method() === 'POST' &&
        !r.request().postDataJSON()?.alertsOnly),
      typeof trigger === 'string' ? click(tab, trigger) : trigger(),
    ]);
    check(response.ok(), action + ' 返回 ' + response.status());
    return response;
  };
  const read = async (tab, action, trigger) => (await perform(tab, action, trigger)).json();
  // Independently read back the signed-in user’s visible assignments and conversations.
  const api = (tab, path, body = {}) => {
    step = path;
    return tab.evaluate(async ({ path, body }) => {
      const me = await (await fetch('/auth/me')).json();
      const response = await fetch(path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json', 'X-CSRF-Token': me.csrf,
          'X-Workspace-Id': me.user.active.workspaceId, 'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw Error(path);
      return response.json();
    }, { path, body });
  };
  try {
    const [t] = await login('teacher01', [[1440, true]]);
    const [s] = await login('student01', [[390, false]]);
    t.on('dialog', dialog => dialog.accept());
    s.on('dialog', dialog => dialog.accept());
    const first = '电气 2401', second = '自动化 2402';
    const workbench = async tab => {
      await click(tab.viewportSize().width < 1024 ? tab : tab.locator('.edu-board'),'小铃');
      if(tab.viewportSize().width<1024){
        await field(tab,'给小铃发消息').waitFor();
        check(!await tab.locator('.bell-choices button').count(),'手机小铃首屏不应展开提问');
        await click(tab,'常用提问');
        check(await tab.locator('.bell-choices button').count()===3,'手机未直达小铃提问');
        if (await field(tab,'当前教学班').count()) await field(tab,'当前教学班').waitFor();
        await click(tab,'常用提问');
        await click(tab,'小铃菜单');
        await field(tab,'搜索对话').waitFor();
        check(!await field(tab,'当前教学班').count(),'抽屉出现班级选择');
        await tab.getByRole('button',{name:'对话历史',exact:true}).waitFor();
        await tab.keyboard.press('Escape');
        await click(tab,'小铃菜单');
      }
      const result = await read(tab,'context','小铃工作台');
      const selected = result.groups.find(g=>g.name===first);
      check(selected && result.mode==='template', '找不到测试班级或未采用本地模板');
      if(tab.viewportSize().width>=1024) {
        await click(tab,'小铃菜单');
        const picker=field(tab,'当前教学班');
        if(await picker.inputValue()!==selected.id) await picker.selectOption(selected.id);
        else await click(tab,'关闭菜单');
        await tab.locator('.db-drawer').waitFor({state:'hidden'});
      } else await field(tab,'当前教学班').selectOption(selected.id);
      return selected.id;
    };
    stage = '合班课结束前核对实际范围';
    const groupId = await workbench(t);
    const otherId=(await api(t,'/agent/context')).groups.find(g=>g.name===second).id;
    const live=await api(t,'/lessons/start',{groupIds:[groupId,otherId]});
    await click(t,'小铃菜单');
    await click(t,'课堂结束');
    const pending=await read(t,'finish-preview','预览下课');
    check(pending.lessonId===live.id && pending.targets.length===2 && pending.total===4 &&
      !pending.endedAt,'下课预览未覆盖完整合班范围');
    const ended=await read(t,'finish-confirm','确认下课');
    check(ended.lessonId===live.id && ended.status==='completed' && !!ended.endedAt,'未结束目标课堂');
    await click(t,'小铃菜单');
    await click(t,'问小铃');
    stage='使用刚结束的课次为两班拟题';
    await click(t,'小铃菜单');
    await field(t,'任务类型').selectOption('quiz');
    await field(t,'参考来源').selectOption(live.id);
    await click(t,'关闭菜单');
    const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
    await fill(t,'给小铃的要求','请根据这节课拟两道题，发给电气 2401 和自动化 2402，截止时间 '+date+' 20:00。');
    const draft = await read(t,'start','生成草稿');
    check(draft.kind==='quiz' && draft.state==='completed' && draft.versionId && draft.paperId &&
      draft.groupId===groupId, '未保存可审阅的试卷草稿');
    await button(t,'审阅并改题').waitFor();
    await shot(t,'draft',1440);

    stage = '试卷审阅与另存新版本';
    const original = await read(t,'/papers/paper','审阅并改题');
    check(original.versionId===draft.versionId && original.questions.length===2 && !original.assignmentId,
      '题库版本与生成的草稿不符');
    await click(t,'编辑试卷');
    await click(t,'编辑第 1 题');
    const edited = '给节点的三条支路指定参考方向，写出节点电流方程。';
    await fill(t,'第 1 题题干',edited);
    const changed = await read(t,'/papers/save','保存试卷');
    check(changed.paperId===draft.paperId && changed.versionId!==draft.versionId && changed.revision===2 &&
      !changed.assignmentId && changed.questions[0].prompt===edited, '改题后试卷版本错误或提前发放');
    await click(t,'用小铃预览发放');
    await field(t,'选择试卷版本').waitFor();
    check(await field(t,'选择试卷版本').inputValue()===changed.versionId, '未带入最新试卷版本');
    check(await field(t,'选择班级 '+first).isChecked() && await field(t,'选择班级 '+second).isChecked()
      && (await field(t,'截止时间 '+second).inputValue()).startsWith(date+'T20:00'),
      '两班与截止时间未从草稿要求带入');
    check(original.lessonId===live.id,'题库未绑定刚结束的课次');
    const deadline = delta=>new Date(Date.now()+(24+delta)*3600000).toISOString().slice(0,16);
    const deadline1=deadline(1),deadline2=deadline(2);
    await fill(t,'截止时间 '+first,deadline1);
    await fill(t,'截止时间 '+second,deadline2);
    const preview = await read(t,'approval-preview','预览操作');
    check(preview.status==='pending' && preview.versionId===changed.versionId && preview.revision===2 &&
      preview.targets.length===2 && preview.total===4 &&
      preview.targets.some(a=>a.groupId===groupId && a.count===3 && Date.parse(a.dueAt)===Date.parse(deadline1+'+08:00')) &&
      preview.targets.some(a=>a.groupId!==groupId && a.count===1 && Date.parse(a.dueAt)===Date.parse(deadline2+'+08:00')),
      '确认前未核对两个班的学生、截止时间和版本');
    check(!(await api(s,'/papers/tasks')).items.length, '预览阶段已产生作业');
    await button(t,'确认发放').waitFor();
    await shot(t,'approval',1024);

    stage = '丢失两班发卷回执，先查结果';
    let sent, attempts=0;
    const endpoint=origin+'/agent/approval-confirm';
    await t.route(endpoint, async route=>{
      attempts++;
      const response=await route.fetch();
      sent=await response.json();
      await route.abort();
    });
    const receipt=await read(t,'approval-receipt','确认发放');
    await show(t,'作业已发放');
    await t.unroute(endpoint);
    check(attempts===1 && receipt.approvalId===preview.approvalId && receipt.status==='completed' &&
      receipt.assignmentId && sent?.assignmentId===receipt.assignmentId, '确认回包丢失后重复发送或查错回执');
    const list=await api(t,'/papers/catalog');
    const issued=await api(t,'/papers/assignment',{assignmentId:receipt.assignmentId});
    check(list.assignments.length===1 && issued.recipients.length===4 && issued.targets.length===2 &&
      issued.paper.versionId===changed.versionId && issued.paper.questions[0].prompt===edited,
      '两班实际收到的版本、题目或份数有误');
    const incoming=(await api(s,'/papers/tasks')).items;
    check(incoming.length===1 && incoming[0].assignmentId===receipt.assignmentId, '学生端没有收到本人的作业');
    await shot(t,'receipt',390);
    await t.setViewportSize(size(1440));

    stage = '定向私信与班级通知';
    await click(t,'定向私信');
    await field(t,'选择学生 林清晏').check();
    const reminder='请检查电流方程中的方向符号。';
    await fill(t,'消息正文',reminder);
    const planned=await read(t,'approval-preview','预览操作');
    check(planned.total===1 && planned.targets[0].groupId===groupId && planned.kind==='direct',
      '定向私信预览错选');
    await click(t,'返回修改');
    const revised=reminder+' 有疑问可在课后提问。';
    await fill(t,'消息正文',revised);
    const latest=await read(t,'approval-preview','预览操作');
    check(latest.approvalId!==planned.approvalId && !(await api(s,'/community/message-list')).items.some(m=>m.lastText),
      '编辑后未更新审批或预览时已经私信学生');
    await show(t,revised);
    await shot(t,'direct',320);
    const direct=await read(t,'approval-confirm','确认发送');
    check(direct.status==='completed' && direct.total===1, '私信未完成');
    await show(t,'私信已发送');
    const delivery=(await api(s,'/community/message-list')).items.filter(m=>m.lastText===revised);
    check(delivery.length===1 && delivery[0].kind==='direct' && delivery[0].groupId===groupId,
      '私信未按指定学生送达');
    await t.setViewportSize(size(1440));
    await click(t,'班级通知');
    const announcement='本周课堂讨论参考方向。';
    await fill(t,'消息正文',announcement);
    const note=await read(t,'approval-preview','预览操作');
    check(note.kind==='notice' && note.targets.length===1 && note.targets[0].groupId===groupId, '班级通知超出预览范围');
    await read(t,'approval-confirm','确认发送');
    await show(t,'班级通知已发送');
    const notices=(await api(s,'/community/message-list')).items.filter(m=>m.lastText===announcement);
    check(notices.length===1 && notices[0].kind==='class' && notices[0].groupId===groupId, '班级通知未送达');

    stage='仅教师本人的周报授权与暂停、恢复、取消';
    await click(t,'小铃菜单');
    await read(t,'weekly-list','私有周报');
    const weekly=t.locator('.weekly-panel');
    await button(weekly,'授权并开启周报').waitFor();
    check(await button(weekly,'授权并开启周报').isDisabled(),'没有明确授权即可开启周报');
    await weekly.getByRole('checkbox').check();
    await read(t,'weekly-create','授权并开启周报');
    await show(weekly,'已开启');
    await shot(t,'weekly',390);
    await read(t,'weekly-pause','暂停');
    await show(weekly,'已暂停');
    await read(t,'weekly-resume','恢复');
    await show(weekly,'已开启');
    await click(t,'取消计划');
    await read(t,'weekly-cancel','确认取消');
    await show(weekly,'已取消');

    stage='学生个人记忆和身份隔离';
    check(await workbench(s)===groupId,'学生与教师打开了不同教学班');
    await field(s,'任务类型').waitFor();
    check(await field(s,'任务类型').inputValue()==='ask' && !await button(s,'审批执行').count() &&
      !await button(s,'私有周报').count(), '学生开放了教师操作');
    await click(s,'个人记忆');
    const prefer='回答时先给一个生活中的例子。';
    await fill(s,'学习与教学偏好',prefer);
    await read(s,'memory-save','保存记忆');
    check((await api(s,'/agent/memory')).body===prefer && !(await api(t,'/agent/memory')).body, '跨身份读取记忆');
    await button(s,'删除记忆').waitFor();
    await shot(s,'memory',390);
    await read(s,'memory-delete','删除记忆');
    check(!(await api(s,'/agent/memory')).body, '删除后仍能读取记忆');
    await click(s,'问小铃');
    await field(s,'任务类型').selectOption('plan');
    await fill(s,'给小铃的要求','用三个步骤复习支路参考方向。');
    stage='跳过逐字显示与复制不产生新请求';
    await s.emulateMedia({reducedMotion:'no-preference'});
    // Keep test text out of the system clipboard. Click as soon as the short animation starts.
    await s.evaluate(()=>{
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
        writeText:async text=>{window.copiedAnswer=text;},
      }});
      const observer=new MutationObserver(()=>{
        const skip=Array.from(document.querySelectorAll('.ag-answer button')).find(el=>el.textContent==='跳过逐字显示');
        if(!skip) return;
        observer.disconnect();
        skip.click();
        window.skippedAnswer=true;
      });
      observer.observe(document.body,{childList:true,subtree:true});
    });
    const plan=await read(s,'start','生成草稿');
    check(plan.kind==='plan' && plan.state==='completed' && plan.checklist?.length>0, '学生未得到可操作的复习清单');
    await show(s,plan.checklist[0]);
    await s.waitForFunction(()=>window.skippedAnswer);
    await button(s,'跳过逐字显示').waitFor({state:'hidden'});
    await click(s,'复制回答');
    const copied=await s.evaluate(()=>window.copiedAnswer);
    check(copied===plan.answer.slice(plan.answer.indexOf('\n')+1) &&
      copied===await s.locator('.ag-answer article .mat-text').last().textContent(),'复制内容不等于完整回答');
    await s.emulateMedia({reducedMotion:'reduce'});
    await shot(s,'plan',320);
    stage='复习勾选、对话历史与班级隔离';
    step='勾选第一项并核对服务器回执';
    await read(s,'check',()=>s.locator('.ag-list input').first().click());
    await s.locator('.ag-list input:checked').first().waitFor();
    const history=await read(s,'history','对话历史');
    check(history.items.length===1 && history.items[0].id===plan.id && history.items[0].checked[0]===0,'清单未存入本人对话');
    await s.locator('.ag-history summary').first().click();
    check(await s.locator('.ag-list input').first().isChecked(),'历史未恢复清单勾选');
    await shot(s,'history',390);
    stage='旧取消回执不影响下一次提问';
    await click(s,'问小铃');
    await s.getByText(/24 小时内还可生成 29 次/).waitFor();
    // Only delay delivery to the UI. All three requests use the real local API.
    await s.evaluate(()=>{
      const fetchNow=window.fetch.bind(window);
      window.gates={};
      let n=0;
      window.fetch=async(...args)=>{
        const path=new URL(args[0].url||args[0],location.href).pathname;
        const key=path==='/agent/start'?'start'+(++n):path==='/agent/cancel'?'cancel':null;
        const response=await fetchNow(...args);
        if(key){
          const payload=await response.json();
          await new Promise(done=>{window.gates[key]={done,id:payload.id};});
          response.json=async()=>payload;
        }
        return response;
      };
    });
    const gate=async key=>{
      step='等待收到 '+key;
      await s.waitForFunction(k=>!!window.gates[k],key,{polling:50,timeout:5000});
    };
    const release=async key=>s.evaluate(k=>window.gates[k].done(),key);
    await fill(s,'给小铃的要求','第一个问题');
    await click(s,'生成草稿');
    await gate('start1');
    await click(s,'取消生成');
    await gate('cancel');
    await release('start1');
    await show(s.locator('.ag-answer'),'第一个问题');
    await fill(s,'给小铃的要求','第二个问题');
    await click(s,'生成草稿');
    await gate('start2');
    await release('cancel');
    const nextId=await s.evaluate(()=>window.gates.start2.id);
    await release('start2');
    await show(s.locator('.ag-answer'),'第二个问题');
    await s.getByText(/24 小时内还可生成 27 次/).waitFor();
    const after=await read(s,'history','对话历史');
    check(after.items.length===3 && after.items[0].id===nextId, '取消影响新任务或重复计数');
    await click(t,'对话历史');
    await t.locator('.ag-history summary').first().waitFor();
    await field(t,'当前教学班').selectOption(otherId);
    const otherRoom=await read(t,'history','对话历史');
    check(!otherRoom.items.length && !await t.locator('.ag-history').count(),'切班后显示了上一个班的对话');
    check(!issues.length,issues[0]);
    return 'P10 小铃联网通过。合班下课审批、按课次模板出卷、改题、两班发放和丢包查回执，定向私信、班级通知、周报授权与暂停恢复取消、个人记忆隔离和删除、学生复习清单、复制和跳过、取消迟到、额度、历史回读与切班隔离，覆盖晴日、光序与四种宽度。';
  } catch (error) {
    const reason=error?.name==='TimeoutError'?'超时':'失败';
    throw Error('P10 小铃验收'+reason+' · '+stage+' · '+step+' · '+events.join(' / '));
  } finally {
    await Promise.all(contexts.map(context=>context.close()));
  }
}
