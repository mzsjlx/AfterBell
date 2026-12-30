import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

const after = minutes => new Date(Date.now() + minutes * 60_000).toISOString();
const target = (groupId, minutes = 60) => ({ groupId, dueAt: after(minutes) });
const entry = (questionId, body, part = 0, extension = false) =>
  ({ questionId, body, part, extension, revision: 0, fileIds: [] });
const form = (meta, bytes, name) => {
  const data = new FormData();
  data.append('meta', JSON.stringify(meta));
  data.append('file', new Blob([bytes]), name);
  return data;
};
const question = (prompt, answer, extra = {}) => ({
  id: randomUUID(), kind: 'text', prompt, answer, points: 10, options: [], parts: [],
  extension: '', rubric: '内部评分标准，仅供教师核对', ...extra,
});
const choice = question('电流的国际单位是？', '安培', { kind: 'choice', options: ['安培', '伏特'] });
const blank = question('电压除以电阻得到什么？', '电流', { kind: 'blank' });
const essay = question('画出电路并计算。', '内部参考解答', {
  parts: ['写出步骤。', '核对结果。'], extension: '另选一组参数试试。',
});
const manual = {
  revision: 0, title: '电路原理单元练习', source: 'manual', focus: '内部命题要点', minutes: 0,
  materials: [], extension: true, questions: [choice, blank, essay],
};
const submit = ({ recipientId, drafts }, allowMissing = false) => ({
  recipientId, allowMissing, entries: drafts.map(({ questionId, part, revision }) => ({ questionId, part, revision })),
});

