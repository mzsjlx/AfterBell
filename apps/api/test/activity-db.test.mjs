import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { withAccountDatabase } from '../../../tests/online/fixture.mjs';
import { seedPeople, seedAcademics } from '../scripts/local-fixtures.mjs';
import { withContext } from './db-checks.mjs';

async function identity(db, account) {
  const { rows } = await db.query(`
    SELECT i.user_id AS "user", m.workspace_id AS workspace, m.member_id AS member, m.role
      FROM auth_identities i CROSS JOIN LATERAL auth_members(i.user_id) m
     WHERE i.kind='account' AND i.subject=$1`, [account]);
  assert.equal(rows.length, 1);
  return rows[0];
}

const activity = 'INSERT INTO activities(workspace_id,lesson_id,round,kind,prompt) VALUES($1,$2,$3,$4,$5) RETURNING id';
const answer = `INSERT INTO responses(workspace_id,lesson_id,member_id,activity_id,status,answer)
  VALUES($1,$2,$3,$4,'answered','课堂样例') RETURNING id`;
const score = 'INSERT INTO score_entries(workspace_id,lesson_id,response_id,actor_id,delta) VALUES($1,$2,$3,$4,$5)';
const feedback = 'INSERT INTO lesson_feedback(workspace_id,lesson_id,member_id,round,pace) VALUES($1,$2,$3,$4,$5)';
const vote = 'INSERT INTO question_votes(workspace_id,lesson_id,question_id,member_id) VALUES($1,$2,$3,$4)';
const recap = "INSERT INTO lesson_recaps(workspace_id,lesson_id,summary,kind) VALUES($1,$2,'复盘样例','quiz')";
const bookmark = 'INSERT INTO lesson_bookmarks(workspace_id,lesson_id,member_id,saved) VALUES($1,$2,$3,true)';

