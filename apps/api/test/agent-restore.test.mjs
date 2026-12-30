import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../dist/app.js';
import { localUrls } from '../scripts/local-db.mjs';
import { academicInventory, agentTables, withTestRestore } from '../scripts/test-restore.mjs';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';
import { withContext } from './db-checks.mjs';

function identity({ user }) {
  const { workspaceId, memberId, role } = user.active;
  return { user:user.id, workspace:workspaceId, member:memberId, role };
}

async function checkIsolation(app,audit,counts,actors) {
  const [author,...others] = actors.map(identity);
  for (const table of agentTables) {
    const read = db=>db.query('SELECT 1 FROM public.'+table);
    assert.equal((await read(app)).rowCount,0);
    assert.equal((await withContext(app,author,read)).rowCount,counts[table]);
    for (const denied of others) assert.equal((await withContext(app,denied,read)).rowCount,0,table);
    await assert.rejects(read(audit),{code:'42501'});
    const {rows:[acl]} = await app.query(`
      SELECT row_security_active($1::regclass) AS scoped,
        has_table_privilege($1,'INSERT') AS append,has_table_privilege($1,'DELETE') AS remove,
        has_table_privilege($1,'TRUNCATE') AS truncate,
        ARRAY(SELECT attname::text FROM pg_attribute WHERE attrelid=$1::regclass AND attnum>0
          AND NOT attisdropped AND has_column_privilege($1,attnum,'UPDATE') ORDER BY attname) AS mutable
    `,['public.'+table]);
    const mutable = {
      agent_memories:['body','revision','updated_at'],
      agent_runs:['checked','duration_ms','output','revision','state','usage'],
      agent_weekly_schedules:['next_at','revision','state'],
    }[table] ?? [];
    assert.deepEqual(acl,{scoped:true,append:table!=='agent_weekly_runs',remove:table==='agent_memories',
      truncate:false,mutable},table);
  }
  assert.equal((await app.query('SELECT public.agent_weekly_tick() AS processed')).rows[0].processed,0);
  await assert.rejects(audit.query('SELECT public.agent_weekly_tick()'),{code:'42501'});
}

test('P10 restores private agent history, approved actions, memory and scheduled reports', async t =>
  withAcademicDatabase(async ({ db, make, passwords, origin, restart })=>{
    const priorMode = process.env.AGENT_MODEL_MODE;
    process.env.AGENT_MODEL_MODE = 'template';
    t.after(()=>{
      if (priorMode===undefined) delete process.env.AGENT_MODEL_MODE;
      else process.env.AGENT_MODEL_MODE = priorMode;
    });
    const login = factory=>Promise.all(['teacher01','teacher02','student01','teacher04'].map(name=>
      signIn(factory,passwords,name)));
    const clients = await login(make);
    const [teacher] = clients;
    const {groups} = await teacher.grade('ledger');
    const groupId = groups.find(g=>g.name==='电气 2401').id;
    const writes = [];
    async function write(action,body) {
      const key = randomUUID();
      const result = await teacher.agent(action,body,200,key);
      writes.push({action,body,key,result});
      return result;
    }
    const memory = {revision:0,body:'重点放在基础概念。'};
    await write('memory-save',memory);
    const run = await write('start',{kind:'quiz',groupId,prompt:'拟一道课堂预习题。'});
    assert.equal(run.state,'completed');
    assert.ok(run.versionId);
    const notice = {kind:'notice',groupId,body:'下周请带好预习记录。'};
    const {approvalId} = await write('approval-preview',notice);
    const receipt = await write('approval-confirm',{...notice,approvalId,confirmed:true});
    assert.equal(receipt.status,'completed');
    const plan = await write('weekly-create',{groupId,timeZone:'Asia/Shanghai',authorized:true,
      quota:3,expiresAt:new Date(Date.now()+28*86400000).toISOString()});
    await restart();
    const weekly = await teacher.agent('weekly-list',{groupId});
    assert.equal(weekly.schedule.id,plan.id);
    assert.equal(weekly.runs[0].status,'ready');
    const before = await academicInventory(db);
    assert.equal(agentTables.length,6);
    for (const table of agentTables) assert.ok(before.counts[table]>0,'Empty fixture: '+table);
    assert.equal(before.counts.agent_actions,writes.length);
    assert.equal(before.counts.mail_messages,1);

    await withTestRestore(db.database,async target=>{
      const urls = localUrls('test',target);
      const [copy,app,audit] = [urls.MIGRATION_DATABASE_URL,urls.DATABASE_URL,urls.AUDIT_DATABASE_URL]
        .map(connectionString=>new pg.Client({connectionString}));
      try {
        for (const client of [copy,app,audit]) await client.connect();
        await t.test('nonempty tables, tenant and owner scope, grants and immutable runs survive',async()=>{
          assert.deepEqual(await academicInventory(copy),before);
          await checkIsolation(app,audit,before.counts,clients);
        });
        const api = await createApp({databaseUrl:urls.DATABASE_URL,auth:{origin},port:0});
        try {
          const http = await api.listen(0,'127.0.0.1');
          const [author,peer,student,other] = await login(()=>make('http://127.0.0.1:'+http.address().port));
          await t.test('fresh sessions retain only their own drafts and can read the confirmed notice once',async()=>{
            assert.equal((await author.agent('memory')).body,memory.body);
            assert.deepEqual((await author.agent('history',{groupId})).items,[run]);
            assert.deepEqual(await author.agent('result',{id:run.id}),run);
            assert.deepEqual(await author.agent('approval-receipt',{approvalId}),receipt);
            assert.deepEqual(await author.agent('weekly-list',{groupId}),weekly);
            for (const denied of [peer,student,other]) {
              assert.equal((await denied.agent('memory')).body,'');
              await denied.agent('result',{id:run.id},404);
              await denied.agent('weekly-list',{groupId},403);
              await denied.agent('approval-receipt',{approvalId},denied===student?403:404);
            }
            const room = (await student.community('message-list')).items.find(r=>r.groupId===groupId && r.kind==='class');
            const {items} = await student.community('message-detail',{room:room.room});
            assert.equal(items.length,1);
            assert.equal(items[0].body,notice.body);
            assert.equal(items[0].kind,'notice');
          });
          await t.test('original keys replay without a new draft, report, delivery or charge',async()=>{
            for (const {action,body,key,result} of writes) {
              const replay = await author.agent(action,body,200,key);
              assert.deepEqual(replay,action==='approval-preview' ? receipt : result,action);
            }
            assert.deepEqual(await academicInventory(copy),before);
          });
          await t.test('a restored revocation disables scheduling and access on the copy alone',async()=>{
            await copy.query('UPDATE teaching_assignments SET can_publish=false WHERE group_id=$1 AND member_id=$2',
              [groupId,author.user.active.memberId]);
            assert.equal((await copy.query('SELECT state FROM agent_weekly_schedules WHERE id=$1',[plan.id])).rows[0].state,'revoked');
            await author.agent('weekly-list',{groupId},403);
            const request = writes.find(w=>w.action==='weekly-create');
            await author.agent(request.action,request.body,403,request.key);
            await author.agent('result',{id:run.id},404);
          });
        } finally { await api.close(); }
      } finally { await Promise.all([copy.end(),app.end(),audit.end()]); }
    });
    assert.deepEqual(await academicInventory(db),before);
    assert.deepEqual(await teacher.agent('weekly-list',{groupId}),weekly);
  }));
