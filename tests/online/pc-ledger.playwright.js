async page => {
  // The CLI preview seeds a disposable school. All read/write checks below use the local API.
  const {hostname,origin}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local preview only');
  const mainSize={width:1440,height:900};
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const dir='output/playwright/pc-restoration/PC08-A/run/PC07-B/shots/';
  const sessions=[],issues=[],pictures=new Set();
  let stage='登录',action='';
  const peers=new Map();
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
    p.on('dialog',d=>d.accept());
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
          const root=document.querySelector('.pgb,.plb,.pgd,.pgr');
          if(!root) return '成绩页缺失';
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
            return r.width>1 && !el.closest('.pgb-scroll') && (r.left < -1 || r.right>innerWidth+1);
          });
          if(out) return out.tagName+' 越界';
          const footer=root.querySelector('.pgd-editor + footer button:last-child');
          if(footer && footer.getBoundingClientRect().bottom>innerHeight) return '更正或录入底部返回按钮未完整显示';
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
  const teacherNo='20240103';
  const pick=data=>data.rows.find(r=>r.number===teacherNo);
  const ledger=(p,trigger)=>read(p,'/grades/ledger',trigger);
  const report=p=>p.locator('.plb');
  const grades=p=>p.locator('.pgb-list');
  const home=p=>p.locator('.plb-home').waitFor();
  const choosing=(p,name,value)=>ledger(p,()=>field(p,name).selectOption(value));
  async function initial(t,s) {
    stage='读取台账与未发布资料';
    let current=await ledger(t,()=>click(nav(t),'平时分台账'));
    const groupId=current.groups.find(g=>g.name==='电气 2401').id;
    if(current.groupId!==groupId) current=await choosing(t,'成绩班级',groupId);
    check(current.total===3 && pick(current).status==='estimated','首个班级未取到 3 人名单及试算行');
    check(pick(current).scores.homework===88 && pick(current).bonus===2,'作业均分或课堂加分不符');
    check(current.rule.revision===1 && current.rows.filter(r=>r.status==='published').length===2,'初始规则版本或已发布人数不符');
    const large=current.groups.find(g=>g.name==='通识实验班').id;
    await click(nav(s),'我的学情');
    await field(s,'成绩班级').waitFor();
    if(await field(s,'成绩班级').inputValue()!==groupId) await choosing(s,'成绩班级',groupId);
    const blank=await ledger(s,'刷新成绩');
    check(blank.groupId===groupId && blank.rows.length===0 && !blank.problems.length,'未发布总评越权可见');
    await report(s).locator('.plb-empty .plb-caption .plb-line').waitFor();
    await shoot(s,'unpublished');
    return {groupId,large};
  }

  async function scoring(t,s,groupId) {
    stage='规则版本、试算、偏好';
    await click(grades(t),'计分规则');
    const rules=t.locator('.pgr'),person=t.locator('.pgd');
    await rules.waitFor();
    for(const [label,weight] of [['课堂','20'],['作业','35'],['测试','20'],['考试','25']])
      await fill(rules,label+'权重',weight);
    await show(rules,'89.65');
    check(await button(rules,'确认规则').isDisabled(),'未复核即可保存规则');
    await field(rules,'已核对样表和计分规则').check();
    await shoot(t,'rules');
    const save=(action,name)=>ledger(t,()=>read(t,'/grades/'+action,name));
    const choice=rules.locator('.lg-pref').getByRole('checkbox');
    const original=await choice.isChecked();
    await choice.setChecked(!original);
    await click(rules,'确认规则');
    await show(rules,'请先保存助教偏好，再确认规则。');
    check(await field(rules,'作业权重').inputValue()==='35' && await choice.isChecked()!==original,'助教偏好或权重草稿丢失');
    await choice.setChecked(original);
    const updated=await save('rule','确认规则');
    check(updated.rule.revision===2 && updated.rule.weights.test===20,'规则未形成新版本');
    check(updated.rows.every(r=>r.status!=='published'||r.rule.revision===1),'新规则改写已发布记录');
    const pref=rules.locator('.lg-pref');
    const assist=pref.getByRole('checkbox');
    await assist.waitFor();
    const before=await assist.isChecked();
    await assist.setChecked(!before);
    await shoot(t,'preferences');
    const saved=await read(t,'/grades/preferences',()=>read(t,'/grades/preference','保存偏好'));
    check(saved.assist!==before,'助教偏好保存错误');
    await button(rules,'确认规则').waitFor();
    await click(rules,'返回台账');

    stage='录入、暂记和确认';
    const open=async()=>{
      await button(grades(t),'查看成绩 '+teacherNo).waitFor();
      return ledger(t,()=>click(grades(t),'查看成绩 '+teacherNo));
    };
    const selected=await open();
    check(selected.total===1 && pick(selected)?.attended===6,
      '个人成绩或出勤记录错误 '+selected.total+'/'+pick(selected)?.attended);
    await click(person,'录入成绩');
    await fill(t,'课堂基础分','88');
    await fill(t,'测试分','84');
    await fill(t,'考试分','92');
    await t.locator('.pgd-editor').waitFor();
    await shoot(t,'editor');
    const partial=pick(await save('record','暂记'));
    check(partial.status==='provisional' && partial.scores.total===88.6,'暂记或试算错误');
    await click(person,'录入成绩');
    check(await field(t,'测试分').inputValue()==='84','暂记分项未保留');
    const approved=pick(await save('record','确认成绩'));
    check(approved.status==='confirmed' && approved.scores.classroom===90,'未按加撤分还原课堂分');
    check((await ledger(s,'刷新成绩')).total===0,'确认后尚未发布的成绩可见');
    await click(person,'返回台账');
    stage='发布和更正';
    await button(grades(t),'发布已确认成绩').waitFor();
    const sent=await save('release','发布已确认成绩');
    check(pick(sent).status==='published' && sent.rows.filter(r=>r.status==='published').length===3,'发布范围不符');
    const first=await ledger(s,'刷新成绩');
    check(first.total===1 && pick(first).scores.total===88.6,'学生首次发布成绩不符');
    await open();
    await click(person,'更正成绩');
    await fill(t,'考试分','97.6');
    check(await button(t,'更正并发布').isDisabled(),'更正原因缺失也允许发布');
    await fill(t,'更正原因','复核试卷后补计步骤分。');
    await t.setViewportSize({width:390,height:844});
    await t.locator('.online-pc').waitFor({state:'detached'});
    check(await field(t,'更正原因').inputValue()==='复核试卷后补计步骤分。','缩小窗口丢失更正原因');
    await t.setViewportSize({width:1440,height:900});
    await t.locator('.online-pc').waitFor();
    await button(t,'更正并发布').click({trial:true});
    check(await field(t,'考试分').inputValue()==='97.6','还原窗口丢失分项');
    await shoot(t,'correction');
    const corrected=pick(await save('record','更正并发布'));
    check(corrected.status==='corrected' && corrected.scores.total===90,'更正未更新或重复加分');
    await button(person,'更正成绩').waitFor();
    await person.locator('.pgd-neighbours').waitFor();
    await shoot(t,'individual');
    await click(person,'返回台账');
    await grades(t).locator('[data-member]').first().waitFor();
    await shoot(t,'ledger',true);
    stage='按已发布分段筛选与确认全量恢复';
    const band=grades(t).locator('button[data-band="4"]');
    const top=await ledger(t,()=>band.click());
    check(top.total===1 && pick(top).memberId===approved.memberId,'分段与姓名错位');
    const restored=await ledger(t,()=>click(grades(t),'清除筛选'));
    check(restored.total===3 && restored.groupId===groupId,'清除筛选丢失原班级');
  }


  async function learn(s,groupId) {
    stage='只读本人已公开的成绩与来源';
    const book=await ledger(s,'刷新成绩');
    const row=pick(book),root=report(s);
    check(book.groupId===groupId && book.rows.length===1 && row.scores.total===90 &&
      row.history.map(x=>x.scores.total).join(',')==='88.6,90','学生成绩或历史记录不符');
    check(book.meetings===6 && book.attended===6 && row.bonuses.map(e=>e.delta).sort().join(',')==='-1,1,2','出勤或加分未对账');
    check(!book.questions && !book.problems.length && !row.current,'教师专属内容泄露');
    await home(s);
    const back=async()=>{await click(root.locator('.plb-head'),'返回');await home(s);};
    const trend=s.locator('.plb-trend [data-recipient]');
    check(await trend.count()===6,'近期已发布作业数量不符');
    const first=await trend.first().getAttribute('data-recipient');
    check(row.tasks.some(t=>t.recipientId===first && t.score===68 && t.published),'趋势与批阅分数不符');
    check(await root.locator('.plb-tick span').evaluateAll(labels=>labels.length>0 &&
      labels.every(y=>y.getBoundingClientRect().height<=parseFloat(getComputedStyle(y).fontSize)*1.6)),'趋势图刻度换行');
    await shoot(s,'learning',true);
    await click(root,'查看构成');
    await s.locator('.plb-score').waitFor();
    await show(s.locator('.plb-score'),'撤销加分');
    await shoot(s,'score');
    await back();

    stage='按章检索、从原题回看本人答卷';
    await click(root,'全部章节');
    const mastery=s.locator('.plb-mastery');
    await mastery.locator('[data-topic="相量法"]').click();
    const source=mastery.locator('.plb-link[title]').first();
    await source.waitFor();
    check(book.chapters.find(c=>c.name==='相量法')?.sources[0]?.recipientId===first,'章节关联到错误答卷');
    await shoot(s,'mastery');
    await fill(s,'搜索知识点','相量');
    check(await mastery.locator('[data-topic]').count()===1,'章节搜索返回无关章节');
    const original=await read(s,'/grades/detail',()=>source.click());
    check(original.row.recipientId===first,'错题链接脱离当前收件人');
    const sheet=s.locator('.pcf-feedback');
    await sheet.waitFor();
    if(await button(sheet,'完成').isVisible())await click(sheet,'完成');
    await click(sheet,'返回');
    await source.waitFor();
    check(await field(s,'搜索知识点').inputValue()==='相量','回看错题后搜索条件丢失');
    await back();
    stage='表现记录撤销与课堂追溯';
    await click(root,'查看表现记录');
    const history=s.locator('.plb-records');
    await show(history,'教师评价');
    await shoot(s,'records');
    await click(history.locator('.plb-tabs'),'课堂互动');
    await show(history,'撤销加分');
    const lesson=await read(s,'/lessons/detail',()=>click(history,'回到本讲小结'));
    check(row.bonuses.some(b=>b.lessonId===lesson.id),'加分跳转课次不符');
    await click(s.locator('.psj-detail'),'返回');
    await history.waitFor();
    await back();

    stage='切班清除已发布分数，返回拓展记录';
    const other=book.groups.find(g=>g.name==='大学语文合班').id;
    await choosing(s,'成绩班级',other);
    await s.locator('.plb-empty').waitFor();
    check(!await trend.count(),'未发布班级留有原班级趋势');
    await choosing(s,'成绩班级',groupId);
    await home(s);
    await click(root,'错题与拓展');
    const practice=s.locator('.plb-practice');
    await button(practice,'拓展问答').waitFor();
    await shoot(s,'practice');
    const extension=await read(s,'/papers/view',()=>click(practice,'拓展问答'));
    check(extension.recipientId===first && extension.drafts.some(d=>d.extension && d.body.includes('保持电压')),'拓展错题来源或原文错误');
    await field(s,'拓展作答').waitFor();
    check((await field(s,'拓展作答').inputValue()).includes('保持电压'),'已保存的拓展内容缺失');
  }

  async function analysis(t) {
    stage='班级分析、个人关注与知识点失分情况';
    await click(grades(t),'班级数据');
    const area=t.locator('.pgb-analysis');
    const topic=area.locator('.pgb-mastery [data-topic="相量法"]');
    await topic.waitFor();
    await shoot(t,'analysis');
    await topic.click();
    await t.locator('.pgb-topic').waitFor();
    await show(t.locator('.pgb-mistake'),'440 W');
    await shoot(t,'topic');
    await click(t.locator('.pgb'),'返回');
    await topic.waitFor();
    await click(area,'重点关注');
    await area.locator('.pgb-attention [data-member]').first().waitFor();
    await shoot(t,'attention');

    stage='按同问人数回查原课堂，不泄露提问者';
    const archive=await ledger(t,()=>click(area,'高频提问'));
    check(archive.questions?.length===6 && archive.questions.every(q=>q.body && q.lessonId && !('memberId' in q) &&
      !('author' in q)),'跨课次疑问遗漏或识别信息泄露');
    const selected=archive.questions[0];
    const question=area.locator('[data-question="'+selected.id+'"]');
    await question.waitFor();
    await shoot(t,'questions');
    const lesson=await read(t,'/lessons/detail',()=>question.click());
    check(lesson.id===selected.lessonId && lesson.activity.questions.some(q=>q.id===selected.id),'班级提问追溯错讲');
    await show(t.locator('.ptj-thread'),selected.body);
    await click(t.locator('.ptj-detail'),'返回');
    await question.waitFor();
    await click(area,'返回');
    await grades(t).waitFor();
    await field(grades(t),'成绩班级').waitFor();
  }


  async function bulk(t,large) {
    stage='180 人教学班、同名学生与跨页选择';
    const root=grades(t), clear=()=>ledger(t,()=>click(root,'清除筛选'));
    const current=await choosing(t,'成绩班级',large);
    check(current.total===180 && current.rows.length<180,'180 人班级数据未分页');
    let first=current;
    if(current.rows.length!==9) first=await choosing(t,'每页人数','9');
    const list=root.locator('button[data-member]');
    await list.nth(8).waitFor();
    check(await list.count()===9,'未按所选页长展示 9 人');
    await shoot(t,'large');
    await click(root,'完整台账');
    const second=await ledger(t,()=>click(root,'下一页'));
    await button(root,'精简列').waitFor();
    check(second.total===180 && !second.rows.some(r=>first.rows.some(f=>f.memberId===r.memberId)),'翻页重复名单');
    const search=async text=>{
      await fill(root,'搜索姓名或学号',text);
      return ledger(t,()=>click(root,'搜索'));
    };
    const twins=await search(first.rows[0].name);
    await click(root,'精简列');
    check(twins.total===2 && new Set(twins.rows.map(x=>x.number)).size===2,'同名学生被合并');
    const target=twins.rows[1];
    await click(root,'查看成绩 '+target.number);
    await t.locator('.pgd[data-member="'+target.memberId+'"]').waitFor();
    await click(t.locator('.pgd'),'返回台账');
    await list.nth(1).waitFor();
    check(await field(root,'搜索姓名或学号').inputValue()===target.name,'返回丢失同名检索');
    stage='单人、空匹配和全部过滤结果';
    const single=await search(target.number);
    check(single.total===1 && single.rows[0].memberId===target.memberId,'按学号筛选错人');
    await list.waitFor();
    await shoot(t,'single');
    const none=await search('20249999');
    check(none.total===0 && none.rows.length===0,'无匹配时名单不为空');
    await root.locator('.pgb-empty').waitFor();
    check(await button(root,'导出成绩单').isDisabled(),'空名单仍可导出');
    await shoot(t,'none');
    await clear();
    await list.nth(8).waitFor();
    const filter=field(root,'筛选行政班');
    await filter.locator('option').nth(2).waitFor({state:'attached'});
    const classId=await filter.locator('option').nth(1).getAttribute('value');
    const half=await choosing(t,'筛选行政班',classId);
    check(half.total===90 && half.rows.length===9,'行政班筛选未按全量处理');
    await list.nth(8).waitFor();
    stage='导出浏览器失败后保留筛选，用权限内全量重试';
    const dialog=t.locator('.pgb-export');
    const open=async()=>{
      await click(root,'导出成绩单');
      await dialog.waitFor();
      await show(dialog,'90 人');
    };
    await open();
    await shoot(t,'export');
    const path=origin+'/grades/export';
    const intercept=r=>r.fulfill({status:503,json:{message:'暂时无法导出',code:'SERVICE_UNAVAILABLE'}});
    await t.route(path,intercept,{times:1});
    const [failed]=await Promise.all([waitFor(t,'/grades/export'),click(dialog,'导出 90 人')]);
    check(failed.status()===503,'模拟导出失败未命中');
    await root.getByRole('alert').first().waitFor();
    check(await filter.inputValue()===classId,'失败丢失筛选');
    await open();
    const [csv,download]=await Promise.all([
      read(t,'/grades/export',()=>click(dialog,'导出 90 人')),t.waitForEvent('download'),
    ]);
    check(!await download.failure() && download.suggestedFilename().endsWith('.csv'),'下载文件失败');
    await download.delete();
    check(csv.rows.length===90 && new Set(csv.rows.map(r=>r.memberId)).size===90 &&
      half.rows.every(r=>csv.rows.some(f=>r.memberId===f.memberId)),'跨页导出名单遗漏或重复');
    await t.evaluate(()=>{
      window.print=()=>{window.printedRows=[...document.querySelectorAll('.lg-print tbody tr')].map(row=>row.cells[0].innerText);};
    });
    await open();
    await field(dialog,'打印成绩单').check();
    const print=await read(t,'/grades/export',()=>click(dialog,'打印 90 人'));
    await t.waitForFunction(()=>Array.isArray(window.printedRows));
    const printed=await t.evaluate(()=>window.printedRows);
    check(print.rows.length===90 && printed.join(',')===csv.rows.map(r=>r.number).join(','),'打印名单与授权导出结果不一致');
    const all=await clear();
    check(all.total===180,'清除筛选未还原 180 人');
    await click(root,'导出成绩单');
    const [full,file]=await Promise.all([
      read(t,'/grades/export',()=>click(dialog,'导出 180 人')),t.waitForEvent('download'),
    ]);
    check(!await file.failure() && full.rows.length===180 && new Set(full.rows.map(r=>r.number)).size===180,
      '全班导出被当前页截断');
    await file.delete();
  }

  try {
    const t=await tab('teacher01'),s=await tab('student01');
    for(const p of [t,s]) peers.set(p,await tab(false,p.context()));
    const {groupId,large}=await initial(t,s);
    await scoring(t,s,groupId);
    await learn(s,groupId);
    await analysis(t);
    await bulk(t,large);
    check(pictures.size===60,'实拍数量异常 '+pictures.size);
    check(!issues.length,issues[0]);
    return 'PC07-B 晴日、光序 20 个状态，学情及台账六尺寸共 60 张。两版计分规则、助教偏好、暂记、确认、发布与更正，个人成绩和历史、趋势与错题回查、拓展、加分撤销、出勤、章节、重点关注和跨讲次疑问追溯通过。180 人同名、分段、零人和单人、导出失败重试、跨页 90 人 CSV 与打印内容核对、180 人整班 CSV 下载通过。';
  } catch(error) {
    throw Error('PC07-B · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.match(/<anonymous>:\d+:\d+/g)?.join(' '));
  } finally {
    for(const ctx of sessions.reverse()) await ctx.close();
  }
}
