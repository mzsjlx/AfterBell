import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { localUrls } from '../scripts/local-db.mjs';
import { academicInventory, activityTables, withTestRestore } from '../scripts/test-restore.mjs';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

test('P05 lesson interactions and private archives', async t => withAcademicDatabase(async env => {
  const { make, passwords, db, restart } = env;
  const [teacher, lead, a, b, absent, other, foreign] = await Promise.all(
    ['teacher02','teacher01','student01','student03','student02','student04','student05']
      .map(name => signIn(make,passwords,name)));
  const groupId = (await teacher.academic('catalog')).items[0].id;
  const start = () => teacher.lesson('start',{groupIds:[groupId]});
  const lesson = await start();
  const lessonId = lesson.id;
  const me = a.user.active.memberId;
  const detail = (client,status=200) => client.lesson('detail',{lessonId},status);
  const act = (client,action,data={},status=200,key=randomUUID()) =>
    client.lesson('interact',{lessonId,action,...data},status,key);
  const history = (client,query={}) => client.lesson('list',{history:true,...query});
  const latest = view => view.activity.rounds.at(-1);
  const answerOf = (view,member=me) => latest(view).responses.find(row=>row.memberId===member);
  const ref = row => ({responseId:row.id,revision:row.revision});
  const launch = async kind => latest(await act(teacher,'launch',{kind,prompt:'示例问题'})).id;
  const finish = () => teacher.lesson('command',{lessonId,command:'finish'});
  for (const student of [a,b]) await student.lesson('check-in',{lessonId,code:lesson.code});

  await t.test('class, school, owner, role and attendance are rechecked for every interaction', async () => {
    for (const client of [lead,other,foreign]) await detail(client,404);
    await act(lead,'launch',{kind:'quiz',prompt:'示例'},404);
    await act(foreign,'bookmark',{saved:true},404);
    await act(other,'ask',{body:'示例',anonymous:true},404);
    await act(absent,'ask',{body:'示例',anonymous:true},409);
    await act(a,'launch',{kind:'hand'},403);
    await act(teacher,'raise',{},403);
    await act(a,'unknown',{},400);
    assert.deepEqual((await detail(teacher)).activity.feedback,[]);
  });

  await t.test('withdrawal invalidates approval, including a stale approval after re-raising',async()=>{
    const activityId=await launch('hand');
    const raised=answerOf(await act(a,'raise',{activityId}));
    await act(a,'withdraw',ref(raised));
    await act(teacher,'approve',ref(raised),409);
    const next=answerOf(await act(a,'raise',{activityId}));
    assert.ok(next.revision>raised.revision);
    await act(teacher,'approve',ref(raised),409);
    const approved=answerOf(await act(teacher,'approve',ref(next)));
    await act(b,'confirm',ref(approved),404);
    const confirmed=answerOf(await act(a,'confirm',ref(approved)));
    assert.equal(confirmed.status,'confirmed');
    for (const client of [other,absent,foreign]) {
      await act(teacher,'call',{activityId,memberId:client.user.active.memberId},409);
    }
    const called=await act(teacher,'call',{activityId});
    assert.equal(answerOf(called,b.user.active.memberId).status,'approved');
    await act(teacher,'call',{activityId},409);
    await act(teacher,'collect',{activityId});
    await act(b,'confirm',ref(answerOf(called,b.user.active.memberId)),409);
  });

  let quiz, final;
  await t.test('two authors retain independent revisions and late drafts cannot change a collected answer',async()=>{
    quiz=await launch('quiz');
    const asked=await act(a,'ask',{round:latest(await detail(a)).round,body:'本轮问题',anonymous:false});
    assert.equal(asked.activity.questions[0].round,latest(asked).round);
    const submit=(client,answer,revision,status=200)=>act(client,'answer',{activityId:quiz,answer,revision},status);
    const first=answerOf(await submit(a,'第一稿',0));
    assert.equal(first.revision,1);
    await submit(b,'第二位同学的独立作答',0);
    final=answerOf(await submit(a,'已确认的修订稿',1));
    assert.equal(final.revision,2);
    await submit(a,'过期的并发修改',1,409);
    await act(teacher,'evaluate',{...ref(final),label:'流畅',points:2},409);
    const collected=latest(await act(teacher,'collect',{activityId:quiz}));
    assert.ok(collected.closedAt);
    assert.equal(collected.count,2);
    await submit(a,'本机未交草稿',2,409);
    const mine=latest(await detail(a));
    assert.equal(mine.responses.length,1);
    assert.equal(mine.responses[0].answer,'已确认的修订稿');
    assert.ok(Number.isFinite(Date.parse(mine.responses[0].createdAt)));
    assert.ok(!JSON.stringify(await detail(b)).includes('已确认的修订稿'));
    const persisted=await db.query('SELECT answer,revision FROM responses WHERE id=$1',[final.id]);
    assert.deepEqual(persisted.rows,[{answer:'已确认的修订稿',revision:2}]);
  });

  await t.test('concurrent grading retries, label-only changes and corrections post only the difference',async()=>{
    const key=randomUUID();
    const award={...ref(final),points:2,label:'流畅'};
    await act(a,'evaluate',award,403);
    const repeated=await Promise.all([0,1].map(()=>act(teacher,'evaluate',award,200,key)));
    assert.equal(repeated[0].eventId,repeated[1].eventId);
    await act(teacher,'evaluate',{...award,points:3},409,key);
    const change=(view,points,label)=>act(teacher,'evaluate',{...ref(answerOf(view)),points,label});
    const labeled=await change(repeated[0],2,'需引导');
    const raised=await change(labeled,5,'流畅');
    assert.equal((await detail(a)).activity.score,5);
    assert.equal((await detail(b)).activity.score,0);
    await change(raised,0,'流畅');
    assert.equal((await detail(a)).activity.score,0);
    const ledger=await db.query('SELECT actor_id,delta FROM score_entries WHERE response_id=$1 ORDER BY created_at',[final.id]);
    assert.deepEqual(ledger.rows.map(r=>r.delta),[2,3,-5]);
    assert.ok(ledger.rows.every(r=>r.actor_id===teacher.user.active.memberId));
    const versions=await db.query('SELECT revision,answer FROM response_versions WHERE response_id=$1 ORDER BY revision',[final.id]);
    assert.deepEqual(versions.rows,[{revision:1,answer:'第一稿'},{revision:2,answer:'已确认的修订稿'}]);
  });

  await t.test('new rounds are independent and feedback is counted per student and round',async()=>{
    const activityId=await launch('quiz');
    const round=latest(await detail(a));
    assert.equal(round.count,0);
    assert.equal(round.responses.length,0);
    await act(a,'pace',{round:round.round-1,pace:'slow'},409);
    await act(a,'ask',{round:round.round-1,body:'上一轮的问题',anonymous:true},409);
    await act(a,'pace',{round:round.round,pace:'slow'});
    await act(a,'pace',{round:round.round,pace:'good'});
    await act(b,'pace',{round:round.round,pace:'good'});
    const [feedback]=(await detail(a)).activity.feedback;
    assert.equal(feedback.good,2);
    assert.equal(feedback.slow,0);
    const result=await act(b,'answer',{activityId,answer:'另一轮回答',revision:0});
    assert.equal(latest(result).count,1);
    assert.equal(result.activity.rounds.find(r=>r.id===quiz).responses[0].answer,'第二位同学的独立作答');
  });

  await t.test('anonymous questions omit author identifiers and votes are unique per member',async()=>{
    const own=await act(a,'ask',{round:latest(await detail(a)).round,body:'请再解释一下',anonymous:true});
    const questionId=own.activity.questions.at(-1).id;
    const currentRound=latest(own).round;
    assert.deepEqual(own.activity.questions.map(q=>q.round),[currentRound-1,currentRound]);
    for (const client of [teacher,b]) {
      const q=(await detail(client)).activity.questions.at(-1);
      assert.equal(q.author,'匿名同学');
      assert.equal(q.own,false);
      assert.ok(!('createdAt' in q));
      assert.ok(!JSON.stringify(q).includes(me));
      assert.ok(!JSON.stringify(q).includes(a.user.name));
    }
    await act(a,'vote',{questionId},403);
    const vote=await act(b,'vote',{questionId});
    const repeat=await act(b,'vote',{questionId});
    assert.equal(repeat.activity.questions.at(-1).votes,1);
    assert.equal(vote.eventId,repeat.eventId);
    await act(b,'resolve',{questionId},403);
    await act(teacher,'resolve',{questionId});
    assert.equal((await detail(a)).activity.questions.at(-1).resolved,true);
    const named=await act(b,'ask',{round:currentRound,body:'还有问题',anonymous:false});
    assert.equal(named.activity.questions.at(-1).author,b.user.name);
    assert.ok(Number.isFinite(Date.parse(named.activity.questions.at(-1).createdAt)));
  });

  await t.test('one recap survives retries, service restart and after-class edits, with personal bookmarks',async()=>{
    const key=randomUUID();
    const draft={kind:'讲授课',summary:'第一版课堂小结',revision:0};
    await act(a,'recap',draft,403);
    const saved=await act(teacher,'recap',draft,200,key);
    const questionScope={groupId,questions:true};
    assert.deepEqual((await teacher.grade('ledger',questionScope)).questions,[]);
    const ended=await finish();
    const {questions}=await teacher.grade('ledger',questionScope);
    assert.equal(questions[0].body,'请再解释一下');
    assert.equal(questions[0].votes,1);
    assert.equal(questions[0].lessonId,lessonId);
    assert.deepEqual(Object.keys(questions[0]).sort(),['body','id','lectureNo','lectureTitle','lessonId','resolved','startedAt','votes']);
    assert.equal((await a.grade('ledger',questionScope)).questions,undefined);
    assert.ok(ended.activity.rounds.every(r=>r.closedAt));
    await restart();
    const retried=await act(teacher,'recap',draft,200,key);
    assert.equal(retried.activity.recap.revision,saved.activity.recap.revision);
    await act(teacher,'recap',draft,409);
    await act(teacher,'recap',{kind:'讨论课',summary:'最终小结',revision:1});
    assert.equal((await db.query('SELECT FROM lesson_recaps WHERE lesson_id=$1',[lessonId])).rowCount,1);
    assert.equal((await detail(b)).activity.recap.summary,'最终小结');
    await act(a,'ask',{body:'迟到的问题',anonymous:false},409);
    await act(a,'bookmark',{saved:true});
    assert.equal((await history(a,{savedOnly:true})).total,1);
    assert.equal((await history(b,{savedOnly:true})).total,0);
    const archive=await history(a,{journal:true,savedOnly:true,groupId});
    assert.equal(archive.allCount,1);
    const match=await history(a,{journal:true,q:'最终',offset:1});
    assert.deepEqual([match.allCount,match.savedCount,match.items.length],[1,1,0]);
    assert.equal((await history(a,{journal:true,q:'第一版'})).savedCount,0);
    assert.equal((await history(teacher,{teaching:true,q:'%'})).total,0);
    assert.equal((await history(foreign,{journal:true,q:'最终'})).allCount,0);
    assert.equal(archive.savedCount,1);
    assert.equal(archive.items[0].preview,'最终小结');
    assert.equal(archive.items[0].myStatus,'present');
    assert.equal(archive.items[0].score,(await detail(a)).activity.score);
    assert.equal(archive.items[0].materialCount,0);
    assert.equal(archive.items[0].taskCount,0);
    assert.equal((await history(absent,{journal:true})).items[0].myStatus,'absent');
    assert.equal((await history(b,{journal:true,savedOnly:true})).allCount,1);
    assert.equal((await history(foreign,{journal:true})).allCount,0);
    assert.equal((await history(teacher,{journal:true})).items[0].myStatus,undefined);
    assert.equal((await history(teacher,{kind:'讲授课'})).total,0);
    const month=new Date(Date.parse(ended.startedAt)+8*3600000).toISOString().slice(0,7);
    assert.equal((await history(teacher,{groupId,month,kind:'讨论课'})).items[0].id,lessonId);
    const teaching=await history(teacher,{teaching:true,groupId,month,kind:'讨论课'});
    const archived=await detail(teacher);
    assert.ok(archived.recapUpdatedAt);
    assert.equal(teaching.items[0].pacePercent,100);
    assert.equal(teaching.items[0].unresolved,archived.activity.questions.filter(q=>!q.resolved).length);
    assert.equal(teaching.unresolvedCount,teaching.items[0].unresolved);
    assert.equal(teaching.handCount,archived.activity.rounds.filter(r=>r.kind==='hand').reduce((n,r)=>n+r.count,0));
    const lastPage=await history(teacher,{teaching:true,limit:1,offset:1});
    assert.equal(lastPage.items.length,0);
    assert.equal(lastPage.handCount,teaching.handCount);
    assert.equal((await history(a,{teaching:true})).handCount,undefined);
    assert.equal((await history(teacher,{teaching:true,kind:'实验课'})).handCount,0);
    assert.equal((await history(foreign)).total,0);
    await teacher.lesson('list',{history:true,month:'2026-13'},400);
  });

  await t.test('a populated classroom and all nine interaction tables survive an isolated restore', async () => {
    const before = await academicInventory(db);
    for (const table of activityTables) assert.ok(before.counts[table] > 0, table + ' needs sample rows');
    assert.equal(before.counts.score_entries, 3);
    assert.equal(before.counts.response_versions, 4);
    await withTestRestore(db.database, async target => {
      const urls = localUrls('test', target);
      const copy = new pg.Client({ connectionString: urls.MIGRATION_DATABASE_URL });
      const unscoped = new pg.Client({ connectionString: urls.DATABASE_URL });
      try {
        await copy.connect();
        await unscoped.connect();
        assert.deepEqual(await academicInventory(copy), before);
        for (const table of activityTables) {
          assert.equal((await unscoped.query('SELECT FROM ' + table + ' LIMIT 1')).rowCount, 0);
        }
      } finally {
        await Promise.all([copy.end(), unscoped.end()]);
      }
    });
    assert.deepEqual(await academicInventory(db), before);
  });

  await t.test('archive pagination, object scoping and withdrawal invalidate stale links and receipts',async()=>{
    const next=await start();
    await act(teacher,'collect',{lessonId:next.id,activityId:quiz},404);
    await teacher.lesson('command',{lessonId:next.id,command:'finish'});
    const [first,second]=await Promise.all([0,1].map(offset=>history(a,{limit:1,offset})));
    assert.equal(first.total,2);
    assert.equal(first.items[0].id,next.id);
    assert.equal(second.items[0].id,lessonId);
    const key=randomUUID();
    await act(a,'bookmark',{saved:false},200,key);
    await a.academic('drop',{groupId});
    await detail(a,404);
    await act(a,'bookmark',{saved:false},404,key);
    assert.equal((await history(a)).total,0);
    assert.equal((await history(b)).total,2);
  });
}));
