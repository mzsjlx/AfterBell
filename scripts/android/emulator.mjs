// This is a dedicated, disposable AVD. Do not install anything on a personal phone.
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { adb, artifact, out, version, build } from './tools.mjs';
import { withAccountDatabase } from '../../tests/online/fixture.mjs';
import { seedPeople, seedAcademics } from '../../apps/api/scripts/local-fixtures.mjs';
import { createApp } from '../../apps/api/dist/app.js';
import { gateway } from '../lesson-trial.mjs';
import { sampleCoursework } from '../sample-coursework.mjs';
import { academicClient, signIn as signInClient } from '../../apps/api/test/academic-fixture.mjs';

const target = 'emulator-5582';
const appId = 'cn.afterbell.trial';
const teacher = process.argv.includes('--teacher');
const pictures = 'output/playwright/android-' + build;
const reports = 'output/verification/android-' + build;
const port = 'tcp:5174';
const action = (args, options) => execFileSync(adb, ['-s', target, ...args], {
  windowsHide:true, timeout:35000, encoding:'utf8', maxBuffer:5000000, ...options,
});
const shell = (...args) => action(['shell', ...args]).trim();
const requireOk = (ok, message) => { if (!ok) throw Error(message); };
const apk = join(out, artifact);
const hash = createHash('sha256').update(readFileSync(apk)).digest('hex');
requireOk(JSON.parse(readFileSync(join(out, 'build.json'))).sha256 === hash, 'Rebuild the test APK');
requireOk(action(['emu','avd','name']).split(/\s+/)[0] === 'AfterBell35'
  && shell('getprop','ro.kernel.qemu') === '1' && shell('getprop','sys.boot_completed') === '1',
'Start the isolated AfterBell35 AVD on port 5582');
requireOk(!action(['reverse','--list']).includes(port), 'Remove the existing 5174 mapping on this test AVD first');
const report = { version, build, apkSha256:hash, avd:'AfterBell35', model:shell('getprop','ro.product.model'),
  android:shell('getprop','ro.build.version.release'), sdk:shell('getprop','ro.build.version.sdk'),
  system:shell('getprop','ro.build.id'), webview:shell('dumpsys','webviewupdate').match(/Current WebView package .*?: \(([^)]+)\)/)?.[1],
  checks:[] };
const pass = name => { report.checks.push(name); console.log('PASS', name); };
const xml = '/sdcard/afterbell-ui-' + process.pid + '.xml';
// This process also serves the AVD's API. A synchronous accessibility dump
// blocks the API for several seconds on a software-rendered AVD.
const execAsync = promisify(execFile);
const dump = async () => {
  for (let attempt = 0; ; attempt++) {
    try {
      await execAsync(adb, ['-s',target,'shell','uiautomator','dump',xml], {windowsHide:true, timeout:35000});
      return shell('cat',xml);
    } catch (error) {
      // AVD can reclaim the reader during startup. Retry only the read,
      // never a tap or submission, and discard any partial tree first.
      if (error.code !== 137 || attempt >= 2) throw error;
      console.warn('Retrying interrupted UI read');
    } finally {
      shell('rm','-f',xml);
    }
    await sleep(800);
  }
};
async function find(label, scroll = false, attempts = 3) {
  // UiAutomator only exposes visible nodes. Use the semantic label, never saved coordinates.
  for (let attempt = 0; attempt < attempts; attempt++) {
    const tree = await dump();
    const items = [...tree.matchAll(/<node [^>]*>/g)].map(x => x[0]);
    const node = typeof label === 'number'
      ? items.filter(n => n.includes('class="android.widget.EditText"'))[label]
      : items.find(n => n.includes('text="' + label + '"') || n.includes('content-desc="' + label + '"'));
    const box = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if (box && Number(box[3]) > Number(box[1]) && Number(box[4]) > Number(box[2]))
      return [1,2].map(i => String(Math.floor((Number(box[i])+Number(box[i+2]))/2)));
    if (scroll) shell('input','swipe','350','1310','350','770','400');
    await sleep(500);
  }
  throw Error('Android screen did not contain ' + label);
}
async function tap(label, scroll) {
  shell('input', 'tap', ...await find(label, scroll));
  await sleep(480);
}
async function type(value) {
  requireOk(/^[\w.-]+$/.test(value), 'Unsupported fixture');
  // The generated proof never appears in process arguments or saved snapshots.
  action(['shell'], {input:'input text ' + value + '\nexit\n', stdio:['pipe','ignore','ignore']});
  await sleep(350);
  if (shell('dumpsys','input_method').includes('mInputShown=true')) shell('input','keyevent','4');
  await sleep(450);
}
function picture(name) {
  const capture = action(['exec-out','screencap','-p'], {encoding:null});
  writeFileSync(join(pictures, 'avd-' + name + '.png'), capture);
}
function launch() {
  const start = shell('am','start','-W','-n',appId + '/.MainActivity');
  requireOk(start.includes('Status: ok'), 'Unable to launch main activity');
}
async function signIn(name, password) {
  await tap('已阅读并同意体验须知');
  await tap(0);
  requireOk(shell('dumpsys','input_method').includes('mInputShown=true'), 'No software keyboard');
  await type(name);
  await tap(1);
  await type(password);
  await tap('登录');
  await find('查看全部课程');
  await find('切换课程');
}
async function mobileHome(role) {
  const primary = role === 'teacher' ? '开始上课' : '进入课堂';
  await find('我的');
  await find('查看课表');
  await find(primary);
  await sleep(800);
  picture(role);
  await tap('切换课程');
  await find('个性化');
  picture(role + '-picker');
  shell('input','keyevent','4');
  await find('切换外观');
  await tap('切换外观');
  await find('查看全部课程');
  await find(primary);
  await sleep(700);
  picture(role + '-alternate');
  await tap('切换外观');
  await find('切换课程');
  pass('移动首页、切课弹层、系统返回与两种外观');
}

