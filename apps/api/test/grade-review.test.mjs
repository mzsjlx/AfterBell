import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

const future = () => new Date(Date.now() + 3600_000).toISOString();
const ref = ({recipientId,submissionId,revision}) => ({recipientId,submissionId,revision});
const prompt = {
  id:randomUUID(),kind:'text',prompt:'写出推理过程',options:[],parts:['说明假设','给出结论'],
  answer:'内部参考解答',rubric:'内部评分条件',knowledge:'论证结构',extension:'补充材料',points:100,
};
const objective = {...prompt,id:randomUUID(),kind:'blank',parts:[],answer:'正确',extension:''};
const mark = (score,q=prompt) => [{questionId:q.id,points:score,comment:'逐题反馈'}];

test('PC03-A teacher dashboard aggregates only authorized targets, before and after the five-row cutoff', async () =>
  withAcademicDatabase(async ({make,passwords}) => {
    const [teacher,assistant,foreign,admin,student,other]=await Promise.all(
      ['teacher01','teacher02','teacher04','schooladmin01','student01','student04']
        .map(name=>signIn(make,passwords,name)));
    const summary=(who=teacher)=>who.grade('summary',{dashboard:true});
    const empty={pending:0,personalMaterials:0,dashboard:[],dashboardCanReview:true};
    assert.deepEqual(await summary(),empty);
    assert.deepEqual(await summary(assistant),{...empty,dashboardCanReview:false});
    await student.grade('summary',{dashboard:true},403);
    await teacher.grade('summary',{dashboard:true,byGroup:true},400);
    await teacher.grade('summary',{dashboard:'true'},400);
    const {groups}=await teacher.paper('catalog');
    const a=groups.find(g=>g.name==='电气 2401'), b=groups.find(g=>g.name==='自动化 2402');
    await teacher.grade('summary',{dashboard:true,groupId:a.id},400);
    const title='同名单元练习';
    const targetA={groupId:a.id,dueAt:future()};
    const targetB={groupId:b.id,dueAt:new Date(Date.now()+7200_000).toISOString()};
    const send=async targets=>{
      const {versionId}=await teacher.paper('save',{
        source:'manual',revision:0,title,extension:false,minutes:0,questions:[objective],
      });
      const input={versionId,targets};
      const {token}=await teacher.paper('preview',input);
      return (await teacher.paper('publish',{...input,token})).assignmentId;
    };
    const submit=async (who,assignmentId)=>{
      const {recipientId}=(await who.paper('tasks')).items.find(item=>item.assignmentId===assignmentId);
      await who.paper('start',{recipientId});
      const {drafts}=await who.paper('draft',{recipientId,attempt:0,entries:[{
        questionId:objective.id,part:0,body:'正确',revision:0,fileIds:[],extension:false,
      }]});
      await who.paper('submit',{recipientId,attempt:0,allowMissing:false,entries:drafts});
      return {recipientId};
    };
    const assignmentId=await send([targetB,targetA]);
    const initial=await summary();
    const expected=(target,group,assigned)=>({
      assignmentId,title,...target,name:group.name,course:group.course,assigned,submitted:0,pending:0,returned:0,
    });
    assert.deepEqual(initial.dashboard,[expected(targetA,a,3),expected(targetB,b,1)]
      .sort((x,y)=>x.groupId.localeCompare(y.groupId)));
    assert.deepEqual(await summary(foreign),empty);
    assert.deepEqual((await summary(assistant)).dashboard,[]);
    const own=await submit(student,assignmentId);
    await submit(other,assignmentId);
    const before=(await teacher.grade('detail',own)).row;
    const returnUntil=new Date(Date.now()+10800_000).toISOString();
    await teacher.grade('review',{...ref(before),state:'returned',marks:mark(0,objective),reason:'订正',returnUntil});
    assert.equal((await student.paper('view',own)).deadline,returnUntil);
    const changed=await summary();
    assert.equal(changed.pending,1);
    assert.deepEqual(changed.dashboard,[
      {...expected(targetB,b,1),pending:1,submitted:1},
      {...expected(targetA,a,3),returned:1},
    ]);

    const newest=[];
    for (let i=0;i<5;i++) {
      const id=await send([targetA]);
      await submit(student,id);
      newest.unshift(id);
    }
    // A newer untouched task must not displace a pending one.
    const untouched=await send([targetB]);
    const top=await summary();
    assert.equal(top.pending,6);
    assert.deepEqual(top.dashboard.map(row=>row.assignmentId),newest);
    assert.deepEqual(await teacher.grade('summary'),{pending:6,personalMaterials:0});
    const {assignments}=await admin.academic('admin-overview');
    const link=assignments.find(x=>x.memberId===teacher.user.active.memberId && x.groupId===a.id);
    await admin.academic('admin-review',{id:link.id,status:'approved',canPublish:false});
    const remaining=await summary();
    assert.equal(remaining.pending,1);
    assert.deepEqual(remaining.dashboard.map(row=>row.assignmentId),[assignmentId,untouched]);
    assert.ok(remaining.dashboard.every(row=>row.groupId===b.id));
  }));

