// Shared by explicit local seed commands and isolated tests.
// The caller owns the transaction and must first verify the database target.
import { randomBytes } from 'node:crypto';
import { hashPassword } from '../dist/password.js';

// Keys are stable fixture IDs, never matched by a person's name or a shared student number.
// The school/space IDs are the same as the P01 test, which uses different, non-login users.
const schools = ['铃后示范大学', '晴川理工学院'];
const schoolId = (n) => '20000000-0000-4000-8000-00000000000' + n;
const spaceId = (n) => '30000000-0000-4000-8000-00000000000' + n;
const people = [
  ['teacher01', '周明远', 1, 'teacher', 'T001'],
  ['teacher02', '许嘉宁', 1, 'teacher', 'T002'],
  ['teacher03', '陈知远', 1, 'teacher', 'T003'],
  ['teacher04', '顾言川', 2, 'teacher', 'T004'],
  ['schooladmin01', '林致远', 1, 'admin', 'A001'],
  ['student01', '林清晏', 1, 'student', '20240103'],
  ['student02', '沈知行', 1, 'student', '20240108'],
  ['student03', '谢明川', 1, 'student', '20240171'],
  ['student04', '陆星辞', 1, 'student', '20240122'],
  ['student05', '苏晚晴', 2, 'student', '20240103'],
].map(([account, name, school, role, number], i) => ({
  account, name, school, role, number,
  id: 'ab020000-0000-4000-8000-' + String(i + 1).padStart(12, '0'),
}));