async function startAndResume(db) {
  await tap('开始上课');
  await find('下课');
  const started = async () => (await db.query('SELECT id,ended_at FROM lessons')).rows;
  const before = await started();
  requireOk(before.length === 1 && !before[0].ended_at, 'Teacher did not start exactly one lesson');
  shell('input','keyevent','4');
  await tap('继续上课');
  await find('下课');
  const after = await started();
  requireOk(after.length === 1 && after[0].id === before[0].id && !after[0].ended_at, 'Lesson changed on return');
  shell('input','keyevent','4');
  await find('继续上课');
  pass('教师封面开课、系统返回与继续上课，数据库保留同一课次');
}

async function joinLesson(apiPort, accounts) {
  const teacherClient = await signInClient(() => academicClient(() => 'http://127.0.0.1:' + apiPort,
    'http://127.0.0.1:5174'), accounts, 'teacher01');
  try {
    await tap('进入课堂');
    await find('等待老师上课');
    const waiting = await dump();
    const { groups } = await teacherClient.paper('catalog');
    const group = groups.find(g => waiting.includes('text="' + g.name + '"'));
    requireOk(group, 'Waiting room does not match a teaching group');
    const lesson = await teacherClient.lesson('start', {groupIds:[group.id]});
    requireOk(/^\d{4}$/.test(lesson.code) && lesson.present === 0, 'Check-in not ready');
    // The home page refreshes classroom status every six seconds.
    await find('老师已开始上课', false, 6);
    await tap('进入课堂');
    await tap(0, true);
    await type(lesson.code);
    await tap('确认签到', true);
    await find('已签到');
    const updated = await teacherClient.lesson('detail',{lessonId:lesson.id});
    requireOk(updated.present === 1, 'Attendance was not reflected on the teacher API');
    pass('学生从等待进入课堂，键盘签到后教师接口人数从 0 到 1');
  } finally {
    await teacherClient.auth('logout',{});
  }
}

