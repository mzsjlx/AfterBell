import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { preview } from 'vite';
import pg from 'pg';
import { apiDir, project, root, run } from '../scripts/local-db.mjs';
import { createApp } from '../dist/app.js';
import { seedAcademics, seedPeople } from '../scripts/local-fixtures.mjs';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';
import { testInbox } from '../../../tests/online/fixture.mjs';
import { cli } from '../../../scripts/local-browser.mjs';

const archive=join(root,'output/verification/p11-baseline');
const title='试点兼容练习';
const loopback='127.0.0.1';
const report={startedAt:new Date(),previous:'0.10.0',current:'0.11.0',environment:'local-synthetic'};
const contract=async base=>(await (await fetch(base+'/openapi.json')).json()).info.version;
const count=async db=>(await db.query('SELECT FROM _prisma_migrations WHERE finished_at IS NOT NULL')).rowCount;

// The archived Vite bundle runs unchanged. The one-use test inbox belongs to
// the loopback-only preview process and is never injected into the bundle.
async function previousClient(databaseUrl,invite,passwords) {
  const auth={origin:''};
  const app=await createApp({databaseUrl,port:0,auth});
  try {
    const server=await app.listen(0,loopback);
    const target='http://'+loopback+':'+server.address().port;
    assert.equal(await contract(target),report.current);
    const proxy=Object.fromEntries(['auth','academic','lessons','papers','materials','grades','community','agent','health']
      .map(prefix=>['^/'+prefix+'/',target]));
    const vite=await preview({mode:'online',build:{outDir:join(archive,'client')},
      plugins:[testInbox(invite,passwords).plugin],preview:{host:loopback,port:0,open:false,proxy}});
    try {
      auth.origin='http://'+loopback+':'+vite.httpServer.address().port;
      const original=await readFile(join(archive,'client/online.html'),'utf8');
      assert.equal(await (await fetch(auth.origin)).text(),original);
      await cli('open',auth.origin,'--browser=chrome');
      const result=await cli('run-code','--filename=tests/online/previous-release.playwright.js');
      assert.ok(result.includes('previous client verified'));
      report.previousBrowserReadCourseAndReceipt=true;
    } finally {
      try {await cli('close');} finally {await vite.close();}
    }
  } finally {await app.close();}
}