test('P07 paper versions, delivery, drafts and submission receipts', async t =>
  withAcademicDatabase(async ({ make, db, passwords, restart }) => {
    const [owner, colleague, admin, s, device, peer, third, other, foreign] = await Promise.all(
      ['teacher01','teacher02','schooladmin01','student01','student01','student02','student03','student04','student05']
        .map(account => signIn(make, passwords, account)));
    const { groups } = await owner.paper('catalog');
    const group = name => groups.find(g => g.name === name).id;
    const a = group('电气 2401'), b = group('自动化 2402'), c = group('大学语文合班');
    const prepare = async (paper, targets) => {
      const input = { versionId: paper.versionId, targets };
      const { token } = await owner.paper('preview', input);
      return { ...input, token };
    };
    const fetchTask = async (student, assignmentId) =>
      (await student.paper('tasks')).items.find(task => task.assignmentId === assignmentId);
    const counts = async () => (await db.query(`SELECT (SELECT count(*) FROM assignments) AS assignments,
      (SELECT count(*) FROM assignment_targets) AS targets, (SELECT count(*) FROM assignment_recipients) AS receipts`)).rows[0];

    await t.test('workspace, CSRF, role and reviewed questions are enforced', async () => {
      await s.paper('catalog', {}, 403);
      await s.paper('save', manual, 403);
      await owner.paper('tasks', {}, 403);
      await owner.paper('save', manual, 403, randomUUID(), { 'X-CSRF-Token': 'missing' });
      await owner.paper('catalog', {}, 403, randomUUID(), { 'X-Workspace-Id': foreign.user.active.workspaceId });
      await owner.paper('save', manual, 400, '');
      await owner.paper('save', { ...manual, minutes: 1441 }, 400);
      await owner.paper('save', { ...manual, questions: [essay, essay] }, 400);
      await owner.paper('save', { ...manual, questions: [{ ...essay, answer: ' ' }] }, 400);
      await owner.paper('save', { ...manual, questions: [{ ...choice, answer: '焦耳' }] }, 400);
      await owner.paper('save', { ...manual, questions: [blank] }, 400);
      await owner.paper('generate', { ...manual, count: 51 }, 400);
      const draft = await owner.paper('generate', { ...manual, count: 50 });
      assert.equal(new Set(draft.questions.map(q => q.prompt)).size, 50);
      await owner.paper('save', { ...manual, title: 'x'.repeat(3*1024*1024) }, 413);
      assert.equal((await owner.paper('catalog')).papers.length, 0);
    });

    await t.test('material versions and quiz grants are rechecked at publication time', async () => {
      const meta = { library: 'course', groupId: c, title: '散文选读', download: true, retrieve: true, quiz: true };
      const { id, revision } = await owner.material('upload', form(meta, '荷塘月色', '课文.txt'));
      const ref = { id, revision, groupId: c };
      const body = { ...manual, title: '大学语文', focus: '叙事结构', source: 'materials', materials: [ref], count: 2 };
      const { questions } = await owner.paper('generate', body);
      assert.equal(questions.length, 2);
      assert.ok(questions.every(q => q.prompt.includes(meta.title) && q.prompt.includes(body.focus) && !q.answer));
      await owner.paper('save', { ...body, questions }, 400);
      const saved = await owner.paper('save', { ...body, questions: questions.map(q => ({ ...q, answer: '按段落举例' })) });
      assert.deepEqual(saved.materials, [ref]);
      const preview = await prepare(saved, [target(c)]);
      await owner.material('withdraw', ref);
      await owner.paper('generate', body, 403);
      await owner.paper('publish', preview, 403);
      assert.equal((await counts()).assignments, '0');
    });

    await t.test('lesson practice keeps the exact lesson and is private to authorized teachers', async () => {
      const { id: lessonId } = await owner.lesson('start', { groupIds: [c] });
      const prompt = '作者怎样描写月光？';
      await owner.lesson('interact', { lessonId, action: 'launch', kind: 'quiz', prompt });
      await owner.lesson('command', { lessonId, command: 'finish' });
      const input = { ...manual, title: '大学语文课堂巩固', source: 'lesson', lessonId, count: 1 };
      await colleague.paper('generate', input, 404);
      const { questions } = await owner.paper('generate', input);
      assert.ok(questions[0].prompt.includes(prompt));
      const saved = await owner.paper('save', { ...input, questions: [{ ...questions[0], answer: '按原文举例' }] });
      const result = await owner.paper('publish', await prepare(saved, [target(c)]));
      const tasks = await s.paper('tasks', { lessonId });
      assert.equal(tasks.items.length, 1);
      assert.equal(tasks.items[0].assignmentId, result.assignmentId);
      assert.equal((await s.paper('tasks', { groupId: a })).items.length, 0);
      assert.equal((await owner.paper('catalog', { lessonId })).papers.length, 1);
    });

    const key = randomUUID();
    const paper = await owner.paper('save', manual, 200, key);
    const { paperId, versionId } = paper;
    const targets = [target(a), target(b, 120)];
    const delivery = await prepare(paper, targets);
    await t.test('idempotency and atomic preflight include every target, deadline and permission', async () => {
      assert.deepEqual(await owner.paper('save', manual, 200, key), paper);
      await owner.paper('save', { ...manual, minutes: 4 }, 409, key);
      await colleague.paper('paper', { paperId }, 404);
      await owner.paper('preview', { versionId, targets: [target(a), target(a)] }, 400);
      await owner.paper('preview', { versionId, targets: [target(a, -1)] }, 409);
      await owner.paper('preview', { versionId, targets: [{ groupId: a, dueAt: '2096-02-30T00:00:00Z' }] }, 400);
      const before = await counts();
      await owner.paper('publish', { ...delivery, targets: [targets[0], target(b, 10)] }, 409);
      const overview = await admin.academic('admin-overview');
      const { id } = overview.assignments.find(r => r.groupId === b && r.memberId === owner.user.active.memberId);
      const change = canPublish => admin.academic('admin-review', { id, status: 'approved', canPublish });
      await change(false);
      await owner.paper('publish', delivery, 403);
      assert.deepEqual(await counts(), before);
      assert.equal((await other.paper('tasks', { groupId: b })).items.length, 0);
      await change(true);
      const overlap = await owner.paper('preview', { versionId, targets: [target(a), target(c)] });
      assert.equal(overlap.total, 4);
      assert.equal(overlap.targets.reduce((n, r) => n + r.count, 0), 7);
    });

    const publishKey = randomUUID();
    const [result, retry] = await Promise.all([1,2].map(() => owner.paper('publish', delivery, 200, publishKey)));
    const { assignmentId } = result;
    await t.test('two deadlines share one immutable version even after deletion and reordering in the bank', async () => {
      assert.equal(retry.assignmentId, assignmentId);
      assert.equal(result.total, 4);
      assert.equal(result.recipients.length, 4);
      assert.deepEqual(result.targets.map(r => r.dueAt).sort(), targets.map(r => r.dueAt));
      await owner.paper('publish', delivery, 409);
      await colleague.paper('assignment', { assignmentId }, 404);
      const updated = { ...manual, paperId, revision: 1, questions: [{ ...essay, answer: '修订后', extension: '新拓展' }, choice] };
      const newer = await owner.paper('save', updated);
      assert.equal(newer.revision, 2);
      await owner.paper('save', updated, 409);
      const original = await owner.paper('assignment', { assignmentId });
      assert.equal(original.paper.versionId, versionId);
      assert.deepEqual(original.paper.questions, manual.questions);
      assert.deepEqual((await owner.paper('paper', { paperId })).questions, updated.questions);
    });

    const { recipientId } = await fetchTask(s, assignmentId);
    const own = { recipientId };
    const view = () => device.paper('view', own);
    const write = (entries, status = 200) => s.paper('draft', { ...own, entries }, status);
    await t.test('student responses exclude keys, grading criteria and private sources', async () => {
      for (const client of [peer, other, foreign]) await client.paper('view', own, 404);
      await s.paper('paper', { paperId }, 403);
      const unopened = await view();
      assert.deepEqual(unopened.questions, []);
      assert.deepEqual(unopened.questionKinds, manual.questions.map(q=>q.kind));
      await s.paper('submit', { ...own, entries: [], allowMissing: true }, 409);
      const start = await s.paper('start', own);
      assert.equal((await device.paper('start', own)).startedAt, start.startedAt);
      assert.deepEqual(start.questions, manual.questions.map(({ answer, rubric, ...q }) => q));
      assert.ok(!['focus', 'materials', 'rubric', 'answer', 'version'].some(k => JSON.stringify(start).includes('"'+k+'"')));
      await write([entry(choice.id, '无效选项')], 400);
      await write([entry(essay.id, '提前写拓展', 1, true)], 403);
      await write([entry(essay.id, '不存在的小问', 3)], 400);
      await write([entry(essay.id, '无对应作答栏', 0)], 400);
    });

    await t.test('two devices cannot silently replace each other, even in a batch', async () => {
      const race = await Promise.all([s, device].map((client, i) =>
        client.paper('draft', { ...own, entries: [entry(choice.id, choice.options[i])] }, [200,409])));
      assert.equal(race.filter(r => r.code === 'PAPER_CONFLICT').length, 1);
      const latest = await view();
      assert.equal(latest.drafts[0].revision, 1);
      await write([entry(blank.id, '错写'), entry(choice.id, '安培')], 409);
      assert.deepEqual((await view()).drafts, latest.drafts);
      const error = await s.paper('submit', submit(latest), 409);
      assert.equal(error.code, 'MISSING_ANSWERS');
    });

    const bytes = readFileSync(new URL('../../../public/student-assets/avatar-lin.png', import.meta.url));
    let fileId;
    await t.test('attachments are bound to student, question and part; large drafts survive restart', async () => {
      const image = () => form({ ...own, questionId: essay.id, part: 2, extension: false }, bytes, '答题.png');
      const key = randomUUID();
      ({ fileId } = await s.paper('image', image(), 200, key));
      assert.equal((await s.paper('image', image(), 200, key)).fileId, fileId);
      assert.deepEqual(await device.paper('photo', { ...own, fileId }), bytes);
      await peer.paper('photo', { ...own, fileId }, 404);
      await write([{ ...entry(essay.id, '', 1), fileIds: [fileId] }], 404);
      const body = '论'.repeat(30000);
      await write([entry(essay.id, body + '字', 1)], 400);
      const saved = await write([entry(blank.id, body), entry(essay.id, body, 1), { ...entry(essay.id, '', 2), fileIds: [fileId] }]);
      assert.equal(saved.drafts.length, 4);
      await restart();
      assert.deepEqual((await view()).drafts, saved.drafts);
      const stale = submit(saved);
      stale.entries[0].revision--;
      await device.paper('submit', stale, 409);
    });

    const before = await view();
    const payload = submit(before);
    const submitKey = randomUUID();
    await t.test('a lost response, replay or another device resolves to one immutable attempt', async () => {
      const { receipt } = await device.paper('submit', payload, 200, submitKey);
      assert.equal(receipt.attempt, 1);
      assert.equal(receipt.late, false);
      await restart();
      assert.deepEqual((await view()).receipt, receipt);
      assert.deepEqual((await s.paper('submit', payload, 200, submitKey)).receipt, receipt);
      assert.deepEqual((await device.paper('submit', payload)).receipt, receipt);
      await write([{ ...before.drafts[0], body: '交卷后改写' }], 409);
      await s.paper('request', { ...own, reason: '无退回不能改卷' }, 409);
      const extra = entry(essay.id, '拓展'.repeat(15000), 1, true);
      await write([extra, entry(essay.id, '另一问', 2, true)]);
      const saved = await view();
      assert.equal(saved.drafts.filter(d => d.extension).length, 2);
      assert.deepEqual(saved.drafts.filter(d => !d.extension), before.drafts);
      assert.deepEqual(saved.receipt, receipt);
      const attempts = (await db.query('SELECT id,answers FROM submission_attempts WHERE recipient_id=$1', [recipientId])).rows;
      assert.deepEqual(attempts, [{ id: receipt.id, answers: before.drafts }]);
      assert.equal((await owner.paper('assignment', { assignmentId })).submitted, 1);
    });

    await t.test('timers survive restarts; only the author may grant an individual late window', async () => {
      const timed = await owner.paper('save', { ...manual, minutes: 1, extension: false, questions: [blank] });
      const published = await owner.paper('publish', await prepare(timed, [target(a)]));
      const [accepted, rejected] = await Promise.all([peer, third].map(async student => {
        const { recipientId } = await fetchTask(student, published.assignmentId);
        const started = await student.paper('start', { recipientId });
        assert.equal(Date.parse(started.deadline) - Date.parse(started.startedAt), 60000);
        await student.paper('request', { recipientId, reason: '未到期' }, 409);
        return { recipientId };
      }));
      // Advance only these two timers in the disposable database, without waiting or trusting the browser clock.
      await db.query("UPDATE assignment_recipients SET started_at=now()-interval '2 minutes' WHERE id=ANY($1::uuid[])",
        [[accepted.recipientId, rejected.recipientId]]);
      await restart();
      for (const [who, task] of [[peer, accepted], [third, rejected]]) {
        const expired = await who.paper('view', task);
        assert.equal(expired.expired, true);
        await who.paper('draft', { ...task, entries: [entry(blank.id, '未获批')] }, 409);
        await who.paper('submit', { ...submit(expired, true), now: after(-10) }, 409);
        await who.paper('request', { ...task, reason: '  ' }, 400);
        const requested = await who.paper('request', { ...task, reason: '网络中断' });
        assert.equal(requested.exception, 'requested');
        await who.paper('request', { ...task, reason: '重复申请' }, 409);
      }
      const decision = { ...accepted, approve: true, extraUntil: after(10) };
      await owner.paper('decide', { ...decision, extraUntil: after(-1) }, 409);
      await colleague.paper('decide', decision, 409);
      await peer.paper('decide', decision, 403);
      const history = await owner.paper('decide', decision);
      assert.equal(history.recipients.find(r => r.recipientId === accepted.recipientId).reason, '网络中断');
      await owner.paper('decide', { ...accepted, approve: false }, 409);
      await owner.paper('decide', { ...rejected, approve: false });
      const denied = await third.paper('view', rejected);
      assert.ok(denied.expired && denied.exception === 'rejected');
      await third.paper('submit', submit(denied, true), 409);
      const resumed = await peer.paper('draft', { ...accepted, entries: [entry(blank.id, '电流')] });
      assert.equal(resumed.deadline, decision.extraUntil);
      const { receipt } = await peer.paper('submit', submit(resumed));
      assert.ok(receipt.late && Date.parse(receipt.submittedAt) < Date.parse(decision.extraUntil));
      assert.equal((await owner.paper('assignment', { assignmentId: published.assignmentId })).submitted, 1);
    });

    await t.test('overlapping classes count students once and keep both deadlines and receipts separate', async () => {
      const saved = await owner.paper('save', { ...manual, extension: false, questions: [blank] });
      const input = await prepare(saved, [target(a), target(c, 90)]);
      const { assignmentId } = await owner.paper('publish', input);
      const mine = (await peer.paper('tasks')).items.filter(item => item.assignmentId === assignmentId);
      assert.equal(mine.length, 2);
      assert.notEqual(mine[0].deadline, mine[1].deadline);
      const receipts = [];
      for (const { recipientId } of mine) {
        const started = await peer.paper('start', { recipientId });
        assert.equal(started.drafts.length, 0);
        assert.equal(started.receipt, null);
        const sent = await peer.paper('submit', submit(started, true));
        receipts.push(sent.receipt.id);
      }
      assert.notEqual(receipts[0], receipts[1]);
      const history = await owner.paper('assignment', { assignmentId });
      assert.equal(history.recipients.length, 7);
      assert.equal(history.recipients.filter(row => row.status === 'submitted').length, 2);
      assert.equal(history.total, 4);
      assert.equal(history.submitted, 1);
      const perGroup = (await owner.paper('catalog', { groupId: a })).assignments.find(r => r.assignmentId === assignmentId);
      assert.equal(perGroup.submitted, 1);
      assert.equal(perGroup.total, 3);
    });

    await t.test('roster changes invalidate preflight and old student links, never the historical roster', async () => {
      const fresh = await owner.paper('save', manual);
      const oldPreview = await prepare(fresh, targets);
      const previous = await counts();
      await s.academic('drop', { groupId: a });
      await owner.paper('publish', oldPreview, 409);
      assert.deepEqual(await counts(), previous);
      await s.paper('view', own, 404);
      await device.paper('photo', { ...own, fileId }, 404);
      await device.paper('submit', payload, 404, submitKey);
      assert.equal((await s.paper('tasks', { groupId: a })).items.length, 0);
      assert.equal((await owner.paper('assignment', { assignmentId })).total, 4);
      const current = await owner.paper('publish', await prepare(fresh, targets));
      assert.equal(current.total, 3);
      assert.equal(await fetchTask(s, current.assignmentId), undefined);
    });
  }));

