import assert from 'node:assert/strict';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { preview } from 'vite';
import { classroomAssets, gateway } from './lesson-trial.mjs';
import { createApp } from '../apps/api/dist/app.js';
import { testInbox, withAccountDatabase } from '../tests/online/fixture.mjs';
import { cli } from './local-browser.mjs';
import { seedPeople, seedAcademics } from '../apps/api/scripts/local-fixtures.mjs';

// Always use offline generation in the disposable school, even when the local API is configured.
process.env.AGENT_MODEL_MODE = 'template';
delete process.env.AGENT_MODEL_KEY;
delete process.env.AGENT_MODEL_WORKSPACES;

// The default demo suite can be run without a backend. This separate suite
// serves the online bundle with a live API backed only by the local test DB.
const assets = await readdir('dist-online', { recursive: true });
assert.ok(assets.includes('online.html') && !assets.includes('index.html'));
for (const asset of assets) {
  if (!asset.endsWith('.js')) continue;
  const source = await readFile('dist-online/' + asset, 'utf8');
  const forbidden = /AGENT_MODEL_|afterbell_v4_app_state|afterbell-materials|afterbell_migrator|postgresql:\/\/|__browser-inbox|dev-sms\.json|teacher0[1-4]|student0[1-5]|schooladmin01|切换测试账号|快速登录测试/;
  assert.ok(!forbidden.test(source), 'Online build includes a test identity, shortcut, demo store or backend config');
}
await mkdir('output/playwright', { recursive: true });
const host = '127.0.0.1';
// Exercise the actual classroom whitelist, cookies, CSP and HTML using a
// disposable loopback port. No listener is added to the user's hotspot.
async function classroomPreview(apiPort, inbox) {
  const files = classroomAssets();
  const http = (await import('node:http')).createServer();
  try {
    await new Promise((resolve, reject) => http.once('error', reject).listen(0, host, resolve));
    const authority = host + ':' + http.address().port;
    const trial = gateway(authority, peer => peer === host, files, apiPort);
    const [serve] = trial.listeners('request');
    inbox.plugin.configurePreviewServer({ middlewares: {
      use(path, handler) {
        http.on('request', (req, res) => req.url === path ? handler(req, res) : serve(req, res));
      },
    } });
    const origin = 'http://' + authority;
    assert.equal((await fetch(origin + '/auth/sms', { method: 'POST', headers: { origin } })).status, 404);
    assert.equal((await fetch(origin + '/auth/qr-start', { method: 'POST', headers: { origin } })).status, 404);
    return { httpServer: http, close() { http.close(); http.closeAllConnections(); } };
  } catch (error) {
    http.close();
    throw error;
  }
}

