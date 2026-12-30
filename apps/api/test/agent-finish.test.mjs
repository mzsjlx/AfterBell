import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

test('P10 教师审批下课复用 P04 版本、签到、权限和课堂事件',async t=>
  withAcademicDatabase(async({make,passwords,db,restart})=>{
    const [owner,device,helper,student,foreign,admin]=await Promise.all(
      ['teacher01','teacher01','teacher02','student01','teacher04','schooladmin01']
        .map(name=>signIn(make,passwords,name)));
    const {groups}=await owner.agent('context');
    const groupId=groups.find(g=>g.name==='电气 2401').id;
    const other=groups.find(g=>g.name==='自动化 2402').id;
    const start=()=>owner.lesson('start',{groupIds:[groupId,other]});
    const current=await start();
    const lessonId=current.id;
    const scope={groupId,lessonId};
    const preview=(status=200,key)=>owner.agent('finish-preview',scope,status,key);
    const confirmed=({approvalId})=>({...scope,approvalId,confirmed:true});
    const execute=(item,status=200,key)=>owner.agent('finish-confirm',confirmed(item),status,key);
    const receipt=({approvalId},status=200)=>owner.agent('finish-receipt',{approvalId},status);
    const command=(command,attrs={})=>owner.lesson('command',{lessonId,command,...attrs});
    const events=async()=>(await db.query("SELECT FROM lesson_events WHERE lesson_id=$1 AND action='finish'",[lessonId])).rowCount;

    await t.test('仅开课人可预览，全班范围不随入口班级缩小，不传口令与学生名单',async()=>{
      await student.agent('finish-preview',scope,403);
      await helper.agent('finish-preview',scope,404);
      await foreign.agent('finish-preview',scope,404);
      await owner.agent('finish-preview',{...scope,groupId:randomUUID()},404);
      const key=randomUUID();
      const value=await preview(200,key);
      assert.deepEqual(await preview(200,key),value);
      assert.equal(value.teacherId,owner.user.active.memberId);
      assert.equal(value.status,'pending');
      assert.equal(value.version,current.version);
      assert.equal(value.lessonId,lessonId);
      assert.equal(value.total,4);
      assert.deepEqual(value.targets.map(g=>g.count).sort(),[1,3]);
      assert.deepEqual(value.targets.map(g=>g.groupId).sort(),[groupId,other].sort());
      assert.doesNotMatch(JSON.stringify(value),/code|roster|number|student|activity/i);
      assert.deepEqual(await receipt(value),value);
      await owner.agent('approval-receipt',{approvalId:value.approvalId},404);
      await helper.agent('finish-receipt',{approvalId:value.approvalId},404);
      await student.agent('finish-confirm',confirmed(value),403);
      await owner.agent('finish-confirm',{...confirmed(value),confirmed:false},400);
      await owner.agent('finish-confirm',{...confirmed(value),groupId:other},409);
      await owner.agent('finish-confirm',{...confirmed(value),version:current.version},400);
      assert.equal(await events(),0);
    });

    await t.test('重预览、过期、签到变化和待补签阻止旧的下课确认',async()=>{
      const replaced=await preview();
      const expired=await preview();
      await execute(replaced,409);
      await db.query(`UPDATE agent_approvals SET created_at=now()-interval '6 minutes',
        expires_at=now()-interval '1 minute' WHERE id=$1`,[expired.approvalId]);
      await execute(expired,409);
      assert.equal((await receipt(expired)).status,'invalid');
      const before=await preview();
      await command('close');
      await execute(before,409);
      assert.equal((await receipt(before)).status,'invalid');
      const pending=await preview();
      await student.lesson('command',{lessonId,command:'request'});
      await execute(pending,409);
      await preview(409);
      await command('approve',{memberId:student.user.active.memberId});
      assert.equal((await preview()).present,1);
      assert.equal(await events(),0);
    });

    await t.test('跨设备并发确认只下课一次，原学生会话收到已结束快照，重启后回执不变',async()=>{
      const pending=await preview();
      const watch=student.lesson('watch',{lessonId,version:pending.version});
      const key=randomUUID();
      const [a,b,live]=await Promise.all([execute(pending,200,key),device.agent('finish-confirm',confirmed(pending)),watch]);
      assert.deepEqual(a,b);
      assert.equal(a.status,'completed');
      assert.equal(a.endedAt,live.endedAt);
      assert.ok(live.endedAt);
      assert.equal(live.version,pending.version+1);
      assert.equal((await student.lesson('list')).total,0);
      await restart();
      assert.deepEqual(await receipt(pending),a);
      assert.deepEqual(await execute(pending,200,key),a);
      assert.deepEqual(await execute(pending),a);
      assert.equal(await events(),1);
      assert.equal((await db.query("SELECT FROM lesson_receipts WHERE action='finish' AND lesson_id=$1",[lessonId])).rowCount,1);
      const records=(await db.query(`SELECT scope AS value FROM agent_approvals
        UNION ALL SELECT result FROM agent_actions WHERE action LIKE 'finish-%'`)).rows;
      assert.doesNotMatch(JSON.stringify(records),/code|roster|number|student|activity/i);
      await preview(409);
    });

    await t.test('手动下课仍可用，已结束课堂不可借旧审批再次执行',async()=>{
      const next=await start();
      const input={...scope,lessonId:next.id};
      const pending=await owner.agent('finish-preview',input);
      await command('finish',{lessonId:next.id});
      assert.equal((await receipt(pending)).status,'invalid');
      await owner.agent('finish-confirm',{...confirmed(pending),...input},409);
    });

    await t.test('合班中任一班撤权均会阻止旧审批，恢复发布权也须重做预览',async()=>{
      const next=await start();
      const input={...scope,lessonId:next.id};
      const submit=(item,status)=>owner.agent('finish-confirm',{...confirmed(item),...input},status);
      const old=await owner.agent('finish-preview',input);
      const school=await admin.academic('admin-overview');
      const {id}=school.assignments.find(g=>g.memberId===owner.user.active.memberId && g.groupId===other);
      for (const canPublish of [false,true]) {
        await db.query('UPDATE teaching_assignments SET can_publish=$2 WHERE id=$1',[id,canPublish]);
      }
      assert.equal((await receipt(old)).status,'invalid');
      await submit(old,409);
      const pending=await owner.agent('finish-preview',input);
      await admin.academic('admin-review',{id,status:'revoked',canPublish:false});
      await submit(pending,404);
      await receipt(pending,404);
      assert.equal((await db.query("SELECT FROM lesson_events WHERE lesson_id=$1 AND action='finish'",[next.id])).rowCount,0);
    });
  }));
