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
          issues.push('账号偏好响应允许缓存');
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
      return document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('button,select,textarea,input')].filter(el => el.offsetWidth).every(el => {
          const box = el.getBoundingClientRect();
          return box.left >= -1 && box.right <= innerWidth + 1;
        });
    });
    check(fits, name + ' 在 ' + width + 'px 横向溢出');
    check(!await tab.locator('[data-lesson-code],.edu-code,code,input[type=password]').count(), '拒绝拍摄敏感字段');
    const overlay = await tab.getByRole('dialog').count() > 0;
    await tab.screenshot({ path: 'output/playwright/p09-preferences-' + name + '-' + width + '.png', fullPage: !overlay, animations: 'disabled' });
  };
  const perform = async (tab, action, trigger) => {
    const path = action.startsWith('/') ? action : '/community/preference-' + action;
    const [response] = await Promise.all([
      tab.waitForResponse(r => r.url() === origin + path && r.request().method() === 'POST'),
      typeof trigger === 'string' ? click(tab, trigger) : trigger(),
    ]);
    check(response.ok(), action + ' 返回 ' + response.status());
    return response;
  };
  const read = async (tab, action, trigger) => (await perform(tab, action, trigger)).json();
  try {
    const [student,pc] = await login('student01',[[320,false],[1440,true,true]]);
    const [admin] = await login('schooladmin01',[[1024,false]]);
    const [peer] = await login('student02',[[390,true]]);
    stage = '字体预览和公共设备';
    await click(student,'我的');
    await click(student,'通用设置');
    await click(student,'字号与阅读');
    await click(student,'紧凑');
    await student.locator('.pf-preview[data-size="compact"]').waitFor();
    check(await student.locator('body').getAttribute('data-density')==='standard','预览覆盖已保存字号');
    await click(student,'舒适');
    await field(student,'护眼阅读模式').check();
    await shot(student,'sample',320);
    const saved = await read(student,'save','保存设置');
    check(saved.revision===1,'保存阅读偏好失败');
    await student.locator('body[data-density="comfortable"][data-eye-care="on"]').waitFor();
    await button(student,'保存设置').waitFor();
    await click(student,'返回');
    stage = '按时区保存跨夜免打扰';
    await click(student,'消息通知');
    await field(student,'作业提醒').uncheck();
    await field(student,'免打扰').selectOption('schedule');
    await fill(student,'开始时间','23:15');
    await fill(student,'结束时间','06:45');
    await field(student,'时区').selectOption('Asia/Shanghai');
    await show(student,'23:15 至 次日 06:45 暂停提醒');
    await shot(student,'quiet',320);
    await read(student,'save','保存设置');
    await student.locator('body[data-preference-revision="2"]').waitFor();
    await button(student,'保存设置').waitFor();
    await click(student,'返回');
    await click(pc,'账户菜单');
    const loaded = await read(pc,'get','通用设置');
    check(loaded.revision===2 && loaded.density==='comfortable' && loaded.eyeCare && !loaded.task &&
      loaded.quietStart===1395 && loaded.quietEnd===405 && loaded.timeZone==='Asia/Shanghai','跨设备读取不一致');
    stage = '保护聊天、作业、上传队列的静态缓存清理';
    await student.evaluate(async()=>{
      const known = await caches.open('afterbell-static-v1');
      await known.put('/assets/bell-test.svg',new Response('icon'));
      await known.put('/assets/afterbell.woff2',new Response('font'));
      await known.put('/drafts/answer.png',new Response('answer'));
      await known.put('/assets/user.png?draft=1',new Response('draft'));
      const pending = await caches.open('afterbell-pending');
      await pending.put('/assets/attachment.png',new Response('upload'));
      localStorage.setItem('test-paper-draft','kept');
      sessionStorage.setItem('test-message-draft','kept');
    });
    await click(student,'设备与缓存');
    await field(student,'提示音与轻触反馈').check();
    await click(student,'清理静态缓存');
    await show(student,'已清理 2 项静态缓存');
    check(await student.evaluate(async()=>{
      const bucket=await caches.open('afterbell-static-v1');
      const pending=await caches.open('afterbell-pending');
      return !await bucket.match('/assets/bell-test.svg') && !await bucket.match('/assets/afterbell.woff2') &&
        await (await bucket.match('/drafts/answer.png')).text()==='answer' &&
        await (await bucket.match('/assets/user.png?draft=1')).text()==='draft' &&
        await (await pending.match('/assets/attachment.png')).text()==='upload' &&
        localStorage.getItem('test-paper-draft')==='kept' && sessionStorage.getItem('test-message-draft')==='kept' &&
        !localStorage.getItem('afterbell.online.feedback.v1');
    }),'静态缓存未正确隔离');
    await shot(student,'cache',320);
    await click(student,'返回');
    await click(pc,'设备与缓存');
    await field(pc,'提示音与轻触反馈').check();
    await pc.reload();
    await pc.locator('body[data-interaction-feedback="on"][data-density="comfortable"]').waitFor();
    stage = '检索帮助、评价和来源';
    await read(student,'help','帮助与反馈');
    await read(student,'help',()=>field(student,'问题分类').selectOption('作业与成绩'));
    await fill(student,'搜索帮助','草稿');
    const filtered=await read(student,'help','搜索');
    check(filtered.items.length===1 && filtered.items[0].article==='draft','帮助检索不符');
    await student.locator('summary').filter({hasText:filtered.items[0].title}).click();
    await read(student,'vote','有帮助');
    await button(student,'已标记有帮助').waitFor();
    await click(student,'去反馈');
    await click(student,'异常反馈');
    const body='字体调大后，想把学习笔记保留在当前页。';
    await fill(student,'反馈内容',body);
    await shot(student,'submit',320);
    const receipt=await read(student,'submit','提交反馈');
    await show(student,'回执号 · '+receipt.ticketId.slice(0,8).toUpperCase());
    const list=await read(student,'tickets','查看受理记录');
    check(list.total===1 && list.items[0].article==='draft' && list.items[0].category==='issue' &&
      list.items[0].source===filtered.items[0].title,'提交来源或类型不符');
    stage = '受理权限与回执';
    await click(peer,'我的');
    await click(peer,'通用设置');
    const other=await read(peer,'tickets','我的反馈');
    check(other.total===0 && !await button(peer,'反馈受理').count(),'同学读到其他人的记录');
    await click(admin,'外观');
    await read(admin,'queue','反馈受理');
    const summary=admin.locator('.pf-ticket summary');
    await summary.click();
    await show(admin,body);
    await read(admin,'queue',()=>read(admin,'handle','受理反馈'));
    await summary.filter({hasText:'已受理'}).click();
    await fill(admin,'回复反馈','已收到建议，感谢反馈。');
    await shot(admin,'admin',1024);
    await read(admin,'queue',()=>read(admin,'handle','回复并完成'));
    const later=await read(student,'tickets','刷新记录');
    check(later.items[0].history.length===2 && later.items[0].status==='resolved','回执未更新');
    await student.locator('.pf-ticket summary').click();
    await show(student,'已收到建议，感谢反馈。');
    await shot(student,'reply',390);
    stage = '公共设备退出';
    await click(student,'返回');
    await click(student,'返回');
    await click(student,'返回');
    await click(student,'个性化');
    await click(student,'光序');
    await click(student,'完成');
    await student.locator('main[data-theme="studio"]').waitFor();
    student.once('dialog',dialog=>dialog.accept());
    await click(student,'退出登录');
    await student.locator('main[data-state="signed-out"][data-theme="sunny"]').waitFor();
    check(await student.evaluate(()=>!document.body.dataset.density && !document.body.dataset.eyeCare &&
      !document.body.dataset.interactionFeedback && !localStorage.getItem('afterbell.online.feedback.v1')),
    '公共设备退出仍保留私人偏好');
    stage = '跨设备冲突、合并本机修改与断线重试';
    const [a,b]=await login('teacher01',[[320,false],[390,true]]);
    for (const mobile of [a,b]) {
      await click(mobile,'我的');
      await click(mobile,'通用设置');
      await click(mobile,'消息通知');
      await field(mobile,'课堂提醒').waitFor();
    }
    await field(a,'课堂提醒').uncheck();
    await field(b,'作业提醒').uncheck();
    const remote=await read(b,'save','保存设置');
    const [rejected]=await Promise.all([
      a.waitForResponse(r=>r.url()===origin+'/community/preference-save'),
      click(a,'保存设置'),
    ]);
    check(rejected.status()===409,'未检测到另一端更新');
    await click(a,'保留我的修改');
    await button(a,'保存设置').waitFor();
    check(!await field(a,'课堂提醒').isChecked()&&!await field(a,'作业提醒').isChecked(),'本机或另一端的修改丢失');
    let written=false;
    await a.route('**/community/preference-save',async route=>{
      const result=await route.fetch({maxRetries:0});
      written=result.ok();
      await result.dispose();
      await route.abort();
    },{times:1});
    await click(a,'保存设置');
    await show(a,'未能确认保存');
    const persisted=await read(a,'save','保存设置');
    check(written&&persisted.revision===remote.revision+1&&!persisted.lesson&&!persisted.task,'重试重复写入或丢失字段');
    check(!issues.length,issues[0]);
    return 'P09 账号与设备偏好、跨夜静音、冲突合并、丢包重试、静态缓存隔离、帮助检索、反馈受理、跨账号隔离和公共设备退出通过。';
  } catch {
    throw Error('P09 偏好验收 · ' + stage + ' · ' + step + ' · ' + events.join(' / '));
  } finally {
    await Promise.all(contexts.map(context=>context.close()));
  }
}
