import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { withAcademicDatabase, signIn } from './academic-fixture.mjs';
import { captureRoster } from '../dist/academic-read.js';
import { seedAcademics } from '../scripts/local-fixtures.mjs';

test('P03 course authorization, scheduling and history', async t => {
  await withAcademicDatabase(async ({ db, passwords, make, messages }) => {
    const login = who => signIn(make, passwords, who);
    const teacher = await login('teacher02');
    const lead = await login('teacher01');
    const student = await login('student01');
    const other = await login('student04');
    const foreign = await login('student05');
    const own = student.user.active;
    const { items, terms, termId } = await student.academic('catalog');
    const circuit = items.find(i => i.code === 'CIR101');
    const groupId = circuit.id;
    const foreignId = (await foreign.academic('catalog')).items[0].id;
    const open = (client, id, status) => client.academic('tool', { name:'open_course',groupId:id },status);

    await t.test('course book, timetable, retake, two schools and two allowlisted tools', async () => {
      assert.equal(items.length, 2);
      assert.equal(terms.length, 2);
      const nextTerm = terms.find(term => term.id !== termId);
      const repeat = (await student.academic('catalog',{ termId:nextTerm.id })).items[0];
      assert.equal(repeat.courseId, circuit.courseId);
      assert.notEqual(repeat.offeringId, circuit.offeringId);
      const week = await student.academic('schedule');
      assert.deepEqual(week.items.map(i => i.id),[groupId,items.find(i => i.code==='CHN101').id]);
      assert.deepEqual(await open(student,groupId), circuit);
      assert.deepEqual((await student.academic('tool',{name:'list_my_courses'})).items,items);
      await student.academic('tool',{name:'anything_else'},400);
      await open(student,foreignId,404);
      await open(other,groupId,404);
      await student.academic('members',{groupId},403);
      await student.academic('catalog',{},403,randomUUID(),{'X-Workspace-Id':foreign.user.active.workspaceId});
      await student.academic('catalog',{},403,randomUUID(),{'X-CSRF-Token':'wrong'});
      await student.academic('catalog',{},403,randomUUID(),{origin:'https://other.example'});
      await student.academic('detail',{groupId:foreignId},404);
      await make().academic('catalog',{},401);
      const first = await lead.academic('catalog',{limit:1,offset:0});
      const second = await lead.academic('catalog',{limit:1,offset:1});
      assert.equal(first.total,3);
      assert.notEqual(first.items[0].id,second.items[0].id);
      assert.equal((await lead.academic('catalog',{limit:1,offset:4})).total,3);
      assert.equal((await lead.academic('catalog',{q:'CIR101'})).items.length,2);
      await lead.academic('catalog',{limit:101},400);
    });

    await t.test('U03 offering agenda keeps class scope, date, topic and per-term unique counts', async () => {
      const filter={agenda:true,offeringId:circuit.offeringId,limit:1};
      const first=await lead.academic('catalog',filter);
      const last=await lead.academic('catalog',{...filter,offset:1});
      assert.equal(first.people,4);
      assert.equal(first.offerings,1);
      assert.equal(first.total,2);
      assert.notEqual(first.items[0].id,last.items[0].id);
      assert.equal((await lead.academic('catalog',{agenda:true})).people,4);
      assert.equal((await teacher.academic('catalog',filter)).total,1);
      assert.equal((await lead.academic('catalog',{...filter,q:'大学语文'})).total,0);
      assert.equal((await lead.academic('catalog',{...filter,offeringId:(await foreign.academic('catalog')).items[0].offeringId})).people,0);
      const original=await open(lead,groupId);
      const {groupName,room,weekday,startMin,endMin,scheduleVersion}=original;
      const edit={groupId,groupName,room,weekday,startMin,endMin,scheduleVersion};
      const date=terms.find(t=>t.id===termId).endsOn;
      const plan={...edit,lectureOn:date,lectureNo:6,lectureTitle:'正弦稳态与相量法'};
      await teacher.academic('edit',plan,403);
      for (const invalid of [{lectureOn:'0000-01-01'},{lectureOn:'2026-02-30'},{lectureNo:0},{lectureOn:null},{lectureTitle:' '}])
        await lead.academic('edit',{...plan,...invalid},400);
      await lead.academic('edit',{...plan,lectureOn:'1900-01-01'},409);
      await lead.academic('edit',plan);
      const saved=await open(student,groupId);
      assert.equal(saved.nextOn,date);
      assert.equal(saved.lectureNo,6);
      assert.equal(saved.lectureTitle,plan.lectureTitle);
      const list=await lead.academic('catalog',{...filter,limit:12});
      assert.equal(list.items.find(g=>g.id!==groupId).lectureNo,null);
      await lead.academic('edit',edit,409);
      await lead.academic('edit',{...edit,scheduleVersion:saved.scheduleVersion});
      assert.equal((await open(lead,groupId)).lectureTitle,plan.lectureTitle);
      await lead.academic('edit',{...edit,scheduleVersion:saved.scheduleVersion,lectureOn:null});
      assert.deepEqual(await open(lead,groupId),original);
    });

    await t.test('U03 uses Shanghai dates and the selected term for one-off lectures', async () => {
      // The next term always provides a future day, even on the last day of the current term.
      const next=terms.find(t=>t.id!==termId);
      const repeat=(await lead.academic('catalog',{termId:next.id})).items[0];
      const {rows:[{today,yesterday}]}=await db.query(`
        SELECT d::text AS today,(d-1)::text AS yesterday
        FROM (SELECT (now() AT TIME ZONE 'Asia/Shanghai')::date AS d) calendar`);
      for (const [id,lectureOn,invalid] of [[groupId,today,[yesterday,next.startsOn]],[repeat.id,next.startsOn,[today]]]) {
        const {groupName,room,weekday,startMin,endMin,scheduleVersion}=await open(lead,id);
        const edit={groupId:id,groupName,room,weekday,startMin,endMin,scheduleVersion};
        for (const date of invalid) await lead.academic('edit',{...edit,lectureOn:date},409);
        await lead.academic('edit',{...edit,lectureOn,lectureNo:1});
        const saved=await open(lead,id);
        assert.equal(saved.nextOn,lectureOn);
        assert.equal((await open(student,id)).lectureNo,1);
        await lead.academic('edit',{...edit,scheduleVersion:saved.scheduleVersion,lectureOn:null});
      }
    });

    await t.test('U03 lead edits only their group, retries and stale drafts preserve the current schedule', async () => {
      const before = await open(lead,groupId);
      assert.equal(before.canEdit,true);
      assert.equal((await open(teacher,groupId)).canEdit,false);
      assert.equal(circuit.canEdit,false);
      const change = {groupId, scheduleVersion:before.scheduleVersion, groupName:'实验教学班',room:'实验楼 203',
        weekday:3,startMin:660,endMin:720};
      await student.academic('edit',change,403);
      await teacher.academic('edit',change,403);
      await lead.academic('edit',{...change,groupId:foreignId},404);
      await lead.academic('edit',{...change,endMin:660},400);
      const key = randomUUID();
      assert.deepEqual(await lead.academic('edit',change,200,key),{groupId});
      assert.deepEqual(await lead.academic('edit',change,200,key),{groupId});
      await lead.academic('edit',{...change,room:'新地点'},409,key);
      await lead.academic('edit',{...change,room:'新地点'},409);
      const revised = (await student.academic('schedule')).items.find(item=>item.id===groupId);
      assert.equal(revised.room,change.room);
      assert.equal(revised.groupName,change.groupName);
      assert.equal(revised.name,before.name);
      assert.notEqual(revised.scheduleVersion,before.scheduleVersion);
      await lead.academic('edit',{...change,groupName:before.groupName,room:before.room,weekday:before.weekday,
        startMin:before.startMin,endMin:before.endMin,scheduleVersion:revised.scheduleVersion});
      assert.deepEqual(await open(lead,groupId),before);
    });

    await t.test('U03 edits from two devices cannot overwrite the same teaching schedule', async () => {
      const second = await login('teacher01');
      try {
        const before = await open(lead,groupId);
        const { scheduleVersion, groupName, room, weekday, startMin, endMin } = before;
        const original = {groupId, scheduleVersion, groupName, room, weekday, startMin, endMin};
        const rooms = ['教学楼 406','教学楼 407'];
        const attempts = await Promise.all([lead,second].map((client,i) =>
          client.academic('edit',{...original,room:rooms[i]},[200,409])));
        assert.equal(attempts.filter(result=>result.groupId===groupId).length,1);
        const winner = attempts.findIndex(result=>result.groupId===groupId);
        const updated = await open(student,groupId);
        assert.equal(updated.room,rooms[winner]);
        assert.notEqual(updated.scheduleVersion,scheduleVersion);
        await lead.academic('edit',{...original,scheduleVersion:updated.scheduleVersion});
        assert.deepEqual(await open(lead,groupId),before);
      } finally {
        await second.auth('logout',{});
      }
    });

    await t.test('teachers see only assigned groups, class filters and member details', async () => {
      const mine = await teacher.academic('catalog');
      assert.equal(mine.total,1);
      assert.equal(mine.items[0].canPublish,false);
      assert.equal((await open(lead,groupId)).canPublish,true);
      const merged = items.find(i => i.code==='CHN101').id;
      const info = await lead.academic('members',{groupId:merged,limit:1});
      assert.equal(info.classes.length,2);
      const metrics = await lead.academic('members',{groupId:merged,metrics:true,limit:2});
      assert.equal(metrics.total,4);
      assert.equal(metrics.items.length,2);
      assert.equal(metrics.average,null);
      assert.deepEqual(metrics.bands,[0,0,0,0,0]);
      assert.ok(metrics.items.every(i=>i.bonus===0 && i.meetings===0 && i.attended===0 && i.released===null));
      assert.equal((await lead.academic('members',{groupId:merged,metrics:true,band:4})).total,0);
      await lead.academic('members',{groupId:merged,metrics:true,band:5},400);
      await student.academic('members',{groupId,metrics:true},403);
      assert.equal(info.total,4);
      assert.equal(info.items.length,1);
      const roster = await teacher.academic('members',{groupId,limit:2,sort:'number'});
      assert.equal(roster.total,3);
      assert.equal(roster.items.length,2);
      const person = await teacher.academic('member',{groupId,memberId:own.memberId});
      assert.equal(person.number,own.number);
      assert.equal(person.name,student.user.name);
      const byClass = await lead.academic('members',{groupId:merged,classId:person.classId});
      assert.equal(byClass.total,3);
      assert.equal((await lead.academic('members',{groupId:merged,q:own.number})).total,1);
      await teacher.academic('members',{groupId:merged},404);
      await teacher.academic('member',{groupId,memberId:other.user.active.memberId},404);
      await teacher.academic('member',{groupId,memberId:foreign.user.active.memberId},404);
      await teacher.academic('invite',{groupId:merged},404);
    });

    await t.test('lesson snapshot survives withdrawal, retry, reseeding and re-enrolment', async () => {
      const active = lead.user.active;
      const ctx = { db, role:active.role, memberId:active.memberId, workspaceId:active.workspaceId,
        userId:lead.user.id, personal:false };
      const lessonId = randomUUID();
      const capture = async () => {
        await db.query('BEGIN');
        try {
          await db.query(`SELECT set_config('app.user_id',$1,true),set_config('app.workspace_id',$2,true),
            set_config('app.member_id',$3,true),set_config('app.role',$4,true)`,
          [ctx.userId,ctx.workspaceId,ctx.memberId,ctx.role]);
          const result = await captureRoster(ctx,groupId,lessonId);
          await db.query('COMMIT');
          return result;
        } catch (e) { await db.query('ROLLBACK'); throw e; }
      };
      const snapshot = await capture();
      assert.equal(snapshot.students.length,3);
      const key = randomUUID();
      await student.academic('drop',{groupId},200,key);
      await student.academic('drop',{groupId},200,key);
      await student.academic('drop',{groupId:foreignId},409,key);
      assert.equal(await seedAcademics(db),false);
      assert.deepEqual(await capture(),snapshot);
      assert.equal((await teacher.academic('members',{groupId})).total,2);
      await open(student,groupId,404);
      await teacher.academic('member',{groupId,memberId:own.memberId},404);
      const inviteKey = randomUUID();
      const received = await teacher.academic('invite',{groupId},200,inviteKey);
      const again = await teacher.academic('invite',{groupId},200,inviteKey);
      assert.ok(received.invite && received.invite === again.invite);
      const stored = (await db.query('SELECT result FROM academic_actions WHERE request_key=$1',[inviteKey])).rows[0];
      assert.ok(!JSON.stringify(stored).includes(received.invite));
      const selection = { invite:received.invite };
      await foreign.academic('enroll',selection,409);
      await student.academic('enroll',selection);
      await other.academic('enroll',selection,409);
      assert.equal((await open(student,groupId)).memberCount,3);
      const history = (await db.query('SELECT ended_at FROM enrollments WHERE group_id=$1 AND member_id=$2',
        [groupId,own.memberId])).rows;
      assert.equal(history.length,2);
      assert.equal(history.filter(row => !row.ended_at).length,1);
    });

    await t.test('leaving the workspace invalidates prior requests and restores only authorized classes', async () => {
      await student.auth('leave',{});
      assert.equal(student.user.active,null);
      await student.academic('detail',{groupId},403);
      await student.auth('switch',{memberId:own.memberId,role:own.role});
      assert.equal((await open(student,groupId)).id,groupId);
      await db.query('UPDATE workspace_members SET active=false WHERE id=$1',[own.memberId]);
      await open(student,groupId,403);
      assert.equal((await student.auth('me')).user.active,null);
    });

    await t.test('personal teacher creates an empty class, new student joins with a single-use code', async () => {
      const owner = await login('student03');
      await owner.auth('personal',{});
      assert.equal((await owner.academic('catalog')).total,0);
      const create = {code:'ENG101',name:'英语听力',groupName:'兴趣小组',room:'教室 203',
        weekday:3,startMin:800,endMin:890};
      const key = randomUUID();
      const created = await owner.academic('create',create,200,key);
      assert.equal(created.status,'approved');
      assert.deepEqual(await owner.academic('create',create,200,key),created);
      await owner.academic('create',{...create,room:'改动'},409,key);
      const selected = {groupId:created.groupId};
      assert.equal((await owner.academic('members',selected)).total,0);
      const {invite} = await owner.academic('invite',selected);
      const fresh = make();
      await fresh.auth('me');
      const phone = '19900000021';
      await fresh.auth('sms',{phone,purpose:'login'});
      await fresh.auth('phone',{phone,code:messages.get(phone),personal:false,consent:true});
      assert.equal(fresh.user.members.length,0);
      const enrollKey = randomUUID();
      const enrolled = await fresh.academic('enroll',{invite},200,enrollKey);
      assert.deepEqual(await fresh.academic('enroll',{invite},200,enrollKey),enrolled);
      await fresh.academic('enroll',{invite},403);
      assert.equal(enrolled.groupId,created.groupId);
      const {user} = await fresh.auth('me');
      assert.equal(user.active.role,'student');
      assert.equal(user.active.workspaceId,owner.user.active.workspaceId);
      assert.equal((await fresh.academic('catalog')).items[0].name,create.name);
      assert.equal((await owner.academic('members',selected)).total,1);
      await foreign.academic('enroll',{invite},409);
      await fresh.academic('create',create,403);
    });

    await t.test('180-student class keeps duplicate names separate and paginates the whole class', async () => {
      // Disposable database only. None of these synthetic members are login identities.
      const ctx = lead.user.active;
      const large = await lead.academic('create', {
        name:'公共选修课', code:'LARGE180', groupName:'综合班', room:'大教室',
        weekday:3, startMin:800, endMin:890,
      });
      const group = large.groupId;
      const admin = await login('schooladmin01');
      const overview = await admin.academic('admin-overview');
      const assignment = overview.assignments.find(a => a.groupId === group);
      await admin.academic('admin-review',{id:assignment.id,status:'approved',canPublish:false});
      await db.query(`
        WITH people AS (
          INSERT INTO users(display_name)
          SELECT '同名测试' FROM generate_series(1,180) RETURNING id
        ), members AS (
          INSERT INTO workspace_members(workspace_id,user_id) SELECT $1,id FROM people RETURNING id
        )
        INSERT INTO member_roles(workspace_id,member_id,role,number)
        SELECT $1,id,'student','L'||lpad(row_number() OVER (ORDER BY id)::text,3,'0') FROM members
      `,[ctx.workspaceId]);
      const rows = Array.from({length:180},(_,i)=>({name:'同名测试',number:'L'+String(i+1).padStart(3,'0')}));
      const body = {groupId:group,rows};
      const preview = await admin.academic('admin-preview',body);
      assert.equal(preview.valid,true);
      assert.equal((await admin.academic('admin-import',{...body,version:preview.version})).imported,180);
      const seen = new Set();
      for (let offset=0;offset<180;offset+=24) {
        const result = await lead.academic('members',{groupId:group,limit:24,offset,sort:'name'});
        assert.equal(result.total,180);
        assert.deepEqual(result.items.map(s=>s.number),rows.slice(offset,offset+24).map(s=>s.number));
        for (const person of result.items) seen.add(person.memberId);
      }
      assert.equal(seen.size,180);
      const match = await lead.academic('members',{groupId:group,q:'L180'});
      assert.equal(match.total,1);
      const memberId = match.items[0].memberId;
      assert.ok(seen.has(memberId));
      const person = await lead.academic('member',{groupId:group,memberId});
      assert.equal(person.number,'L180');
      assert.equal(person.name,'同名测试');
      await teacher.academic('member',{groupId:group,memberId},404);
      await teacher.academic('members',{groupId:group},404);
      const plan = await db.query(`EXPLAIN (ANALYZE, FORMAT JSON)
        SELECT member_id FROM enrollments WHERE workspace_id=$1 AND group_id=$2 AND ended_at IS NULL
        ORDER BY member_id LIMIT 24`,[ctx.workspaceId,group]);
      assert.equal(plan.rows[0]['QUERY PLAN'][0].Plan['Actual Rows'],24);
    });
  });
});