test('U05.1 related tasks require both a live student grant and a matching published source', async () =>
  withAcademicDatabase(async ({ make, passwords }) => {
    const [teacher, admin, first, second, foreign] = await Promise.all(
      ['teacher01','schooladmin01','student01','student04','student05']
        .map(account => signIn(make, passwords, account)));
    const { groups } = await teacher.paper('catalog');
    const group = name => groups.find(g => g.name === name).id;
    const a = group('电气 2401'), b = group('自动化 2402'), c = group('大学语文合班');
    const rights = { download: true, retrieve: true, quiz: true };
    const upload = async (library, title, extra = {}) => {
      const owner = library === 'school' ? admin : teacher;
      const { id, revision, groupId } = await owner.material('upload',
        form({ library, title, ...rights, ...extra }, title, '讲义.txt'));
      return { id, revision, ...(groupId && { groupId }) };
    };
    const publish = async materials => {
      const { versionId } = await teacher.paper('save', materials.length
        ? { ...manual, source: 'materials', materials } : manual);
      const input = { versionId, targets: [target(a), target(b), target(c)] };
      const { token } = await teacher.paper('preview', input);
      return (await teacher.paper('publish', { ...input, token })).assignmentId;
    };
    const course = await upload('course', '课堂讲义', { groupId: a });
    const personal = await upload('personal', '教师讲义');
    const hidden = await upload('personal', '备课底稿');
    const school = await upload('school', '公共阅读');
    const grant = { ...personal, ...rights, active: true };
    await teacher.material('grant', { ...grant, groupId: a });
    await teacher.material('grant', { ...grant, groupId: b });
    const linked = await publish([personal, course, hidden, school]);
    const sources = (await first.paper('tasks')).items.filter(item => item.assignmentId === linked);
    assert.equal(sources.find(item => item.groupId === a).sourceTitle, '教师讲义');
    assert.equal(sources.find(item => item.groupId === c).sourceTitle, '公共阅读');
    assert.ok(!JSON.stringify(sources).includes('备课底稿'));
    await publish([]);
    const related = async (student, item, groupId, expected) => {
      const result = await student.paper('tasks', { groupId, materialId: item.id, materialRevision: item.revision });
      assert.equal(result.materialId, item.id);
      assert.deepEqual(result.items.map(t => t.assignmentId), expected);
      assert.ok(!JSON.stringify(result.items).includes(hidden.id));
      assert.ok(result.items.every(t => t.materials === undefined && t.focus === undefined));
    };
    await first.paper('tasks', { groupId: a, materialId: course.id }, 400);
    await first.paper('tasks', { groupId: a, materialRevision: 1 }, 400);
    await first.paper('tasks', { groupId: a, materialId: course.id, materialRevision: 0 }, 400);
    await related(first, course, a, [linked]);
    await related(first, course, undefined, []);
    await related(first, course, c, []);
    await related(first, hidden, a, []);
    await related(first, personal, a, [linked]);
    await related(first, personal, c, []);
    await related(second, personal, b, [linked]);
    await related(second, personal, a, []);
    await related(first, school, undefined, [linked, linked]);
    await related(first, school, a, [linked]);
    await related(foreign, school, undefined, []);
    await teacher.material('grant', { ...grant, groupId: a, active: false });
    await related(first, personal, a, []);
    await related(second, personal, b, [linked]);
    const latest = await upload('course', '课堂讲义新版', course);
    await related(first, course, a, []);
    await related(first, latest, a, []);
    await admin.material('withdraw', school);
    await related(first, school, a, []);
    const all = await first.paper('tasks', { groupId: a });
    assert.equal(all.materialId, undefined);
    assert.equal(all.items.length, 2);
    await second.academic('drop', { groupId: b });
    await related(second, personal, b, []);
  }));

