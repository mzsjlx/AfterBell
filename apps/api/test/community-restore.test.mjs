import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../dist/app.js';
import { localUrls } from '../scripts/local-db.mjs';
import { academicInventory, communityTables, withTestRestore } from '../scripts/test-restore.mjs';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';
import { withContext } from './db-checks.mjs';

const future = minutes => new Date(Date.now() + minutes * 60_000).toISOString();

function actor({ user }) {
  const { workspaceId, memberId, role } = user.active;
  return { user: user.id, workspace: workspaceId, member: memberId, role };
}

async function checkScope(app, audit, counts, local, foreign) {
  for (const table of communityTables) {
    const read = db => db.query('SELECT FROM public.' + table);
    assert.equal((await read(app)).rowCount, 0);
    assert.equal((await withContext(app, foreign, read)).rowCount, 0);
    assert.equal((await withContext(app, local, read)).rowCount, counts[table]);
    await assert.rejects(read(audit), { code: '42501' });
    const { rows: [acl] } = await app.query(`
      SELECT row_security_active($1::regclass) AS scoped,
        has_table_privilege($1,'INSERT') AS append, has_table_privilege($1,'DELETE') AS remove,
        has_table_privilege($1,'TRUNCATE') AS truncate,
        ARRAY(SELECT attname::text FROM pg_attribute WHERE attrelid=$1::regclass AND attnum>0
          AND NOT attisdropped AND has_column_privilege($1,attnum,'UPDATE') ORDER BY attname) AS mutable
    `, ['public.' + table]);
    const mutable = { research_bookings: ['cancelled_at'], research_votes: ['active'] }[table] ?? [];
    assert.deepEqual(acl, { scoped:true, append:true, remove:false, truncate:false, mutable }, table);
  }
}

