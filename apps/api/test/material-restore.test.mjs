import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../dist/app.js';
import { localUrls } from '../scripts/local-db.mjs';
import { academicInventory, materialTables, withTestRestore } from '../scripts/test-restore.mjs';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';
import { withContext } from './db-checks.mjs';

function actor({ user }) {
  const { workspaceId, memberId, role } = user.active;
  return { user: user.id, workspace: workspaceId, member: memberId, role };
}

async function checkProtection(app, counts, teacher, foreign, id) {
  const scoped = (sql, args) => withContext(app, teacher, db => db.query(sql, args));
  for (const table of materialTables) {
    const read = db => db.query(`SELECT FROM ${table}`);
    assert.equal((await read(app)).rowCount, 0);
    assert.equal((await withContext(app, foreign, read)).rowCount, 0);
    assert.equal((await withContext(app, teacher, read)).rowCount, counts[table]);
    await assert.rejects(scoped(`DELETE FROM ${table}`), { code: '42501' });
  }
  for (const [table, column] of [
    ['files', 'content'], ['resource_versions', 'body'], ['material_actions', 'digest'],
    ['material_access', 'action'], ['materials', 'owner_id'], ['resource_grants', 'group_id'],
    ['material_bookmarks', 'member_id'],
  ]) {
    await assert.rejects(scoped(`UPDATE ${table} SET ${column}=${column}`), { code: '42501' });
  }
  const bookmark = 'INSERT INTO material_bookmarks(workspace_id,member_id,material_id,saved) VALUES($1,$2,$3,true)';
  const params = [teacher.workspace, foreign.member, id];
  await assert.rejects(withContext(app, foreign, db => db.query(bookmark, params)), { code: '42501' });
  await assert.rejects(scoped(bookmark, params), { code: '23503' });
  await assert.rejects(scoped('INSERT INTO resource_grants(workspace_id,material_id) VALUES($1,$2)',
    [teacher.workspace,id]), { code: '23514' });
  // NULL denotes the one default grant for a personal material.
  await assert.rejects(scoped(`
    WITH personal AS (
      INSERT INTO materials(workspace_id,owner_id,library,title)
        VALUES ($1,$2,'personal','个人讲义') RETURNING workspace_id,id
    )
    INSERT INTO resource_grants(workspace_id,material_id)
      SELECT workspace_id,id FROM personal CROSS JOIN generate_series(1,2)
  `, [teacher.workspace, teacher.member]), { code: '23505' });
  await assert.rejects(scoped(`
    INSERT INTO files(workspace_id,owner_id,filename,format,byte_size,sha256,content)
      SELECT workspace_id,owner_id,filename,format,byte_size,repeat('0',64),content FROM files LIMIT 1
  `), { code: '23514' });
  await assert.rejects(scoped(`
    INSERT INTO material_actions(workspace_id,member_id,request_key,action,digest,material_id,revision)
      SELECT workspace_id,member_id,request_key,action,digest,material_id,revision FROM material_actions LIMIT 1
  `), { code: '23505' });
}

