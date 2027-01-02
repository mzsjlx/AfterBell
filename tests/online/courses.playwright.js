async page => {
  // Live API, isolated school and disposable browser contexts from check-online.mjs.
  const { origin, hostname } = new URL(page.url());
  const prefix=new URL(origin).port==='5184'?'u083/u083-apk-':'u03-';
  if (hostname !== '127.0.0.1') throw Error('Disposable local preview required');
  const contexts = [], issues = [];
  const labels = ['首页', '消息', '小铃', '我的'];
  const circuit = '电路原理 · 电气 2401';
  let stage = '初始化', action = '';
  const check = (condition, reason) => {
    if (!condition) { action = reason; throw Error(); }
  };
  // A semester may begin halfway through a week, before the first scheduled Monday.
  const fullWeek=async tab=>{
    const week=tab.getByLabel('选择周次',{exact:true});
    await week.waitFor();
    await week.selectOption('2');
    await tab.locator('.tt-course').first().waitFor();
  };
  const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
  const field = (p, name) => p.getByLabel(name, { exact: true });
  const pane = (p, name) => p.getByRole('dialog', { name, exact: true });
  const dock = p => p.locator('nav.fusion-dock');
  const click = async (p, name) => {
    action = '点击 ' + name;
    await button(p, name).click();
    action = '点击后 ' + name;
  };
  const back = async p => {
    action = '安卓返回';
    check(await p.evaluate(() => window.afterBellBack() === true), '安卓返回未响应');
  };
  const theme = async (p, expected) => {
    action = '等待外观 ' + expected;
    await p.locator('main[data-state="signed-in"][data-theme="' + expected + '"]').waitFor();
  };
  const fits = async p => {
    action = '检查宽度与操作区域';
    await p.evaluate(() => document.fonts.ready);
    const ok = await p.evaluate(() => {
      const frame = document.querySelector('dialog[open]') || document;
      return document.documentElement.scrollWidth <= innerWidth + 1 &&
        [...frame.querySelectorAll('button, input, textarea, select')].every(el => {
          if (!el.offsetWidth) return true;
          const rect = el.getBoundingClientRect();
          return rect.left >= -1 && rect.right <= innerWidth + 1;
        });
    });
    check(ok, '控件超出视口宽度');
  };
  const shot = async (p, label) => {
    action='对照 '+label;
    await fits(p);
    check(!await p.locator('input[type=password], .edu-code, code, .qr-match').count(),'敏感操作中拒绝截图');
    await p.evaluate(()=>Promise.all([...document.images].map(el=>el.decode())));
    await p.screenshot({path:'output/playwright/'+prefix+label+'.png',animations:'disabled',
      maskColor:'#dfe4eb', mask:[p.locator('[data-lesson-code],input[autocomplete="one-time-code"],canvas, .ls-qr')]});
  };
  const nav = async (p, active = '首页') => {
    action = '检查四个主入口';
    await dock(p).waitFor();
    const targets = dock(p).getByRole('button');
    check(await targets.count() === labels.length, '底栏入口数错误');
    for (const label of labels) await button(dock(p), label).waitFor();
    check(await dock(p).locator('[aria-current="page"]').getAttribute('aria-label') === active,
      '底栏当前页面标识错误');
    check(await dock(p).evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.bottom <= innerHeight + 1 && rect.top > innerHeight / 2 &&
        [...el.querySelectorAll('button')].every(item => {
          const b = item.getBoundingClientRect();
          return b.width >= 40 && b.height >= 40 && b.bottom <= innerHeight + 1;
        });
    }), '底栏触控尺寸或位置不正确');
  };
  const home = async p => {
    action = '等待课程首页';
    await button(p, '查看全部课程').waitFor();
    await button(p, '切换课程').waitFor();
    await p.locator('.fs-cover .fs-title').waitFor();
    await nav(p, '首页');
  };
  const login = async (account, width, personal) => {
    stage = '临时学校登录';
    const context = await page.context().browser().newContext({
      viewport: { width, height: width === 320 ? 660 : 844 },
      isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce',
      userAgent: 'Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36 AfterBellTrial/0.12.5',
    });
    contexts.push(context);
    const p = await context.newPage();
    p.setDefaultTimeout(11000);
    p.on('pageerror', () => issues.push('脚本异常'));
    p.on('response', r => {
      if (new URL(r.url()).pathname.startsWith('/assets/') && r.status() >= 400) issues.push('静态资源失效');
    });
    await p.goto(origin);
    await p.locator('main[data-state="signed-out"][data-theme="sunny"]').waitFor();
    const inbox = await page.request.post(origin + '/__browser-inbox', { headers: { 'x-test-inbox': account } });
    check(inbox.ok(), '临时身份不可用');
    await field(p, '账号').fill(account);
    await field(p, '密码').fill(await inbox.text());
    await field(p, '已阅读并同意体验须知').check();
    await field(p, '这是我的个人设备').setChecked(personal);
    await click(p, '登录');
    await theme(p, 'sunny');
    await dock(p).waitFor();
    check(!await p.evaluate(() => window.afterBellBack()), '首页吞掉了系统返回');
    return p;
  };
  const chinese='大学语文 · 大学语文合班';
  const select=async(p,label)=>{
    await click(p,'切换课程');
    await click(pane(p,'切换课程'),label.replace(' · ',' '));
    await home(p);
    await p.locator('.fs-story').getByText(label.split(' · ')[1],{exact:false}).first().waitFor();
  };
  // Preserve the active screen while another window changes the device theme in 我的.
  const change=async(p,name)=>{
    await p.evaluate(value=>{
      const key='afterbell.mobile.appearance.v1';
      localStorage.setItem(key,value);
      window.dispatchEvent(new StorageEvent('storage',{key,newValue:value}));
    },name);
    await theme(p,name);
  };
  const pose=async(p,expected,detail=false)=>{
    const actual=await p.locator(detail?'.mc-lead':'.fs-companion').evaluate((el,course)=>{
      const s=getComputedStyle(el,course?'::after':null);
      // CSSOM may serialize the zero coordinate of a shorthand as 0px.
      return s.backgroundImage.includes('sun-poses')
        ? s.backgroundPosition.split(' ').map(v=>v==='0px' ? '0%' : v).join(' ') : 'missing';
    },detail);
    check(actual===expected,'小铃动作与定稿不符 '+actual);
  };
  const compactCover=async(p)=>{
    check(await p.locator('.fs-title').getAttribute('data-long')==='false','短课名或班名占用了多行封面');
    check(await p.locator('.fs-title strong').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'封面标题被截断');
  };
  const studentRoom=async p=>{
    const initial=p.viewportSize();
    try{
      for(const width of [320,360,361,390,430]){
        await p.setViewportSize({width,height:initial.height});
        const visible=await p.locator('.fs-cover[data-classroom=true] .fs-story').evaluate(story=>{
          const room=story.querySelector('small');
          const enter=story.parentElement.querySelector('.fs-enter');
          return !!room?.textContent.trim() && room.clientWidth>0 && room.scrollWidth<=room.clientWidth+1 &&
            story.scrollWidth<=story.clientWidth+1 &&
            story.getBoundingClientRect().bottom<=enter.getBoundingClientRect().top;
        });
        check(visible,'学生封面教室不可见或与进入课堂重叠，宽度 '+width);
      }
    }finally{await p.setViewportSize(initial);}
  };
  const populated=async(p,text='随笔')=>{
    await p.locator('.mf-row').nth(2).waitFor();
    await p.locator('.mf-feed').getByText(new RegExp(text)).first().waitFor();
  };
  const detail=async(p,t=false)=>{
    await p.locator('.fs-title').click();
    await p.locator('.mc-detail').waitFor();
    await p.locator(t?'.tc-class-actions':'.mc-task').waitFor();
    await button(p,'课程资料').getByText('0 份',{exact:true}).waitFor();
    await fits(p);
  };
  const screen=async(p,name,selector)=>{
    action='检查 '+name;
    await p.locator(selector).first().waitFor();
    await shot(p,name);
  };
  const returnHome=async(p)=>{
    await back(p);
    await home(p);
  };
  try {
    const s=await login('student01',390,true);
    const t=await login('teacher01',390,false);
    stage='四张同课首页和两个晴日详情';
    for (const [p,teacher] of [[s,false],[t,true]]) {
      await select(p,chinese);
      await populated(p);
      check(await p.locator('.mf-row').count()===3,'动态数量');
      if(!teacher)await studentRoom(p);
      await shot(p,teacher?'003':'001');
      await detail(p,teacher);
      await shot(p,teacher?'062':'061');
      await returnHome(p);
      await change(p,'studio');
      await populated(p);
      await pose(p,teacher?'100% 0%':'0% 100%');
      await compactCover(p);
      if(!teacher)await studentRoom(p);
      await shot(p,teacher?'004':'002');
    }
    stage='双主题学生和教师带数据';
    for (const [i,name] of ['009','010','011'].entries()) {
      await s.locator('.fs-dots button').nth(i+1).click();
      await s.locator('.fs-cover[data-slide="'+(i+1)+'"]').waitFor();
      await pose(s,['0% 0%','100% 100%','100% 0%'][i]);
      if(i===1) await s.locator('.fs-story').getByText(/课堂档案/).waitFor();
      if(i===2) await s.locator('.fs-story>div').getByText(/平时成绩.*分/).waitFor();
      await shot(s,name);
    }
    await s.locator('.fs-dots button').first().click();
    await detail(s);
    await shot(s,'015');
    await returnHome(s);
    await click(s,'查看全部课程');
    await screen(s,'013','.mc-book');
    stage='学生书架 · 两主题、查找与课表';
    const shelfColumns=()=>s.locator('.mc-shelf').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    const catalogAction=async name=>{
      await click(s,'换课');
      await click(pane(s,'切换课程'),name);
      await pane(s,'切换课程').waitFor({state:'hidden'});
    };
    const tint=()=>button(s,circuit).evaluate(el=>getComputedStyle(el).getPropertyValue('--bar'));
    const light=await tint();
    check(await shelfColumns()===1 && !!light,'光序应为单列');
    await change(s,'sunny');
    check(await shelfColumns()===2,'晴日应为双列书架');
    const sunnyTint=await tint();
    await shot(s,'shelf-sunny');
    await catalogAction('查找课程');
    await field(s,'搜索课程').fill('电路原理');
    await click(s,'搜索');
    await button(s,'问小铃').waitFor();
    check(await tint()===sunnyTint,'查找改变课程色');
    await click(s,'每周课表');
    await fullWeek(s);
    check(await tint()===sunnyTint && await field(s,'搜索课程').inputValue()==='电路原理','课表颜色或筛选丢失');
    await click(s,'学期书架');
    await click(s,'取消搜索');
    await s.locator('.mc-book').first().waitFor();
    await change(s,'studio');
    check(await tint()===light,'换回光序的课程颜色不一致');
    const terms=field(s,'选择学期');
    const current=await terms.inputValue();
    const prior=(await terms.locator('option').evaluateAll(opts=>opts.map(o=>o.value))).find(v=>v && v!==current);
    check(prior,'缺少往期学期');
    await terms.selectOption(prior);
    await button(s,/重修班/).waitFor();
    await click(s,/重修班/);
    await button(s,'课堂记录').waitFor();
    await back(s);
    await button(s,/重修班/).waitFor();
    check(await terms.inputValue()===prior,'未保留往期课程');
    await returnHome(s);
    await click(s,'查看课表');
    await fullWeek(s);
    await screen(s,'014','.tt-course');
    await returnHome(s);
    stage='单科授课安排和全部课程 · 每班待批与去重人数';
    await click(t,'查看全部课程');
    const planner=t.locator('.tc-heading');
    const groups=t.locator('.tc-class');
    const pending=label=>button(t,label).getByText('3 份待过目',{exact:true});
    await pending(circuit).waitFor();
    await pending(chinese).waitFor();
    await button(t,/重修班/).waitFor();
    await shot(t,'teacher-offerings');
    check(!await button(t,'全部批阅').count(),'课程目录仍有全部批阅');
    await field(t,'选择学期').selectOption(current);
    await pending(chinese).waitFor();
    await button(t,/重修班/).waitFor({state:'hidden'});
    check(await groups.count()===3 && await t.locator('.tc-card').count()===2,'授课班未按课程聚合');
    await click(t,'打开课程 大学语文');
    await planner.getByText(/共 4 人/).waitFor();
    check(await groups.count()===1,'单科页混入其他课程');
    await back(t);
    await field(t,'搜索课程').fill('电路原理');
    await click(t,'搜索');
    await button(t,'问小铃').waitFor();
    await pending(circuit).waitFor();
    check(await groups.count()===2 && !await button(t,chinese).count(),'按课程查找未限定教学班');
    await click(t,'打开课程 电路原理');
    await planner.getByText(/共 4 人/).waitFor();
    await click(t,'资料');
    await button(pane(t,'资料　选择班级'),'电气 2401').waitFor();
    await back(t);
    await click(t,'开始上课');
    const pick=pane(t,'电路原理');
    await button(pick,'确认开课').waitFor();
    check(await pick.locator('input[type=checkbox]:checked').count()===1,'开课默认选择了多个班');
    await pick.locator('input[type=checkbox]:not(:checked)').locator('..').click();
    check(await pick.locator('input[type=checkbox]:checked').count()===2,'不能选择合班开课');
    await shot(t,'teacher-pick-classes');
    await back(t);
    await click(t,circuit);
    await button(t,'班级成员').waitFor();
    await back(t);
    await planner.waitFor();
    await back(t);
    check(await field(t,'搜索课程').inputValue()==='电路原理','课程层级返回丢失搜索');
    await field(t,'搜索课程').fill('');
    await pending(chinese).waitFor();
    await click(t,'每周课表');
    await fullWeek(t);
    await back(t);
    await pending(chinese).waitFor();
    await returnHome(t);
    await click(t,'查看课表');
    await fullWeek(t);
    await screen(t,'teacher-week','.tt-course');
    await returnHome(t);
    await detail(t,true);
    await click(t,'班级成员');
    await screen(t,'036','.mc-person');
    check(await t.locator('.mc-person').count()===4,'合班人数不符');
    stage='语文合班和行政班分别显示、筛选与返回';
    await t.locator('.mc-chart').getByText(/教学班\s*大学语文合班/).waitFor();
    await button(t,'导出').waitFor();
    await button(t,'评分构成').waitFor();
    await click(t,'排序与筛选');
    await field(t,'筛选行政班').selectOption({label:'自动化 2402'});
    await t.locator('.mc-headings').getByText('学生 · 1 人').waitFor();
    await t.locator('.mc-person').filter({hasText:'20240122'}).click();
    await t.getByRole('heading',{name:'成员详情',exact:true}).waitFor();
    await t.getByText(/教学班\s*大学语文合班/).waitFor();
    await t.getByText(/行政班\s*自动化 2402/).waitFor();
    await back(t);
    await button(t,'清除行政班筛选').getByText(/自动化 2402/).waitFor();
    check(await t.locator('.mc-person').count()===1,'成员详情返回丢失行政班筛选');
    await click(t,'导出');
    const exportSheet=pane(t,'导出成绩');
    await exportSheet.getByText(/当前筛选共 1 人/).waitFor();
    const [report,file]=await Promise.all([
      t.waitForResponse(r=>r.url()===origin+'/grades/export' && r.request().method()==='POST'),
      t.waitForEvent('download'),click(exportSheet,'导出 CSV')
    ]);
    const exported=await report.json();
    check(!await file.failure() && exported.total===1 && exported.rows[0].number==='20240122','导出包含筛选外成员');
    await button(t,'查看成绩 20240122').waitFor();
    check(await t.locator('.tg-grade-row').count()===1,'成员导出台账扩大了行政班范围');
    await back(t);
    await click(t,'清除行政班筛选');
    await t.locator('.mc-person').nth(3).waitFor();
    await click(t,'排序与筛选');
    await field(t,'成员排序').selectOption('name');
    await field(t,'筛选行政班').waitFor();
    await field(t,'每页人数').selectOption('3');
    await t.locator('.mc-person').nth(2).waitFor();
    check(await t.locator('.mc-person').count()===3,'分页设置失效');
    await click(t,'排序与筛选');
    await click(t,'90+ 分数段');
    await t.locator('.mc-person').nth(1).waitFor({state:'hidden'});
    await t.locator('.mc-person').first().waitFor();
    await t.locator('.mc-person').first().click();
    await t.getByRole('heading',{name:'成员详情',exact:true}).waitFor();
    await back(t);
    await t.locator('.mc-person').first().waitFor();
    check(await button(t.locator('.mc-chart'),'90+ 分数段').getAttribute('aria-pressed')==='true' &&
      await t.locator('.mc-person').count()===1,'成员筛选丢失');
    await click(t,'清除分数段筛选');
    await t.locator('.mc-person').nth(2).waitFor();
    await back(t);
    await t.locator('.mc-detail').waitFor();
    await returnHome(t);
    stage='跨学科和跨班';
    for(const [p,teacher] of [[s,false],[t,true]]) {
      await select(p,circuit);
      await populated(p,'电阻');
      check(!await p.locator('.mf-row').getByText(/随笔/).count(),'切课后串班');
      await pose(p,teacher?'100% 0%':'0% 100%');
      await compactCover(p);
      await shot(p,teacher?'006':'005');
      // 001–004 in the approved boards are Chinese. The frozen 12/22
      // demo used the electrical course, so take matching pairs for both.
      await change(p,'sunny');
      await populated(p,'电阻');
      await p.locator('.fs-story').getByText(/电气 2401/).first().waitFor();
      await compactCover(p);
      await shot(p,teacher?'teacher-circuit-sunny':'student-circuit-sunny');
      await change(p,'studio');
      await populated(p,'电阻');
      await detail(p,teacher);
      await pose(p,'0% 100%',true);
      await shot(p,teacher?'008':'007');
      await returnHome(p);
    }
    await click(t,'封面 · 自动化 2402');
    await t.getByText('暂无可批阅的作业',{exact:true}).waitFor();
    check(!await t.locator('.mf-row').count(),'空班仍有前班批阅');
    await click(t,'封面 · 电气 2401');
    await populated(t,'电阻');
    stage='从首页动态进入对应题目和批阅';
    for(const [p,title] of [[s,'作业信息'],[t,'提交与批阅']]){
      await p.locator('.mf-row').first().click();
      await p.getByRole('heading',{name:title,exact:true}).first().waitFor();
      await p.getByText(/电阻的串联与并联/).first().waitFor();
      if(p===t) check(!await p.getByText(/基尔霍夫/).count(),'批阅未限定本次发放');
      await returnHome(p);
      await populated(p,'电阻');
    }
    stage='按原版用词查课堂、作业、资料、复盘与小铃';
    const search=async(p,text)=>{
      await click(p,'搜索');
      await field(p,'搜索课程').fill(text);
      await click(p,'搜索');
    };
    const leaveSearch=async p=>{
      await back(p);
      await field(p,'搜索课程').waitFor();
      await returnHome(p);
    };
    await search(s,'作业 电阻');
    await button(s,'打开作业 电阻的串联与并联').waitFor();
    await click(s,'筛选');
    check(await field(s,'搜索作业或课程').inputValue()==='电阻','未向作业传递关键词');
    await click(s,'关闭');
    await leaveSearch(s);
    await search(t,'批阅 电阻');
    await click(t,'筛选');
    await field(t,'查找学生、学号或试卷').waitFor();
    check(await field(t,'查找学生、学号或试卷').inputValue()==='电阻','未向批阅传递关键词');
    await click(t,'关闭');
    await leaveSearch(t);
    await search(t,'资料');
    await field(t,'搜索资料').waitFor();
    await leaveSearch(t);
    await search(t,'复盘');
    await field(t,'筛选课型').waitFor();
    await leaveSearch(t);
    await search(s,'课堂');
    await s.locator('.mc-poster').getByText('电气 2401',{exact:true}).waitFor();
    await leaveSearch(s);
    await search(s,'课堂教学研究');
    await s.locator('.mc-blank').waitFor();
    await click(s,'问小铃');
    await field(s,'给小铃的要求').waitFor();
    check(await field(s,'给小铃的要求').inputValue()==='课堂教学研究','提问草稿丢失');
    await leaveSearch(s);
    stage='学情、归档和研学返回';
    for (const [p,teacher] of [[s,false],[t,true]]) {
      await detail(p,teacher);
      for (const [entry,heading] of [['课程资料','课程资料'],['课堂记录',teacher?'课堂复盘':'课堂小结'],
        [teacher?'班级成绩':'课程学情',teacher?'班级平时分':'平时分与学情'],['课程研学',teacher?'实验与研学':'研学实践']]){
        await click(p,entry);
        await p.getByRole('heading',{name:heading,exact:true}).first().waitFor();
        if (entry==='课程资料') {
          await click(p,'筛选资料');
          const options=pane(p,'资料选项');
          await field(options,'选择教学班').waitFor();
          await fits(p);
          await back(p);
          await options.waitFor({state:'hidden'});
          await button(p,'筛选资料').waitFor();
        }
        await back(p);
        await button(p,'课程资料').waitFor();
      }
      await returnHome(p);
    }
    stage='班级安排取消和保存';
    await detail(t,true);
    await click(t,'编辑授课安排');
    const dialog=pane(t,'编辑授课安排');
    await field(dialog,'上课地点').fill('不应保存');
    t.once('dialog',d=>d.dismiss());
    await click(dialog,'取消');
    check(await dialog.isVisible(),'未保护未保存表单');
    t.once('dialog',d=>d.accept());
    await click(dialog,'取消');
    await dialog.waitFor({state:'hidden'});
    await click(t,'编辑授课安排');
    check(await field(dialog,'上课地点').inputValue()!=='不应保存','误保存编辑');
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
    const topic='正弦稳态与相量法';
    const lecture=new RegExp('第 6 讲[\\s·]+'+topic);
    await field(dialog,'上课地点').fill('知行楼 302');
    await field(dialog,'讲次').fill('6');
    await field(dialog,'本讲标题').fill(topic);
    await click(dialog,'保存修改');
    await dialog.getByRole('alert').filter({hasText:'请选择授课日期'}).waitFor();
    await field(dialog,'授课日期').fill(today);
    await shot(t,'teacher-edit');
    await click(dialog,'保存修改');
    await t.locator('.mc-poster').getByText('知行楼 302').waitFor();
    await t.locator('.mc-poster').getByText('第 6 讲',{exact:true}).waitFor();
    await t.locator('.mc-poster').getByText(topic,{exact:true}).waitFor();
    await click(t,'编辑授课安排');
    check(await field(dialog,'授课日期').inputValue()===today && await field(dialog,'讲次').inputValue()==='6' &&
      await field(dialog,'本讲标题').inputValue()===topic,'再次编辑未读回日期或讲次');
    await click(dialog,'取消');
    await returnHome(t);
    await t.getByText('授课安排已更新',{exact:true}).waitFor({state:'hidden'});
    stage='单科电路原理 · 两班讲次与待批互不串班';
    const other='电路原理 · 自动化 2402';
    await click(t,'查看全部课程');
    await pending(circuit).waitFor();
    await button(t,'打开课程 电路原理').first().click();
    for(const style of ['studio','sunny']) {
      if(style==='sunny') await change(t,'sunny');
      await theme(t,style);
      await pending(circuit).waitFor();
      await planner.getByText(/共 4 人/).waitFor();
      await button(t,circuit).getByText(lecture,{exact:true}).waitFor();
      check(await groups.count()===2 && /2 个班级.*共 4 人/.test(await planner.textContent()),
        '单科授课班级或人数不符');
      check(await button(t,circuit).locator('time').getAttribute('datetime')===today &&
        (await button(t,circuit).locator('time').textContent()).includes(today),'授课日期不符');
      check(!await button(t,other).locator('em').count() && !(await button(t,other).textContent()).includes(topic),
        '另一教学班出现相同待批或讲次');
      await shot(t,style==='studio'?'033':'teacher-agenda-sunny');
    }
    await change(t,'studio');
    await back(t);
    await pending(circuit).waitFor();
    await returnHome(t);
    await detail(s);
    await s.locator('.mc-poster').getByText('知行楼 302').waitFor();
    await s.locator('.mc-poster').getByText('第 6 讲',{exact:true}).waitFor();
    await s.locator('.mc-poster').getByText(topic,{exact:true}).waitFor();
    check((await s.locator('.mc-belt').textContent()).includes(today),'授课日期未同步给学生');
    await returnHome(s);
    stage='封面开课、继续与学生签到';
    await click(s,'进入课堂');
    const waiting=pane(s,'课堂安排');
    await button(waiting,'刷新课堂').waitFor();
    await shot(s,'wait');
    await click(t,'开始上课');
    await button(pick,'确认开课').waitFor();
    check(await field(pick,'电气 2401').isChecked() && !await field(pick,'自动化 2402').isChecked(),'首页开课选班范围不符');
    await field(pick,'课堂类型').selectOption('实践课');
    const [started]=await Promise.all([
      t.waitForResponse(r=>r.url()===origin+'/lessons/start' && r.request().method()==='POST'),
      click(pick,'确认开课')
    ]);
    const startedLesson=await started.json();
    check(startedLesson.groups?.length===1 && startedLesson.groups[0].groupName==='电气 2401' &&
      startedLesson.kind==='实践课','开课未限定到当前班或未保存课型');
    const digits=t.locator('[data-lesson-code]');
    const code=(await digits.innerText()).replace(/\s/g,'');
    check(/^\d{4}$/.test(code),'没有签到口令');
    await shot(t,'start');
    await returnHome(t);
    await click(t,'继续上课');
    check((await digits.innerText()).replace(/\s/g,'')===code,'继续上课开启了第二堂课');
    if(await button(waiting,'刷新课堂').isVisible()) await button(waiting,'刷新课堂').click({timeout:900}).catch(()=>{});
    await click(waiting,'进入课堂');
    await field(s,'四位签到口令').fill(code);
    await click(s,'确认签到');
    await s.getByText('已签到',{exact:true}).first().waitFor();
    await t.locator('[data-present="1"]').first().waitFor();
    await shot(s,'checked');
    await shot(t,'present');
    stage='课中条、首页动态和底部导航分别占位';
    for (const p of [s,t]) {
      await returnHome(p);
      await populated(p,'电阻');
      const banner=p.locator('.fs-live');
      await banner.getByText(p===s?/已签到/:/授课中/).waitFor();
      const size=p.viewportSize();
      for(const style of ['sunny','studio']) {
        if(await p.locator('main').getAttribute('data-theme')!==style) await change(p,style);
        for(const [width,height] of [[320,660],[360,740],[390,844],[412,915]]) {
          await p.setViewportSize({width,height});
          check(await banner.evaluate(live=>{
            const el=q=>document.querySelector(q);
            const view=el('.account-body');
            const rect=node=>node.getBoundingClientRect();
            const hit=node=>{
              const b=rect(node);
              return node.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
            };
            view.scrollTop=0;
            const end=rect(view).bottom;
            if(end>rect(el('.fusion-dock-rail')).top+1 || !hit(live) ||
              rect(live).top<rect(el('.fs-cover')).bottom-1 || rect(live).bottom>rect(el('.fs-links')).top+1) return false;
            for(const row of document.querySelectorAll('.mf-row,.fs-links button')){
              row.scrollIntoView({block:'center',behavior:'instant'});
              if(!hit(row) || rect(row).bottom>end+1 || rect(row).top<0) return false;
            }
            view.scrollTop=0;
            return view.scrollWidth<=view.clientWidth+1 && [...document.querySelectorAll('.fusion-dock button')].every(hit);
          }),style+' '+width+' 首页入口被遮挡');
        }
      }
      await p.setViewportSize(size);
      await click(dock(p),'我的');
      const logout=p.locator('.mobile-logout button');
      await logout.scrollIntoViewIfNeeded();
      check(await logout.evaluate(n=>{
        const b=n.getBoundingClientRect();
        return n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
      }),'我的页面底部操作被挡');
      await click(dock(p),'首页');
      await home(p);
    }
    stage='教师回原课堂，学生从首页直接进入本次快答';
    await t.locator('.fs-live').click();
    await t.locator('[data-present="1"]').first().waitFor();
    await click(t,'快问');
    await field(t,'快问题面').fill('如何判断两个电阻是否串联？');
    await click(t,'发给全班');
    await s.locator('.fs-live').getByText('去快答').click();
    await field(s,'我的回答').waitFor();
    await s.getByText('如何判断两个电阻是否串联？',{exact:true}).first().waitFor();
    for(const [p,labels,selected] of [[t,'签到/互动/快问/复盘','快问'],[s,'签到/互动/快答/小结','快答']]){
      const tabs=p.getByRole('group',{name:'课堂工具',exact:true});
      check((await tabs.getByRole('button').allTextContents()).join('/')===labels,'课堂导航角色或顺序错误');
      check(await button(tabs,selected).getAttribute('aria-pressed')==='true','课堂当前栏标记错误');
    }
    const reply='两个电阻首尾相连，连接点没有其他支路。';
    await field(s,'我的回答').fill(reply);
    await click(s,'互动');
    await click(s,'快答');
    check(await field(s,'我的回答').inputValue()===reply,'课堂切栏丢失快答草稿');
    await click(s,'提交快答');
    await button(s,'修改快答').waitFor();
    await t.getByText(reply,{exact:true}).waitFor();
    check(!await button(t,/^加分 /).count(),'未收卷可直接加分');
    stage='快问已开始的未签到学生仍优先进入签到';
    const late=await login('student03',360,false);
    await late.locator('.fs-live').getByText('去签到').click();
    await field(late,'四位签到口令').waitFor();
    stage='教师收卷和手机加撤分';
    await click(t,'收卷');
    await click(t,'加分 林清晏');
    await s.getByText(/\+1 分/).first().waitFor();
    await click(t,'撤分 林清晏');
    await s.getByText(/\+1 分/).first().waitFor({state:'hidden'});
    stage='无批阅权限、独立学校和窄屏';
    const assistant=await login('teacher02',320,false);
    await assistant.getByText('当前班级无批阅权限',{exact:true}).waitFor();
    await assistant.locator('.fs-title').click();
    await button(assistant,'班级成员').waitFor();
    check(!await button(assistant,'编辑授课安排').count()&&!await button(assistant,'班级批阅').count(),
      '未授权教师仍有编辑或批阅按钮');
    await fits(assistant);
    await returnHome(assistant);
    const [limited]=await Promise.all([
      assistant.waitForResponse(r=>r.url()===origin+'/grades/summary' && r.request().method()==='POST' &&
        r.request().postDataJSON()?.byGroup===true),
      click(assistant,'查看全部课程'),
    ]);
    check(limited.ok() && (await limited.json()).classes?.length===0,'未授权教师收到待批进度');
    await assistant.locator('.tc-list').waitFor();
    check(!await assistant.locator('.tc-class').getByText(/待过目/).count(),'未授权教师看到待批进度');
    await click(assistant,'创建课程');
    await field(assistant,'课程名称').fill('中国古代文学');
    await field(assistant,'课程编号').fill('CHN305');
    await field(assistant,'教学班名称').fill('诗歌研习班');
    await field(assistant,'上课地点').fill('知行楼 209');
    await click(assistant,'提交审核');
    await assistant.getByText('等待学校审核',{exact:true}).first().waitFor();
    await assistant.getByText('已提交学校审核',{exact:true}).waitFor({state:'hidden'});
    check(!await button(assistant,'邀请学生').count()&&!await button(assistant,'开始上课').count(),'待审核可开课');
    await shot(assistant,'pending');
    const single=await login('student05',320,true);
    const lead=await login('teacher04',320,false);
    for(const [p,kind] of [[single,'student'],[lead,'teacher']]){
      await p.locator('.mf-empty').waitFor();
      await click(p,'切换课程');
      const picker=pane(p,'切换课程');
      await picker.locator('.ms-course[aria-pressed=true]').waitFor();
      check(await picker.locator('.ms-course').count()===1,'另一学校不是单课');
      await back(p);
      await home(p);
      for (const style of ['sunny','studio']){
        if(style==='studio') await change(p,style);
        await p.locator('.fs-title[data-long=true]').waitFor();
        await shot(p,kind+'-long-'+style);
        check(await p.locator('.fs-story').evaluate(el=>el.getBoundingClientRect().bottom<=
          el.parentElement.querySelector('.fs-enter').getBoundingClientRect().top+1),'长标题覆盖主操作');
        await p.locator('.fs-title').click();
        await button(p,'课程资料').waitFor();
        await button(p,'课程资料').getByText('0 份',{exact:true}).waitFor();
        await p.locator('.mc-lead .ls-retry').waitFor({state:'hidden'});
        await shot(p,kind+'-detail-'+style);
        await returnHome(p);
      }
      await click(p,'查看全部课程');
      await p.locator(p===single?'.mc-shelf':'.tc-list').waitFor();
      const large=await p.addStyleTag({content:'html { font-size:125% !important; }'});
      await shot(p,kind+'-shelf-large');
      if(p===single) {
        await change(p,'sunny');
        await shot(p,kind+'-shelf-sunny-large');
        check(await p.locator('.mc-jacket').evaluateAll(covers=>covers.length>0 && covers.every(el=>{
          const text=el.querySelector('.mc-label span').getBoundingClientRect();
          const cover=el.getBoundingClientRect();
          return text.bottom<=cover.bottom-cover.width*.69+1 && el.scrollHeight<=el.clientHeight+1;
        })),'长课名和教师信息被封面插画遮挡');
        await change(p,'studio');
      } else {
        await change(p,'sunny');
        await shot(p,kind+'-shelf-sunny-large');
        await change(p,'studio');
      }
      if(p===lead) {
        await p.locator('.tc-subject').first().click();
        await p.locator('.tc-class').first().waitFor();
        await fits(p);
        await back(p);
      }
      await large.evaluate(el=>el.remove());
      await returnHome(p);
    }
    stage='唯一课程退课、空列表与重新加入';
    await lead.locator('.fs-title').click();
    await click(lead,'邀请学生');
    const invite=await lead.locator('.edu-code code').innerText();
    await single.locator('.fs-title').click();
    single.once('dialog',d=>d.accept());
    await click(single,'退课');
    await single.locator('.mc-blank').waitFor();
    await back(single);
    await button(single,'加入第一门课').waitFor();
    await single.getByText('已退课',{exact:true}).waitFor({state:'hidden'});
    await shot(single,'empty');
    await click(single,'加入第一门课');
    await field(single,'选课邀请码').fill(invite);
    await click(single,'确认选课');
    await button(single,'退课').waitFor();
    await returnHome(single);
    await single.locator('.fs-title[data-long=true]').waitFor();
    await fits(single);
    check(!issues.length,issues[0]);
    return 'U03 师生课程通过。虚构学校与联网浏览器，未使用实体设备。';
  } catch (e) {
    const hint = e.message?.split('\n').find(x=>x.includes('waiting for'))?.replace(/\d{4,}/g,'…');
    throw Error('U03 · '+stage+' · '+action+' · '+(hint||e.name));
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
}