test('P08 per-attempt review, privacy, corrections, conflicts and batch adoption', async t =>
  withAcademicDatabase(async ({make,db,passwords,restart}) => {
    const [teacher,second,assistant,admin,student,peer,third,other,foreign] = await Promise.all(
      ['teacher01','teacher01','teacher02','schooladmin01','student01','student02','student03','student04','student05']
        .map(name=>signIn(make,passwords,name)));
    const groupId=(await teacher.paper('catalog')).groups.find(g=>g.name==='电气 2401').id;
    const query={groupId};
    const getRoster=async (who=teacher, filter=query)=>(await who.grade('roster',filter)).items;
    const send=async q=>{
      const {versionId}=await teacher.paper('save',{
        source:'manual',revision:0,title:'论证练习',extension:!!q.extension,minutes:0,questions:[q],
      });
      const input={versionId,targets:[{groupId,dueAt:future()}]};
      const {token}=await teacher.paper('preview',input);
      return (await teacher.paper('publish',{...input,token})).assignmentId;
    };
    const task=async (who,assignmentId)=>{
      const item=(await who.paper('tasks',query)).items.find(i=>i.assignmentId===assignmentId);
      return {recipientId:item.recipientId};
    };
    const submit=(who,doc,attempt=0)=>who.paper('submit',{
      recipientId:doc.recipientId,attempt,entries:doc.drafts.filter(d=>!d.extension),allowMissing:false,
    });
    const save=(who,task,entries,attempt=0,status=200)=>who.paper('draft',{...task,attempt,entries},status);
    const entry=(q,body,part=0,revision=0,fileIds=[])=>({
      questionId:q.id,part,body,revision,fileIds,extension:false,
    });
    const assignmentId=await send(prompt);
    const own=await task(student,assignmentId);
    const card=async()=> (await student.paper('tasks',query)).items.find(item=>item.recipientId===own.recipientId);
    const view=(who=teacher,status=200)=>who.grade('detail',own,status);
    const bytes=readFileSync(new URL('../../../public/student-assets/avatar-lin.png',import.meta.url));
    const attach=async (attempt,status=200)=>{
      const form=new FormData();
      form.append('file',new Blob([bytes]),'过程.png');
      form.append('meta',JSON.stringify({...own,questionId:prompt.id,part:1,extension:false,attempt}));
      return student.paper('image',form,status);
    };
    const pending=async n=>assert.equal((await teacher.grade('summary')).pending,n);
    await t.test('authorization, preference versioning and unsubmitted work',async()=>{
      await student.grade('roster',{},403);
      await admin.grade('summary',{},403);
      await teacher.grade('roster',{},403,randomUUID(),{'X-Workspace-Id':foreign.user.active.workspaceId});
      await teacher.grade('preference',{revision:0,assist:true},403,randomUUID(),{'X-CSRF-Token':'wrong'});
      assert.equal((await getRoster()).length,3);
      assert.deepEqual(await getRoster(assistant),[]);
      assert.deepEqual((await assistant.grade('summary',query)).recent,[]);
      assert.deepEqual((await assistant.grade('summary',{byGroup:true})).classes,[]);
      assert.deepEqual((await teacher.grade('summary',query)).recent,[
        {assignmentId,title:'论证练习',assigned:3,submitted:0,pending:0,returned:0}
      ]);
      assert.equal((await card()).submittedAt,null);
      await pending(0);
      await view(teacher,404);
      const pref=await teacher.grade('preference',{revision:0,assist:true,studyMinutes:99});
      assert.deepEqual(pref,{revision:1,assist:true,studyMinutes:30});
      await second.grade('preference',{revision:0,assist:false},409);
      await student.grade('preference',{revision:0,studyMinutes:601},400);
      assert.deepEqual(await student.grade('preference',{revision:0,studyMinutes:55,assist:true}),
        {revision:1,studyMinutes:55,assist:false});
      assert.deepEqual(await peer.grade('preferences'),{revision:0,studyMinutes:30,assist:false});
    });
    await student.paper('start',own);
    const {fileId}=await attach(0);
    const unused=(await attach(0)).fileId;
    const first=await save(student,own,[entry(prompt,'原答一',1,0,[fileId]),entry(prompt,'原答二',2)]);
    await view(teacher,404);
    const sent=await submit(student,first);
    const initial=ref((await view()).row);
    const original={...own,submissionId:sent.receipt.id,fileId};
    const firstGrade={...initial,state:'draft',feedback:'教师暂存文字',marks:mark(78)};
    await t.test('only submitted attachments and permitted feedback are readable',async()=>{
      await pending(1);
      assert.deepEqual((await teacher.grade('summary',{byGroup:true})).classes,[{groupId,pending:1}]);
      assert.equal((await teacher.grade('summary',query)).groupSubmitted,1);
      for(const client of [peer,other,foreign,assistant]) {
        await view(client,404);
        await client.grade('photo',original,404);
      }
      assert.deepEqual(await teacher.grade('photo',original),bytes);
      await teacher.grade('photo',{...original,fileId:unused},404);
      await student.grade('review',firstGrade,403);
      await teacher.grade('precheck',initial,409);
      await teacher.grade('review',{...initial,state:'ai',marks:mark(100)},400);
      await teacher.grade('review',{...initial,state:'published'},409);
      await teacher.grade('review',{...initial,state:'confirmed',marks:[]},400);
      for (const n of [-1,0.009,100.01]) await teacher.grade('review',{...firstGrade,marks:mark(n)},400);
      await teacher.grade('review',{...firstGrade,marks:mark(5,objective)},400);
      await teacher.grade('review',{...firstGrade,state:'returned',reason:'订正',returnUntil:'2020-01-01T00:00:00Z'},400);
      await teacher.grade('review',{...firstGrade,state:'returned',reason:'订正',returnUntil:'2096-02-30T00:00:00Z'},400);
    });
    await t.test('two teacher windows race without overwriting a draft, which remains private on restart',async()=>{
      const responses=await Promise.all([teacher,second].map(c=>c.grade('review',firstGrade,[200,409])));
      assert.equal(responses.filter(r=>r.code==='PAPER_CONFLICT').length,1);
      await restart();
      const draft=await view();
      assert.equal(draft.row.score,78);
      assert.equal(draft.row.revision,1);
      assert.equal(draft.attempts[0].history.length,1);
      const findOwn = list => list.find(item => item.recipientId === own.recipientId);
      const card = findOwn(await getRoster(teacher, {groupId, assignmentId:draft.row.assignmentId}));
      assert.equal(card.previewFileId, fileId);
      assert.equal(card.feedback, firstGrade.feedback);
      assert.equal(card.source,'manual');
      assert.equal(card.paperType,'homework');
      const general = findOwn(await getRoster());
      assert.ok(!('previewFileId' in general) && !('feedback' in general));
      const self=await view(student);
      assert.ok(!('previewFileId' in self.row) && !('feedback' in self.row));
      assert.equal(self.row.state,'none');
      assert.deepEqual(self.attempts[0].history,[]);
      assert.ok(!/内部参考解答|内部评分条件|教师暂存文字|逐题反馈/.test(JSON.stringify(self)));
    });
    const correction={...initial,revision:1,state:'returned',marks:mark(78),reason:'补充依据',
      feedback:'重新检查假设',returnUntil:future()};
    const returnKey=randomUUID();
    await t.test('returned work reopens once and stale devices cannot replace the correction',async()=>{
      await teacher.grade('review',correction,200,returnKey);
      await second.grade('review',correction,200,returnKey);
      await teacher.grade('review',{...initial,revision:2,state:'returned',reason:'提前延期',returnUntil:future()},409);
      await pending(0);
      const reopened=await student.paper('view',own);
      assert.equal(reopened.status,'open');
      assert.equal((await card()).submittedAt,null);
      assert.equal((await card()).publishedScore,null);
      assert.equal((await teacher.grade('summary',query)).recent[0].returned,1);
      assert.ok(reopened.returned && !reopened.receipt && reopened.attempt===1);
      assert.equal(reopened.deadline,correction.returnUntil);
      assert.deepEqual(reopened.drafts,sent.drafts);
      const history=(await view(student)).attempts[0].history;
      assert.equal(history.length,1);
      assert.equal(history[0].reason,'补充依据');
      assert.equal(history[0].score,null);
      assert.equal(history[0].marks[0].points,null);
      assert.equal(history[0].marks[0].comment,'逐题反馈');
      await save(student,own,[entry(prompt,'旧设备',1,1)],0,409);
      await attach(0,409);
      await student.paper('submit',{...own,entries:first.drafts,allowMissing:true},409);
      const extra={...entry(prompt,'拓展内容'),extension:true};
      await save(student,own,[extra],1,403);
      const {fileId:replacement}=await attach(1);
      const updated=await save(student,own,[entry(prompt,'修改一',1,1,[replacement])],1);
      const result=await submit(student,updated,1);
      assert.equal(result.receipt.attempt,2);
      assert.notEqual(result.receipt.id,sent.receipt.id);
      assert.equal(result.receipt.late,false);
      assert.equal((await submit(student,updated,1)).receipt.id,result.receipt.id);
      await pending(1);
      await teacher.grade('review',{...firstGrade,revision:0,state:'confirmed'},409);
      const {row,attempts}=await view();
      assert.equal(row.state,'none');
      assert.equal(row.revision,0);
      assert.deepEqual(attempts.map(a=>a.answers[0].body),['原答一','修改一']);
      assert.deepEqual(attempts.map(a=>a.answers[0].fileIds),[[fileId],[replacement]]);
      await teacher.grade('photo',{...original,submissionId:result.receipt.id},404);
      await teacher.grade('photo',{...original,fileId:replacement},404);
      assert.deepEqual(await second.grade('photo',original),bytes);
      assert.equal((await teacher.paper('assignment',{assignmentId})).submitted,1);
    });
    await t.test('confirmation, publication, corrections and key release are distinct and audited',async()=>{
      const current=ref((await view()).row);
      const approval=await teacher.grade('review',{...current,state:'confirmed',marks:mark(95),feedback:'复核完成'});
      assert.equal(approval.row.score,95);
      assert.equal((await card()).publishedScore,null);
      assert.ok((await card()).submittedAt);
      assert.equal((await view(student)).row.score,null);
      assert.equal((await student.paper('view',own)).status,'submitted');
      await pending(0);
      const publication={...ref(approval.row),state:'published',marks:mark(0)};
      const released=await teacher.grade('review',publication);
      assert.equal(released.row.score,95);
      assert.equal((await card()).publishedScore,95);
      assert.equal((await student.paper('view',own)).status,'graded');
      const visible=await view(student);
      assert.equal(visible.row.score,95);
      assert.equal(visible.questions[0].answer,undefined);
      assert.equal(visible.attempts[1].history[0].feedback,'复核完成');
      const amended={...ref(released.row),state:'corrected',marks:mark(96.25),revealAnswers:true};
      await teacher.grade('review',amended,400);
      await teacher.grade('review',{...amended,reason:'复核第二问'});
      assert.equal((await card()).publishedScore,96.25);
      await second.grade('review',{...amended,reason:'旧版本'},409);
      assert.deepEqual((await view(student)).attempts[1].history.map(r=>r.score),[95,96.25]);
      assert.equal((await view(student)).questions[0].answer,prompt.answer);
      assert.equal((await view(student)).questions[0].rubric,undefined);
      assert.equal((await view()).questions[0].rubric,prompt.rubric);
      assert.deepEqual((await view()).attempts[1].history.map(r=>r.revision),[1,2,3]);
      assert.equal((await teacher.grade('review',correction,200,returnKey)).row.score,96.25);
    });

    await t.test('only the author can extend an expired return without replacing the original evaluation',async()=>{
      const target=await task(student,await send(objective));
      await student.paper('start',target);
      const draft=await save(student,target,[entry(objective,'原答')]);
      const submitted=await submit(student,draft);
      const before=ref((await teacher.grade('detail',target)).row);
      // Use the database clock for both the real return and its expiry, without
      // editing immutable review rows or relying on the local machine's clock.
      const {rows:[clock]}=await db.query("SELECT clock_timestamp()+interval '2 seconds' AS deadline");
      const firstUntil=clock.deadline.toISOString();
      const returned=await teacher.grade('review',{...before,state:'returned',reason:'检查原答',
        feedback:'核对术语',marks:mark(45,objective),returnUntil:firstUntil});
      await db.query('SELECT pg_sleep_until($1::timestamptz)',[firstUntil]);
      const expired=await student.paper('view',target);
      assert.ok(expired.expired && expired.returned);
      const answer=entry(objective,'正确',0,1);
      await save(student,target,[answer],1,409);
      const request={...ref(returned.row),state:'returned',reason:'准许延长订正',returnUntil:future()};
      await student.grade('review',request,403);
      await assistant.grade('review',request,404);
      await teacher.grade('review',{...request,reason:' '},400);
      await teacher.grade('review',{...request,returnUntil:firstUntil},400);
      await teacher.grade('review',{...request,marks:mark(100,objective)},400);
      const key=randomUUID();
      const reopened=await teacher.grade('review',request,200,key);
      const again=await second.grade('review',request,200,key);
      assert.deepEqual(again.attempts,reopened.attempts);
      await second.grade('review',request,409);
      assert.equal(reopened.attempts.length,1);
      assert.equal(reopened.row.submissionId,submitted.receipt.id);
      const [original,extended]=reopened.attempts[0].history;
      assert.deepEqual(original,returned.attempts[0].history[0]);
      assert.deepEqual(extended,{...original,revision:2,reason:request.reason,
        returnUntil:request.returnUntil,createdAt:extended.createdAt});
      const visible=(await student.grade('detail',target)).attempts[0].history;
      assert.equal(visible.length,2);
      assert.ok(visible.every(r=>r.score===null && r.marks[0].points===null && r.marks[0].comment==='逐题反馈'));
      const taskNow=await student.paper('view',target);
      assert.ok(taskNow.returned && !taskNow.expired && taskNow.attempt===1);
      assert.equal(taskNow.deadline,request.returnUntil);
      await save(student,target,[answer],0,409);
      await student.paper('submit',{...target,attempt:0,entries:draft.drafts,allowMissing:false},409);
      const result=await submit(student,await save(student,target,[answer],1),1);
      assert.equal(result.receipt.attempt,2);
      await teacher.grade('review',{...request,revision:2},409);
      const latest=await teacher.grade('detail',target);
      assert.deepEqual(latest.attempts.map(a=>a.answers[0].body),['原答','正确']);
      const graded=await teacher.grade('review',{...ref(latest.row),state:'confirmed',marks:mark(100,objective)});
      await teacher.grade('review',{...ref(graded.row),state:'published'});
      const ledger=await teacher.grade('ledger',{...query,memberId:student.user.active.memberId});
      assert.deepEqual(ledger.rows[0].tasks.filter(r=>r.recipientId===target.recipientId).map(r=>r.score),[100]);
      await pending(0);
    });

    await t.test('only eligible first-pass attempts are adopted in bulk with exact retry results',async()=>{
      const assignmentId=await send(objective);
      const ready=[];
      for (const [i,who] of [student,peer,third].entries()) {
        const target=await task(who,assignmentId);
        await who.paper('start',target);
        const doc=await save(who,target,[entry(objective,i?'错误':'正确')]);
        await submit(who,doc);
        const data=await teacher.grade('detail',target);
        const checked=await teacher.grade('precheck',ref(data.row));
        assert.equal(checked.row.score,i?0:100);
        ready.push(ref(checked.row));
      }
      const [good,draft,returned]=ready;
      assert.equal((await teacher.grade('batch',{items:ready})).accepted.length,0);
      await second.grade('review',{...draft,state:'draft',marks:mark(null,objective)});
      await second.grade('review',{...returned,state:'returned',marks:mark(0,objective),reason:'更正',returnUntil:future()});
      const batch={source:'objective',items:[...ready,good,ref((await view()).row)]};
      const key=randomUUID();
      const approved=await teacher.grade('batch',batch,200,key);
      assert.deepEqual(approved.accepted,[good.recipientId]);
      assert.deepEqual(approved.skipped.map(r=>r.reason),['存在批阅草稿','已退回','重复选择','订正重交需单独复核']);
      assert.deepEqual(await second.grade('batch',batch,200,key),approved);
      assert.equal((await teacher.grade('batch',batch)).accepted.length,0);
      await teacher.grade('batch',{...batch,source:'ai'},409,key);
      const roster=await getRoster(teacher,{assignmentId});
      assert.equal(roster.length,3);
      assert.deepEqual(roster.map(r=>r.state).sort(),['confirmed','draft','returned']);
      assert.equal((await student.grade('detail',good)).row.score,null);
      await pending(1);
      // P10 will supply trusted AI proposals. No client is allowed to forge them.
      const ai=await send(objective);
      const link=await task(peer,ai);
      await peer.paper('start',link);
      const submission=await submit(peer,await save(peer,link,[entry(objective,'正确')]));
      await db.query(`INSERT INTO reviews(workspace_id,recipient_id,submission_id,reviewer_id,revision,state,score,marks)
        VALUES ($1,$2,$3,$4,1,'ai',100,$5)`,[teacher.user.active.workspaceId,link.recipientId,
        submission.receipt.id,teacher.user.active.memberId,JSON.stringify(mark(100,objective))]);
      const aiItem=ref((await teacher.grade('detail',link)).row);
      const result=await teacher.grade('batch',{items:[aiItem,draft,returned,good]});
      assert.deepEqual(result.accepted,[link.recipientId]);
      assert.equal(result.skipped.length,3);
      assert.equal((await peer.grade('detail',link)).attempts[0].history.length,0);
      await student.academic('drop',query);
      await teacher.grade('batch',batch,403,key);
      await view(teacher,404);
      await view(student,404);
      await teacher.grade('review',correction,404,returnKey);
      await teacher.grade('photo',original,404);
      const {assignments}=await admin.academic('admin-overview');
      const linkId=assignments.find(a=>a.memberId===teacher.user.active.memberId && a.groupId===groupId).id;
      await admin.academic('admin-review',{id:linkId,status:'approved',canPublish:false});
      assert.equal((await getRoster()).length,0);
      await teacher.grade('detail',link,404);
      await pending(0);
    });
  }));
