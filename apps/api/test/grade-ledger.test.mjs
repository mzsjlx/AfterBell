import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

const weights = { classroom:20, homework:35, test:20, exam:25 };
const values = { classroom:90, test:80, exam:88, missingIds:[] };

test('P08 class ledger uses real review attempts, classroom entries and immutable publications', async t =>
  withAcademicDatabase(async ({ make, db, passwords, restart }) => {
    const [teacher, assistant, student, peer, other, foreign, admin] = await Promise.all(
      ['teacher01','teacher02','student01','student02','student04','student05','schooladmin01']
        .map(name=>signIn(make,passwords,name)));
    const { memberId,workspaceId } = student.user.active;
    const { groups } = await teacher.grade('ledger');
    const groupId = groups.find(g=>g.name==='电气 2401').id;
    const group = {groupId};
    const read = (client=teacher, extra={})=>client.grade('ledger',{...group,...extra});
    const row = data=>data.rows.find(r=>r.memberId===memberId);
    const command = async (action,fields,status=200) => {
      const { token } = await read();
      return teacher.grade(action,{groupId,token,...fields},status);
    };
    const overview = async client=>(await client.grade('ledger',{learning:true})).groups.find(g=>g.id===groupId);
    const rule = {weights,confirmed:true};
    const confirm = {memberId,values,status:'confirmed'};
    const release = {memberIds:[memberId]};

    await t.test('scope, no fake scores, explicit rule confirmation and required items',async()=>{
      const base = await read();
      assert.equal((await overview(student)).releasedScore,null);
      assert.equal((await overview(teacher)).releasedScore,undefined);
      assert.equal((await read(student,{learning:true})).meetings,0);
      assert.equal(base.total,3);
      assert.ok(base.canEdit && base.rule.revision===0 && !base.topics.length);
      assert.deepEqual(row(base).scores,{classroom:null,homework:null,test:null,exam:null,total:null});
      assert.equal((await read(student)).total,0);
      assert.equal((await read(assistant)).canEdit,false);
      await student.grade('rule',{...group,...rule,token:base.token},403);
      await assistant.grade('rule',{...group,...rule,token:base.token},403);
      await assistant.grade('export',{...group,format:'print',token:base.token},403);
      await admin.grade('ledger',group,403);
      for (const client of [foreign,other]) await client.grade('ledger',group,404);
      await command('record',confirm,409);
      await command('rule',{weights},400);
      await command('rule',{...rule,weights:{...weights,test:19}},400);
      await command('rule',{...rule,weights:{...weights,test:25.5,exam:19.5}},400);
      const temporary = await command('record',{...confirm,status:'provisional',values:{...values,exam:null}});
      assert.equal(row(temporary).scores.total,null);
      assert.equal(row(temporary).status,'provisional');
      assert.equal((await read(student)).total,0);
      const empty = await read(teacher,{metrics:true});
      assert.deepEqual(empty.bands,[0,0,0,0,0]);
      assert.equal(empty.average,null);
      assert.equal(empty.total,3);
      assert.ok(empty.rows.every(r=>r.meetings===0 && r.attended===0));
      await teacher.grade('rule',{groupId,token:base.token,...rule},409);
      const current = await command('rule',rule);
      assert.equal(current.rule.revision,1);
      assert.equal(row(current).stale,true);
      await command('record',confirm,409);
      await command('record',{...confirm,values:{...values,exam:102}},400);
      await command('record',{...confirm,values:{...values,exam:1.001}},400);
      await command('record',{...confirm,values:{...values,missingIds:[randomUUID()]}},409);
      await command('record',{...confirm,memberId:other.user.active.memberId},404);
    });

    await t.test('lesson bonus and reversal count deltas only, within this group',async()=>{
      const lesson = await teacher.lesson('start',{groupIds:[groupId]});
      const lessonId = lesson.id;
      const act = (client,action,data)=>client.lesson('interact',{lessonId,action,...data});
      const round = result=>result.activity.rounds.at(-1);
      const award = async (response,points) => round(await act(teacher,'evaluate',{
        responseId:response.id,revision:response.revision,label:'流畅',points,
      })).responses.find(r=>r.memberId===memberId);
      await student.lesson('check-in',{lessonId,code:lesson.code});
      const activityId = round(await act(teacher,'launch',{kind:'quiz',prompt:'课堂计分样题'})).id;
      await act(student,'answer',{activityId,answer:'守恒',revision:0});
      const answer = round(await act(teacher,'collect',{activityId})).responses[0];
      const plus = await award(answer,5);
      const zero = await award(plus,0);
      await award(zero,2);
      await teacher.lesson('command',{lessonId,command:'finish'});
      const current = row(await read());
      assert.equal(current.bonus,2);
      assert.deepEqual(current.bonuses.map(b=>b.delta).sort((a,b)=>a-b),[-5,2,5]);
      assert.ok(current.bonuses.every(b=>b.lessonId===lessonId));
      assert.equal(current.scores.classroom,92);
      assert.equal(row(await read(teacher,{groupId:groups.find(g=>g.name==='大学语文合班').id})).bonus,0);
      const capped = await command('record',{...confirm,status:'provisional',values:{...values,classroom:99.75}});
      assert.equal(row(capped).scores.classroom,100);
      const retake = {groupId:groups.find(g=>g.name==='电路原理重修班').id};
      const fresh = await read(teacher,retake);
      assert.equal(fresh.rule.revision,0);
      assert.equal(row(fresh).history.length,0);
      const paired = await teacher.grade('rule',{...retake,token:fresh.token,confirmed:true,
        weights:{classroom:0,homework:0,test:50,exam:50}});
      const rounded = await teacher.grade('record',{...retake,token:paired.token,memberId,status:'confirmed',
        values:{classroom:null,test:40.01,exam:40,missingIds:[]}});
      assert.equal(row(rounded).scores.total,40.01);
      assert.equal((await read()).rule.weights.homework,35);
    });

    const questionId = randomUUID();
    const { versionId } = await teacher.paper('save',{
      title:'订正和更正样卷',source:'manual',minutes:1,revision:0,extension:false,questions:[{
        id:questionId,kind:'text',prompt:'请简述守恒规律。',answer:'电荷守恒',knowledge:'电荷守恒',chapter:'第一章',
        options:[],parts:[],points:100,extension:'',rubric:'',
      }],
    });
    const delivery = {versionId,targets:[{groupId,dueAt:new Date(Date.now()+3600000).toISOString()}]};
    const { token } = await teacher.paper('preview',delivery);
    await teacher.paper('publish',{...delivery,token});
    const { recipientId } = (await student.paper('tasks',group)).items[0];
    const review = async (state,points,more={})=>{
      const {row} = await teacher.grade('detail',{recipientId});
      return teacher.grade('review',{recipientId,submissionId:row.submissionId,revision:row.revision,
        marks:[{questionId,points,comment:'按步骤核分'}],state,...more});
    };
    const submit = async attempt=>{
      const draft = {questionId,revision:attempt,part:0,extension:false,fileIds:[],body:'思路 '+attempt};
      const {drafts} = await student.paper('draft',{recipientId,attempt,entries:[draft]});
      return student.paper('submit',{recipientId,attempt,entries:drafts,allowMissing:false});
    };

    await t.test('the 78 → return → 95 trail contributes only the final 95 and never discloses pending scores',async()=>{
      await student.paper('start',{recipientId});
      await submit(0);
      await review('draft',78);
      await review('returned',78,{reason:'订正后重交',returnUntil:new Date(Date.now()+3600000).toISOString()});
      assert.equal(row(await read()).tasks[0].score,null);
      await submit(1);
      assert.equal(row(await read()).tasks[0].score,null);
      await review('confirmed',95);
      const task = async () => (await student.paper('tasks',group)).items.find(t => t.recipientId===recipientId);
      assert.equal((await task()).publishedScore,null);
      assert.equal((await task()).possibleScore,null);
      assert.equal((await overview(student)).releasedScore,null);
      const approved = await command('record',confirm);
      assert.equal(row(approved).scores.total,89.65);
      assert.deepEqual(approved.releasableIds,[]);
      await command('release',release,409);
      await review('published',95);
      const releasedTask = await task();
      assert.equal(releasedTask.publishedScore,95);
      assert.equal(releasedTask.possibleScore,100);
      assert.equal((await overview(student)).releasedScore,null);
      assert.equal((await read(student)).total,0);
      assert.equal(row(await read()).stale,true);
      await command('release',release,409);
      const calculated = await command('record',confirm);
      const grade = row(calculated);
      assert.equal(grade.tasks.length,1);
      assert.equal(grade.tasks[0].attempt,2);
      assert.deepEqual(grade.scores,{classroom:92,homework:95,test:80,exam:88,total:89.65});
      assert.deepEqual(grade.topics,[{name:'电荷守恒',count:1,errors:1,percent:95}]);
      assert.deepEqual(calculated.chapters,[{name:'第一章',count:1,errors:1,percent:95}]);
      assert.equal(calculated.problems.length,1);
      assert.equal(calculated.problems[0].count,1);
      assert.equal(calculated.problems[0].prompt,'请简述守恒规律。');
      assert.deepEqual(calculated.problems[0].students.map(s=>s.memberId),[memberId]);
      assert.deepEqual(calculated.releasableIds,[memberId]);
      await command('release',{memberIds:[memberId,peer.user.active.memberId]},409);
      assert.equal((await read(student)).total,0);
      const key = randomUUID();
      const request = {...group,...release,token:calculated.token};
      await teacher.grade('release',request,200,key);
      await restart();
      await teacher.grade('release',request,200,key);
      const mine = await read(student);
      assert.deepEqual(mine.chapters,calculated.chapters);
      assert.deepEqual(mine.problems,[]);
      const published = row(mine);
      const detail = await read(student,{learning:true});
      assert.equal(detail.chapters[0].sources[0].prompt,'请简述守恒规律。');
      assert.equal(detail.topics[0].sources[0].recipientId,published.tasks[0].recipientId);
      assert.equal(calculated.problems[0].students[0].recipientId,published.tasks[0].recipientId);
      assert.equal(calculated.problems[0].topic,'电荷守恒');
      assert.equal(detail.attended,1);
      assert.equal(detail.meetings,1);
      assert.equal((await read(teacher,{learning:true})).meetings,undefined);
      assert.equal((await overview(student)).releasedScore,89.65);
      assert.equal((await overview(other))?.releasedScore,undefined);
      assert.equal(published.scores.total,89.65);
      const ranked = await read(teacher,{metrics:true,band:3,gradeOrder:'bonus'});
      assert.equal(ranked.average,89.7);
      assert.deepEqual(ranked.bands,[0,0,0,1,0]);
      assert.equal(ranked.total,1);
      assert.equal(row(ranked).meetings,1);
      assert.equal(row(ranked).attended,1);
      assert.equal((await read(student,{metrics:true})).bands,undefined);
      const outside = await read(teacher,{metrics:true,band:4});
      assert.equal(outside.total,0);
      assert.deepEqual(outside.bands,ranked.bands);
      assert.deepEqual(published.history.map(h=>h.status),['published']);
      assert.equal(published.current,undefined);
      assert.equal((await read(peer)).total,0);
      await peer.grade('ledger',{groupId,memberId},404);
      await command('record',confirm,409);
      await command('release',release,409);
      assert.equal((await db.query("SELECT FROM grade_records WHERE status='published'")).rowCount,1);
    });

    await t.test('corrections preserve rule, old publication, actor, reason and linked revision',async()=>{
      const rule2 = {weights:{classroom:10,homework:60,test:20,exam:10},confirmed:true};
      assert.equal((await command('rule',rule2)).rule.revision,2);
      assert.equal((await read(student)).rule.revision,1);
      await review('corrected',100,{reason:'复核末步'});
      assert.equal((await read(student)).rows[0].scores.total,89.65);
      const original = row(await read());
      assert.equal(original.scores.homework,95);
      assert.equal(original.current.tasks[0].score,100);
      assert.equal(original.stale,true);
      const change = {...confirm,status:'corrected'};
      await command('record',{...change,reason:' '},400);
      await command('record',{...change,reason:'作业复核通过'});
      const revised = row(await read(student));
      assert.equal(revised.rule.revision,1);
      assert.equal((await overview(student)).releasedScore,91.4);
      assert.equal(revised.scores.total,91.4);
      assert.deepEqual((await read(teacher,{metrics:true,limit:1,offset:1})).bands,[0,0,0,0,1]);
      assert.deepEqual(revised.history.map(h=>h.scores.total),[89.65,91.4]);
      assert.equal(revised.history.at(-1).reason,'作业复核通过');
      assert.equal(revised.topics[0].errors,0);
      const {rows} = await db.query(`SELECT id, teacher_id, snapshot->>'previousId' AS prior
        FROM grade_records WHERE member_id=$1 ORDER BY revision DESC LIMIT 2`,[memberId]);
      assert.equal(rows[0].prior,rows[1].id);
      assert.equal(rows[0].teacher_id,teacher.user.active.memberId);
    });

    await t.test('only elapsed, unsubmitted work may be marked missing; no automatic absence penalty',async()=>{
      const peerId = peer.user.active.memberId;
      const { recipientId } = (await peer.paper('tasks',group)).items[0];
      await peer.paper('start',{recipientId});
      const mark = {...confirm,memberId:peerId,values:{...values,missingIds:[recipientId]}};
      await command('record',mark,409);
      await db.query("UPDATE assignment_recipients SET started_at=now()-interval '2 minutes' WHERE id=$1",[recipientId]);
      await command('record',{...confirm,memberId:peerId},409);
      const result = await command('record',mark);
      assert.equal(result.rows.find(r=>r.memberId===peerId).scores.homework,0);
      await peer.paper('request',{recipientId,reason:'请补交'});
      await command('record',mark,409);
      await command('release',{memberIds:[peerId]},409);
    });

    await t.test('CSV and print cover all filtered pages and audit a replay only once; lost authority denies replay',async()=>{
      await db.query(`WITH people AS (
          INSERT INTO users(display_name)
          SELECT '分页虚构样例'||lpad(n::text,3,'0') FROM generate_series(1,180) n RETURNING id,display_name
        ), members AS (
          INSERT INTO workspace_members(workspace_id,user_id) SELECT $1,id FROM people RETURNING id,user_id
        ), students AS (
          INSERT INTO member_roles(workspace_id,member_id,role,number)
          SELECT $1,m.id,'student','L'||lpad(row_number() OVER (ORDER BY p.display_name DESC)::text,3,'0')
          FROM members m JOIN people p ON p.id=m.user_id RETURNING member_id
        )
        INSERT INTO enrollments(workspace_id,member_id,group_id) SELECT $1,member_id,$2 FROM students`,[workspaceId,groupId]);
      const query = {groupId,q:'分页虚构样例',status:'estimated',limit:24,offset:24};
      const page = await teacher.grade('ledger',query);
      assert.equal(page.rows.length,24);
      assert.equal(page.total,180);
      assert.equal(page.topics.length,0);
      assert.deepEqual(page.chapters,[]);
      assert.deepEqual(page.problems,[]);
      const key = randomUUID();
      const csv = {...query,token:page.token,format:'csv'};
      await teacher.grade('export',{...csv,memberId},400);
      for (const [format,requestId] of [['csv',key],['csv',key],['print',randomUUID()]]) {
        const data = await teacher.grade('export',{...csv,format},200,requestId);
        assert.equal(data.rows.length,180);
        assert.equal(new Set(data.rows.map(r=>r.memberId)).size,180);
      }
      const {rows} = await db.query('SELECT scope,teacher_id,format FROM grade_exports ORDER BY created_at');
      assert.deepEqual(rows.map(r=>r.format),['csv','print']);
      assert.ok(rows.every(r=>r.teacher_id===teacher.user.active.memberId && r.scope.count===180 &&
        r.scope.members.length===180 && !JSON.stringify(r.scope).includes(query.q)));
      await student.grade('export',csv,403);
      await student.academic('drop',group);
      await student.grade('ledger',group,404);
      await teacher.grade('export',csv,409,key);
      assert.equal(await overview(student),undefined);
      // Rejoining restores access, not the former enrollment's transcript or export.
      const {invite} = await teacher.academic('invite',group);
      await student.academic('enroll',{invite});
      const rejoined = await read(student,{learning:true});
      assert.equal((await overview(student)).releasedScore,null);
      assert.deepEqual([rejoined.total,rejoined.meetings,rejoined.attended],[0,0,0]);
      const current = row(await read(teacher,{metrics:true,memberId}));
      assert.deepEqual([current.meetings,current.attended,current.bonus,current.scores.total],[0,0,0,null]);
      assert.deepEqual(current.history,[]);
      assert.deepEqual(current.tasks,[]);
      await teacher.grade('export',csv,409,key);
      const school = await admin.academic('admin-overview');
      const assignment = school.assignments.find(r=>r.groupId===groupId && r.memberId===teacher.user.active.memberId);
      await admin.academic('admin-review',{id:assignment.id,status:'approved',canPublish:false});
      await teacher.grade('export',csv,403,key);
      assert.equal((await db.query('SELECT FROM grade_exports')).rowCount,2);
    });

    const merged = groups.find(g=>g.name==='大学语文合班').id;
    const mergedQuery = {groupId:merged,metrics:true};
    const examOnly = {classroom:0,homework:0,test:0,exam:100};
    const confirmExam = (token,id,exam)=>teacher.grade('record',{
      groupId:merged,token,memberId:id,status:'confirmed',
      values:{classroom:null,test:null,exam,missingIds:[]},
    });
    await t.test('U06.3 merged classroom and ledger agree on name order, administrative class, zero and empty results',async()=>{
      const initial = await read(teacher,mergedQuery);
      assert.equal(initial.total,4);
      const configured = await teacher.grade('rule',{groupId:merged,token:initial.token,confirmed:true,weights:examOnly});
      const zero = await confirmExam(configured.token,memberId,0);
      assert.equal((await read(teacher,mergedQuery)).average,null);
      assert.equal((await read(student,{groupId:merged})).total,0);
      await teacher.grade('release',{groupId:merged,token:zero.token,memberIds:[memberId]});
      const mine = await read(student,{groupId:merged,learning:true});
      assert.equal(row(mine).scores.total,0);
      const summary = await student.grade('ledger',{learning:true});
      assert.equal(summary.groups.find(g=>g.id===merged).releasedScore,0);
      assert.equal(summary.groups.find(g=>g.id===groupId).releasedScore,null);
      const roster = await teacher.academic('members',{...mergedQuery,sort:'name'});
      const division = roster.items.find(r=>r.memberId===memberId).classId;
      assert.ok(division);
      const query = {...mergedQuery,classId:division,gradeOrder:'name'};
      const selected = await read(teacher,query);
      assert.deepEqual([selected.rosterTotal,selected.total,selected.average],[4,3,0]);
      assert.deepEqual(selected.bands,[1,0,0,0,0]);
      const expected = roster.items.filter(r=>r.classId===division).map(r=>r.memberId);
      assert.deepEqual(selected.rows.map(r=>r.memberId),expected);
      const exported = await teacher.grade('export',{...query,token:selected.token,format:'csv',offset:1,limit:1});
      assert.deepEqual(exported.rows.map(r=>r.memberId),expected);
      const none = await read(teacher,{...query,q:roster.items.find(r=>r.classId!==division).number});
      assert.deepEqual([none.total,none.average,none.bands,none.rows],[0,null,[0,0,0,0,0],[]]);
      for (const client of [assistant,foreign]) {
        await client.grade('ledger',query,404);
      }
      await peer.grade('ledger',{...query,memberId},404);
      await teacher.grade('ledger',{...query,band:5},400);
      await teacher.grade('ledger',{...query,gradeOrder:'unknown'},400);
    });

    await t.test('U06.3 long ledger keeps five bands, rounded mean and sorted exports stable across pages',async()=>{
      // Reuse the existing 180-person fixture. Only 21 totals are released, with ties on both page boundaries.
      await db.query(`INSERT INTO enrollments(workspace_id,member_id,group_id)
        SELECT workspace_id,member_id,$3 FROM enrollments
        WHERE workspace_id=$1 AND group_id=$2 AND ended_at IS NULL
          AND member_id IN (SELECT member_id FROM member_roles WHERE workspace_id=$1 AND number LIKE 'L%')`,
        [workspaceId,groupId,merged]);
      const search = {...mergedQuery,q:'分页虚构样例'};
      const roster = await read(teacher,{...search,limit:22});
      assert.equal(roster.total,180);
      const marks = [0,59.99,60,69.99,70,79.99,80,89.99,90,91,92,93,94,95,96,97,98,99,100,90,100];
      let token = roster.token;
      for (const [i,mark] of [...marks,99].entries()) {
        ({token}=await confirmExam(token,roster.rows[i].memberId,mark));
      }
      const memberIds = marks.map((_,i)=>roster.rows[i].memberId);
      await teacher.grade('release',{groupId:merged,token,memberIds});
      const query = {...search,band:4,gradeOrder:'high',limit:12};
      const first = await read(teacher,query);
      const next = await read(teacher,{...query,offset:12});
      const after = await read(teacher,{...query,offset:24});
      const members = await teacher.academic('members',{...search,band:4});
      for (const record of [first,next,after,members]) {
        assert.equal(record.total,13);
        assert.equal(record.average,83.1);
        assert.deepEqual(record.bands,[2,2,2,2,13]);
      }
      assert.deepEqual([first.rows.length,next.rows.length,after.rows.length],[12,1,0]);
      const expected = [19,21,18,17,16,15,14,13,12,11,10,9,20].map(n=>memberIds[n-1]);
      assert.deepEqual([...first.rows,...next.rows].map(r=>r.memberId),expected);
      const csv = await teacher.grade('export',{...query,offset:12,token:next.token,format:'csv'});
      assert.deepEqual(csv.rows.map(r=>r.memberId),expected);
      // Generated names ascend as student numbers descend, so falling back to number order is visible.
      const named = await read(teacher,{...query,gradeOrder:'name'});
      const directory = await teacher.academic('members',{...search,band:4,sort:'name',limit:12});
      assert.deepEqual(named.rows.map(r=>r.memberId),memberIds.slice(9).reverse());
      assert.deepEqual(named.rows.map(r=>r.memberId),directory.items.map(r=>r.memberId));
      const low = await read(teacher,{...search,gradeOrder:'low',band:0});
      assert.deepEqual(low.rows.map(r=>r.scores.total),[0,59.99]);
      const pending = await read(teacher,{...search,status:'confirmed'});
      assert.deepEqual([pending.total,pending.average,pending.bands],[1,null,[0,0,0,0,0]]);
      const {rows:[{scope}]} = await db.query(`SELECT scope FROM grade_exports
        WHERE group_id=$1 AND scope->>'band'='4'`,[merged]);
      assert.deepEqual(scope.members.map(r=>r.memberId),expected);
      assert.equal(scope.gradeOrder,'high');
    });
  }));
