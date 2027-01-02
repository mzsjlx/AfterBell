async page => {
  // check-online creates a disposable local school. Only the browser clock changes.
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Requires isolated local preview');
  const check=(ok,reason)=>{if (!ok) throw Error(reason);};
  const circuit='电路原理 · 电气 2401';
  const bounds=width=>({width,height:width===320?660:width===629?745:844});
  const contexts=[];
  let stage='课表初始化',errors=0;
  const button=(p,name)=>p.getByRole('button',{name,exact:true});
  const field=(p,name)=>p.getByLabel(name,{exact:true});
  const poster=p=>p.locator('.fs-cover[data-classroom=true] .fs-poster');
  async function checkHome(p) {
    await poster(p).waitFor();
    check(!await p.locator('.fs-today').count(),'首页仍有独立今日课表条');
    const links=p.locator('.fs-cover + .fs-main .fs-links');
    check(await links.locator('button:visible').count()===4,'首页未显示四个快捷入口');
    const cover=await poster(p).boundingBox(), row=await links.boundingBox();
    check(cover && row && Math.abs(row.y-cover.y-cover.height)<=24,'封面与快捷入口之间存在空位');
  }
  const theme=async(p,value)=>{
    await p.evaluate(value=>{
      const key='afterbell.mobile.appearance.v1';
      localStorage.setItem(key,value);
      window.dispatchEvent(new StorageEvent('storage',{key,newValue:value}));
    },value);
    await p.locator('main[data-theme="'+value+'"]').waitFor();
  };
  async function shot(p,label) {
    await p.evaluate(()=>document.fonts.ready);
    check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'横向超出视口 '+label);
    check(!await p.locator('input[type=password],input[autocomplete=one-time-code]').count(),'终止敏感页面截图');
    await p.screenshot({path:'output/playwright/timetable-'+label+'.png',animations:'disabled',
      mask:[p.locator('[data-lesson-code],canvas,.ls-qr')]});
  }
  async function login(account) {
    const ctx=await page.context().browser().newContext({viewport:bounds(390),hasTouch:true,
      deviceScaleFactor:2,reducedMotion:'reduce'});
    contexts.push(ctx);
    const p=await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror',()=>errors++);
    await p.goto(origin);
    const pass=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':account}});
    check(pass.ok(),'校验临时身份失败');
    await button(p,'密码登录').click();
    await field(p,'账号').fill(account);
    await field(p,'密码').fill(await pass.text());
    await field(p,'已阅读并同意体验须知').check();
    const initial=p.waitForResponse(r=>r.url()===origin+'/academic/schedule' && r.ok());
    await button(p,'登录').click();
    const data=await (await initial).json();
    await poster(p).waitFor();
    const current=data.terms.find(t=>t.id===data.termId);
    const other=data.terms.find(t=>t.id!==data.termId);
    check(current && other,'临时学校缺少跨学期课表');
    // The first week may start on Friday. Week 2 always has all seven days.
    const start=new Date(current.startsOn+'T00:00:00Z');
    start.setUTCDate(start.getUTCDate()+8-(start.getUTCDay()||7));
    const monday=start.toISOString().slice(0,10);
    await p.clock.setFixedTime(new Date(monday+'T08:15:00+08:00'));
    await p.reload();
    await poster(p).waitFor();
    return {p,current,other,monday};
  }
  async function search(p) {
    stage='教师课程搜索聚焦';
    await button(p,'查看全部课程').click();
    await p.locator('.tc-class').first().waitFor();
    const input=p.locator('.tc-search input');
    for(const name of ['sunny','studio']) {
      await theme(p,name);
      for(const width of [629,320]) {
        await p.setViewportSize(bounds(width));
        await input.focus();
        check(await input.evaluate(el=>{
          const form=el.closest('form'), box=el.getBoundingClientRect(), frame=form.getBoundingClientRect();
          return document.activeElement===el && getComputedStyle(el).outlineStyle==='none' &&
            getComputedStyle(form).outlineStyle==='solid' &&
            Math.abs(frame.width-form.parentElement.getBoundingClientRect().width)<1 &&
            box.right<=frame.right+1 && box.left>=frame.left-1 && box.top>=frame.top-1 && box.bottom<=frame.bottom+1;
        }),'搜索框内外轮廓或位置异常 '+name+width);
        await shot(p,'teacher-'+name+'-search-'+width);
      }
    }
    await input.fill('电气 2401');
    await input.press('Tab');
    const submit=button(p.locator('.tc-search'),'搜索');
    check(await submit.evaluate(el=>el===document.activeElement &&
      getComputedStyle(el).outlineStyle!=='none' && getComputedStyle(el.closest('form')).outlineStyle==='none'),
      '键盘无法单独高亮搜索按钮');
    await submit.press('Enter');
    await button(p,'问小铃').waitFor();
    check(await p.locator('.tc-class').count()===1 && await button(p,circuit).isVisible(),'键盘搜索未定位目标班级');
    await input.fill('');
    await button(p,'大学语文 · 大学语文合班').waitFor();
    await button(p,'返回').click();
    await poster(p).waitFor();
  }
  async function run(role) {
    const teacher=role==='teacher';
    stage=role+' 登录';
    const {p,current,other,monday}=await login(teacher?'teacher01':'student02');
    if(teacher) await search(p);
    const course=button(p,circuit);
    const week=field(p,'选择周次'),term=field(p,'选择学期');
    const dates=p.locator('.tt-date'),detail=p.locator('.tt-detail');
    const calendar=button(p,'查看课表');
    const widths=teacher?[629,390,320]:[390,320,629];
    for(const name of ['sunny','studio']) {
      stage=role+' '+name+' 首页与顶部日历';
      await p.setViewportSize(bounds(widths[0]));
      await theme(p,name);
      await checkHome(p);
      await shot(p,role+'-'+name+'-home-'+widths[0]);
      await calendar.click();
      stage=role+' '+name+' 七日课表';
      await course.waitFor();
      check(await term.inputValue()===current.id && await week.inputValue()==='2','课表未定位模拟的本周');
      check(await dates.count()===7 && await p.locator('.tt-course').count()===(teacher?3:2),'课表天数或授权课程数异常');
      check(await dates.first().getAttribute('datetime')===monday,'课表首列日期不是本周一');
      const today=p.locator('.tt-column').first().locator('.tt-course');
      check(await today.count()===1 && /电路原理.*08:00/.test(await today.getAttribute('title')),'周一课程或时间异常');
      for(const width of widths) {
        await p.setViewportSize(bounds(width));
        check(await dates.evaluateAll(days=>days.every(day=>{
          const b=day.getBoundingClientRect();
          return b.width>0 && b.left>=-1 && b.right<=innerWidth+1;
        })),'七天日期未同屏 '+width);
        await shot(p,role+'-'+name+'-week-'+width);
      }
      await p.setViewportSize(bounds(widths[0]));
      let refetches=0;
      const countSchedule=req=>{if(req.url()===origin+'/academic/schedule')refetches++;};
      p.on('request',countSchedule);
      await button(p,'下一周').click();
      check(await week.inputValue()==='3','下一周未前进');
      await button(p,'上一周').click();
      check(await week.inputValue()==='2','上一周未返回');
      p.off('request',countSchedule);
      check(!refetches,'翻周重复请求了整学期课表');
      await button(p,'课表列表').click();
      await p.locator('.tt .mc-time').first().waitFor();
      await button(p,'课表网格').click();
      await week.selectOption('1');
      await shot(p,role+'-'+name+'-first-week-'+widths[0]);
      check(await button(p,'上一周').isDisabled(),'首周仍可向前翻周');
      if(await p.locator('.tt-free').count()) {
        await button(p,'查看第 2 周').click();
        await course.waitFor();
        check(await week.inputValue()==='2','空周快捷键未定位有课周');
      }
      await week.selectOption('4');
      await course.click();
      stage=role+' '+name+' 课次详情与返回';
      await detail.waitFor();
      const text=await detail.innerText(), session=await detail.locator('dl').innerText();
      for(const token of ['电路原理','明理楼 301','08:00','09:30','教师','3 人']) check(text.includes(token),'课次缺少 '+token);
      check(await detail.locator('.tt-weeks button').count()>1,'未列出其他上课周');
      check((await detail.locator('dl button').count()>0)===teacher,'名册入口越权或缺失');
      check(await button(detail,'第 4 周').getAttribute('aria-pressed')==='true','课次详情未选中第 4 周');
      for(const width of widths) {
        await p.setViewportSize(bounds(width));
        await shot(p,role+'-'+name+'-detail-'+width);
      }
      if(teacher) {
        await detail.locator('dl button').click();
        await p.locator('[data-academic-page=roster]').waitFor();
        await button(p,'返回').click();
        await detail.waitFor();
      }
      await button(detail,'第 5 周').click();
      check(await button(detail,'第 5 周').getAttribute('aria-pressed')==='true' &&
        await detail.locator('dl').innerText()!==session,'详情周次切换失败');
      await button(p,'返回').click();
      await course.waitFor();
      check(await week.inputValue()==='4','返回课表丢失选中的周次');
      stage=role+' '+name+' 跨学期切换';
      await term.selectOption(other.id);
      if(teacher) {
        await week.selectOption('2');
        await button(p,'电路原理 · 电路原理重修班').waitFor();
      } else {
        await p.locator('.tt-free').waitFor();
        await button(p,'使用选课码').waitFor();
        check(await dates.count()===7,'空学期未保留七天日期');
        check(!await p.locator('.tt-course').count(),'学生能看到未选重修班');
      }
      check(!await course.count(),'跨学期仍显示原学期的班级');
      await term.selectOption(current.id);
      await week.selectOption('2');
      await course.waitFor();
      await button(p,'返回').click();
    }
    stage=role+' 封面进入课表与原课程主页';
    await poster(p).click({position:{x:10,y:10}});
    await course.click();
    await detail.locator('.tt-open').click();
    await p.locator('.mc-detail').getByText('明理楼 301',{exact:true}).first().waitFor();
    await button(p,'返回').click();
    await detail.waitFor();
    await button(p,'返回').click();
    await course.waitFor();
    return {p,monday,current};
  }
  // Change only the isolated fixture after the normal permission and navigation checks.
  async function movedClass({p,monday,current},student) {
    stage='同日多课与调课';
    const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
    const mondayMs=Date.parse(monday),weekMs=604800000;
    const distance=Math.max(0,Math.ceil((Date.parse(today)-mondayMs)/weekMs));
    const date=new Date(mondayMs+distance*weekMs).toISOString().slice(0,10);
    if(date>current.endsOn) return false; // No remaining Monday during this semester.
    const moved=await p.evaluate(async date=>{
      const me=await (await fetch('/auth/me',{cache:'no-store'})).json();
      async function api(path,body) {
        const res=await fetch('/academic/'+path,{method:'POST',body:JSON.stringify(body),
          headers:{'Content-Type':'application/json','X-CSRF-Token':me.csrf,
            'X-Workspace-Id':me.user.active.workspaceId,'Idempotency-Key':crypto.randomUUID()}});
        if (!res.ok) throw Error(path+' '+res.status);
        return res.json();
      }
      const {items}=await api('schedule',{limit:100});
      const group=items.find(g=>g.code==='CHN101');
      const {groupName,room,weekday,scheduleVersion,startMin,endMin}=group;
      return api('edit',{groupId:group.id,weekday,room,groupName,startMin,endMin,scheduleVersion,
        lectureOn:date,lectureNo:2,lectureTitle:'古文赏析'});
    },date);
    check(moved.groupId,'调课未成功');
    await student.clock.setFixedTime(new Date(date+'T08:15:00+08:00'));
    await student.setViewportSize(bounds(390));
    await student.reload();
    await theme(student,'sunny');
    await checkHome(student);
    await shot(student,'student-sunny-multiple-390');
    await button(student,'查看课表').click();
    const mon=student.locator('.tt-column').first();
    await mon.locator('.tt-course').nth(1).waitFor();
    check((await mon.locator('.tt-course strong').allTextContents()).join(',')==='电路原理,大学语文','周一未按时间展示两节课');
    check(await student.locator('.tt-course').count()===2,'原排课日仍有重复的调课记录');
    await shot(student,'student-sunny-moved-390');
    const chinese=button(student,'大学语文 · 大学语文合班');
    await chinese.click();
    await student.locator('.tt-detail').getByText(/古文赏析/).waitFor();
    await shot(student,'student-sunny-session-390');
    await button(student,'返回').click();
    await chinese.waitFor();
    const next=button(student,'下一周');
    if(await next.isEnabled()) {
      await next.click();
      await student.locator('.tt-column').nth(3).locator('.tt-course').waitFor();
      check(await mon.locator('.tt-course').count()===1,'单周调课影响了后续周次');
    }
    return true;
  }
  try {
    const teacher=await run('teacher');
    const student=await run('student');
    const moved=await movedClass(teacher,student.p);
    check(!errors,'课表脚本异常');
    return (moved?'单周调课和同日多课通过。':'本学期没有后续周一，跳过调课。')+'师生双主题首页快捷入口、顶部日历、封面进入课表、七日排课、周次与学期、课次详情、课程主页、搜索键盘焦点和 320/390/629 浏览器布局通过。';
  } catch(e) {
    throw Error(stage+' '+e.message);
  } finally {
    for(const context of contexts) await context.close();
  }
}
