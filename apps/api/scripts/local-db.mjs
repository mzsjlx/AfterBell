import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const root = fileURLToPath(new URL('../../../', import.meta.url));
export const apiDir = join(root, 'apps/api');
const envPath = join(root, '.env');
const config = existsSync(envPath) ? parseEnv(readFileSync(envPath, 'utf8')) : {};
const port = (key, fallback) => {
  const value = Number(process.env[key] ?? config[key] ?? fallback);
  if (!Number.isInteger(value) || value < 1024 || value > 65535) throw Error('Invalid ' + key);
  return value;
};
const devPort = port('AFTERBELL_DEV_PORT', 55432);
const testPort = port('AFTERBELL_TEST_PORT', 55433);
if (devPort === testPort) throw Error('Development and test ports must differ.');

// Local tooling never accepts a remote DATABASE_URL or user-selected restore target.
export const project = process.env.AFTERBELL_PROJECT || 'afterbell-local';
if (!/^afterbell-[a-z0-9-]{1,40}$/.test(project)) throw Error('Invalid AFTERBELL_PROJECT');
export const localDir = join(homedir(), '.afterbell', project);
const roles = ['afterbell_migrator', 'afterbell_app', 'afterbell_auditor'];
const password = () => randomBytes(32).toString('hex');

export function initializeSecrets(target) {
  mkdirSync(localDir, { recursive: true, mode: 0o700 });
  const admin = join(localDir, target + '-admin');
  const roleFile = join(localDir, target + '-roles');
  if (existsSync(admin) !== existsSync(roleFile)) throw Error('Incomplete secret files in ' + localDir);
  if (existsSync(admin)) return;
  // The parent is private. Files are also read by postgres inside Linux bind mounts.
  const options = { flag: 'wx', mode: 0o644 };
  writeFileSync(admin, password(), options);
  writeFileSync(roleFile, JSON.stringify(Object.fromEntries(roles.map(role => [role, password()]))), options);
}

export function localUrls(target, database = 'afterbell_' + target) {
  if (!['dev', 'test'].includes(target)) throw Error('Invalid database target');
  const path = join(localDir, target + '-roles');
  if (!existsSync(path)) throw Error('Start the local database with npm run db:' + (target === 'dev' ? 'up' : 'test'));
  const secrets = JSON.parse(readFileSync(path, 'utf8'));
  const number = target === 'dev' ? devPort : testPort;
  function url(role) {
    if (!/^[a-f0-9]{64}$/.test(secrets[role])) throw Error('Invalid local role configuration');
    return 'postgresql://' + role + ':' + secrets[role] + '@127.0.0.1:' + number + '/' + database;
  }
  return {
    MIGRATION_DATABASE_URL: url('afterbell_migrator'),
    DATABASE_URL: url('afterbell_app'),
    AUDIT_DATABASE_URL: url('afterbell_auditor'),
  };
}

export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: apiDir, stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(command + ' failed (exit ' + result.status + ')');
}

export function compose(args, options) {
  run('docker', ['compose', '-f', join(root, 'compose.yaml'), '-p', project, '--profile', 'test', ...args], {
    cwd: root,
    env: {
      ...process.env, AFTERBELL_LOCAL_DIR: localDir.replaceAll('\\', '/'),
      AFTERBELL_DEV_PORT: String(devPort), AFTERBELL_TEST_PORT: String(testPort),
    },
    ...options,
  });
}