test('U05.2 mixed drafts, versioned settings, roster and diagram delivery', async () =>
  withAcademicDatabase(async ({ make, db, passwords }) => {
    const [owner, student] = await Promise.all(['teacher01','student01'].map(id => signIn(make, passwords, id)));
    const { groups } = await owner.paper('catalog');
    const group = groups.find(row => row.name === '电气 2401');
    assert.equal(group.room, (await db.query('SELECT room FROM teaching_groups WHERE id=$1',[group.id])).rows[0].room);
    assert.ok(group.count > 0);
    const counts = { choice: 3, blank: 1, text: 1 };
    for (const bad of [null, {}, { choice: 0, blank: 0, text: 0 }, { ...counts, text: 48 },
      { ...counts, choice: 1.5 }, { ...counts, text: -1 }, { ...counts, extra: 1 }])
      await owner.paper('generate', { ...manual, counts: bad }, 400);
    await owner.paper('generate', { ...manual, counts, count: 7 }, 400);
    await student.paper('generate', { ...manual, counts }, 403);
    const { questions } = await owner.paper('generate', { ...manual, counts });
    assert.deepEqual(questions.map(q => q.kind), ['choice','choice','choice','blank','text']);
    assert.equal(new Set(questions.map(q => q.id)).size, 5);
    assert.ok(questions.every(q => q.extension && !q.diagram));
    assert.ok(questions.slice(0,3).every(q => q.options.length === 4 && q.options.includes(q.answer)));
    assert.ok(questions[3].prompt.includes('____'));
    assert.ok(questions.slice(3).every(q => q.answer === '' && !q.options.length));
    await owner.paper('save', { ...manual, questions }, 400);
    await owner.paper('save', { ...manual, paperType: 'unknown' }, 400);
    await owner.paper('save', { ...manual, defaultDueAt: '2030-02-30T20:00:00+08:00' }, 400);
    await owner.paper('save', { ...manual, questions: [{ ...essay, diagram: 'other' }] }, 400);

    const saved = await owner.paper('save', {
      ...manual, paperType: 'exam', defaultDueAt: '2030-01-01T20:00:00+08:00',
      questions: questions.map((q,i) => ({ ...q, answer: q.answer || '教师已补充', ...(i === 0 && { diagram: 'rc' }) })),
    });
    const { paperId, versionId } = saved;
    const bank = (await owner.paper('catalog')).papers.find(p => p.paperId === paperId);
    assert.equal(bank.paperType, 'exam');
    assert.equal(bank.defaultDueAt, '2030-01-01T12:00:00.000Z');
    const input = { versionId, targets: [target(group.id)] };
    const preview = await owner.paper('preview', input);
    assert.equal(preview.total, group.count);
    const { assignmentId } = await owner.paper('publish', { ...input, token: preview.token });
    const task = (await student.paper('tasks')).items.find(t => t.assignmentId === assignmentId);
    assert.equal(task.paperType, 'exam');
    assert.equal(task.dueAt, input.targets[0].dueAt);
    const start = await student.paper('start', { recipientId: task.recipientId });
    assert.equal(start.questions[0].diagram, 'rc');
    assert.ok(start.questions.every(q => !('answer' in q || 'rubric' in q)));

    const legacy = await owner.paper('save', { ...manual, paperId, revision: 1 });
    assert.equal(legacy.paperType, 'exam');
    assert.equal(legacy.defaultDueAt, bank.defaultDueAt);
    const cleared = await owner.paper('save', { ...manual, paperId, revision: 2, paperType: 'quiz', defaultDueAt: null });
    assert.equal(cleared.paperType, 'quiz');
    assert.equal(cleared.defaultDueAt, null);
    const { paper } = await owner.paper('assignment', { assignmentId });
    assert.equal(paper.paperType, 'exam');
    assert.equal(paper.defaultDueAt, bank.defaultDueAt);
    assert.equal(paper.questions[0].diagram, 'rc');
  }));