export async function seedPeople(db) {
  const { rows } = await db.query(`
    SELECT u.id, i.subject FROM users u
      LEFT JOIN auth_identities i ON u.id = i.user_id AND i.kind = 'account'
     WHERE u.id = ANY($1::uuid[])`, [people.map(p => p.id)]);
  if (rows.length) {
    // Never recreate a revoked role, reset a password, or reactivate a user on a rerun.
    if (!people.every(p => rows.some(r => r.id === p.id && r.subject === p.account))) {
      throw Error('Fixture identities have changed');
    }
    return false;
  }
  for (const [index, name] of schools.entries()) {
    const school = schoolId(index + 1);
    const space = spaceId(index + 1);
    await db.query('INSERT INTO schools (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [school, name]);
    await db.query('INSERT INTO workspaces (id, school_id) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [space, school]);
    const expected = await db.query(`
      SELECT 1 FROM workspaces w JOIN schools s ON w.school_id = s.id
      WHERE w.id = $1 AND s.id = $2 AND s.name = $3`, [space, school, name]);
    if (!expected.rowCount) throw Error('School mapping changed');
  }

  const passwords = {};
  for (const person of people) {
    const { account, name, school, role, number, id } = person;
    const space = spaceId(school);
    passwords[account] = randomBytes(24).toString('base64url');
    await db.query('INSERT INTO users (id, display_name) VALUES ($1, $2)', [id, name]);
    await db.query("INSERT INTO auth_identities (user_id, kind, subject) VALUES ($1, 'account', $2)", [id, account]);
    await db.query('INSERT INTO credentials (user_id, password_hash) VALUES ($1, $2)',
      [id, await hashPassword(passwords[account])]);
    await db.query(`
      WITH membership AS (INSERT INTO workspace_members (workspace_id, user_id) VALUES ($1, $2) RETURNING id)
      INSERT INTO member_roles (workspace_id, member_id, role, number)
      SELECT $1, id, $3, $4 FROM membership`, [space, id, role, number]);
  }
  return passwords;
}

const space = school => '30000000-0000-4000-8000-00000000000' + school;
const id = (kind, n) => 'ab03' + kind.padStart(4, '0') + '-0000-4000-8000-' + String(n).padStart(12, '0');

export async function seedAcademics(db) {
  // The original, current-term fixture marks this entire atomic import.
  // A subsequent run must not undo withdrawals, reassignment or role removal,
  // or silently make the fixture current again when the semester changes.
  const marker = await db.query('SELECT workspace_id FROM terms WHERE id=$1', [id('1', 1)]);
  if (marker.rowCount) {
    if (marker.rows[0].workspace_id !== space(1)) throw Error('Unexpected term scope.');
    return false;
  }

  const people = [
    'teacher01', 'teacher02', 'teacher03', 'teacher04', 'schooladmin01',
    'student01', 'student02', 'student03', 'student04', 'student05',
  ];
  const byAccount = new Map();
  for (const [index, account] of people.entries()) {
    const school = ['teacher04', 'student05'].includes(account) ? 2 : 1;
    const role = account.startsWith('teacher') ? 'teacher' : account.startsWith('student') ? 'student' : 'admin';
    const { rows } = await db.query(`
      SELECT m.member_id FROM auth_identities a CROSS JOIN LATERAL auth_members(a.user_id) m
       WHERE a.kind='account' AND a.subject=$1 AND a.user_id=$2
         AND m.workspace_id=$3 AND m.role=$4`,
      [account, 'ab020000-0000-4000-8000-' + String(index + 1).padStart(12, '0'), space(school), role]);
    if (rows.length !== 1) throw Error('Run the account fixtures before academic ones.');
    byAccount.set(account, rows[0].member_id);
  }

  for (const [term, school, next] of [[1, 1, 0], [2, 1, 1], [3, 2, 0], [4, 2, 1]]) {
    await db.query(`WITH calendar AS (
        SELECT date_trunc('year',(now() AT TIME ZONE 'Asia/Shanghai')::date)
          + (CASE WHEN extract(month FROM (now() AT TIME ZONE 'Asia/Shanghai')::date)>6 THEN 1 ELSE 0 END + $3::int)
            * interval '6 months' AS start_date
      ) INSERT INTO terms(id,workspace_id,name,starts_on,ends_on)
      SELECT $1,$2,to_char(start_date,'YYYY') ||
        CASE WHEN extract(month FROM start_date)=1 THEN ' 春季学期' ELSE ' 秋季学期' END,
        start_date::date,(start_date+interval '6 months')::date-1 FROM calendar`,
      [id('1', term), space(school), next]);
  }

  for (const [classNo, school, name, major, students] of [
    [1, 1, '电气 2401', '电气工程及其自动化', ['student01', 'student02', 'student03']],
    [2, 1, '自动化 2402', '自动化', ['student04']],
    [3, 2, '电气 2401', '电气工程及其自动化', ['student05']],
  ]) {
    await db.query(`INSERT INTO admin_classes(id,workspace_id,college,major,name)
      VALUES ($1,$2,'电气与自动化学院',$3,$4)`, [id('2', classNo), space(school), major, name]);
    for (const student of students) {
      await db.query(`INSERT INTO class_members(workspace_id,class_id,member_id) VALUES ($1,$2,$3)`,
        [space(school), id('2', classNo), byAccount.get(student)]);
    }
  }

  for (const [course, school, code, name, creator] of [
    [1, 1, 'CIR101', '电路原理', 'teacher01'],
    [2, 1, 'CHN101', '大学语文', 'teacher01'],
    [3, 2, 'CIR101', '电路原理', 'teacher04'],
  ]) {
    await db.query('INSERT INTO courses(id,workspace_id,code,name,created_by_member_id) VALUES($1,$2,$3,$4,$5)',
      [id('3', course), space(school), code, name, byAccount.get(creator)]);
  }
  for (const [offering, school, course, term] of [[1,1,1,1], [2,1,2,1], [3,2,3,3], [4,1,1,2]]) {
    await db.query('INSERT INTO course_offerings(id,workspace_id,course_id,term_id) VALUES($1,$2,$3,$4)',
      [id('4', offering), space(school), id('3', course), id('1', term)]);
  }

  for (const [group, school, offering, name, day, start, room, teachers, students] of [
    [1, 1, 1, '电气 2401', 1, 480, '明理楼 301', ['teacher01', 'teacher02'], ['student01', 'student02', 'student03']],
    [2, 1, 1, '自动化 2402', 3, 600, '明理楼 302', ['teacher01', 'teacher03'], ['student04']],
    [3, 1, 2, '大学语文合班', 4, 840, '知行楼 201', ['teacher01'], ['student01', 'student02', 'student03', 'student04']],
    [4, 2, 3, '电气 2401', 1, 480, '致远楼 101', ['teacher04'], ['student05']],
    [5, 1, 4, '电路原理重修班', 2, 960, '明理楼 305', ['teacher01'], ['student01']],
  ]) {
    await db.query(`INSERT INTO teaching_groups(id,workspace_id,offering_id,name,weekday,start_min,end_min,room)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id('5', group), space(school), id('4', offering), name, day, start, start + 90, room]);
    for (const [index, teacher] of teachers.entries()) {
      await db.query(`INSERT INTO teaching_assignments(workspace_id,group_id,member_id,kind,can_publish,status)
        VALUES ($1,$2,$3,$4,$5,'approved')`,
        [space(school), id('5', group), byAccount.get(teacher), index === 0 ? 'lead' : 'teacher', index === 0]);
    }
    for (const student of students) {
      await db.query('INSERT INTO enrollments(workspace_id,group_id,member_id) VALUES ($1,$2,$3)',
        [space(school), id('5', group), byAccount.get(student)]);
    }
  }
  return true;
}