test('P09 restores conversations, seats, questions, preferences and help records together', async t =>
  withAcademicDatabase(async ({ db, make, passwords, origin }) => {
    const accounts = ['teacher01', 'student01', 'student02', 'schooladmin01', 'student05'];
    const login = factory => Promise.all(accounts.map(name => signIn(factory, passwords, name)));
    const clients = await login(make);
    const [teacher, student, , , foreign] = clients;
    const { memberId } = student.user.active;
    const { groups } = await teacher.community('research-projects');
    const groupId = groups.find(g => g.name === '电气 2401').id;
    // Every community write comes through HTTP. Retry the original payloads
    // against the restored API, with fresh cookies and the original request IDs.
    const writes = [];
    async function write(index, action, body) {
      const key = randomUUID();
      const result = await clients[index].community(action, body, 200, key);
      writes.push({ index, action, body, key, result });
      return result;
    }

    const team = await write(0,'message-team',{ groupId, title:'实验准备小组', memberIds:[memberId] });
    const chat = { room:team.room, body:'请带好观察记录册。' };
    await write(0,'message-send',chat);
    const groupRoom = (await student.community('message-list')).items.find(item => item.kind === 'team');
    const teamRoom = { room:groupRoom.room };
    await write(1,'message-update',{ ...teamRoom, readSeq:1, muted:true, pinned:true });
    await write(0,'message-send',{ room:team.room, body:'补充一页测量表格。' });

    const { versionId } = await teacher.paper('save',{
      source:'manual', title:'实验预习题', minutes:0, revision:0, extension:false,
      questions:[{ id:randomUUID(),kind:'text',prompt:'概述实验目的。',points:10,
        options:[],parts:[],answer:'验证观察结果。',rubric:'目的明确' }],
    });
    const plan = { versionId, targets:[{ groupId, dueAt:future(60) }] };
    const preview = await teacher.paper('preview',plan);
    const { assignmentId } = await teacher.paper('publish',{ ...plan, token:preview.token });
    const { recipientId } = (await student.paper('tasks',{groupId})).items[0];
    const target = { assignmentId, groupId, recipientId };
    const { token } = await teacher.community('message-preview',target);
    const reminder = { ...target, token, body:'请在实验前完成预习。' };
    assert.deepEqual(await write(0,'message-remind',reminder), {sent:1});

    const project = await write(0,'research-create',{
      groupId,kind:'preview',title:'实验记录',body:'记录每轮测量结果。',
      slots:[{ room:'实验室甲', startsAt:future(120), endsAt:future(180), capacity:1 }],
    });
    const slot = async who => (await who.community('research-projects',{ groupId,id:project.id }))
      .projects[0].slots[0];
    const seat = {groupId,id:(await slot(student)).id};
    const original = await write(1,'research-book',seat);
    await write(1,'research-cancel',{groupId,id:original.id});
    const booking = await write(1,'research-book',seat);
    assert.notEqual(booking.id,original.id);
    const post = { groupId, body:'如何评估多次测量的误差？', kind:'experiment', topic:'测量', anonymous:true };
    const question = { groupId, ...await write(1,'research-post',post) };
    await write(2,'research-vote',{ ...question, active:true });
    const answer = { ...question, revision:0, body:'先记录各次测量值，再比较与均值的差异。' };
    await write(0,'research-answer',answer);
    await write(1,'research-feedback',{ ...question, revision:1, status:'solved' });

    const defaults = await student.community('preference-get');
    await write(1,'preference-save',{ ...defaults, density:'compact', task:false });
    await write(1,'preference-vote',{article:'draft'});
    const feedback = { category:'issue', article:'draft', body:'希望保留离开时的草稿。' };
    const {ticketId} = await write(1,'preference-submit',feedback);
    await write(3,'preference-handle',{ ticketId, revision:0, reply:'正在核对操作步骤。' });
    await write(3,'preference-handle',{ ticketId, revision:1, reply:'已核对并补充帮助说明。' });

    const before = await academicInventory(db);
    assert.equal(communityTables.length,15);
    for (const table of communityTables) assert.ok(before.counts[table]>0,'Empty fixture: '+table);
    assert.equal(before.counts.community_actions,writes.length);
    const tickets = await student.community('preference-tickets');
    const inbox = await student.community('message-list');
    const teacherRoom = inbox.items.find(r => r.peerId===teacher.user.active.memberId && r.groupId===groupId);
    const direct = {room:teacherRoom.room};
    await withTestRestore(db.database, async targetDb => {
      const urls = localUrls('test',targetDb);
      const [copy, app, audit] = [urls.MIGRATION_DATABASE_URL,urls.DATABASE_URL,urls.AUDIT_DATABASE_URL]
        .map(connectionString => new pg.Client({connectionString}));
      try {
        for (const client of [copy,app,audit]) await client.connect();
        await t.test('all fifteen populated tables retain row hashes, tenant scope and column grants',async()=>{
          assert.deepEqual(await academicInventory(copy),before);
          await checkScope(app,audit,before.counts,actor(teacher),actor(foreign));
        });
        const api = await createApp({databaseUrl:urls.DATABASE_URL,auth:{origin},port:0});
        try {
          const http = await api.listen(0,'127.0.0.1');
          const restored = await login(() => make('http://127.0.0.1:'+http.address().port));
          const [author,owner,peer,admin,other] = restored;
          await t.test('private reminder, team history, unread cursor and mute survive new sessions',async()=>{
            assert.deepEqual(await owner.community('message-list'),inbox);
            assert.equal(inbox.unread,2);
            assert.equal(inbox.alerts,0);
            const teamData = await owner.community('message-detail',teamRoom);
            assert.ok(teamData.room.pinned && teamData.room.muted);
            assert.equal(teamData.room.unread,1);
            assert.deepEqual(teamData.items.map(x=>x.seq),[1,2]);
            assert.equal(teamData.items[0].body,chat.body);
            const {items} = await owner.community('message-detail',direct);
            assert.equal(items.length,1);
            assert.equal(items[0].kind,'task');
            assert.equal(items[0].recipientId,recipientId);
            assert.equal(items[0].assignmentId,assignmentId);
            assert.equal(items[0].body,reminder.body);
            for (const denied of [peer,other]) {
              await denied.community('message-detail',teamRoom,404);
              await denied.community('message-detail',direct,404);
              assert.equal((await denied.community('message-list')).unread,0);
            }
          });
          await t.test('only the active reservation consumes capacity and the question stays anonymous',async()=>{
            assert.equal((await slot(owner)).bookingId,booking.id);
            assert.equal((await slot(peer)).remaining,0);
            assert.equal((await slot(peer)).bookingId,null);
            assert.equal((await slot(author)).attendees.length,1);
            await peer.community('research-book',seat,409);
            await peer.community('research-cancel',{groupId,id:booking.id},404);
            await other.community('research-projects',{groupId},404);
            await other.community('research-questions',question,404);
            for (const viewer of [author,peer]) {
              const {questions:[row]} = await viewer.community('research-questions',question);
              assert.equal(row.author,'匿名同学');
              assert.equal(JSON.stringify(row).includes(memberId),false);
              assert.equal(row.mine,false);
              assert.equal(row.voted,viewer===peer);
              assert.equal(row.votes,1);
              assert.equal(row.answer,answer.body);
              assert.equal(row.status,'solved');
            }
            assert.ok((await owner.community('research-questions',question)).questions[0].mine);
          });
          await t.test('ticket history, private preferences and helpful votes retain their owners',async()=>{
            assert.deepEqual(await owner.community('preference-get'),{...defaults,density:'compact',task:false,revision:1});
            assert.deepEqual(await peer.community('preference-get'),defaults);
            const helpful = async who => (await who.community('preference-help')).items.find(a=>a.article==='draft').helpful;
            assert.ok(await helpful(owner));
            assert.equal(await helpful(peer),false);
            assert.deepEqual(await owner.community('preference-tickets'),tickets);
            assert.deepEqual(await admin.community('preference-queue',{status:'resolved'}),tickets);
            assert.deepEqual(tickets.items[0].history.map(x=>x.status),['accepted','resolved']);
            await author.community('preference-queue',{},403);
            for (const denied of [peer,other]) assert.equal((await denied.community('preference-tickets')).total,0);
          });
          await t.test('replaying every original write leaves the restored inventory unchanged',async()=>{
            for (const {index,action,body,key,result} of writes)
              assert.deepEqual(await restored[index].community(action,body,200,key),result,action);
            assert.equal((await slot(owner)).bookingId,booking.id);
            assert.deepEqual(await academicInventory(copy),before);
          });
          await t.test('withdrawal on the copy revokes links and old receipts and frees the seat',async()=>{
            await owner.academic('drop',{groupId});
            await owner.community('message-detail',teamRoom,404);
            await owner.community('message-detail',direct,404);
            await owner.community('research-questions',question,404);
            assert.equal((await slot(peer)).remaining,1);
            for (const action of ['research-post','research-book','message-update','message-remind']) {
              const entry = writes.find(w=>w.action===action);
              await restored[entry.index].community(action,entry.body,404,entry.key);
            }
            assert.deepEqual(await owner.community('preference-tickets'),tickets);
          });
        } finally { await api.close(); }
      } finally { await Promise.all([copy.end(),app.end(),audit.end()]); }
    });
    assert.deepEqual(await academicInventory(db),before);
    assert.equal((await slot(student)).bookingId,booking.id);
  }));
