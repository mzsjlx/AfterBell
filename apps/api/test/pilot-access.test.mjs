import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { mkdir, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { ConfigurationError, readConfig } from '../dist/config.js';
import { createApp } from '../dist/app.js';
import { withAcademicDatabase, signIn } from './academic-fixture.mjs';
import { localUrls } from '../scripts/local-db.mjs';
import { withTestRestore } from '../scripts/test-restore.mjs';

const origin='https://school.example';
const relay='https://relay.invalid/sms';
const fake=()=>randomBytes(24).toString('hex');
const settings=()=>({NODE_ENV:'production',DATABASE_URL:localUrls('test').DATABASE_URL,
  AFTERBELL_ORIGIN:origin,AFTERBELL_SMS_MODE:'gateway',AFTERBELL_SMS_URL:relay,AFTERBELL_SMS_KEY:fake()});

test('P11 server SMS relay requires explicit HTTPS and credentials', async t=>{
  const env=settings();
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++; throw Error('unexpected');});
  for (const override of [{AFTERBELL_SMS_KEY:''},{AFTERBELL_SMS_MODE:'local'},
    ...['','http://relay.invalid','https://id@relay.invalid','https://relay.invalid?key=x','https://relay.invalid/#x']
      .map(AFTERBELL_SMS_URL=>({AFTERBELL_SMS_URL}))]){
    assert.throws(()=>readConfig({...env,...override}),ConfigurationError);
  }
  assert.equal(readConfig({...env,AFTERBELL_SMS_MODE:'off'}).auth.sendSms,undefined);
  assert.equal(calls,0);
});

test('P11 simulated SMS handoff, failure rollback, single use and no private diagnostics',async t=>{
  const env=settings(), config=readConfig(env), request=globalThis.fetch, logs=[];
  const phone='19900000033';
  let delivery, code, calls=0, verified=0;
  t.mock.method(console,'log',(...args)=>logs.push(args.join(' ')));
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if (new URL(url).hostname==='127.0.0.1') return request(url,options);
    calls++;
    const body=JSON.parse(options.body);
    code=body.code;
    if (String(url)===relay && options.redirect==='error' && options.signal instanceof AbortSignal &&
        options.headers.Authorization==='Bearer '+env.AFTERBELL_SMS_KEY && body.phone===phone &&
        /^\d{6}$/.test(code) && body.purpose==='login' && body.validSeconds===300) verified++;
    if (delivery==='timeout') throw new DOMException(env.AFTERBELL_SMS_KEY,'TimeoutError');
    if (delivery==='refused') return new Response(code,{status:403});
    return new Response(null,{status:204});
  });
  await withAcademicDatabase(async ({databaseUrl,make,db})=>{
    const app=await createApp({databaseUrl,port:0,auth:config.auth});
    try{
      const http=await app.listen(0,'127.0.0.1');
      const guest=()=>make('http://127.0.0.1:'+http.address().port);
      const client=guest();
      await client.auth('me');
      for (delivery of ['timeout','refused']) {
        const err=await client.auth('sms',{purpose:'login',phone},503);
        assert.equal(err.code,'SMS_UNAVAILABLE');
        assert.equal((await db.query('SELECT count(*)::int AS n FROM sms_challenges WHERE phone=$1',[phone])).rows[0].n,0);
      }
      delivery='accepted';
      assert.equal((await client.auth('sms',{purpose:'login',phone})).delivery,'gateway');
      await client.auth('sms',{purpose:'login',phone},429);
      const proof={phone,code,consent:true,personal:false,trialVersion:'trial-v2'};
      assert.equal((await client.auth('phone',proof)).user.personal,false);
      const another=guest();
      await another.auth('me');
      await another.auth('phone',proof,400);
      assert.equal(calls,3);
      assert.equal(verified,3);
      for(const marker of [phone,env.AFTERBELL_SMS_KEY]) assert.ok(!logs.join('').includes(marker));
    }finally{await app.close();}
  });
});

test('P11 existing phone binding remains with the first account on a cross-school conflict',async()=>
  withAcademicDatabase(async({make,passwords,messages,db})=>{
    const first=await signIn(make,passwords,'student01');
    const other=await signIn(make,passwords,'student05');
    const phone='19900000046';
    const bind=async(client,expected)=>{
      await client.auth('sms',{phone,purpose:'bind'});
      await client.auth('bind',{phone,password:passwords[client.user.account],code:messages.get(phone)},expected);
    };
    await bind(first,200);
    await bind(other,409);
    assert.equal((await other.auth('me')).user.phone,null);
    const owners=await db.query("SELECT user_id FROM auth_identities WHERE kind='phone' AND subject=$1",[phone]);
    assert.deepEqual(owners.rows,[{user_id:first.user.id}]);
    assert.ok((await first.auth('me')).user.phone.endsWith(phone.slice(-4)));
    assert.ok((await other.academic('catalog')).items.length>0);
  }));

