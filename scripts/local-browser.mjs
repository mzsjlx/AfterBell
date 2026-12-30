import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const session = '-s=bell-' + process.pid;

export async function cli(...args) {
  const { stdout } = await run(
    process.execPath,
    [
      process.env.npm_execpath,
      'exec',
      '--yes',
      '--prefer-offline',
      '--package=@playwright/cli@0.1.27',
      '--',
      'playwright-cli',
      session,
      ...args,
    ],
    { windowsHide: true, timeout: 8 * 60 * 1000 }
  );
  if (stdout.includes('### Error') || (args[0] === 'run-code' && !stdout.includes('### Result'))) {
    throw Error(stdout || 'Playwright 未返回结果');
  }
  return stdout;
}
