// Internal-only APK. No production key, public web assets, copied node_modules or server config.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { artifact, build, d8, out, platform, root, run, signer, source, version } from './tools.mjs';

const dir = mkdtempSync(join(tmpdir(), 'afterbell-apk-'));
const java = args => run('java', args, dir);
const put = (path, text) => writeFileSync(join(dir, path), text);
const text = path => readFileSync(path, 'utf8');
const sha = data => createHash('sha256').update(data).digest('hex');

function signing() {
  const home = join(homedir(), '.afterbell/android-internal');
  const store = join(home, 'trial.p12');
  const pass = join(home, 'store-pass');
  if (!existsSync(home)) {
    mkdirSync(home, { recursive: true, mode: 0o700 });
    if (process.platform === 'win32') {
      const options = { windowsHide: true, encoding: 'utf8' };
      const system = join(process.env.SystemRoot, 'System32');
      const sid = execFileSync(join(system, 'whoami.exe'), ['/user', '/fo', 'csv', '/nh'], options).match(/S-1-\d+(?:-\d+)+/)?.[0];
      if (!sid) throw Error('Cannot protect internal signing folder.');
      execFileSync(join(system, 'icacls.exe'), [home, '/inheritance:r', '/grant:r', '*' + sid + ':(OI)(CI)F'], options);
    }
  }
  if (!existsSync(pass) && !existsSync(store)) {
    writeFileSync(pass, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  }
  const env = { ...process.env, AFTERBELL_STORE_PASS: text(pass).trim() };
  if (!existsSync(store)) {
    run('keytool', ['-genkeypair', '-keystore', store, '-storetype', 'PKCS12', '-alias', 'trial',
      '-storepass:env', 'AFTERBELL_STORE_PASS', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '3650',
      '-dname', 'CN=AfterBell Internal Test'], dir, env);
  }
  run('java', ['-jar', signer, 'sign', '--ks', store, '--ks-key-alias', 'trial',
    '--ks-pass', 'env:AFTERBELL_STORE_PASS', '--v4-signing-enabled', 'false', '--out', 'signed.apk', 'aligned.apk'], dir, env);
}

try {
  const dist = join(root, 'dist-online');
  const assets = join(dir, 'assets');
  cpSync(join(source, 'assets'), assets, { recursive: true });
  const required = ['connection.html','connection.js','connection.css','files.js'];
  assert.deepEqual(readdirSync(assets).sort(), required.sort());
  for (const [file, name] of [['src/online/bell.svg', 'bell.svg'], ['public/student-assets/desktop/sun-student.webp', 'hero.webp']]) {
    copyFileSync(join(root, file), join(assets, name));
  }
  const html = text(join(dist, 'online.html'));
  assert.ok(html.includes('type="module"') && html.includes('</head>'));
  put('assets/online.html', html.replace('</head>', '<script src="./files.js"></script></head>'));
  mkdirSync(join(assets, 'assets'));
  for (const name of readdirSync(join(dist, 'assets'))) {
    assert.match(name, /^[\w-]+\.(js|css|webp|svg|png|woff2)$/);
    const file = join(dist, 'assets', name);
    if (name.endsWith('.js')) {
      assert.doesNotMatch(text(file), /afterbell_v4_app_state|afterbell_migrator|postgresql:\/\/|__browser-inbox|dev-sms\.json|teacher0[1-4]|student0[1-5]|schooladmin01|AGENT_MODEL_/);
    }
    copyFileSync(file, join(assets, 'assets', name));
  }

  cpSync(join(source, 'res'), join(dir, 'res'), { recursive: true });
  copyFileSync(join(source, 'AndroidManifest.xml'), join(dir, 'AndroidManifest.xml'));
  run('aapt2', ['compile', '--dir', 'res', '-o', 'resources.zip'], dir);
  run('aapt2', ['link', '-o', 'unsigned.apk', '-I', platform, '--manifest', 'AndroidManifest.xml', 'resources.zip'], dir);

  const packageDir = join(source, 'src/cn/afterbell/trial');
  const files = readdirSync(packageDir).filter(f => f.endsWith('.java'));
  const native = text(join(packageDir, 'MainActivity.java'));
  assert.ok(native.includes('AfterBellTrial/' + version + '"'));
  assert.ok(text(join(assets, 'connection.html')).includes(version + ' · ' + build));
  for (const sub of ['classes','dex','extracted']) mkdirSync(join(dir, sub));
  run('javac', ['--release', '8', '-encoding', 'UTF-8', '-classpath', platform, '-d', 'classes',
    ...files.map(f => join(packageDir, f))], dir);
  run('jar', ['cf', 'app.jar', '-C', 'classes', '.'], dir);
  java(['-cp', d8, 'com.android.tools.r8.D8', '--min-api', '26', '--lib', platform, '--output', 'dex', 'app.jar']);
  // Some Windows AAPT2 builds preserve backslashes on nested -A entries. Android's
  // AssetManager requires ZIP paths with slashes, even if extraction on Windows works.
  run('jar', ['uf', 'unsigned.apk', '-C', 'dex', 'classes.dex', 'assets'], dir);
  run('zipalign', ['-f', '4', 'unsigned.apk', 'aligned.apk'], dir);
  signing();

  const signature = java(['-jar', signer, 'verify', '--verbose', '--print-certs', 'signed.apk']);
  assert.match(signature, /Verified using v2 scheme .*: true/);
  assert.match(signature, /Verified using v3 scheme .*: true/);
  run('zipalign', ['-c', '4', 'signed.apk'], dir);
  const info = run('aapt2', ['dump', 'badging', 'signed.apk'], dir);
  assert.ok(info.includes("name='cn.afterbell.trial' versionCode='" + build + "' versionName='" + version + "'"));
  assert.match(info, /^(?:minSdkVersion|sdkVersion):'26'/m);
  assert.match(info, /^targetSdkVersion:'35'/m);
  assert.ok(info.includes("launchable-activity: name='cn.afterbell.trial.MainActivity'"));
  assert.deepEqual([...info.matchAll(/uses-permission: name='([^']+)'/g)].map(x => x[1]), ['android.permission.INTERNET']);
  const unpacked = join(dir, 'extracted');
  const names = run('jar', ['tf', 'signed.apk'], dir).split(/\r?\n/);
  assert.ok(names.every(name => !name.includes('\\')), 'Non-portable APK path');
  const expected = readdirSync(join(assets, 'assets')).map(file => 'assets/assets/' + file);
  for (const path of expected) assert.ok(names.includes(path), 'Missing Android asset ' + path);
  run('jar', ['xf', join(dir, 'signed.apk')], unpacked);
  const entries = readdirSync(join(unpacked, 'assets'), { recursive: true, withFileTypes: true });
  for (const entry of entries.filter(f => f.isFile())) {
    const full = join(entry.parentPath, entry.name);
    assert.ok(readFileSync(full).equals(readFileSync(join(dir, full.slice(unpacked.length)))));
  }
  assert.ok(readFileSync(join(unpacked, 'classes.dex')).equals(readFileSync(join(dir, 'dex/classes.dex'))));
  assert.ok(entries.some(f => /^online-.*\.js$/.test(f.name)));
  const bytes = readFileSync(join(dir, 'signed.apk'));
  const report = { artifact, version, build, id: 'cn.afterbell.trial', minSdk: 26, targetSdk: 35, bytes: bytes.length,
    sha256: sha(bytes), signedV2: true, signedV3: true, aligned: true,
    certificateSha256: signature.match(/certificate SHA-256 digest: ([0-9a-f]+)/)?.[1],
    assets: entries.filter(f => f.isFile()).length };
  assert.ok(report.certificateSha256);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, artifact), bytes);
  writeFileSync(join(out, artifact + '.sha256'), report.sha256 + '  ' + artifact + '\n');
  writeFileSync(join(out, artifact + '.json'), JSON.stringify(report, null, 2) + '\n');
  writeFileSync(join(out, 'build.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('APK verified:', report);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