test('P11 suspend just one school, revoke desktops, invalidate approvals, preserve data and recover',async t=>
  withAcademicDatabase(async({make,db,passwords,restart})=>{
    const login=account=>signIn(make,passwords,account);
    const [teacher,student,another,foreign]=await Promise.all(['teacher01','student01','student01','student05'].map(login));
    const school=teacher.user.active.workspaceId;
    const edition={consent:true,trialVersion:'trial-v2'};
    const waiting=make();
    await waiting.auth('me');
    const qr=await waiting.auth('qr-start',edition);
    await student.auth('qr-scan',{scan:qr.scan});
    await student.auth('qr-decide',{scan:qr.scan,approve:true});
    const decision={version:edition.trialVersion,role:'student'};
    await another.auth('logout',{});
    await another.auth('password',{...edition,personal:false,account:'student01',password:passwords.student01});
    await another.privacy('choice',{...decision,enabled:true,revision:0});
    await another.privacy('choice',{...decision,enabled:false,revision:1});
    const other=await foreign.academic('catalog');
    const catalog=await student.academic('catalog');
    const groupId=catalog.items.find(i=>i.code==='CIR101').id;
    const notice={kind:'notice',body:'本周试点通知',groupId};
    const {approvalId}=await teacher.agent('approval-preview',notice);
    const {id}=await teacher.agent('weekly-create',{groupId,authorized:true,quota:3,timeZone:'Asia/Shanghai',
      expiresAt:new Date(Date.now()+28*86400_000).toISOString()});
    const change=(database,revision,reason)=>database.query('SELECT * FROM pilot_access($1,$2,$3)',[school,revision,reason]);
    await t.test('only the operator may change access, stale confirmations fail',async()=>{
      const urls=localUrls('test',db.database);
      for(const connectionString of [urls.DATABASE_URL,urls.AUDIT_DATABASE_URL]){
        const client=new pg.Client({connectionString});
        await client.connect();
        try {
          await assert.rejects(change(client,0,'drill'),{code:'42501'});
          await assert.rejects(client.query('SELECT * FROM pilot_access_events'),{code:'42501'});
        } finally {await client.end();}
      }
      await assert.rejects(change(db,1,'drill'),{code:'40001'});
      await assert.rejects(change(db,0,'invalid'),{code:'23514'});
      assert.equal((await student.academic('catalog')).items.length,catalog.items.length);
    });
    const pause=(await change(db,0,'drill')).rows[0];
    assert.deepEqual(pause,{revision:1,paused:true,closed_sessions:3,stopped_schedules:1});
    await t.test('a paused school stays inaccessible after restart; other school is still online',async()=>{
      await restart();
      await waiting.auth('qr-exchange',{id:qr.id},409);
      await student.academic('catalog',{},401);
      await teacher.agent('history',{groupId},401);
      await another.auth('sessions',undefined,401);
      const fresh=await login('student01');
      assert.equal(fresh.user.members.length,0);
      await fresh.auth('switch',{memberId:student.user.active.memberId,role:'student'},403);
      await fresh.academic('catalog',{},403);
      assert.deepEqual((await foreign.academic('catalog')).items,other.items);
      assert.equal((await db.query('SELECT state FROM agent_weekly_schedules WHERE id=$1',[id])).rows[0].state,'revoked');
      await assert.rejects(change(db,0,'reviewed'),{code:'40001'});
    });
    await t.test('restore retains stop decision and changing the copy does not reopen the source',async()=>{
      await withTestRestore(db.database,async target=>{
        const copy=new pg.Client({connectionString:localUrls('test',target).MIGRATION_DATABASE_URL});
        await copy.connect();
        try{
          assert.equal((await copy.query('SELECT * FROM auth_members($1)',[teacher.user.id])).rowCount,0);
          const choices=await copy.query('SELECT enabled,revision FROM privacy_choices ORDER BY revision');
          assert.deepEqual(choices.rows,[{enabled:true,revision:1},{enabled:false,revision:2}]);
          assert.equal((await copy.query('SELECT FROM qr_login_challenges WHERE id=$1',[qr.id])).rowCount,1);
          assert.equal((await change(copy,1,'reviewed')).rows[0].paused,false);
          assert.equal((await copy.query('SELECT * FROM auth_members($1)',[teacher.user.id])).rowCount,1);
          assert.equal((await db.query('SELECT * FROM auth_members($1)',[teacher.user.id])).rowCount,0);
        }finally{await copy.end();}
      });
    });
    const resume=(await change(db,1,'reviewed')).rows[0];
    assert.equal(resume.paused,false);
    await t.test('reopening requires new sessions and fresh approval with no auto-resume',async()=>{
      await student.academic('catalog',{},401);
      const back=await login('student01'), owner=await login('teacher01');
      const choices=await back.privacy('status');
      assert.ok(!choices.enabled && choices.revision===2);
      await waiting.auth('qr-exchange',{id:qr.id},409);
      assert.deepEqual((await back.academic('catalog')).items,catalog.items);
      await owner.agent('approval-confirm',{...notice,approvalId,confirmed:true},409);
      assert.equal((await db.query('SELECT state FROM agent_weekly_schedules WHERE id=$1',[id])).rows[0].state,'revoked');
      assert.equal((await db.query('SELECT count(*)::int AS n FROM mail_messages')).rows[0].n,0);
    });
    const dir=new URL('../../../output/verification/',import.meta.url);
    await mkdir(dir,{recursive:true});
    await writeFile(new URL('p11-suspension.json',dir),JSON.stringify({at:new Date(),environment:'synthetic',
      pause,resume,restoredPause:true,oldSessionsReused:0,otherSchoolUnaffected:true,replayedMessages:0},null,2));
  }));
