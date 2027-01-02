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
  const show = (tab, value) => tab.getByText(value, { exact: true }).first().waitFor();
  const click = (tab, name) => {
    step = '点击 ' + name;
    return button(tab, name).click();
  };
  const fill = (tab, name, value) => {
    step = '填写 ' + name;
    return field(tab, name).fill(value);
  };
  const login = async (identity, widths) => {
    const inbox = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': identity } });
    check(inbox.ok(), '未收到临时测试身份');
    const proof = await inbox.text();
    const tabs = [];
    for (const [width, studio, personal] of widths) {
      const context = await page.context().browser().newContext({ viewport: size(width), reducedMotion: 'reduce' });
      contexts.push(context);
      const tab = await context.newPage();
      tab.setDefaultTimeout(15000);
      tab.on('pageerror', () => issues.push('页面脚本异常'));
      tab.on('request', request => {
        const url = new URL(request.url());
        if (/^\/(auth|academic|materials|lessons|papers|grades|community)\//.test(url.pathname) && (url.origin !== origin || url.search))
          issues.push('业务请求跨来源或带查询参数');
      });
      tab.on('response', response => {
        const path = new URL(response.url()).pathname;
        if (!/^\/(materials|papers|lessons|grades|community)\//.test(path)) return;
        events.push(path.split('/').at(-1) + ' ' + response.status());
        if (events.length > 7) events.shift();
        if (path.startsWith('/community/') && response.ok() && response.headers()['cache-control'] !== 'no-store')
          issues.push('研学响应允许缓存');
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
      if (personal) await field(tab, '这是我的个人设备').check();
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
      const outside = [...document.querySelectorAll('button,select,textarea,input')].filter(el => el.offsetWidth).find(el => {
          const rail = el.closest('.lab-filters,.lab-days');
          if (rail && rail.scrollWidth > rail.clientWidth && getComputedStyle(rail).overflowX === 'auto') return false;
          const box = el.getBoundingClientRect();
          return box.left < -1 || box.right > innerWidth + 1;
        });
      if (outside) return outside.tagName+' '+outside.className+' '+Math.round(outside.getBoundingClientRect().right);
      return document.documentElement.scrollWidth > innerWidth ? '文档宽度 '+document.documentElement.scrollWidth : '';
    });
    check(!fits, name + ' 在 ' + width + 'px 横向溢出 '+fits);
    check(!await tab.locator('[data-lesson-code],.edu-code,code,input[type=password]').count(), '拒绝拍摄敏感字段');
    const overlay = await tab.getByRole('dialog').count() > 0;
    await tab.screenshot({ path: 'output/playwright/p09-research-' + name + '-' + width + '.png', fullPage: !overlay, animations: 'disabled' });
  };
  const perform = async (tab, action, trigger, expected) => {
    const path = action.startsWith('/') ? action : '/community/research-' + action;
    const [response] = await Promise.all([
      // The class hub also requests a one-item preview. Only consume the opened library.
      tab.waitForResponse(r => r.url() === origin + path && r.request().method() === 'POST' &&
        (path!=='/materials/list' || r.request().postDataJSON().limit>1)),
      typeof trigger === 'string' ? click(tab, trigger) : trigger(),
    ]);
    check(expected ? response.status() === expected : response.ok(), action + ' 返回 ' + response.status());
    return response;
  };
  const toEnd = tab => () => tab.locator('.account-body').evaluate(view=>{
    document.activeElement?.blur();
    const scroller=view.closest('[data-dock=true]')?view:document.scrollingElement;
    scroller.scrollTop=scroller.scrollHeight;
    view.dispatchEvent(new WheelEvent('wheel',{deltaY:80,bubbles:true}));
  });
  const read = async (tab, action, trigger) => (await perform(tab, action, trigger)).json();

  const group = async tab => {
    if (tab.viewportSize().width < 1024) await click(tab,'我的');
    const data = await read(tab,'projects','实验与研学');
    const id = data.groups.find(g=>g.name==='电气 2401')?.id;
    check(!!id,'找不到目标班级');
    if (data.groupId!==id) await read(tab,'projects',()=>field(tab,'研学教学班').selectOption(id));
    return id;
  };
  const back = tab=>tab.locator('.rs-body').getByRole('button',{name:'返回',exact:true}).click();
  try {
    const [t,library] = await login('teacher01',[[1440,true],[1024,false]]);
    const [s] = await login('student01',[[320,false]]);
    const [peer] = await login('student02',[[390,true]]);
    for (const tab of [t,library,s,peer]) tab.on('dialog',d=>d.accept());
    stage='教师上传本班预习资料';
    const attachment='地表温度测量记录表', content='请记录测点、时间、材料和三次读数。';
    await click(library,'查看全部课程');
    await library.getByRole('heading',{name: library.viewportSize().width>=1024?'我的课程':'全部课程',exact:true}).waitFor();
    const course=await read(library,'/academic/detail','电路原理 · 电气 2401');
    const list=await read(library,'/materials/list','课程资料');
    check(list.canUpload && course.id,'缺少本班资料上传权限');
    await click(library,'上传资料');
    await field(library,'选择本机文件').setInputFiles({
      name:attachment+'.txt',mimeType:'text/plain',buffer:Buffer.from(content),
    });
    await fill(library,'资料名称',attachment);
    const file=await read(library,'/materials/upload','确认上传');
    await button(library,'撤回资料').waitFor();
    stage='教师新建项目与工位';
    const id=await group(t);
    check(id===course.id,'资料与研学项目不在同一教学班');
    await click(t,'新建项目');
    const title='地表温度与城市热岛';
    await fill(t,'项目标题',title);
    await t.getByRole('combobox',{name:'项目类型',exact:true}).selectOption('video');
    await fill(t,'资源链接','https://media.example/lesson');
    await fill(t,'项目说明','记录三组温度数据，对比不同地表材料的差异。');
    await t.getByText('选择课程资料',{exact:true}).click();
    await click(t,attachment+' · V1');
    await t.locator('.rs-files summary').filter({hasText:attachment}).click();
    await click(t,'添加时段');
    await fill(t,'教室','综合实验室 203');
    await fill(t,'工位数','1');
    await shot(t,'editor',1024);
    stage='教师手机端项目编辑与预约名单';
    await t.setViewportSize(size(320));
    await t.locator('.mobile-lab .lab-new-project').waitFor();
    check(await field(t,'项目标题').inputValue()===title && await field(t,'工位数').inputValue()==='1',
      '转到手机布局时项目或工位丢失');
    await shot(t,'editor',320);
    await read(t,'create','发布项目');
    await show(t,'综合实验室 203');
    await show(t,'余 1 / 1 位');
    stage='学生从研学项目打开本班预习资料';
    check(await group(s)===id && await group(peer)===id,'班级范围不符');
    for (const tab of [s,peer]) {
      await tab.locator('.mobile-lab .lab-days button').first().waitFor();
      check(await tab.locator('.fusion-dock').isVisible(),'实验工坊缺少底部导航');
    }
    const videos=await read(s,'projects','实验视频');
    check(videos.projects.some(p=>p.title===title) && videos.projects.every(p=>p.kind==='video'),'实验工坊类型筛选错误');
    const verified=await read(s,'resource','查看项目 '+title);
    check(verified.url==='https://media.example/lesson','授权视频链接与发布记录不一致');
    check(verified.materialId===file.id,'研学项目未绑定所选附件');
    await button(s,'观看实验视频').waitFor();
    const detail=await read(s,'/materials/detail','打开预习资料');
    check(detail.id===file.id && detail.revision===1 && detail.body===content && !detail.manage,
      '预习附件版本、正文或学生权限不符');
    await show(s,content);
    await read(s,'resource','返回');
    stage='预约、余位同步与取消';
    await read(s,'book','预约工位');
    await button(s,'取消预约').waitFor();
    await shot(s,'seat',320);
    await click(peer,'查看项目 '+title);
    await button(peer,'已满').waitFor();
    await read(t,'projects','刷新余位');
    await show(t,'预约名单 · 1 人');
    await t.getByText('预约名单 · 1 人',{exact:true}).click();
    await t.locator('.lab-roster details[open] p').waitFor();
    check(!await button(t,'预约工位').count(),'教师获得学生预约按钮');
    await shot(t,'roster',320);
    await back(t);
    await t.getByRole('heading',{name:'实验与研学',exact:true}).waitFor();
    check(!await t.locator('.fusion-dock').count(),'教师研学误用学生底栏');
    await button(t,'新建项目').waitFor();
    await read(t,'projects','实验视频');
    await t.locator('.lab-days button').first().click();
    await button(t,'刷新余位').waitFor();
    await t.setViewportSize(size(1440));
    await read(s,'cancel','取消预约');
    await button(s,'预约工位').waitFor();
    await read(peer,'projects','刷新余位');
    await read(peer,'book','预约工位');
    await button(peer,'取消预约').waitFor();
    stage='教师撤回后旧研学页须重新校验附件';
    await button(s,'打开预习资料').waitFor();
    await perform(library,'/materials/withdraw','撤回资料');
    let reopened=false;
    s.on('request',request=>{ if(request.url()===origin+'/materials/detail') reopened=true; });
    await perform(s,'resource','打开预习资料',404);
    await show(s,'资源已失效或无法访问。');
    check(!reopened && !(await s.locator('body').innerText()).includes(content),'旧研学页仍可打开已撤回的附件');
    for (const tab of [s,t,peer]) {
      await back(tab);
      await click(tab,'同问广场');
    }
    stage='匿名提问、同问和反馈';
    const topic='实验误差', body='同一地点怎样控制测量中的误差？';
    await s.locator('.mobile-lab .lab-forum').waitFor();
    check(await button(s,'最热').getAttribute('aria-pressed')==='true','同问默认排序未选中');
    await click(s,'发起同问');
    await fill(s,'知识点',topic);
    step='选择问题类型';
    await s.getByRole('combobox',{name:'问题类型',exact:true}).selectOption('experiment');
    const draft = s.getByRole('textbox',{name:'问题内容',exact:true});
    await draft.fill(body);
    await field(s,'匿名提问').check();
    const original = await s.locator('main').getAttribute('data-theme');
    for (const theme of [original==='sunny'?'studio':'sunny',original]) {
      await s.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
      step='检查提问页换肤 '+theme;
      await s.locator('main[data-theme="'+theme+'"]').waitFor();
      step='核对提问内容与匿名设置';
      check(await field(s,'匿名提问').isChecked() && await draft.inputValue()===body &&
        await field(s,'知识点').inputValue()===topic,'提问换肤丢失草稿');
    }
    await read(s,'post','发布问题');
    step='检查发布后的提问';
    await show(s,body);
    const fresh=await read(peer,'questions',toEnd(peer));
    check(fresh.questions.length===1 && fresh.questions[0].author==='匿名同学' && !fresh.questions[0].mine,'匿名身份错误');
    await peer.getByText(body,{exact:true}).click();
    await read(peer,'vote','同问 0');
    await button(peer,'已同问 1').waitFor();
    await read(t,'questions','刷新研学');
    await field(t,'筛选知识点').selectOption(topic);
    await field(t,'排序与状态').selectOption('waiting');
    stage='手机端教师筛选、解答、切换外观与保留草稿';
    await t.setViewportSize(size(390));
    await t.locator('.mobile-lab[data-lab-teacher] .lab-forum').waitFor();
    check(await button(t,topic).getAttribute('aria-pressed')==='true' &&
      await button(t,'待解答').getAttribute('aria-pressed')==='true','手机端未还原筛选状态');
    await read(t,'questions','实验操作');
    await t.getByText(body,{exact:true}).click();
    await show(t,'1 人同问');
    const reply='保证仪器、时间与测量高度一致，再多次测量取平均值。';
    await fill(t,'教师解答',reply);
    for (const theme of ['sunny','studio']) {
      await t.evaluate(()=>{
        const key='afterbell.mobile.appearance.v1';
        const newValue=localStorage.getItem(key)==='studio'?'sunny':'studio';
        localStorage.setItem(key,newValue);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      });
      await t.locator('main[data-theme="'+theme+'"]').waitFor();
      check(await field(t,'教师解答').inputValue()===reply,'教师解答换肤丢失草稿');
      await shot(t,(theme==='sunny'?'sunny-':'')+'mentor',390);
    }
    await click(t,'预览答复');
    const preview = t.getByRole('dialog',{name:'发布到同问广场'});
    await show(preview,reply);
    await shot(t,'preview',390);
    await click(t,'返回修改');
    check(await field(t,'教师解答').inputValue()===reply,'返回修改丢失解答');
    await click(t,'预览答复');
    await read(t,'answer','确认发布');
    await button(t,'修改解答').waitFor();
    await click(t,'修改解答');
    await fill(t,'教师解答','取消本次修改');
    await click(t,'取消修改');
    await show(t,reply);
    check(!await field(t,'教师解答').count(),'取消修改后仍可编辑');
    await shot(t,'response',320);
    await read(peer,'questions',toEnd(peer));
    await show(peer,'已解答');
    check(!await button(peer,'仍有疑问').count(),'同学可以修改他人反馈');
    await read(s,'questions',toEnd(s));
    await s.locator('.mobile-lab.lab-detail .lab-response').filter({hasText:'教师权威解答'}).waitFor();
    await button(s,'看小铃思路').waitFor();
    check(!await s.locator('.fusion-dock').count(),'答疑详情仍显示底部导航');
    await read(s,'feedback','仍有疑问');
    await button(s,'仍有疑问').waitFor();
    await shot(s,'feedback',390);
    await back(t);
    await show(t,'暂无匹配的提问');
    await t.setViewportSize(size(1440));
    await field(t,'排序与状态').waitFor();
    await field(t,'排序与状态').selectOption('confused');
    await show(t,body);
    await shot(t,'questions',1440);
    await read(s,'feedback','已解决');
    await s.locator('.rs-body button[aria-pressed=true]').filter({hasText:'已解决'}).waitFor();
    check(!issues.length,issues[0]);
    return 'P09 研学联调通过。';
  } catch (error) {
    const reason=error?.name==='TimeoutError'?'超时':'失败';
    throw Error('P09 研学'+reason+' · '+stage+' · '+step+' · '+events.join(' / ')+' · '+(error.message?.split('Call log:').at(-1).slice(0,240)||''));
  } finally {
    await Promise.all(contexts.map(context=>context.close()));
  }
}
