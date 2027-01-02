// Short, isolated P04 classroom trial on this computer or a private hotspot.
// Only fictional identities may be used here. HTTP is unencrypted.
import { execFileSync } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync, openSync, closeSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { localDir, root } from '../apps/api/scripts/local-db.mjs';

const port = 5184;
const lifetime = 75 * 60_000;
const file = join(localDir, 'lesson-trial.json');
const trial = 'afterbell-local-lesson-trial';
const stopFile = id => join(localDir, 'lesson-trial-' + id + '.stop');
const privateIp = ip => isIPv4(ip) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip);
const subnet = (ip, mask) => ip.split('.').map((n, i) => Number(n) & mask[i]).join('.');

function localPeers(host) {
  if (host === '127.0.0.1') return ip => ip === host;
  const nic = Object.values(networkInterfaces()).flat().find(candidate =>
    !candidate.internal && candidate.family === 'IPv4' && candidate.address === host);
  if (!privateIp(host) || !nic || !isIPv4(nic.netmask)) throw Error();
  const mask = nic.netmask.split('.').map(Number);
  return ip => privateIp(ip) && subnet(host, mask) === subnet(ip, mask);
}

export function assets(dir = join(root, 'dist-online')) {
  const types = {
    js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml',
    webp: 'image/webp', png: 'image/png', woff2: 'font/woff2',
  };
  const html = readFileSync(join(dir, 'online.html'));
  const files = new Map([['/', ['text/html; charset=utf-8', html]], ['/online.html', ['text/html; charset=utf-8', html]]]);
  for (const entry of readdirSync(join(dir, 'assets'), { withFileTypes: true })) {
    const match = /^[a-zA-Z0-9_-]+\.([a-z0-9]+)$/.exec(entry.name);
    if (!entry.isFile() || !match || !Object.hasOwn(types, match[1])) continue;
    const path = 'assets/' + entry.name;
    files.set('/' + path, [types[match[1]], readFileSync(join(dir, path))]);
  }
  return files;
}

const readPaths = new Set(['/health/ready', '/health/live', '/auth/me', '/auth/sessions']);
const postPaths = new Set([
  ...['context','history','result','sources','memory','start','cancel','check','memory-save','memory-delete',
    'approval-preview','approval-confirm','approval-receipt','finish-preview','finish-confirm','finish-receipt','weekly-list','weekly-create','weekly-pause',
    'weekly-resume','weekly-cancel'].map(a=>'/agent/'+a),
  ...['message-list','message-detail','message-media','message-preview','message-send','message-team','message-remind','message-update',
    'research-projects','research-resource','research-questions','research-create','research-book','research-cancel',
    'research-post','research-vote','research-answer','research-feedback','preference-get','preference-help','preference-tickets',
    'preference-queue','preference-save','preference-vote','preference-submit','preference-handle'].map(a=>'/community/'+a),
  '/auth/password', '/auth/logout', '/auth/switch', '/auth/leave', '/auth/revoke',
  '/auth/privacy/status', '/auth/privacy/choice', '/auth/privacy/summary',
  '/academic/catalog', '/academic/schedule', '/academic/detail', '/academic/members', '/academic/member', '/academic/tool',
  '/academic/create', '/academic/edit', '/academic/invite', '/academic/enroll', '/academic/drop',
  '/lessons/list', '/lessons/detail', '/lessons/watch', '/lessons/start', '/lessons/check-in', '/lessons/command',
  '/lessons/interact',
  '/materials/list', '/materials/detail', '/materials/download', '/materials/retrieve', '/materials/quiz',
  '/materials/upload', '/materials/bookmark', '/materials/grant', '/materials/withdraw',
  '/grades/summary', '/grades/roster', '/grades/detail', '/grades/photo', '/grades/review', '/grades/batch', '/grades/precheck',
  '/grades/preferences', '/grades/preference', '/grades/ledger', '/grades/rule', '/grades/record', '/grades/release', '/grades/export',
  '/papers/catalog', '/papers/paper', '/papers/generate', '/papers/save', '/papers/preview', '/papers/publish',
  '/papers/assignment', '/papers/decide', '/papers/tasks', '/papers/view', '/papers/start', '/papers/draft',
  '/papers/submit', '/papers/request', '/papers/photo', '/papers/image',
]);

// Only the classroom server supplies this hint. The regular PC build and
// packaged Android assets retain their own sign-in methods.
export function classroomAssets() {
  const files = assets();
  const [type, html] = files.get('/');
  const marked = html.toString('utf8').replace('<html ', '<html data-lesson-trial="password" ');
  if (!marked.includes('data-lesson-trial="password"')) throw Error('Missing classroom entry');
  const page = [type, Buffer.from(marked)];
  files.set('/', page);
  files.set('/online.html', page);
  return files;
}