async function teacherFlow(databaseUrl, accounts, db) {
  // The emulator's host alias reaches a loopback listener. No external LAN port is opened.
  const authority = '10.0.2.2:5184';
  const app = await createApp({databaseUrl, port:0, auth:{origin:'http://' + authority}});
  let trial;
  try {
    const api = await app.listen(0,'127.0.0.1');
    await sampleCoursework(db, 'http://127.0.0.1:' + api.address().port, 'http://' + authority, accounts);
    trial = gateway(authority, peer => peer === '127.0.0.1', new Map(), api.address().port);
    await new Promise((resolve, reject) => trial.once('error', reject).listen(5184, '127.0.0.1', resolve));
    await tap(0);
    shell('input','keyevent','KEYCODE_MOVE_END');
    shell('input','keyevent',...Array(16).fill('KEYCODE_DEL'));
    await type('10.0.2.2');
    await tap('进入铃后');
    for (let attempt = 0; attempt < 9; attempt++) {
      const current = await dump();
      if (current.includes('已阅读并同意体验须知')) break;
      if (current.includes('暂时无法连接')) await tap('重试');
      await sleep(650);
    }
    picture('teacher-entry');
    await find('已阅读并同意体验须知');
    await find('切换外观');
    if (!(await dump()).includes('光序')) await tap('切换外观');
    await signIn('teacher01', accounts.teacher01);
    for (let wait = 0; wait < 5 && (await dump()).includes('加载中'); wait++) await sleep(1000);
    await mobileHome('teacher');
    pass('模拟器主机别名联测、教师登录、切换外观');
    await startAndResume(db);
    await tap('我的资料', true);
    await sleep(2500);
    picture('teacher-materials');
    await tap('上传资料', true);
    await sleep(1500);
    picture('teacher-upload');
    const upload = await dump();
    const chooser = ['选择文件', '课件或文档', '选择本机文件'].find(label =>
      upload.includes('text="' + label + '"') || upload.includes('content-desc="' + label + '"'));
    requireOk(chooser, 'File chooser control missing');
    await tap(chooser, true);
    requireOk((await dump()).includes('documentsui'), 'System picker not opened');
    shell('input','keyevent','4');
    await find(chooser);
    pass('打开系统文件选择器，取消后仍可选择');
  } finally {
    if (trial?.listening) { trial.close(); trial.closeAllConnections(); }
    await app.close();
  }
}
process.env.AGENT_MODEL_MODE = 'template';
delete process.env.AGENT_MODEL_KEY;
delete process.env.AGENT_MODEL_WORKSPACES;
mkdirSync(pictures, {recursive:true});
mkdirSync(reports, {recursive:true});
const previous = shell('dumpsys','package',appId);
const previousBuild = Number(previous.match(/versionCode=(\d+)/)?.[1]) || null;
const firstInstalled = text => text.match(/firstInstallTime=([\d-]+ [\d:]+)/)?.[1];
requireOk(action(['install','-r',apk]).includes('Success'), 'APK install failed');
const installed = shell('dumpsys','package',appId);
requireOk(installed.includes('versionCode=' + build + ' ') && installed.includes('versionName=' + version), 'Version mismatch');
report.previousBuild = previousBuild;
if (previousBuild && previousBuild < build) {
  requireOk(firstInstalled(previous) && firstInstalled(previous) === firstInstalled(installed), 'First install time changed');
  pass('原应用覆盖升级，首次安装时间保持不变');
  writeFileSync(join(reports, 'avd-upgrade.json'), JSON.stringify(report, null, 2) + '\n');
}
pass('Android 安装与包信息');
let reversed = false;
try {
  shell('input','keyevent','82');
  shell('am','force-stop',appId);
  launch();
  await find('进入铃后');
  if (!teacher) {
    picture('connect');
    await tap('使用 USB 连接');
    await tap('连接电脑 · USB');
    await find('重试');
    picture('offline-fixed');
    pass('冷启动与未连接状态');
  }
  await withAccountDatabase(async (databaseUrl, _invite, db) => {
    const accounts = await seedPeople(db);
    await seedAcademics(db);
    if (teacher) return teacherFlow(databaseUrl, accounts, db);
    const app = await createApp({databaseUrl, port:0, auth:{origin:'http://127.0.0.1:5174'}});
    try {
      const api = await app.listen(0,'127.0.0.1');
      await sampleCoursework(db, 'http://127.0.0.1:' + api.address().port, 'http://127.0.0.1:5174', accounts);
      action(['reverse','--no-rebind',port,'tcp:' + api.address().port]);
      reversed = true;
      await tap('重试');
      await find('密码登录');
      picture('login');
      await tap('应用信息与连接');
      await find('更换连接');
      requireOk((await dump()).includes(version), 'Missing version');
      picture('about');
      shell('input','keyevent','4');
      await find('密码登录');
      pass('恢复连接、版本弹窗和系统返回');
      await signIn('student01', accounts.student01);
      await mobileHome('student');
      pass('系统键盘、虚构学生登录和课程入口');
      await tap('查看全部课程');
      await find('全部课程');
      shell('input','keyevent','3');
      await sleep(750);
      launch();
      await find('全部课程');
      await sleep(950);
      picture('resumed');
      shell('input','keyevent','4');
      await sleep(850);
      picture('back');
      await find('查看全部课程');
      pass('前后台保留课程页与返回首页');
      await joinLesson(api.address().port,accounts);
    } finally {
      // Leave the live lesson before shutting down the server. Otherwise a
      // WebView may keep opening new watch requests while the API drains.
      try { shell('am','force-stop',appId); } finally { await app.close(); }
    }
  });
  const name = teacher ? 'avd-teacher' : 'avd';
  writeFileSync(join(reports, name + '.json'), JSON.stringify(report, null, 2) + '\n');
} finally {
  shell('am','force-stop',appId);
  if (reversed) action(['reverse','--remove',port]);
  shell('rm','-f',xml);
}
