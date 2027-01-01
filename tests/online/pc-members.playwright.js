async page => {
  // Only use the temporary school created by prepareCourseScreens.
  const {origin,hostname}=new URL(page.url());
  if (hostname!=='127.0.0.1') throw Error('Local preview required');
  const shots='output/playwright/pc-restoration/PC08-A/run/PC04-B/shots/';
  const sizes=[[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
  const contexts=[],issues=[];
  let stage='准备',action='',captures=0;
  const check=(ok,label)=>{if (!ok) {action=label;throw Error();}};
  const field=(root,name)=>root.getByLabel(name,{exact:true});
  const button=(root,name)=>root.getByRole('button',{name,exact:true});
  const click=(root,name)=>{action='点击'+name;return button(root,name).click();};
  const header=p=>p.locator('.pc-head');
  const back=p=>click(p.locator('.pc-head,.pgd-head,.pgb-list,.pmi-main'),'返回');
  async function read(p,path,run) {
    const [reply]=await Promise.all([
      p.waitForResponse(r=>r.url()===origin+path && r.request().method()==='POST'),
      run(),
    ]);
    check(reply.ok(),'接口异常 '+path);
    return reply.json();
  }
  async function login(account,width=1440) {
    stage='虚构身份登录';
    const context=await page.context().browser().newContext({
      viewport:{width,height:900},reducedMotion:'reduce',
    });
    contexts.push(context);
    const p=await context.newPage();
    p.setDefaultTimeout(19000);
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
    return {p};
  }
  const circuit='电路原理 · 电气 2401';
  const nav=p=>read(p,'/academic/catalog',()=>click(p.getByRole('navigation',{name:'主导航'}),'我的课程'));
  const course=p=>p.locator('.pc-catalog');
  async function useTheme(p,theme) {
    if (await p.locator('.online-pc').getAttribute('data-theme')!==theme) await click(header(p),'切换外观');
    await p.locator('.online-pc[data-theme="'+theme+'"]').waitFor();
  }
  const profile=p=>p.locator('.pc-member-profile');
  const person=(p,n)=>p.locator('.pcm-person').filter({hasText:n});
  const people=p=>p.locator('.pcm-person');
  async function capture(p,view,all=false) {
    for(const [width,height] of all?sizes:[[1440,900]]) {
      await p.setViewportSize({width,height});
      for(const theme of ['sunny','studio']) {
        action=theme+' '+view+' '+width;
        await useTheme(p,theme);
        await p.evaluate(async()=>{
          await document.fonts.ready;
          const banner=document.querySelector('.pcd-banner');
          if(banner) {
            const bg=getComputedStyle(banner,'::before').backgroundImage.match(/url\(["']?([^"')]+)/);
            if(bg) {
              const img=new Image();
              img.src=bg[1];
              await img.decode();
            }
          }
          window.scrollTo(0,0);
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        });
        const bad=await p.evaluate(()=>{
          const list=[...document.querySelectorAll('.pc-tc,.pc-class-hub,.pcd-banner,.pcm-tools,.pcm-list,.pcm-person,.pcm-pages,.pc-member-profile,.pcmp-actions,.pcmp-columns')];
          if(document.querySelector('input[type=password],.edu-code,dialog[open]')) return '意外弹层或凭据';
          if(document.documentElement.scrollWidth>innerWidth+1) return '文档越界';
          return list.find(el=>{
            const r=el.getBoundingClientRect();
            return !r.width || r.left< -1 || r.right>innerWidth+1 || el.scrollWidth>el.clientWidth+2;
          })?.className;
        });
        check(!bad,view+' '+width+' '+theme+' '+bad);
        await p.screenshot({path:shots+[theme,view,width].join('-')+'.png',animations:'disabled'});
        captures++;
      }
    }
    await p.setViewportSize({width:1440,height:900});
  }
  async function edges(p,selector) {
    for(const [width,height] of [[1024,640],[1199,840],[1200,840],[1399,840],[1400,840],[1799,950],[1800,950],[2209,1050],[2210,1050],[1536,864]]) {
      await p.setViewportSize({width,height});
      if(width===1024) {
        await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        if(await button(p,'展开导航').count()) await click(p,'展开导航');
        await button(p,'折叠导航').waitFor();
      }
      for(const theme of ['sunny','studio']) {
        await useTheme(p,theme);
        check(await p.locator(selector).first().evaluate(async el=>{
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const r=el.getBoundingClientRect();
          return r.left>=0 && r.right<=innerWidth+1 && document.documentElement.scrollWidth<=innerWidth+1 &&
            [...el.querySelectorAll('button')].every(btn=>btn.getBoundingClientRect().right<=innerWidth+1);
        }),selector+' 宽度 '+width+' '+theme);
      }
      if(width===1024) await click(p,'折叠导航');
    }
    await p.setViewportSize({width:1440,height:900});
    if(await button(p,'展开导航').count()) await click(p,'展开导航');
  }
  async function open(p,label) {
    await nav(p);
    const g=await read(p,'/academic/detail',()=>click(course(p),label));
    await p.locator('.pc-class-hub[data-ready=true]').waitFor();
    return g;
  }
  async function members(p) {
    const data=await read(p,'/academic/members',()=>click(p,'班级成员'));
    await p.locator('.pcm-pages').waitFor();
    return data;
  }
  const choose=async(p,student)=>{
    action='选择当前页成员';
    await person(p,student.number).click();
    await p.locator('.pc-member-profile[data-member="'+student.memberId+'"]').waitFor();
    check((await profile(p).innerText()).includes(student.number),'成员号未对应');
  };
  const filter=async(p,label,value)=>read(p,'/academic/members',()=>field(p,label).selectOption(String(value)));
  const search=async(p,q)=>{
    await field(p,'搜索姓名或学号').fill(q);
    return read(p,'/academic/members',()=>click(p,'搜索'));
  };
  async function exportMatches(p,expected) {
    const book=await read(p,'/grades/ledger',()=>click(p,'导出'));
    check(book.total===expected,'台账与名单人数不同');
    const [data,download]=await Promise.all([read(p,'/grades/export',()=>click(p,'导出 '+expected+' 人')),p.waitForEvent('download')]);
    check(!await download.failure() && data.rows.length===expected && new Set(data.rows.map(s=>s.memberId)).size===expected,'导出范围错误');
    await download.delete();
    await back(p);
    await p.locator('.pcm-pages').waitFor();
    return data;
  }
  try {
    const {p}=await login('teacher01');
    stage='授课安排、班级首页和已发布分段';
    await nav(p);
    await click(course(p),'查看整门课程 电路原理');
    const plan=p.locator('.pc-tc-plan');
    await button(plan,circuit).waitFor();
    await plan.locator('.pc-tc-pending').first().waitFor();
    await capture(p,'agenda');
    const g=await open(p,'大学语文 · 大学语文合班');
    check(await p.locator('.pch-bars button').count()===5 && g.memberCount===4,'已发布分布或人数错误');
    await capture(p,'class',true);
    stage='多行政班名单与预览';
    const roster=await members(p);
    const target=roster.items.find(s=>s.bonus===2);
    check(roster.total===4 && target?.attended===1 && target.meetings===1 && roster.classes.length===2 && roster.bands.join(',')==='0,0,1,1,1','合班指标不符');
    await choose(p,target);
    const about=await profile(p).innerText();
    check(about.includes(g.groupName) && about.includes(target.className) && about.includes('+2'),'班级、加分标注错误');
    await capture(p,'members',true);
    stage='独立详情、个人台账和私信';
    await click(p,'成员详情');
    await p.locator('.pcmp-breakdown').waitFor();
    await capture(p,'profile',true);
    const personal=await read(p,'/grades/ledger',()=>click(p,'个人平时分'));
    check(personal.groupId===g.id && personal.rows.length===1 && personal.rows[0].memberId===target.memberId,'台账串人');
    await back(p);
    await p.locator('.pcmp-breakdown').waitFor();
    await click(p,'发私信');
    await field(p,'消息内容').waitFor();
    check((await p.locator('.msg-body').innerText()).includes(target.name),'私信联系人不符');
    await back(p);
    await p.locator('.pcmp-breakdown').waitFor();
    await back(p);
    await profile(p).waitFor();
    check(await profile(p).getAttribute('data-member')===target.memberId,'返回未选中');
    await click(p,'关闭预览');
    await profile(p).waitFor({state:'detached'});
    await back(p);
    stage='直达分段、评分构成、筛选与导出';
    await p.locator('.pc-class-hub[data-ready=true]').waitFor();
    await p.locator('.pch-bars button').nth(3).click();
    await person(p,target.number).waitFor();
    check(await people(p).count()===1 && await field(p,'筛选分数段').inputValue()==='3','柱图未正确落到分段');
    await choose(p,target);
    await capture(p,'band');
    await filter(p,'筛选行政班',target.classId);
    await filter(p,'成员排序','name');
    await filter(p,'筛选分数段',3);
    const out=await exportMatches(p,1);
    check(out.rows[0].memberId===target.memberId,'导出串人');
    check(await field(p,'成员排序').inputValue()==='name' && await field(p,'筛选行政班').inputValue()===target.classId && await field(p,'筛选分数段').inputValue()==='3','返回丢失筛选');
    const rules=await read(p,'/grades/ledger',()=>click(p,'评分构成'));
    check(rules.groupId===g.id,'评分构成课程错误');
    await back(p);
    await person(p,target.number).waitFor();
    await search(p,'查无此人');
    await p.getByText('没有匹配的成员',{exact:true}).waitFor();
    await capture(p,'no-results');
    await read(p,'/academic/members',()=>click(p,'清除筛选'));
    const byName=await search(p,target.name);
    const byNumber=await search(p,target.number);
    check([byName,byNumber].every(data=>data.total===1 && data.items[0].memberId===target.memberId),'姓名学号检索错误');
    stage='临界尺寸、消息和小铃草稿';
    await choose(p,target);
    await edges(p,'.pc-members');
    await click(p,'成员详情');
    await p.locator('.pcmp-breakdown').waitFor();
    await edges(p,'.pc-member-profile');
    await back(p);
    await profile(p).waitFor();
    for(const [label,text] of [['发送提醒','请核对一下'],['定向巩固','请用自己的话']]) {
      await click(p,label);
      const input=field(p,'消息内容');
      await input.waitFor();
      check((await input.inputValue()).includes(text),'未正确生成'+label+'草稿');
      await input.fill('');
      await back(p);
      await profile(p).waitFor();
    }
    await click(p,'发私信');
    await field(p,'消息内容').fill('保留的草稿');
    await back(p);
    await click(p,'发送提醒');
    check(await field(p,'消息内容').inputValue()==='保留的草稿','未发送的草稿被替换');
    await field(p,'消息内容').fill('');
    await back(p);
    await click(p,'问小铃');
    const prompt=field(p,'给小铃的要求');
    const draft=await prompt.inputValue();
    check(draft.includes('复习建议') && !draft.includes(target.name) && !draft.includes(target.number),'小铃内容有误');
    await prompt.fill('');
    await back(p);
    await profile(p).waitFor();
    stage='单人班与空班';
    const single=await open(p,'电路原理 · 自动化 2402');
    await edges(p,'.pc-course-detail');
    const one=await members(p);
    check(one.total===1 && one.items[0].released==null,'单人未发分数');
    await choose(p,one.items[0]);
    await capture(p,'single');
    stage='180人班与翻页';
    const large=await open(p,'电路原理 · 通识实验班');
    const many=await members(p);
    check(large.id!==single.id && many.total===180,'大班准备错误');
    await choose(p,many.items[2]);
    await capture(p,'large');
    const small=await filter(p,'每页人数',3);
    const next=await read(p,'/academic/members',()=>click(p,'下一页'));
    check(!await profile(p).count() && next.items.length===3 && !next.items.some(s=>small.items.some(i=>i.memberId===s.memberId)),'翻页残留');
    await choose(p,next.items[1]);
    await click(p,'成员详情');
    await p.locator('.pcmp-breakdown').waitFor();
    await back(p);
    await profile(p).waitFor();
    check(await profile(p).getAttribute('data-member')===next.items[1].memberId && await field(p,'每页人数').inputValue()==='3','跨页后退错误');
    await exportMatches(p,180);
    await filter(p,'每页人数',24);
    await filter(p,'每页人数',48);
    const last=await read(p,'/academic/members',()=>click(p,'第 4 页'));
    check(last.items.length===36 && last.total===180,'末页人数错误');
    stage='同名教学班切换';
    const empty=await open(p,'大学语文 · 通识实验班');
    const none=await members(p);
    check(empty.groupName===large.groupName && empty.id!==large.id && !none.total &&
      !await profile(p).count() && await button(p,'导出').isDisabled(),'同名串班');
    await p.getByText('暂无成员',{exact:true}).waitFor();
    await capture(p,'empty');
    const {p:t}=await login('teacher02');
    stage='无发布权的授课教师';
    const limited=await open(t,circuit);
    check(!limited.canPublish && !await button(t,'班级批阅').count(),'错误批阅权限');
    const allowed=await members(t);
    await choose(t,allowed.items[0]);
    check(!await button(t,'导出').count() && allowed.total===3,'导出权限或名单错误');
    stage='模拟失权与断线重试';
    await click(t,'关闭预览');
    await t.route('**/grades/ledger',r=>r.fulfill({status:404,json:{}}),{times:1});
    await people(t).first().click();
    await button(t.locator('.pcm-preview'),'重试').waitFor();
    check(!await profile(t).count() && !await button(t,'发私信').count(),'失权后仍有成员操作');
    await click(t.locator('.pcm-preview'),'重试');
    await profile(t).waitFor();
    await t.route('**/academic/members',r=>r.fulfill({status:503,json:{}}),{times:1});
    await field(t,'成员排序').selectOption('name');
    await button(t.locator('.pc-members'),'重试').waitFor();
    check(!await profile(t).count() && !await people(t).count(),'失败仍展示旧人');
    await click(t.locator('.pc-members'),'重试');
    await people(t).first().waitFor();
    stage='模拟课表冲突与剪贴板拒绝';
    await open(p,circuit);
    await click(p,'编辑授课安排');
    const edit=p.getByRole('dialog',{name:'编辑授课安排'});
    await field(edit,'上课地点').fill('修改后的地点');
    await field(edit,'结束时间').fill('07:30');
    await click(edit,'保存修改');
    await edit.getByRole('alert').filter({hasText:'起止时间'}).waitFor();
    await field(edit,'结束时间').fill('09:30');
    await p.route('**/academic/edit',r=>r.fulfill({status:409,json:{}}),{times:1});
    await click(edit,'保存修改');
    await edit.getByRole('alert').waitFor();
    p.once('dialog',d=>d.dismiss());
    await click(edit,'重新加载');
    check(await field(edit,'上课地点').inputValue()==='修改后的地点','冲突丢失输入');
    p.once('dialog',d=>d.accept());
    await read(p,'/academic/detail',()=>click(edit,'重新加载'));
    await p.locator('.pc-class-hub[data-ready=true]').waitFor();
    await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true}));
    await click(p,'邀请学生');
    await click(p,'复制邀请码');
    await p.getByText('请选中邀请码后手动复制',{exact:true}).first().waitFor();
    check(captures===48 && !issues.length,issues[0]||'截图不齐');
    return 'PC04-B 双主题 48 张。合班预览、成绩私信、筛选排序、分段、同名班、0/1/180 人、跨页和导出、授课权限、消息和小铃草稿、临界尺寸、模拟失权与重试、编辑冲突保稿、复制失败提示通过。';
  } catch(error) {
    throw Error('PC04-B · '+stage+' · '+action+' · '+error.name+' · '+error.stack?.split('\n').find(s=>s.includes('<anonymous>')));
  } finally {await Promise.all(contexts.map(c=>c.close()));}
}
