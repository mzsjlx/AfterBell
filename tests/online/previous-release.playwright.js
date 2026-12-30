async page => {
  const {origin,hostname}=new URL(page.url());
  if(hostname!=='127.0.0.1') throw Error('Local compatibility check only');
  const button=name=>page.getByRole('button',{name,exact:true});
  let stage='旧版登录';
  page.setDefaultTimeout(15000);
  try {
    const response=await page.request.post(origin+'/__browser-inbox',{headers:{'x-test-inbox':'student01'}});
    if(!response.ok()) throw Error();
    await page.setViewportSize({width:390,height:844});
    await button('密码登录').click();
    await page.getByLabel('账号',{exact:true}).fill('student01');
    await page.getByLabel('密码',{exact:true}).fill(await response.text());
    await page.getByLabel('已阅读并同意体验须知').check();
    await button('登录').click();
    await page.locator('main[data-state="signed-in"]').waitFor();
    stage='课程书架';
    await page.getByText('电路原理',{exact:true}).first().waitFor();
    stage='已提交作业与回执';
    await button('我的作业').click();
    const [res]=await Promise.all([page.waitForResponse(r=>r.url()===origin+'/papers/view'),
      button('打开作业 试点兼容练习').click()]);
    const book=await res.json();
    if(!book.receipt?.id) throw Error();
    await page.getByText(book.receipt.id,{exact:true}).waitFor();
    return 'previous client verified';
  } catch {throw Error('旧客户端兼容检查失败 · '+stage);}
}