test('P06 restore preserves original files and withdrawal across a new API instance', async t =>
  withAcademicDatabase(async ({ db, make, passwords, origin }) => {
    const [teacher, student, foreign] = await Promise.all(
      ['teacher01', 'student01', 'student05'].map(name => signIn(make, passwords, name)));
    const { items } = await student.academic('catalog');
    const groupId = items.find(item => item.code === 'CIR101').id;
    const library = { library: 'course', groupId };
    const search = { q: '电路实验', groupId };
    async function publish(title, text) {
      const bytes = Buffer.from(text);
      const meta = { ...library, title, folder: '第一章', category: '讲义', download: true, retrieve: true, quiz: true };
      const form = new FormData();
      form.append('meta', JSON.stringify(meta));
      form.append('file', new Blob([bytes], { type: 'text/plain' }), title + '.txt');
      const { id, revision, sha256 } = await teacher.material('upload', form);
      assert.equal(sha256, createHash('sha256').update(bytes).digest('hex'));
      const ref = { id, groupId, revision };
      const key = randomUUID();
      await student.material('bookmark', { ...ref, saved: true }, 200, key);
      assert.deepEqual(await student.material('download', ref), bytes);
      return { ref, key, bytes };
    }
    const kept = await publish('节点分析', '电路实验一\r\n请列出各节点的电流方程。\r\n');
    const retired = await publish('回路分析', '电路实验二\n请标明各回路的参考方向。\n');
    const ids = result => result.items.map(item => item.id).sort();
    assert.deepEqual(ids(await student.material('retrieve', search)), [kept.ref.id, retired.ref.id].sort());
    await teacher.material('withdraw', retired.ref);
    const before = await academicInventory(db);
    for (const table of materialTables) assert.ok(before.counts[table] > 0, table + ' needs sample rows');
    assert.equal(before.counts.files, 2);
    assert.equal(before.counts.material_bookmarks, 2);

    await withTestRestore(db.database, async target => {
      const urls = localUrls('test', target);
      const copy = new pg.Client({ connectionString: urls.MIGRATION_DATABASE_URL });
      const app = new pg.Client({ connectionString: urls.DATABASE_URL });
      try {
        await copy.connect();
        await app.connect();
        assert.deepEqual(await academicInventory(copy), before);

        await t.test('originals and bookmarks remain stored while the withdrawn grant is disabled', async () => {
          for (const { ref, bytes } of [kept, retired]) {
            const { rows } = await copy.query(`
              SELECT f.content,m.withdrawn,b.saved,g.group_id,g.active,g.download,g.retrieve,g.quiz
                FROM materials m JOIN resource_versions v ON v.material_id=m.id AND v.revision=m.revision
                JOIN files f ON f.id=v.file_id JOIN resource_grants g ON g.material_id=m.id
                JOIN material_bookmarks b ON b.material_id=m.id AND b.member_id=$2
               WHERE m.id=$1`, [ref.id, student.user.active.memberId]);
            const active = ref.id === kept.ref.id;
            assert.deepEqual(rows, [{ content: bytes, withdrawn: !active, saved: true, group_id: groupId,
              active, download: active, retrieve: active, quiz: active }]);
          }
        });

        await t.test('restored row policies, immutable records, grant constraints and unique receipts', async () => {
          await checkProtection(app, before.counts, actor(teacher), actor(foreign), kept.ref.id);
        });

        await t.test('fresh login rejects old links and receipts and filters saved items and retrieval', async () => {
          const api = await createApp({ databaseUrl: urls.DATABASE_URL, auth: { origin }, port: 0 });
          try {
            const http = await api.listen(0, '127.0.0.1');
            const client = await signIn(() => make('http://127.0.0.1:' + http.address().port), passwords, 'student01');
            assert.deepEqual(ids(await client.material('list', { ...library, savedOnly: true })), [kept.ref.id]);
            assert.deepEqual(ids(await client.material('retrieve', search)), [kept.ref.id]);
            assert.equal((await client.material('detail', kept.ref)).saved, true);
            assert.deepEqual(await client.material('download', kept.ref), kept.bytes);
            await client.material('detail', retired.ref, 404);
            await client.material('download', retired.ref, 404);
            await client.material('bookmark', { ...retired.ref, saved: true }, 404, retired.key);
            const { rows } = await copy.query(`
              SELECT material_id FROM material_access WHERE action='download' AND member_id=$1
            `, [client.user.active.memberId]);
            // Only the kept item gets a second download, on the restored database.
            assert.deepEqual(rows.map(row => row.material_id).sort(), [kept.ref.id, kept.ref.id, retired.ref.id].sort());
          } finally {
            await api.close();
          }
        });
      } finally {
        await Promise.all([app.end(), copy.end()]);
      }
    });
    assert.deepEqual(await academicInventory(db), before);
  }));
