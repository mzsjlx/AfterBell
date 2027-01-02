async page => {
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview only');
  const context=await page.context().browser().newContext({
    viewport:{width:629,height:693},reducedMotion:'reduce'
  });
  const p=await context.newPage();
  p.setDefaultTimeout(12000);
  let stage='教师登录',errors=0;
  p.on('pageerror',()=>errors++);
  p.on('dialog',dialog=>dialog.accept());
  const check=(ok,message)=>{if (!ok) throw Error(message);};
  const button=(parent,name)=>parent.getByRole('button',{name,exact:typeof name==='string'});
  const click=(name,parent=p)=>button(parent,name).click();
  const field=name=>p.getByLabel(name,{exact:true});
  const shot=async name=>{
    await p.evaluate(()=>document.fonts.ready);
    check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'横向溢出 '+name);
    await p.screenshot({path:'output/playwright/lesson-'+name+'.png',animations:'disabled',
      style:'[data-lesson-code] {visibility:hidden!important}'});
  };
  async function checkStudent(account,lessonId,expected) {
    const peer=await page.context().browser().newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    try {
      const t=await peer.newPage();
      t.setDefaultTimeout(12000);
      await t.goto(origin);
      const pass=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':account}});
      check(pass.ok(),'未取得临时学生身份');
      await button(t,'密码登录').click();
      await t.getByLabel('账号',{exact:true}).fill(account);
      await t.getByLabel('密码',{exact:true}).fill(await pass.text());
      await t.getByLabel('已阅读并同意体验须知',{exact:true}).check();
      const live=t.waitForResponse(r=>r.url()===origin+'/lessons/list' && !r.request().postDataJSON().history);
      await button(t,'登录').click();
      const list=await (await live).json();
      check(list.items.some(r=>r.id===lessonId)===expected,'学生可见课堂范围错误');
      await t.locator('.fs-cover .fs-title').waitFor();
      if(expected) await t.locator('.fs-resume').first().waitFor();
      else check(!await t.locator('.fs-resume').count(),'未选班出现课堂浮条');
      await t.locator('.mf-feed').getByText('加载中…',{exact:true}).waitFor({state:'hidden'});
      await t.screenshot({path:'output/playwright/lesson-student-'+(expected?'selected':'other')+'.png',animations:'disabled'});
    } finally {await peer.close();}
  }
  async function submit(path,name) {
    const [response]=await Promise.all([
      p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST'),click(name)
    ]);
    check(response.ok(),path+' 返回 '+response.status());
    return response.json();
  }
  try {
    await p.goto(origin);
    await p.locator('main[data-state="signed-out"]').waitFor();
    const pass=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':'teacher01'}});
    check(pass.ok(),'未取得临时测试身份');
    await click('密码登录');
    await field('账号').fill('teacher01');
    await field('密码').fill(await pass.text());
    await field('已阅读并同意体验须知').check();
    await click('登录');
    await click('切换课程');
    await click('电路原理 电气 2401',p.getByRole('dialog',{name:'切换课程'}));
    await p.locator('.fs-story').getByText(/电气 2401/).first().waitFor();

    stage='选班与课型';
    check(!await button(p,'开始上课').locator('svg').count(),'开课入口仍有图标');
    await click('开始上课');
    const chooser=p.locator('.lesson-start');
    await field('课堂类型').selectOption('实践课');
    check(await chooser.locator('input:checked').count()===1 && await field('电气 2401').isChecked(),
      '未默认只选当前班');
    check(!await chooser.getByText('电路原理重修班').count(),'同名不同开课混入选班');
    const other=chooser.getByText('自动化 2402',{exact:true});
    await other.click();
    check(await chooser.locator('input:checked').count()===2,'合班勾选无效');
    await shot('launch-two');
    await other.click();
    await shot('launch');
    const lesson=await submit('/lessons/start','确认开课');
    check(lesson.kind==='实践课' && lesson.groups.length===1 && lesson.groups[0].groupName==='电气 2401'
      && lesson.total===3,'选班或课型保存错误');
    const groupId=lesson.groups[0].id;

    stage='已选班与未选班的两名学生';
    await checkStudent('student01',lesson.id,true);
    await checkStudent('student04',lesson.id,false);

    stage='课中上传课件';
    await click('课件');
    await click('上传课件');
    await field('关联课次').waitFor();
    check(await field('关联课次').inputValue()===lesson.id,'课件没有自动关联本课');
    await field('选择本机文件').setInputFiles('output/playwright/lesson-fixture.pptx');
    await field('资料名称').fill('探究实验方法');
    for (const name of ['允许下载','允许小铃检索','允许出题']) await field(name).check();
    await shot('upload');
    const file=await submit('/materials/upload','确认上传');
    check(file.lessonId===lesson.id && file.groupId===groupId && file.retrieve && file.quiz,'课件归属或授权错误');
    await p.locator('.me-file').waitFor();
    await click('返回',p.locator('dialog.me-sheet'));
    await click('课件');
    await button(p,'演示').waitFor();
    await p.locator('main>.message').waitFor({state:'hidden'});
    await shot('files');
    stage='演示顺序与隐藏页';
    await click('演示');
    const deck=p.getByRole('dialog',{name:'课件演示'});
    await deck.getByText('控制变量法',{exact:true}).waitFor();
    await shot('slide');
    await click('下一页',deck);
    await deck.getByText('R & I',{exact:true}).waitFor();
    check(await button(deck,'下一页').isDisabled(),'显示了课件隐藏页或演讲者备注');
    await click('上一页',deck);
    await deck.getByText('控制变量法',{exact:true}).waitFor();
    await click('关闭演示',deck);
    await click('关闭',p.getByRole('dialog',{name:'课件',exact:true}));

    stage='课堂快问与抢答';
    await click('快问');
    await field('快问题面').fill('为什么要使用对照组？');
    await submit('/lessons/interact','发给全班');
    await submit('/lessons/interact','收卷');
    await click('互动');
    await field('抢答题面').fill('怎样排除其他影响因素？');
    await submit('/lessons/interact','开始抢答');
    await submit('/lessons/interact','结束抢答');
    stage='下课与复盘分区';
    const ended=await submit('/lessons/command','下课');
    check(ended.endedAt && ended.kind==='实践课','结束课次未保留课型');
    const sheet=p.getByRole('dialog',{name:'小铃课后出题'});
    await button(sheet,'让小铃拟题').waitFor();
    const sources=await sheet.innerText();
    check(sources.includes('探究实验方法') && sources.includes('1 题'),'课件或快问计数缺失');
    await shot('end');
    await p.setViewportSize({width:320,height:660});
    await p.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'afterbell.mobile.appearance.v1',newValue:'studio'})));
    await p.locator('main[data-theme="studio"]').waitFor();
    await shot('end-studio');
    await p.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'afterbell.mobile.appearance.v1',newValue:'sunny'})));
    await p.setViewportSize({width:629,height:693});
    await click('先看复盘');
    const body=p.locator('.dl-body');
    const noRepeat=async()=>{
      check(!/本节课件|本节练习|生成课后巩固|切换外观/.test(await body.innerText()),'复盘仍有重复卡片');
    };
    await button(body,/^往期复盘/).waitFor();
    await noRepeat();
    await shot('recap');
    await click(/^疑问/,body);
    await body.getByText('课堂疑问',{exact:true}).waitFor();
    await noRepeat();
    check(!/课堂节奏|小铃课后出题|往期复盘|上传课件/.test(await body.innerText()),'疑问混入其他分区');
    await shot('questions');
    await click(/^资料/,body);
    await body.getByText('探究实验方法',{exact:true}).waitFor();
    await noRepeat();
    check(!/课堂疑问|课后答疑|小铃课后出题|往期复盘/.test(await body.innerText()),'资料混入其他分区');
    await shot('library');

    stage='课后拟题与私有草稿';
    await click('课堂复盘',body);
    await click('小铃课后出题',body);
    const draft=await submit('/agent/start','让小铃拟题');
    check(draft.source.lessonId===lesson.id,'未使用当次课的资料');
    await button(sheet,'审阅并改题').waitFor();
    await shot('quiz-setup');
    check(draft.state==='completed' && draft.kind==='quiz' && draft.versionId && draft.groupId===groupId,
      '未完成本班试卷草稿');
    await button(p,'审阅并改题').waitFor();
    const paper=await submit('/papers/paper','审阅并改题');
    check(paper.versionId===draft.versionId && !paper.assignmentId && paper.questions.length===2,
      '草稿意外发布或版本不符');
    check(paper.materials.length===1 && paper.materials[0].id===file.id &&
      paper.questions[0].prompt.includes('控制变量法') && paper.questions[1].prompt.includes('对照组') &&
      paper.questions[1].prompt.includes('其他影响因素'),'拟题缺少 PPTX、快问或互动依据');
    check(!paper.questions[0].prompt.includes('控制变量法 R & I'),'两页的标题误拼成了一个概念');
    check(!/私人备注|隐藏答案|已删除页面/.test(JSON.stringify(paper.questions)),'使用了非公开的课件内容');
    await p.getByText(/控制变量法/).first().waitFor();
    await shot('draft');
    await click('返回');
    await p.locator('.dl-nav').waitFor();
    await click('复盘',p.locator('.dl-nav'));
    await click(/^往期复盘/);
    await button(p,/^查看课堂记录/).first().waitFor();
    await field('筛选课型').selectOption('实践课');
    await button(p,/^查看课堂记录/).first().waitFor();
    await shot('diary');
    stage='复盘触底刷新';
    await field('筛选课型').blur();
    const fresh=p.waitForResponse(r=>r.url()===origin+'/lessons/list' &&
      r.request().postDataJSON().history && r.request().postDataJSON().kind==='实践课');
    await p.locator('.fusion-mobile .account-body').evaluate(body=>{
      const point=clientY=>new Touch({identifier:1,target:body,clientX:90,clientY});
      body.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[point(430)]}));
      body.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[point(290)]}));
    });
    check((await fresh).ok(),'触底刷新未保留课型');
    await button(p,/^查看课堂记录/).first().waitFor();
    check(!errors,'页面脚本报错');
    return '教师选班、实践课、PPTX 授权与演示、快问和互动、下课复盘分区、课后拟题、待审核草稿及复盘触底刷新通过。';
  } catch(error) {
    throw Error(stage+' · '+error.message);
  } finally {
    await context.close();
  }
}
