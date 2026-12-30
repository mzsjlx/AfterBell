import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { WeeklyScheduler } from '../dist/agent-weekly.js';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

const after = days => new Date(Date.now()+days*86400000).toISOString();
const grant = groupId => ({ groupId, timeZone:'Asia/Shanghai', authorized:true, expiresAt:after(28), quota:2 });
const control = (groupId,{id,revision}) => ({groupId,id,revision});

test('P10 teacher-owned weekly drafts are bounded, durable and require continuous authority', async t =>
  withAcademicDatabase(async ({ make, passwords, db, databaseUrl, restart }) => {
    const [teacher,student,peer,other,admin] = await Promise.all(
      ['teacher01','student01','teacher02','teacher04','schooladmin01'].map(name=>signIn(make,passwords,name)));
    const {groups} = await teacher.grade('ledger');
    const groupId = groups.find(g=>g.name==='电气 2401').id;
    const second = groups.find(g=>g.name==='自动化 2402').id;
    const third = groups.find(g=>g.name==='大学语文合班').id;
    const pool = new pg.Pool({connectionString:databaseUrl});
    const scheduler = new WeeklyScheduler(pool);
    const tick = () => scheduler.runOnce();
    const list = (id=groupId) => teacher.agent('weekly-list',{groupId:id});
    const {assignments} = await admin.academic('admin-overview');
    const permission = (who,canPublish) => admin.academic('admin-review',{
      id:assignments.find(a=>a.groupId===groupId && a.memberId===who.user.active.memberId).id,
      status:'approved',canPublish,
    });
    try {
      await t.test('explicit consent, time zone, expiration, cap and publishing rights are mandatory',async()=>{
        for (const denied of [student,peer,other,admin]) {
          await denied.agent('weekly-list',{groupId},403);
          await denied.agent('weekly-create',grant(groupId),403);
        }
        for (const patch of [{authorized:false},{authorized:'yes'},{timeZone:'Invalid/Zone'},
          {quota:0},{quota:13},{expiresAt:after(-1)},{expiresAt:after(91)}])
          await teacher.agent('weekly-create',{...grant(groupId),...patch},400);
        assert.equal((await list()).schedule,null);
      });
      await t.test('paused plans produce nothing and startup emits only the owner’s selected class',async()=>{
        for (const id of [groupId, second]) {
          const lesson = await teacher.lesson('start',{groupIds:[id]});
          await teacher.lesson('command',{lessonId:lesson.id,command:'finish'});
        }
        // A single publication has two target groups. Only the selected group's
        // three recipients and one submitted answer contribute to this draft.
        const questionId = randomUUID();
        const {versionId} = await teacher.paper('save',{source:'manual',revision:0,title:'课堂练习',
          extension:false,minutes:0,questions:[{id:questionId,kind:'text',prompt:'简述实验目标',options:[],
            parts:[],answer:'内部参考答案',rubric:'内部评分标准',points:10}]});
        const targets = [groupId,second].map(id=>({groupId:id,dueAt:after(1)}));
        const {token} = await teacher.paper('preview',{versionId,targets});
        await teacher.paper('publish',{versionId,targets,token});
        const {recipientId} = (await student.paper('tasks',{groupId})).items[0];
        await student.paper('start',{recipientId});
        const {drafts} = await student.paper('draft',{recipientId,entries:[
          {questionId,part:0,extension:false,revision:0,body:'个人答案不应进入周报',fileIds:[]},
        ]});
        await student.paper('submit',{recipientId,entries:drafts,allowMissing:false});
        const request = grant(groupId);
        const key = randomUUID();
        const schedule = await teacher.agent('weekly-create',request,200,key);
        assert.deepEqual(await teacher.agent('weekly-create',request,200,key),schedule);
        await teacher.agent('weekly-create',request,409);
        const change = control(groupId,(await list()).schedule);
        await teacher.agent('weekly-pause',change);
        await teacher.agent('weekly-resume',change,409);
        await tick();
        const paused = await list();
        assert.equal(paused.schedule.state,'paused');
        assert.equal(paused.runs.length,0);
        await teacher.agent('weekly-resume',control(groupId,paused.schedule));
        await restart();
        const {runs,schedule:active} = await list();
        assert.equal(runs.length,1);
        assert.equal(runs[0].summary,'近七天共结课 1 次，布置作业 1 次。新布置的作业已交 1/3 份。');
        assert.equal(active.used,1);
        assert.equal(active.state,'active');
        assert.equal(active.timeZone,'Asia/Shanghai');
        assert.equal(Date.parse(active.nextAt)-Date.parse(paused.schedule.nextAt),7*86400000);
        assert.equal((await list(second)).runs.length,0);
        await permission(peer,true);
        const viewed = await peer.agent('weekly-list',{groupId});
        assert.equal(viewed.schedule,null);
        assert.equal(viewed.runs.length,0);
        await peer.agent('weekly-cancel',control(groupId,active),409);
        await teacher.agent('weekly-pause',control(second,active),409);
      });
      await t.test('parallel workers collapse missed weeks, enforce the cap and do not recharge on recreation',async()=>{
        const {schedule} = await list();
        await db.query("UPDATE agent_weekly_schedules SET next_at=now()-interval '22 days' WHERE id=$1",[schedule.id]);
        await Promise.all([tick(),tick()]);
        const done = await list();
        assert.equal(done.schedule.state,'exhausted');
        assert.equal(done.schedule.used,2);
        assert.equal(done.runs.length,2);
        assert.ok(Date.parse(done.schedule.nextAt)>Date.now());
        await teacher.agent('weekly-resume',control(groupId,done.schedule),409);
        await teacher.agent('weekly-create',grant(groupId));
        await tick();
        const replacement = await list();
        assert.equal(replacement.schedule.nextAt,done.schedule.nextAt);
        assert.equal(replacement.schedule.used,0);
        await teacher.agent('weekly-cancel',control(groupId,replacement.schedule));
        assert.equal((await list()).schedule.state,'cancelled');
        await teacher.agent('weekly-resume',control(groupId,(await list()).schedule),409);
      });
      await t.test('a draft write error records a safe failure, pauses, and leaves quota available',async()=>{
        // Inject a temporary constraint only in this disposable test database.
        await db.query("ALTER TABLE agent_weekly_runs ADD CONSTRAINT test_failure CHECK (status<>'ready') NOT VALID");
        try {
          await teacher.agent('weekly-create',grant(second));
          await tick();
        } finally { await db.query('ALTER TABLE agent_weekly_runs DROP CONSTRAINT test_failure'); }
        const failed = await list(second);
        assert.equal(failed.schedule.used,0);
        assert.equal(failed.schedule.state,'paused');
        assert.equal(failed.runs[0].status,'failed');
        assert.equal(failed.runs[0].summary,'');
        assert.ok(!JSON.stringify(failed).includes('test_failure'));
        await teacher.agent('weekly-resume',control(second,failed.schedule));
        await db.query("UPDATE agent_weekly_schedules SET next_at=now()-interval '1 day' WHERE id=$1",[failed.schedule.id]);
        await tick();
        const retried = await list(second);
        assert.equal(retried.schedule.used,1);
        assert.deepEqual(retried.runs.map(r=>r.status),['ready','failed']);
      });
      await t.test('expiry and lost authority shut down even paused plans and invalidate old receipts',async()=>{
        const {id} = await teacher.agent('weekly-create',grant(third));
        await db.query(`UPDATE agent_weekly_schedules SET created_at=now()-interval '2 days',
          expires_at=now()-interval '1 day',next_at=now()-interval '1 day' WHERE id=$1`,[id]);
        await tick();
        assert.equal((await list(third)).schedule.state,'expired');
        assert.equal((await list(third)).runs.length,0);
        const key = randomUUID();
        const request = grant(groupId);
        await teacher.agent('weekly-create',request,200,key);
        await teacher.agent('weekly-pause',control(groupId,(await list()).schedule));
        await permission(teacher,false);
        await teacher.agent('weekly-create',request,403,key);
        await teacher.agent('weekly-list',{groupId},403);
        await permission(teacher,true);
        const old = await list();
        assert.equal(old.schedule.state,'revoked');
        await teacher.agent('weekly-resume',control(groupId,old.schedule),409);
        await db.query('UPDATE workspace_members SET active=false WHERE id=$1',[teacher.user.active.memberId]);
        await tick();
        const {rows:[row]} = await db.query('SELECT state FROM agent_weekly_schedules WHERE group_id=$1',[second]);
        assert.equal(row.state,'revoked');
        assert.equal((await db.query("SELECT FROM agent_weekly_schedules WHERE state IN ('active','paused')")).rowCount,0);
      });
    } finally { await pool.end(); }
  }));
