// playwright-cli run-code --filename=tests/mobile-appearance.playwright.js
// Open the local application first. Never run actions in the operator's browser context.
async page => {
  const origin = page.url().split('#')[0];
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(origin)) throw Error('Local builds only');
  const context = await page.context().browser().newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce'
  });
  await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => route.abort());
  const errors = [];
  const passed = [];
  context.setDefaultTimeout(6000);
  context.on('page', tab => tab.on('pageerror', err => errors.push(err.message)));
  const open = async (role, width = 390) => {
    const tab = await context.newPage();
    await tab.setViewportSize({width, height: width < 360 ? 640 : 844});
    await tab.goto(origin + '#' + role + '/mobile', { waitUntil: 'domcontentloaded' });
    await tab.locator('.sun-home').waitFor();
    return tab;
  };
  const text = (tab, label) => tab.getByText(label, { exact: true }).first();
  const tap = (tab, label) => text(tab, label).click();
  const button = (tab, name) => tab.getByRole('button', { name, exact: true }).first().click();
  const check = (value, msg) => { if (!value) throw Error(msg); passed.push(msg); };
  const choose = async (tab, name) => {
    await button(tab, '切换课程');
    await tab.locator('.open-pref').click();
    await button(tab, name);
    await button(tab, '完成');
    await tab.locator('dialog').waitFor({state: 'hidden'});
  };
  try {
    const learner = await open('student', 320);
    const state = () => learner.evaluate(() => localStorage.getItem('afterbell_v4_app_state'));
    const before = await state();
    await choose(learner, '光序');
    check(before && before === await state(), '切换外观保留原业务状态');
    await learner.reload({waitUntil: 'domcontentloaded'});
    await learner.locator('.nova-jacket').waitFor();
    check(await learner.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '光序刷新与小屏宽度');
    await button(learner, '切换课程');
    await tap(learner, '查看全部课程');
    await text(learner, '信号与系统').waitFor();
    await button(learner, '返回');
    const teacher = await open('teacher');
    await tap(teacher, '我的');
    await tap(teacher, '平时分台账');
    await text(teacher, '班级平时分').waitFor();
    await button(teacher, '返回');
    await tap(teacher, '班级成员');
    await text(teacher, '学号').waitFor();
    await button(teacher, '返回');
    await tap(teacher, '首页');
    await tap(teacher, '开始上课');
    const passcode = async () => (await teacher.locator('.dl-number').getAttribute('aria-label')).slice(-4);
    const code = await passcode();
    await button(teacher, '返回');
    await tap(teacher, '我的课程');
    await tap(teacher, '自动化 2402 班');
    await tap(teacher, '返回授课班级');
    check(code === await passcode(), '进入其他班级后保留原课堂和口令');
    await tap(learner, '去签到');
    await learner.getByLabel('四位签到口令').fill(code);
    await tap(learner, '确认签到');
    await text(learner, '已签到').waitFor();
    await teacher.getByText(/已到\s*32\s*\/\s*35/).first().waitFor();
    await tap(teacher, '快问');
    await tap(teacher, '发给全班');
    await tap(learner, '快答');
    const answer = '保留受控源并在端口接入测试电源，再取电压和电流的比值。';
    const writing = learner.locator('textarea:visible').first();
    await writing.fill(answer);
    const settings = await open('student');
    await choose(settings, '晴日');
    await learner.locator('.mobile-appearance[data-theme=sunny]').waitFor();
    check(await writing.inputValue() === answer, '跨窗口换肤保留快答草稿');
    await tap(learner, '提交快答');
    await text(teacher, answer).waitFor();
    await tap(teacher, '收卷');
    await tap(teacher, '下课');
    await tap(teacher, '仅保存复盘并下课');
    await learner.getByText(/已下课/).first().waitFor();
    passed.push('签到、快问、快答、收卷、下课与归档');
    // Use the project's existing graded package to exercise extension storage without resubmitting it.
    const writingTab = await open('student');
    const extension = async () => {
      await tap(writingTab, '我的');
      await tap(writingTab, '已批改答卷');
      await tap(writingTab, '含受控源戴维南等效课后巩固');
      await tap(writingTab, '拓展问答');
      return writingTab.getByLabel('拓展作答');
    };
    const draft = '先求总电流，再计算功率。\n'.repeat(160);
    const box = await extension();
    const checkWritingArea = async (mode) => {
      for (const [width, height] of [[760, 360], [768, 360], [844, 390], [1023, 480], [390, 844]]) {
        await writingTab.setViewportSize({width, height});
        await writingTab.waitForFunction(() => {
          const el = document.querySelector('#writing-draft');
          if (!el || el.clientHeight < parseFloat(getComputedStyle(el).lineHeight)) return false;
          const rect = el.getBoundingClientRect();
          return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === el;
        });
        check(await box.inputValue() === draft, mode + ' · ' + width + ' 旋转后书写框可用且草稿保留');
      }
    };
    await box.fill(draft);
    await box.blur();
    await checkWritingArea('晴日拓展');
    await tap(writingTab, '下一问');
    await tap(writingTab, '上一问');
    check(await box.inputValue() === draft, '拓展长文切题可恢复');
    await choose(settings, '光序');
    await writingTab.locator('.mobile-appearance[data-theme=studio]').waitFor();
    await writingTab.reload({waitUntil: 'domcontentloaded'});
    const restored = await extension();
    check(await restored.inputValue() === draft, '拓展长文换肤刷新可恢复');
    await button(writingTab, '展开专注书写');
    await text(writingTab, '专注书写').waitFor();
    await checkWritingArea('光序专注书写');
    await writingTab.close();
    await tap(settings, '我的');
    await button(settings, '设置');
    await tap(settings, '切换至教师端');
    await settings.waitForURL('**/#teacher/mobile');
    await settings.reload({waitUntil: 'domcontentloaded'});
    await text(settings, '开始上课').waitFor();
    passed.push('切换身份后刷新仍在教师端');
    check(errors.length === 0, '未出现页面异常');
    return passed;
  } finally {
    await context.close();
  }
}
