import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

// One chain of business operations. All pages below read the same lesson, paper,
// student's enrollment and score revisions. The assertions use independent totals.
test('U06.3 follows a class through both archives, homework and corrected course grades', async t =>
  withAcademicDatabase(async ({ make, passwords, db, restart }) => {
    const [teacher, student, peer, outsider] = await Promise.all(
      ['teacher01','student01','student02','student04'].map(name => signIn(make,passwords,name)));
    const { memberId } = student.user.active;
    const peerId = peer.user.active.memberId;
    const { groups } = await teacher.grade('ledger');
    const groupId = groups.find(g=>g.name==='电气 2401').id;
    const group = {groupId};
    const roster = () => teacher.academic('members',{...group,metrics:true});
    const ledger = (client=teacher) => client.grade('ledger',{...group,metrics:true,learning:true});
    const write = async (action,payload) => teacher.grade(action,{...group,token:(await ledger()).token,...payload});
    const mine = book => book.rows.find(r=>r.memberId===memberId);
    const history = client => client.lesson('list',{...group,history:true,teaching:true,journal:true});
    const start = await teacher.lesson('start',{groupIds:[groupId]});
    const lessonId = start.id;
    const command = (who,command,body={}) => who.lesson('command',{lessonId,command,...body});
    const act = (who,action,body={}) => who.lesson('interact',{lessonId,action,...body});
    const round = result => result.activity.rounds.at(-1);
    const summary = '复核回路的边界条件。';
    await student.lesson('check-in',{lessonId,code:start.code});
    await command(teacher,'close');
    await command(peer,'request');
    await command(teacher,'reject',{memberId:peerId});
    const quiz = round(await act(teacher,'launch',{kind:'quiz',prompt:'回路电压如何核验？'}));
    await act(student,'answer',{activityId:quiz.id,answer:'按统一方向求代数和。',revision:0});
    await act(student,'pace',{round:quiz.round,pace:'fast'});
    await act(student,'pace',{round:quiz.round,pace:'good'});
    let reply = round(await act(teacher,'collect',{activityId:quiz.id})).responses[0];
    for (const points of [3,0,2]) {
      reply = round(await act(teacher,'evaluate',{
        responseId:reply.id,revision:reply.revision,label:'流畅',points,
      })).responses[0];
    }
    await act(teacher,'recap',{kind:'习题课',summary,revision:0});
    await command(teacher,'finish');

    await t.test('one attendance, one updated pace vote, +3 -3 +2 and a rejected makeup',async()=>{
      const teacherList = await history(teacher);
      const [journal] = (await history(student)).items;
      assert.equal(teacherList.total,1);
      assert.equal(teacherList.items[0].id,journal.id);
      assert.equal(journal.id,lessonId);
      assert.equal(teacherList.items[0].pacePercent,100);
      assert.equal(teacherList.items[0].present,1);
      assert.equal(journal.preview,summary);
      assert.equal(journal.myStatus,'present');
      assert.equal(journal.score,2);
      assert.equal((await history(peer)).items[0].myStatus,'rejected');
      const detail = await student.lesson('detail',{lessonId});
      assert.equal(detail.activity.score,journal.score);
      assert.equal(detail.activity.rounds[0].responses[0].points,2);
      const members = await roster();
      const current = mine(await ledger());
      const person = members.items.find(s=>s.memberId===memberId);
      assert.deepEqual([current.attended,current.meetings,current.bonus],[1,1,2]);
      assert.deepEqual([person.attended,person.meetings,person.bonus],[1,1,2]);
      assert.equal(members.items.find(s=>s.memberId===peerId).attended,0);
      assert.deepEqual(current.bonuses.map(b=>b.delta).sort((a,b)=>a-b),[-3,2,3]);
      const entries = await db.query('SELECT sum(delta)::int AS net FROM score_entries WHERE lesson_id=$1',[lessonId]);
      assert.equal(entries.rows[0].net,current.bonus);
      await outsider.lesson('detail',{lessonId},404);
      assert.equal((await history(outsider)).total,0);
      await outsider.grade('ledger',{...group,learning:true},404);
    });

    const questionId = randomUUID();
    const question = {id:questionId,kind:'text',prompt:'说明回路方向。',answer:'选定参考方向。',knowledge:'回路',
      chapter:'电路定理',points:20,options:[],parts:[],extension:'',rubric:''};
    const saved = await teacher.paper('save',{title:'本讲巩固',source:'lesson',lessonId,
      minutes:0,revision:0,extension:false,questions:[question]});
    const delivery = {versionId:saved.versionId,targets:[{groupId,dueAt:new Date(Date.now()+3600000).toISOString()}]};
    const preview = await teacher.paper('preview',delivery);
    await teacher.paper('publish',{...delivery,token:preview.token});
    const task = async () => (await student.paper('tasks',{...group,lessonId})).items[0];
    const {recipientId} = await task();
    const submit = async (client,recipientId,attempt) => {
      const entry={questionId,revision:attempt,part:0,extension:false,fileIds:[],body:'方向 '+attempt};
      const {drafts} = await client.paper('draft',{recipientId,attempt,entries:[entry]});
      await client.paper('submit',{recipientId,attempt,entries:drafts,allowMissing:false});
    };
    const review = async (recipientId,state,points,extra={})=>{
      const {row} = await teacher.grade('detail',{recipientId});
      return teacher.grade('review',{recipientId,submissionId:row.submissionId,revision:row.revision,state,
        marks:[{questionId,points,comment:'核对参考方向'}],...extra});
    };
    await student.paper('start',{recipientId});
    await submit(student,recipientId,0);
    await review(recipientId,'returned',12,{reason:'请补充参考方向',returnUntil:new Date(Date.now()+3600000).toISOString()});
    await t.test('returned work stays in history but is not counted as a current submission',async()=>{
      assert.equal((await history(student)).items[0].taskCount,1);
      const open = await task();
      assert.equal(open.returned,true);
      assert.equal(open.submittedAt,null);
      const counts = await teacher.grade('summary',group);
      assert.equal(counts.groupSubmitted,0);
      assert.equal(counts.recent[0].returned,1);
      const [item] = mine(await ledger()).tasks;
      assert.equal(item.submittedAt,open.submittedAt);
      assert.equal(item.returned,true);
      assert.equal(item.score,null);
      assert.equal(item.canMarkMissing,false);
      assert.equal((await student.grade('detail',{recipientId})).attempts.length,1);
    });

    await submit(student,recipientId,1);
    await review(recipientId,'confirmed',16);
    const fields = {classroom:88,test:79,exam:75,missingIds:[]};
    await write('rule',{weights:{classroom:20,homework:35,test:20,exam:25},confirmed:true});
    await t.test('raw 16/20 becomes 80 once, no private confirmation in the student report',async()=>{
      const current = mine(await ledger());
      assert.equal(current.tasks.length,1);
      assert.equal(current.tasks[0].attempt,2);
      assert.ok(current.tasks[0].submittedAt && !current.tasks[0].returned);
      assert.equal(current.scores.homework,80);
      assert.equal((await task()).publishedScore,null);
      assert.equal((await ledger(student)).total,0);
      assert.equal((await ledger()).average,null);
      assert.equal((await teacher.grade('summary',group)).groupSubmitted,1);
    });
    await review(recipientId,'published',16);
    await write('record',{status:'confirmed',memberId,values:fields});
    await write('release',{memberIds:[memberId]});

    const compare = async (score,average,band,exam) => {
      const a = await ledger();
      const b = await ledger(student);
      const c = await roster();
      const bands = [0,0,0,0,0];
      bands[band]=1;
      assert.deepEqual(a.bands,bands);
      assert.deepEqual(c.bands,bands);
      assert.equal(a.average,average);
      assert.equal(c.average,average);
      assert.equal(c.items.find(s=>s.memberId===memberId).released,score);
      assert.equal(b.total,1);
      assert.deepEqual(mine(a).scores,{classroom:90,homework:80,test:79,exam,total:score});
      assert.deepEqual(mine(b).scores,mine(a).scores);
      assert.equal(mine(b).bonus,2);
      assert.deepEqual([b.attended,b.meetings],[1,1]);
      assert.deepEqual(b.chapters,[{name:'电路定理',count:1,errors:1,percent:80}]);
      assert.deepEqual(mine(b).topics,mine(a).topics);
      assert.equal(b.problems.length,0);
      assert.equal(a.problems[0].students[0].memberId,memberId);
      const report = await student.grade('ledger',{learning:true});
      assert.equal(report.groups.find(g=>g.id===groupId).releasedScore,score);
      const exported = await teacher.grade('export',{...group,token:a.token,format:'csv',metrics:true,band});
      assert.equal(exported.total,1);
      assert.deepEqual(mine(exported).scores,mine(b).scores);
      assert.equal((await ledger(peer)).total,0);
    };
    await t.test('published grade reconciles with roster, student overview, detail, chapters and export',async()=>{
      const work = await task();
      assert.equal(work.publishedScore,16);
      assert.equal(work.possibleScore,20);
      await compare(80.55,80.6,3,75);
    });
    await write('record',{status:'corrected',memberId,values:{...fields,exam:71},reason:'复核考试分项'});
    await restart();
    await t.test('after restart the correction moves exactly one student across 80 and keeps both revisions',async()=>{
      await compare(79.55,79.6,2,71);
      const person=mine(await ledger(student));
      assert.deepEqual(person.history.map(r=>r.scores.total),[80.55,79.55]);
      assert.equal(person.history.at(-1).reason,'复核考试分项');
      assert.equal((await history(student)).items[0].score,2);
      assert.equal((await task()).publishedScore,16);
    });
    await t.test('an unweighted return is pending on the student snapshot until an explicit correction',async()=>{
      const id = (await peer.paper('tasks',{...group,lessonId})).items[0].recipientId;
      await peer.paper('start',{recipientId:id});
      await submit(peer,id,0);
      await review(id,'returned',5,{reason:'请订正',returnUntil:new Date(Date.now()+3600000).toISOString()});
      await write('rule',{weights:{classroom:100,homework:0,test:0,exam:0},confirmed:true});
      const values = {classroom:85,test:null,exam:null,missingIds:[]};
      await write('record',{status:'confirmed',memberId:peerId,values});
      await write('release',{memberIds:[peerId]});
      const readPeer = async () => (await ledger(peer)).rows[0];
      const frozen = await readPeer();
      assert.equal(frozen.scores.total,85);
      assert.equal(frozen.scores.homework,null);
      assert.equal(frozen.tasks[0].returned,true);
      assert.equal(frozen.tasks.filter(r=>r.submittedAt).length,0);
      await submit(peer,id,1);
      const fresh = (await ledger()).rows.find(r=>r.memberId===peerId);
      assert.ok(fresh.stale && fresh.current.tasks[0].submittedAt);
      assert.deepEqual((await readPeer()).tasks,frozen.tasks);
      await write('record',{status:'corrected',memberId:peerId,values,reason:'同步订正记录'});
      const updated = await readPeer();
      assert.equal(updated.tasks.filter(r=>r.submittedAt).length,1);
      assert.equal(updated.tasks[0].attempt,2);
      assert.equal(updated.scores.total,85);
      assert.equal(mine(await ledger(student)).scores.total,79.55);
    });
  }));
