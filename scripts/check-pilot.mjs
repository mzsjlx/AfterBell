import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// A fixed, local-only Compose project has its own role files, ports, network
// and volume. Never forward a caller's database, SMS or model settings.
const root=fileURLToPath(new URL('../',import.meta.url));
const env={...process.env,AFTERBELL_PROJECT:'afterbell-pilot-rehearsal',
  AFTERBELL_DEV_PORT:'55542',AFTERBELL_TEST_PORT:'55543',AGENT_MODEL_MODE:'template',
  AFTERBELL_SMS_MODE:'off',NODE_ENV:'test',NODE_PATH:join(root,'apps/api/node_modules')};
for (const k of ['DATABASE_URL','MIGRATION_DATABASE_URL','AUDIT_DATABASE_URL','AGENT_MODEL_KEY',
  'AGENT_MODEL_WORKSPACES','AFTERBELL_SMS_KEY','AFTERBELL_SMS_URL','AFTERBELL_ORIGIN']) delete env[k];
const [flag,...other]=process.argv.slice(2);
if(other.length || (flag && !['--rollback','--stop'].includes(flag))) throw Error('Expected --rollback or --stop');
function run(...args) {
  const out=spawnSync(process.execPath,args,{cwd:root,env,windowsHide:true,stdio:'inherit'});
  if(out.error) throw out.error;
  if(out.status!==0) process.exit(out.status??1);
}
if(flag==='--stop') {
  run('apps/api/scripts/database.mjs','stop');
} else {
  if(!env.npm_execpath) throw Error('Run with npm run verify:pilot or npm run verify:rollback');
  if(flag && !existsSync(join(root,'output/verification/p11-baseline/api/app.js')))
    throw Error('Missing archived P10 build. See docs/backend/pilot.md. Do not substitute the current bundle.');
  run(env.npm_execpath,'run','api:check');
  run('apps/api/scripts/database.mjs','prepare-test');
  if(flag) run('--test','apps/api/test/pilot-rollback.test.mjs');
  else run('--test','--test-concurrency=1',...['pilot-access','privacy','qr-login','pilot-load',
    'material-restore','agent-restore','grade-restore'].map(name=>'apps/api/test/'+name+'.test.mjs'));
}