async function verifyFlows(flows, progress) {
  return withAccountDatabase(async (databaseUrl, invite, db) => {
    const passwords = await seedPeople(db);
    await seedAcademics(db);
    const inbox = testInbox(invite, passwords);
    const auth = { origin: '', sendSms: inbox.sendSms, smsCooldownSeconds: 0 };
    const app = await createApp({ databaseUrl, port: 0, auth });
    try {
      const api = await app.listen(0, host);
      const target = 'http://' + host + ':' + api.address().port;
      assert.equal((await fetch(target + '/health/ready')).status, 200, 'Run npm run db:test first');
      const finalFlow = flows.some(flow => flow === 'pc-final-live' || flow === 'pc-final-work');
      const server = finalFlow ? await classroomPreview(api.address().port, inbox) : await preview({
        mode: 'online',
        plugins: [inbox.plugin],
        preview: { host, port: 0, open: false, proxy: {
          '^/health/(ready|live)$': target, '^/auth/': target, '^/academic/': target, '^/lessons/': target,
          '^/materials/': target,
          '^/papers/': target, '^/grades/': target, '^/community/': target, '^/agent/': target,
        } },
      });
      try {
        auth.origin = 'http://' + host + ':' + server.httpServer.address().port;
        const pcProjection = flows.includes('pc-projection') || flows.includes('pc-final-live');
        const pcRecap = flows.includes('pc-recap');
        const pcInteractions = flows.includes('pc-interactions');
        const pcAttendance = flows.includes('pc-attendance');
        const pcMaterials = flows.includes('pc-materials');
        const pcMembers = flows.includes('pc-members');
        const pcCourses = flows.includes('pc-courses');
        const studentHome = flows.includes('student-home');
        const teacherHome = flows.includes('teacher-home');
        // Keep accepted galleries immutable, including PC02 and PC03 captures with identical names.
        const captureRoot = 'output/playwright/pc-restoration/PC08-A/';
        const captureGroups = {
          'desktop': 'PC02', 'teacher-home': 'PC03-A', 'student-home': 'PC03-B',
          'pc-courses': 'PC04-A', 'pc-members': 'PC04-B', 'pc-materials': 'PC04-C',
          'pc-attendance': 'PC05-A', 'pc-interactions': 'PC05-B', 'pc-recap': 'PC05-C',
          'pc-projection': 'PC05-D', 'pc-composer': 'PC06-A', 'pc-answer': 'PC06-B',
          'pc-review': 'PC06-C', 'pc-feedback': 'PC06-D', 'pc-archive': 'PC07-A',
          'pc-ledger': 'PC07-B', 'pc-research': 'PC07-C', 'pc-inbox': 'PC07-D',
          'pc-agent': 'PC07-E', 'pc-settings': 'PC07-F',
        };
        for (const flow of flows) {
          if (flow === 'pc-final-live' || flow === 'pc-final-work') {
            const task = flow === 'pc-final-live' ? 'live' : 'work';
            await mkdir('output/playwright/pc-restoration/PC08-B/' + task, { recursive: true });
            continue;
          }
          const group = captureGroups[flow];
          const folder = group ? 'run/' + group + '/shots' : flow === 'pc-boundaries' ? 'boundaries' : null;
          if (folder) await mkdir(captureRoot + folder, { recursive:true });
        }
        if (pcAttendance || pcInteractions || pcRecap || pcProjection) {
          const { prepareAttendance } = await import('./sample-attendance.mjs');
          await prepareAttendance(db, target, auth.origin, passwords);
        }
        if (pcMaterials || pcMembers || pcCourses || flows.some(flow => ['courses','desktop','pc-boundaries','teacher-home','student-home'].includes(flow))) {
          const { prepareCourseScreens, prepareStudentShelf } = await import('./sample-coursework.mjs');
          await prepareCourseScreens(db, target, auth.origin, passwords, teacherHome || studentHome || pcCourses || pcMembers || pcMaterials);
          if (pcMaterials) {
            const { prepareMaterials } = await import('./sample-materials.mjs');
            await prepareMaterials(db, target, auth.origin, passwords);
          }
          if (pcMembers) {
            const { prepareRosters } = await import('./sample-rosters.mjs');
            await prepareRosters(db, target, auth.origin, passwords);
          }
          if (studentHome || pcCourses) await prepareStudentShelf(target, auth.origin, passwords, pcCourses);
        }
        if (flows.includes('pc-agent')) {
          const { sampleCoursework } = await import('./sample-coursework.mjs');
          await sampleCoursework(db, target, auth.origin, passwords);
        }
        if (flows.includes('pc-inbox')) {
          const { prepareInbox } = await import('./sample-inbox.mjs');
          await prepareInbox(db, target, auth.origin, passwords);
        }
        if (flows.includes('pc-research')) {
          const { prepareResearch } = await import('./sample-research.mjs');
          await prepareResearch(db, target, auth.origin, passwords);
        }
        if (flows.includes('pc-ledger')) {
          const { prepareLedger } = await import('./sample-ledger.mjs');
          await prepareLedger(db, target, auth.origin, passwords);
        }
        progress.stage = 'browser startup';
        await cli('open', auth.origin, '--browser=chrome');
        for (const flow of flows) {
          if (flow==='lesson-polish') {
            const { deck } = await import('../apps/api/test/agent-slides.mjs');
            await (await import('node:fs/promises')).writeFile('output/playwright/lesson-fixture.pptx',deck('控制变量法'));
          }
          progress.stage = 'tests/online/' + flow + '.playwright.js';
          const result = await cli('run-code', '--filename=tests/online/' + flow + '.playwright.js');
          console.log(result.split('### Result')[1].split('###')[0].trim());
        }
        progress.stage = 'cleanup';
      } finally {
        try { await cli('close'); } finally { await server.close(); }
      }
    } finally {
      await app.close();
    }
  });
}

// Match only the predefined part of the browser's sanitized failure message.
function fusionStep(error) {
  const labels = [
    '临时学校登录', '四入口', '切课和外观弹层', '头像和应用信息', '深层返回和搜索筛选',
    '封面手势和返回', '还原滚动位置', '输入、短视口与跨页草稿', '取消可能切换空间的选课',
    '偏好和设备范围', '同班同尺寸对照', 'PC 分界与字体放大', '切换主题时保留师生课堂',
  ];
  const message = String(error?.stdout || error?.message || '').split('U02 联网验收失败 · ')[1];
  return labels.find(label => message?.split(' · ', 2).includes(label));
}

// Give each course workflow pristine rosters and single-use test inboxes.
// For example, npm run verify:online -- --materials-only runs P06 in isolation.
const isolated = ['desktop', 'teacher-home', 'student-home', 'pc-courses', 'pc-members', 'pc-materials', 'pc-attendance', 'pc-interactions', 'pc-recap', 'pc-projection', 'pc-composer', 'pc-answer', 'pc-review', 'pc-feedback', 'pc-archive', 'pc-ledger', 'pc-research', 'pc-inbox', 'pc-agent', 'pc-settings', 'pc-boundaries', 'pc-school', 'pc-final-live', 'pc-final-work', 'fusion', 'lessons', 'activities', 'materials', 'papers', 'grades', 'grade-batch', 'messages', 'chat-media', 'lesson-polish', 'research', 'preferences', 'agent', 'privacy', 'qr', 'courses', 'timetable'];
// The first three tests share a school. Keep them together for a split run, too.
const only = ['core', ...isolated].find(flow => process.argv.includes('--' + flow + '-only'));
for (const flow of only ? [only] : ['core', ...isolated]) {
  const progress = { stage: 'database and preview setup' };
  const ci = process.env.GITHUB_ACTIONS === 'true';
  console.log((ci ? '::group::' : '') + 'Online check • ' + flow);
  try {
    await verifyFlows(flow === 'core' ? ['entry', 'account', 'academics'] : [flow], progress);
  } catch (error) {
    // Only publish fixed test labels. Never echo raw browser output or input values.
    const step = flow === 'fusion' && fusionStep(error);
    const location = progress.stage + (step ? ' (' + step + ')' : '');
    const message = location + ' failed. Reproduce with npm run verify:online -- --' + flow + '-only';
    console.error((ci ? '::error title=AfterBell online check::' : '') + message);
    throw error;
  } finally {
    if (ci) console.log('::endgroup::');
  }
}
