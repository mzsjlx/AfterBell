import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const source = join(root, 'apps/android');
export const out = join(root, 'output/android');
export const version = '0.12.5';
export const build = 12005;
export const artifact = 'AfterBell-' + version + '-internal.apk';
const windows = process.platform === 'win32';
const fallback = windows ? 'D:/AfterBellTools' : homedir() + '/Android';
const jdk = process.env.JAVA_HOME || (windows ? join(fallback, 'jdk-17') : '');
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(fallback, windows ? 'sdk' : 'Sdk');
const tools = join(sdk, 'build-tools', '35.0.0');
export const adb = join(sdk, 'platform-tools', windows ? 'adb.exe' : 'adb');
export const platform = join(sdk, 'platforms/android-35/android.jar');
export const d8 = join(tools, 'lib/d8.jar');
export const signer = join(tools, 'lib/apksigner.jar');
export function run(tool, args, cwd, env) {
  const dir = ['aapt2', 'zipalign'].includes(tool) ? tools : jdk && join(jdk, 'bin');
  const bin = join(dir, tool + (windows ? '.exe' : ''));
  if (dir && !existsSync(bin)) throw Error('Missing ' + tool + '. Check JAVA_HOME and ANDROID_HOME.');
  return execFileSync(bin, args, { cwd, env, encoding: 'utf8', windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'] });
}