test('P05 interaction, score and recap constraints', async t => withAccountDatabase(async (url, _invite, owner) => {
  await seedPeople(owner);
  await seedAcademics(owner);
  const teacher = await identity(owner, 'teacher02');
  const s1 = await identity(owner, 'student01');
  const s2 = await identity(owner, 'student02');
  const foreign = await identity(owner, 'student05');
  const app = new pg.Client({ connectionString: url });
  await app.connect();
  const write = (actor, sql, params) => withContext(app, actor, db => db.query(sql, params), { persist: true });
  const { workspace } = teacher;
  try {
    const { rows } = await write(teacher, `INSERT INTO lessons(workspace_id,teacher_id)
      VALUES ($1,$2),($1,$2) RETURNING id`, [workspace,teacher.member]);
    const lesson = [workspace,rows[0].id], other = [workspace,rows[1].id];
    for (const args of [lesson,other]) {
      await write(teacher, `INSERT INTO lesson_members(workspace_id,lesson_id,member_id,name,number)
        VALUES($1,$2,$3,'成员甲','A'),($1,$2,$4,'成员乙','B')`, [...args,s1.member,s2.member]);
    }
    const { rows: [first] } = await write(teacher, activity, [...lesson,1,'quiz','第一轮']);
    const { rows: [initial] } = await write(s1, answer, [...lesson,s1.member,first.id]);

    await t.test('scope and composite keys isolate schools, rosters and rounds', async () => {
      const visible = db => db.query('SELECT id FROM responses');
      assert.equal((await visible(app)).rowCount, 0);
      assert.equal((await withContext(app, foreign, visible)).rowCount, 0);
      assert.deepEqual((await withContext(app, teacher, visible)).rows, [{ id: initial.id }]);
      await assert.rejects(write(foreign, feedback, [...lesson,s2.member,0,'fast']), { code: '42501' });
      await assert.rejects(owner.query(answer, [...lesson,foreign.member,first.id]), { code: '23503' });
      await assert.rejects(owner.query(answer, [...other,s1.member,first.id]), { code: '23503' });
      await assert.rejects(owner.query(score, [...other,initial.id,teacher.member,1]), { code: '23503' });
      await assert.rejects(owner.query(score, [...lesson,initial.id,foreign.member,1]), { code: '23503' });
    });

    await t.test('one live round per kind, one response per round, immutable source and score history', async () => {
      await assert.rejects(write(teacher, activity, [...lesson,2,'quiz','重复开放']), { code: '23505' });
      await assert.rejects(write(teacher, activity, [...lesson,1,'hand','抢答']), { code: '23505' });
      await write(teacher, activity, [...lesson,2,'hand','抢答']);
      await assert.rejects(write(s1, answer, [...lesson,s1.member,first.id]), { code: '23505' });
      await assert.rejects(write(s1, 'UPDATE responses SET revision=0'), { code: '23514' });
      await write(s1, "UPDATE responses SET answer='修改版',revision=revision+1");
      await write(teacher, 'UPDATE activities SET closed_at=clock_timestamp() WHERE id=$1', [first.id]);
      const { rows: [next] } = await write(teacher, activity, [...lesson,3,'quiz','下一轮']);
      await write(s1, answer, [...lesson,s1.member,next.id]);
      await assert.rejects(write(s1, 'UPDATE responses SET activity_id=activity_id'), { code: '42501' });
      for (const delta of [2,1,-3]) await write(teacher, score, [...lesson,initial.id,teacher.member,delta]);
      await assert.rejects(write(teacher, score, [...lesson,initial.id,teacher.member,0]), { code: '23514' });
      await assert.rejects(write(teacher, 'UPDATE score_entries SET delta=3'), { code: '42501' });
      await assert.rejects(write(teacher, 'DELETE FROM score_entries'), { code: '42501' });
      assert.deepEqual((await owner.query('SELECT count(*)::int AS n, sum(delta)::int AS total FROM score_entries')).rows,
        [{ n:3, total:0 }]);
    });

    await t.test('feedback and same-question votes are unique per member', async () => {
      await write(s1, feedback, [...lesson,s1.member,0,'slow']);
      await assert.rejects(write(s1, feedback, [...lesson,s1.member,0,'fast']), { code: '23505' });
      await assert.rejects(write(s1, feedback, [...lesson,s1.member,-1,'good']), { code: '23514' });
      await write(s1, "UPDATE lesson_feedback SET pace='good'");
      await write(s1, feedback, [...lesson,s1.member,1,'fast']);
      await write(s2, feedback, [...lesson,s2.member,0,'slow']);
      const { rows: [q] } = await write(s1, `INSERT INTO lesson_questions(workspace_id,lesson_id,member_id,body,anonymous)
        VALUES($1,$2,$3,'提问样例',true) RETURNING id`, [...lesson,s1.member]);
      await write(s2, vote, [...lesson,q.id,s2.member]);
      await assert.rejects(write(s2, vote, [...lesson,q.id,s2.member]), { code: '23505' });
      await assert.rejects(owner.query(vote, [...other,q.id,s2.member]), { code: '23503' });
      await write(teacher, 'UPDATE lesson_questions SET resolved=true');
      await assert.rejects(write(teacher, 'UPDATE lesson_questions SET anonymous=false'), { code: '42501' });
    });

    await t.test('one recap per lesson and independent bookmarks', async () => {
      await write(teacher, recap, lesson);
      await assert.rejects(write(teacher, recap, lesson), { code: '23505' });
      await write(teacher, "UPDATE lesson_recaps SET summary='已修改',revision=revision+1");
      await write(s1, bookmark, [...lesson,s1.member]);
      await write(s2, bookmark, [...lesson,s2.member]);
      await assert.rejects(write(s1, bookmark, [...lesson,s1.member]), { code: '23505' });
      await write(s1, 'UPDATE lesson_bookmarks SET saved=false WHERE member_id=$1', [s1.member]);
      assert.deepEqual((await owner.query('SELECT member_id FROM lesson_bookmarks WHERE saved')).rows,
        [{ member_id:s2.member }]);
    });
  } finally {
    await app.end();
  }
}));