export function gateway(authority, peerAllowed, files, apiPort) {
  return createServer({ requestTimeout: 30000, headersTimeout: 10000 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Same-origin POSTs must still carry an Origin for the API's CSRF checks.
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
    const { method, url, headers } = req;
    if (headers.host !== authority || !peerAllowed(req.socket.remoteAddress) ||
        ((method === 'POST' || headers.origin) && headers.origin !== 'http://' + authority)) {
      return res.writeHead(403).end();
    }
    if (method === 'GET' && files.has(url)) {
      const [type, body] = files.get(url);
      return res.writeHead(200, { 'Content-Type': type }).end(body);
    }
    if (!(method === 'GET' && readPaths.has(url)) && !(method === 'POST' && postPaths.has(url))) {
      return res.writeHead(404).end();
    }
    const max = url === '/materials/upload' ? 13 * 1024 * 1024 :
      url === '/community/message-send' ? 700 * 1024 :
      url === '/papers/image' ? 6 * 1024 * 1024 : (url.startsWith('/papers/') || url.startsWith('/grades/')) ? 3 * 1024 * 1024 : 32768;
    if (headers['transfer-encoding'] || Number(headers['content-length'] || 0) > (method === 'POST' ? max : 0)) {
      return res.writeHead(413).end();
    }
    const forward = {};
    for (const field of ['origin','content-type','content-length','user-agent','x-workspace-id','x-csrf-token','idempotency-key']) {
      if (headers[field]) forward[field] = headers[field];
    }
    // Cookies are scoped to a host, not a port. Keep the usual development
    // session on 127.0.0.1 completely separate from the disposable one.
    forward.cookie = (headers.cookie || '').split(';').map(v => v.trim())
      .filter(v => /^bell-trial-(?:guest|session)=/.test(v))
      .map(v => v.replace(/^bell-trial-/, 'bell-local-')).join('; ');
    const upstream = request({ host: '127.0.0.1', port: apiPort, method, path: url, headers: forward }, reply => {
      for (const field of ['content-type','x-request-id','content-disposition']) {
        if (reply.headers[field]) res.setHeader(field, reply.headers[field]);
      }
      const set = reply.headers['set-cookie']?.filter(v => /^bell-local-(guest|session)=/.test(v));
      if (set?.length) res.setHeader('Set-Cookie', set.map(v => v.replace(/^bell-local-/, 'bell-trial-')));
      res.writeHead(reply.statusCode);
      reply.on('error', () => res.destroy());
      reply.pipe(res);
    });
    upstream.setTimeout(30000, () => upstream.destroy());
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    res.on('close', () => upstream.destroy());
    req.on('error', () => upstream.destroy());
    req.pipe(upstream);
  });
}

function limitAccess() {
  if (process.platform !== 'win32') return;
  // Node's 0600 mode does not set a Windows ACL. Protect the empty file
  // before writing anything, addressing the current user by SID.
  // Use a literal path and verify the effective file ACL before creating accounts.
  const shell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  execFileSync(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `
    $ErrorActionPreference = 'Stop'
    $path = $env:AFTERBELL_TRIAL_FILE
    $sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
    $acl = [System.Security.AccessControl.FileSecurity]::new()
    $acl.SetAccessRuleProtection($true, $false)
    $acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($sid, 'FullControl', 'Allow'))
    [System.IO.File]::SetAccessControl($path, $acl)
    $actual = [System.IO.File]::GetAccessControl($path)
    $rules = $actual.GetAccessRules($true, $true, [System.Security.Principal.SecurityIdentifier])
    if (-not $actual.AreAccessRulesProtected -or $rules.Count -ne 1 -or
        $rules[0].IdentityReference -ne $sid -or $rules[0].AccessControlType -ne 'Allow' -or
        $rules[0].FileSystemRights -ne 'FullControl') { exit 1 }
  `], { windowsHide: true, stdio: 'ignore', env: { ...process.env, AFTERBELL_TRIAL_FILE: file } });
}

async function seed(db) {
  const { seedPeople, seedAcademics } = await import('../apps/api/scripts/local-fixtures.mjs');
  const { hashPassword } = await import('../apps/api/dist/password.js');
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const accounts = {};
  await db.query('BEGIN');
  try {
    const people = await seedPeople(db);
    if (!people || !await seedAcademics(db)) throw Error();
    for (const name of Object.keys(people).filter(n => /^(student|teacher)\d+$/.test(n))) {
      const password = Array.from({ length: 12 }, () => alphabet[randomInt(alphabet.length)]).join('');
      const result = await db.query(`UPDATE credentials c SET password_hash=$1 FROM auth_identities i
        WHERE i.kind='account' AND i.subject=$2 AND i.user_id=c.user_id`, [await hashPassword(password), name]);
      if (result.rowCount !== 1) throw Error();
      accounts[name] = password;
    }
    await db.query('COMMIT');
    return accounts;
  } catch {
    await db.query('ROLLBACK');
    throw Error();
  }
}