test('U05.3 numbered extension notes and their photos keep independent slots without changing the submission', async () =>
  withAcademicDatabase(async ({ make, passwords }) => {
    const [owner, student] = await Promise.all(['teacher01', 'student01'].map(id => signIn(make, passwords, id)));
    const group = (await owner.paper('catalog')).groups.find(g => g.name === '电气 2401');
    const extension = '1. 举个例子。\n\n2. 改变一个条件。\n\n3. 总结规律。';
    const saved = await owner.paper('save', { ...manual, questions: [
      { ...choice, extension }, { ...blank, extension: '1. 开头\n\n3. 这是一段文字' },
      { ...essay, parts: ['说明理由。'], extension },
    ] });
    const plan = { versionId: saved.versionId, targets: [target(group.id)] };
    const { token } = await owner.paper('preview', plan);
    const { assignmentId } = await owner.paper('publish', { ...plan, token });
    const { recipientId } = (await student.paper('tasks')).items.find(t => t.assignmentId === assignmentId);
    await student.paper('start', { recipientId });
    const write = (entries, status = 200) => student.paper('draft', { recipientId, entries }, status);
    await write([entry(choice.id, choice.answer, 1)], 400);
    await write([entry(choice.id, '未交卷', 1, true)], 403);
    const original = await write([entry(choice.id, choice.answer)]);
    const { receipt } = await student.paper('submit', submit(original, true));
    await write([entry(blank.id, '编号有缺口不拆分', 1, true)], 400);
    await write([entry(essay.id, '有正式小问不拆分', 2, true)], 400);
    await write([entry(choice.id, '第四问不存在', 3, true)], 400);
    await write([entry(choice.id, '原笔记', 0, true)]);
    const bytes = readFileSync(new URL('../../../public/student-assets/avatar-lin.png', import.meta.url));
    const meta = { recipientId, questionId: choice.id, extension: true, part: 2 };
    const { fileId } = await student.paper('image', form(meta, bytes, '拓展.png'));
    await write([{ ...entry(choice.id, '', 1, true), fileIds: [fileId] }], 404);
    const second = entry(choice.id, '长'.repeat(30000), 1, true);
    await write([second, { ...entry(choice.id, '', 2, true), fileIds: [fileId] }]);
    await write([second], 409);
    const updated = await student.paper('view', { recipientId });
    assert.deepEqual(updated.receipt, receipt);
    assert.deepEqual(updated.drafts.filter(d => !d.extension), original.drafts);
    assert.deepEqual(updated.drafts.filter(d => d.extension).map(d => [d.part, d.body, d.fileIds]),
      [[0, '原笔记', []], [1, second.body, []], [2, '', [fileId]]]);
  }));