test('P11 populated P10 upgrade, archived browser, API rollback and forward recovery without restoring a dump',async()=>{
  assert.equal(project,'afterbell-pilot-rehearsal');
  assert.equal(process.env.AGENT_MODEL_MODE,'template');
  // The API normally inherits its CommonJS package boundary from apps/api.
  // Preserve that boundary for the archived build under the root ESM package.
  await writeFile(join(archive,'package.json'),'{"type":"commonjs"}\n',{flag:'wx'})
    .catch(e=>{if(e.code!=='EEXIST') throw e;});
  const old=createRequire(import.meta.url)(join(archive,'api/app.js'));
  const versions=JSON.parse(await readFile(join(archive,'openapi.json'),'utf8'));
  assert.equal(versions.info.version,report.previous);
  const upgrade=async urls=>{
    assert.match(new URL(urls.DATABASE_URL).pathname,/^\/afterbell_account_[a-f0-9]{32}$/);
    run(process.execPath,[join(apiDir,'node_modules/prisma/build/index.js'),'migrate','deploy','--config','prisma.p10.config.ts'],
      {env:{...process.env,MIGRATION_DATABASE_URL:urls.MIGRATION_DATABASE_URL,CHECKPOINT_DISABLE:'1'}});
    const db=new pg.Client({connectionString:urls.MIGRATION_DATABASE_URL});
    await db.connect();
    try {
      report.initialMigrations=await count(db);
      assert.equal(report.initialMigrations,11);
      const passwords=await seedPeople(db);
      await seedAcademics(db);
      report.initialCourses=(await db.query('SELECT FROM courses')).rowCount;
      assert.ok(report.initialCourses>0);
      return passwords;
    }finally{await db.end();}
  };
  await withAcademicDatabase(async({db,make,passwords,origin,databaseUrl,invite,restart})=>{
    assert.equal(await count(db),12);
    report.upgradedMigrations=12;
    assert.equal((await db.query('SELECT FROM courses')).rowCount,report.initialCourses);
    const teacher=await signIn(make,passwords,'teacher01');
    const student=await signIn(make,passwords,'student01');
    const {items}=await student.academic('catalog');
    const groupId=items.find(g=>g.code==='CIR101').id;
    const questionId=randomUUID();
    const {versionId}=await teacher.paper('save',{source:'manual',title,minutes:0,revision:0,extension:false,
      questions:[{id:questionId,kind:'text',prompt:'写出一种复习方法。',points:100,
        options:[],parts:[],answer:'回顾错题。',rubric:'说明方法',knowledge:'学习策略'}]});
    const plan={versionId,targets:[{groupId,dueAt:new Date(Date.now()+3600000).toISOString()}]};
    const {token}=await teacher.paper('preview',plan);
    await teacher.paper('publish',{...plan,token});
    const {recipientId}=(await student.paper('tasks',{groupId})).items[0];
    const own={recipientId};
    await student.paper('start',own);
    const {drafts}=await student.paper('draft',{...own,attempt:0,
      entries:[{questionId,part:0,extension:false,revision:0,fileIds:[],body:'回忆知识点再分段复习。'}]});
    const {receipt}=await student.paper('submit',{...own,attempt:0,entries:drafts,allowMissing:false});
    const work={...own,submissionId:receipt.id};
    await teacher.grade('review',{...work,state:'confirmed',revision:0,
      marks:[{questionId,points:95,comment:'给出了方法'}],feedback:'已复核'});
    await teacher.grade('review',{...work,state:'published',revision:1,revealAnswers:false});
    const expected=await student.grade('detail',own);
    assert.equal(expected.attempts[0].history.at(-1).score,95);
    const ws=teacher.user.active.workspaceId;
    const memberId=student.user.active.memberId;
    const change=async(action,body)=>teacher.grade(action,{groupId,token:(await teacher.grade('ledger',{groupId})).token,...body});
    await change('rule',{weights:{classroom:20,homework:35,test:20,exam:25},confirmed:true});
    await change('record',{memberId,values:{classroom:92,test:80,exam:88,missingIds:[]},status:'confirmed'});
    await change('release',{memberIds:[memberId]});
    const ledger=await student.grade('ledger',{groupId});
    assert.ok(ledger.rows[0].history.length);
    const output=await change('export',{format:'csv',status:'published'});
    assert.equal(output.rows.length,1);
    report.exportRows=output.rows.length;
    await previousClient(databaseUrl,invite,passwords);
    // Replace the serving API with the pre-upgrade build over the same DB.
    const api=await old.createApp({databaseUrl,port:0,auth:{origin}});
    const read=async client=>{
      assert.deepEqual((await client.academic('catalog')).items,items);
      assert.equal((await client.paper('view',own)).receipt.id,receipt.id);
      assert.deepEqual((await client.grade('detail',own)).attempts,expected.attempts);
      assert.deepEqual((await client.grade('ledger',{groupId})).rows,ledger.rows);
    };
    try {
      const listener=await api.listen(0,loopback);
      const base='http://'+loopback+':'+listener.address().port;
      assert.equal(await contract(base),report.previous);
      const oldLogin=()=>signIn(()=>make(base),passwords,'student01');
      const back=await oldLogin();
      await read(back);
      await db.query("SELECT * FROM pilot_access($1,0,'drill')",[ws]);
      await back.academic('catalog',{},401);
      assert.equal((await oldLogin()).user.members.length,0);
      await db.query("SELECT * FROM pilot_access($1,1,'reviewed')",[ws]);
      await read(await oldLogin());
      report.previousApiReadsNewRecords=true;
      report.pauseAppliedDuringRollback=true;
    }finally{await api.close();}
    await restart();
    await read(await signIn(make,passwords,'student01'));
    assert.equal((await db.query('SELECT FROM submission_attempts')).rowCount,1);
    report.upgradeRetainedSubmissionReviewAndLedger=true;
  },upgrade);
  await writeFile(join(root,'output/verification/p11-rollback.json'),JSON.stringify({...report,finishedAt:new Date()},null,2)+'\n');
});