let stage = '请指定 127.0.0.1、本机私网 IPv4 或 stop。仅限本机测试环境。';
async function run(host) {
  if (process.argv.length === 2 && process.stdin.isTTY) {
    const candidates = Object.entries(networkInterfaces()).flatMap(([name, entries]) =>
      entries.filter(nic => !nic.internal && privateIp(nic.address)).map(nic => ({ name, address: nic.address })));
    if (!candidates.length) {
      stage = '未发现私网 IPv4。请让手机和电脑连上同一可信热点后重试。';
      throw Error();
    }
    console.log('选择手机也能访问的电脑网卡。仅限可信热点和虚构资料，HTTP 未加密。');
    candidates.forEach(({ name, address }, i) => console.log(i + 1, name, address));
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    try {
      const answer = (await prompt.question('输入序号开始 75 分钟联测，直接回车取消：')).trim();
      if (!answer) return;
      if (!/^[1-9]\d*$/.test(answer) || !candidates[Number(answer) - 1]) throw Error();
      host = candidates[Number(answer) - 1].address;
    } finally { prompt.close(); }
  } else if (process.argv.length !== 3) throw Error();
  if (host === 'stop') {
    stage = '没有可停止的本机课堂联调。';
    const info = JSON.parse(readFileSync(file, 'utf8'));
    if (info.type !== trial || !/^[0-9a-f-]{36}$/.test(info.id)) throw Error();
    writeFileSync(stopFile(info.id), '', { mode: 0o600, flag: 'wx' });
    console.log('已请求本机联调进程退出，等待原终端完成清理。');
    return;
  }
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'test') throw Error();
  const peerAllowed = localPeers(host);
  const authority = host + ':' + port;
  const origin = 'http://' + authority;
  stage = '请先运行 npm run android:prepare 准备联测环境，再检查是否已有课堂联调正在运行。';
  const files = classroomAssets();
  // This isolated HTTP exercise never needs a model gateway or a provider credential.
  process.env.AGENT_MODEL_MODE = 'template';
  delete process.env.AGENT_MODEL_KEY;
  delete process.env.AGENT_MODEL_WORKSPACES;
  const { withAccountDatabase } = await import('../tests/online/fixture.mjs');
  const { createApp } = await import('../apps/api/dist/app.js');
  const id = randomUUID();
  const marker = stopFile(id);
  const stop = Promise.withResolvers();
  const quit = () => stop.resolve();
  for (const signal of ['SIGINT','SIGTERM','SIGHUP']) process.on(signal, quit);
  // Exclusive creation also prevents a second instance from overwriting a live trial.
  closeSync(openSync(file, 'wx', 0o600));
  try {
    stage = '请检查本机用户目录的文件权限。';
    limitAccess();
    stage = '无法准备临时测试库，请检查 Docker 和测试库。';
    await withAccountDatabase(async (databaseUrl, _invite, db) => {
      const accounts = await seed(db);
      const app = await createApp({ databaseUrl, port: 0, auth: { origin } });
      let server, timer, monitor;
      try {
        stage = '请检查本机 API 和 5184 端口。';
        const api = await app.listen(0, '127.0.0.1');
        const apiPort = api.address().port;
        if (!(await fetch('http://127.0.0.1:' + apiPort + '/health/ready')).ok) throw Error();
        stage = '无法初始化虚构作业与成绩，请检查本机课程联测。';
        const { sampleCoursework } = await import('./sample-coursework.mjs');
        await sampleCoursework(db, 'http://127.0.0.1:' + apiPort, origin, accounts);
        stage = '请检查本机 API 和 5184 端口。';
        server = gateway(authority, peerAllowed, files, apiPort);
        await new Promise((resolve, reject) => {
          server.on('error', reject);
          server.listen(port, host, resolve);
        });
        const deadline = Date.now() + lifetime;
        const expiresAt = new Date(deadline).toISOString();
        writeFileSync(file, JSON.stringify({ type: trial, id, origin, expiresAt, accounts }, null, 2) + '\n', { flag: 'r+' });
        timer = setTimeout(quit, lifetime);
        monitor = setInterval(() => {
          if (Date.now() >= deadline || existsSync(marker) || !existsSync(file)) quit();
        }, 1000);
        console.log('本机课堂联调 ' + origin + '，仅限可信网络中的虚构数据。HTTP 未加密。');
        if (host !== '127.0.0.1') console.log('在「铃后内测」连接课堂页输入 ' + host + '，电脑浏览器打开上面的地址。');
        console.log('临时账号仅见本机文件', file);
        console.log('75 分钟后关闭。提前停止请按 Ctrl+C 或执行 node scripts/lesson-trial.mjs stop');
        await stop.promise;
        stage = '清理未完成，请检查本机测试容器和临时文件。';
      } finally {
        clearTimeout(timer);
        clearInterval(monitor);
        if (server?.listening) {
          server.close();
          server.closeAllConnections();
        }
        await app.close();
      }
    });
  } finally {
    rmSync(file, { force: true });
    rmSync(marker, { force: true });
  }
  console.log('课堂联调已关闭，临时数据库和临时账号文件已清理。');
}

// Never include exception values, database URLs, account contents or API bodies.
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(process.argv[2]).catch(() => {
  console.error(stage);
  process.exitCode = 1;
});
