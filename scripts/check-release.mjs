import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { promisify } from 'node:util';
import { preview } from 'vite';

const run = promisify(execFile);
const session = '-s=bell-' + process.pid;
const base = '/AfterBell/';
const scripts = (await readdir('tests')).filter((name) => name.endsWith('.playwright.js')).sort();
const wanted = new Set(process.argv.slice(2));
const cases = scripts.filter((name) => !wanted.size || wanted.has(name.replace('.playwright.js', '')));
if (!cases.length || (wanted.size && cases.length !== wanted.size)) {
  throw Error('请选择 tests 目录中的脚本名，省略 .playwright.js');
}

async function cli(...args) {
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

// Serve the built files at the same path as the repository's Pages site.
const server = await preview({
  configFile: false,
  base,
  preview: { host: '127.0.0.1', port: 0, open: false },
});
try {
  const { port } = server.httpServer.address();
  await cli('open', 'http://127.0.0.1:' + port + base, '--browser=chrome');
  for (const name of cases) {
    console.log('检查 ' + name);
    const result = await cli('run-code', '--filename=tests/' + name);
    console.log(result.split('### Result')[1].split('###')[0].trim());
  }
  console.log('全部通过，共 ' + cases.length + ' 组。');
} finally {
  try {
    await cli('close');
  } finally {
    await server.close();
  }
}
