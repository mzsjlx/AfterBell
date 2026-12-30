import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

const after = minutes => new Date(Date.now()+60000*minutes).toISOString();
const confirm = (request, preview) => ({ ...request, approvalId:preview.approvalId, confirmed:true });
const draft = {
  source:'manual',revision:0,title:'两班课后练习',extension:false,minutes:10,
  questions:[{id:randomUUID(),kind:'text',options:[],parts:[],points:10,prompt:'请选择参考方向。',answer:'可任意指定。'}],
};

test('P10.3 explicit approval, current access and one business effect per preview', async t=>
  withAcademicDatabase(async ({ db,make,passwords,restart })=>{
    const [teacher,device,helper,foreign,a,b,c,other] = await Promise.all(
      ['teacher01','teacher01','teacher02','teacher04','student01','student02','student03','student04']
        .map(id=>signIn(make,passwords,id)));
    const {groups}=await teacher.paper('catalog');
    const group=name=>groups.find(g=>g.name===name).id;
    const first=group('电气 2401'),second=group('自动化 2402');
    const targets=[{groupId:first,dueAt:after(180)},{groupId:second,dueAt:after(240)}];
    const member=who=>who.user.active.memberId;
    const notice={kind:'notice',groupId:first,body:'班级通知测试，仅限本班。'};
    const direct={kind:'direct',groupId:first,memberIds:[member(a),member(b)],body:'请查阅实验安排。'};
    const preview=(plan,status=200,key)=>teacher.agent('approval-preview',plan,status,key);
    const execute=(plan,status=200,key)=>teacher.agent('approval-confirm',plan,status,key);
    const receipt=({approvalId},status=200)=>teacher.agent('approval-receipt',{approvalId},status);
    const counts=async()=> (await db.query(`SELECT
      (SELECT count(*)::int FROM assignments) AS papers,(SELECT count(*)::int FROM assignment_targets) AS targets,
      (SELECT count(*)::int FROM assignment_recipients) AS people,(SELECT count(*)::int FROM mail_messages) AS mail`)).rows[0];

    await t.test('students cannot approve or impersonate another actor, staff cannot borrow a preview',async()=>{
      const pending=await preview(notice);
      await a.agent('approval-preview',notice,403);
      await a.agent('approval-confirm',confirm(notice,pending),403);
      await a.agent('approval-receipt',{approvalId:pending.approvalId},403);
      await helper.agent('approval-preview',notice,403);
      await helper.agent('approval-confirm',confirm(notice,pending),[403,404]);
      await foreign.agent('approval-receipt',{approvalId:pending.approvalId},[403,404]);
      await preview({...notice,memberId:member(a)},400);
      await execute({...notice,approvalId:pending.approvalId},400);
      await execute({...confirm(notice,pending),confirmed:false},400);
      await execute({...confirm(notice,pending),body:'替换内容'},409);
      await execute({...confirm(notice,pending),groupId:second},409);
      assert.deepEqual(await counts(),{papers:0,targets:0,people:0,mail:0});
    });

    await t.test('a new preview supersedes an older one and the five minute window expires',async()=>{
      const old=await preview(notice);
      const current=await preview({...notice,body:'请注意实验安排。'});
      await execute(confirm(notice,old),409);
      assert.equal((await receipt(old)).status,'invalid');
      await db.query(`UPDATE agent_approvals SET created_at=now()-interval '6 minutes',
        expires_at=now()-interval '1 minute' WHERE id=$1`,[current.approvalId]);
      await execute(confirm({...notice,body:'请注意实验安排。'},current),409);
      assert.equal((await receipt(current)).status,'invalid');
      assert.equal((await counts()).mail,0);
    });

    await t.test('revoking a source after preview aborts both classes',async()=>{
      const meta={library:'course',groupId:first,title:'实验资料',download:true,retrieve:true,quiz:true};
      const form=new FormData();
      form.append('meta',JSON.stringify(meta));
      form.append('file',new Blob(['课堂练习']),'练习.txt');
      const {id,revision}=await teacher.material('upload',form);
      const ref={id,revision,groupId:first};
      const source=await teacher.paper('save',{...draft,source:'materials',materials:[ref]});
      const plan={kind:'paper',versionId:source.versionId,targets};
      const pending=await preview(plan);
      await teacher.material('withdraw',ref);
      await execute(confirm(plan,pending),403);
      assert.equal((await counts()).papers,0);
    });

    await t.test('restored source permissions require a fresh preview and manual drafts keep quiz-only grants',async()=>{
      const form=new FormData();
      const meta={library:'course',groupId:first,title:'课程练习资料',download:false,retrieve:true,quiz:true};
      form.append('meta',JSON.stringify(meta));
      form.append('file',new Blob(['请标记参考方向。']),'练习.txt');
      const {id,revision}=await teacher.material('upload',form);
      const ref={id,revision,groupId:first};
      const grant=retrieve=>teacher.material('grant',{...ref,active:true,download:false,retrieve,quiz:true});
      const generated=await teacher.agent('start',{kind:'quiz',groupId:first,prompt:'拟两道题。',materialId:id,revision});
      assert.equal(generated.state,'completed');
      const original=await teacher.paper('paper',{paperId:generated.paperId});
      const revised=await teacher.paper('save',{...original,title:'改题后版本'});
      const plan={kind:'paper',versionId:revised.versionId,targets};
      const pending=await preview(plan);
      await grant(false);
      await execute(confirm(plan,pending),403);
      await preview(plan,403);
      await grant(true);
      await execute(confirm(plan,pending),409);
      assert.equal((await receipt(pending)).status,'invalid');
      assert.equal((await preview(plan)).status,'pending');
      await grant(false);
      const manual=await teacher.paper('save',{...draft,source:'materials',materials:[ref]});
      assert.equal((await preview({...plan,versionId:manual.versionId})).status,'pending');
      assert.equal((await counts()).papers,0);
    });

    await t.test('temporary loss of publication rights invalidates all pending actions on that assignment',async()=>{
      const paper=await teacher.paper('save',draft);
      const actions=[notice,direct,{kind:'paper',versionId:paper.versionId,targets}];
      const previews=await Promise.all(actions.map(plan=>preview(plan)));
      for(const allowed of [false,true]) await db.query(`UPDATE teaching_assignments SET can_publish=$3
        WHERE group_id=$1 AND member_id=$2`,[first,member(teacher),allowed]);
      for(const [i,action] of actions.entries()) {
        await execute(confirm(action,previews[i]),409);
        assert.equal((await receipt(previews[i])).status,'invalid');
      }
      assert.deepEqual(await counts(),{papers:0,targets:0,people:0,mail:0});
    });

    await t.test('edit one question and preview the two final deadlines, no duplicate publish on two devices',async()=>{
      const original=await teacher.paper('save',draft);
      const request={kind:'paper',versionId:original.versionId,targets};
      const old=await preview(request);
      const changed=await teacher.paper('save',{...draft,paperId:original.paperId,revision:original.revision,
        questions:[{...draft.questions[0],prompt:'如何标注参考方向？'}]});
      await execute(confirm(request,old),409);
      const plan={...request,versionId:changed.versionId};
      await execute(confirm(plan,old),409);
      const key=randomUUID();
      const latest=await preview(plan,200,key);
      assert.deepEqual(await preview(plan,200,key),latest);
      assert.equal(latest.revision,2);
      assert.equal(latest.total,4);
      assert.deepEqual(latest.targets.map(t=>t.count).sort(),[1,3]);
      assert.equal((await receipt(latest)).status,'pending');
      const exact=confirm(plan,latest);
      await execute({...exact,targets:[targets[0]]},409);
      await execute({...exact,targets:[targets[0],{...targets[1],dueAt:after(300)}]},409);
      assert.equal((await counts()).papers,0);
      const requestId=randomUUID();
      const [one,two]=await Promise.all([execute(exact,200,requestId),device.agent('approval-confirm',exact)]);
      assert.deepEqual(one,two);
      assert.equal(one.status,'completed');
      assert.deepEqual(await receipt(latest),one);
      assert.deepEqual(await execute(exact,200,requestId),one);
      await execute({...exact,targets:[targets[0]]},409,requestId);
      const saved=await teacher.paper('assignment',{assignmentId:one.assignmentId});
      assert.equal(saved.paper.questions[0].prompt,changed.questions[0].prompt);
      assert.equal(saved.targets.length,2);
      for(const target of targets) assert.equal(saved.targets.find(g=>g.groupId===target.groupId).dueAt,target.dueAt);
      assert.deepEqual(await counts(),{papers:1,targets:2,people:4,mail:0});
    });

    await t.test('a lost reply survives restart and each selected student receives one private message',async()=>{
      await preview({...direct,memberIds:[member(a),member(a)]},400);
      await preview({...direct,memberIds:[member(a),member(other)]},404);
      await preview({...direct,memberIds:[member(helper)]},404);
      const approved=await preview(direct);
      const request=confirm(direct,approved);
      await execute({...request,memberIds:[member(c)]},409);
      const requestId=randomUUID();
      await execute(request,200,requestId);
      await restart();
      const delivered=await receipt(approved);
      assert.equal(delivered.status,'completed');
      assert.equal(delivered.total,2);
      assert.deepEqual(await execute(request,200,requestId),delivered);
      assert.deepEqual(await execute(request),delivered);
      for(const student of [a,b,c,other]) {
        const {items}=await student.community('message-list');
        assert.equal(items.filter(r=>r.lastText===direct.body).length,[a,b].includes(student)?1:0);
        assert.equal(items.some(r=>r.kind==='class' && r.lastText===direct.body),false);
      }
      assert.equal((await counts()).mail,2);
      const rows=(await db.query(`SELECT scope AS value FROM agent_approvals
        UNION ALL SELECT result FROM agent_actions`)).rows;
      for(const value of [direct.body,notice.body,draft.questions[0].answer])
        assert.equal(JSON.stringify(rows).includes(value),false);
    });

    await t.test('withdrawal or a changed class roster blocks the old notice and whole direct batch',async()=>{
      const plan={...direct,memberIds:[member(a),member(c)]};
      const privatePreview=await preview(plan);
      const groupPreview=await preview(notice);
      await c.academic('drop',{groupId:first});
      await execute(confirm(plan,privatePreview),[403,404,409]);
      await execute(confirm(notice,groupPreview),409);
      assert.equal((await counts()).mail,2);
      const newest=await preview(notice);
      const confirmed=confirm(notice,newest);
      const [one,two]=await Promise.all([execute(confirmed),device.agent('approval-confirm',confirmed)]);
      assert.deepEqual(one,two);
      assert.equal(one.total,3);
      assert.equal((await counts()).mail,3);
      const pending=await preview(direct);
      await db.query(`UPDATE teaching_assignments SET can_publish=false
        WHERE group_id=$1 AND member_id=$2`,[first,member(teacher)]);
      await execute(confirm(direct,pending),403);
      await receipt(newest,403);
      await execute(confirmed,403);
      await db.query(`UPDATE teaching_assignments SET can_publish=true
        WHERE group_id=$1 AND member_id=$2`,[first,member(teacher)]);
      assert.deepEqual(await receipt(newest),one);
      assert.deepEqual(await execute(confirmed),one);
      assert.equal((await counts()).mail,3);
    });
  })
);
