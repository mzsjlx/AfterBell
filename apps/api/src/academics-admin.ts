import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { createHmac, randomBytes } from 'node:crypto';
import type { AcademicContext } from './academic-context';
import { AuthError, digest, matches } from './auth-store';

type Input = Record<string, unknown>;
type Entry = { number: string; name: string };
const signingKey = randomBytes(32);
const numberFormat = /^[A-Za-z0-9_-]{1,40}$/;
const labelFormat = /^[^\u0000-\u001f\u007f]{1,60}$/u;
const text = (value: unknown, pattern = labelFormat) => {
  if (typeof value !== 'string' || !pattern.test(value.trim())) throw new BadRequestException();
  return value.trim();
};
const uuid = (value: unknown) => text(value, /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i).toLowerCase();
const conflict = (hint: string): never => { throw new AuthError('ACADEMIC_CONFLICT', hint, 409); };
const day = (value: unknown) => {
  const iso = text(value, /^20\d\d-\d\d-\d\d$/);
  if (Number.isNaN(Date.parse(iso)) || !new Date(iso).toISOString().startsWith(iso)) throw new BadRequestException();
  return iso;
};

async function overview({ db, workspaceId }: AcademicContext) {
  const list = async (sql: string) => (await db.query(sql, [workspaceId])).rows;
  const classes = await list(`SELECT c.id,c.name,c.major,c.college,
      (SELECT count(*)::int FROM class_members m WHERE m.workspace_id=c.workspace_id
         AND m.class_id=c.id AND m.ended_at IS NULL) AS size
    FROM admin_classes c WHERE c.workspace_id=$1 ORDER BY c.college,c.major,c.name,c.id`);
  const terms = await list(`SELECT id,name,starts_on::text AS "startsOn",ends_on::text AS "endsOn"
    FROM terms WHERE workspace_id=$1 ORDER BY starts_on DESC,id`);
  const groups = await list(`SELECT g.id,g.name,c.name AS course,t.name AS term
    FROM teaching_groups g JOIN course_offerings o ON (o.workspace_id,o.id)=(g.workspace_id,g.offering_id)
    JOIN courses c ON (c.workspace_id,c.id)=(o.workspace_id,o.course_id)
    JOIN terms t ON (t.workspace_id,t.id)=(o.workspace_id,o.term_id)
    WHERE g.workspace_id=$1 ORDER BY t.starts_on DESC,c.name,g.name,g.id`);
  const teachers = (await db.query(`SELECT member_id AS "memberId", name, number FROM academic_directory()
    WHERE role='teacher' ORDER BY name,number`)).rows;
  const assignments = await list(`SELECT a.id,a.group_id AS "groupId",a.member_id AS "memberId",a.kind,
      a.can_publish AS "canPublish",a.status
    FROM teaching_assignments a WHERE a.workspace_id=$1 AND a.ended_at IS NULL
      AND a.status IN ('pending','approved') ORDER BY a.status DESC,a.started_at DESC,a.id`);
  const invitations = await list(`SELECT id,number,role,display_name AS name,class_id AS "classId",expires_at AS "expiresAt"
    FROM workspace_invitations WHERE workspace_id=$1 AND role IN ('student','teacher')
      AND used_at IS NULL AND expires_at>now() ORDER BY expires_at DESC,id`);
  return { classes, terms, groups, teachers, assignments, invitations };
}

async function invite({ db, workspaceId, inviteCode }: AcademicContext, body: Input) {
  const number = text(body.number, numberFormat);
  const name = text(body.name);
  const role = body.role;
  if (role !== 'teacher' && role !== 'student') throw new BadRequestException();
  const classId = body.classId ? uuid(body.classId) : null;
  if (classId && (role !== 'student' ||
    !(await db.query('SELECT FROM admin_classes WHERE workspace_id=$1 AND id=$2', [workspaceId, classId])).rowCount))
    throw new NotFoundException();
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['school-invite:' + workspaceId + ':' + role + ':' + number]);
  const taken = await db.query(`SELECT 1 FROM academic_directory() WHERE number=$1 AND role=$2
    UNION ALL SELECT 1 FROM workspace_invitations WHERE workspace_id=$3 AND number=$1 AND role=$2
      AND used_at IS NULL AND expires_at>clock_timestamp() LIMIT 1`, [number, role, workspaceId]);
  if (taken.rowCount) conflict('校内已有该编号或有效邀请，请先核对。');
  const token = inviteCode;
  const result = await db.query(`INSERT INTO workspace_invitations
    (workspace_id,number,role,class_id,display_name,token_hash,expires_at)
    VALUES ($1,$2,$3,$4,$5,$6,now()+interval '24 hours') RETURNING id`,
  [workspaceId, number, role, classId, name, digest(token)]);
  return { id: result.rows[0].id, invite: token };
}

// Losing publication rights ends the teacher's personal shares in this class.
// A later promotion must not silently re-publish the teacher's private files.
async function endShares({ db, workspaceId }: AcademicContext, assignmentId:string) {
  await db.query(`UPDATE resource_grants g SET active=false, download=false, retrieve=false,
      quiz=false, updated_at=clock_timestamp()
    FROM materials m, teaching_assignments a
    WHERE a.workspace_id=$1 AND a.id=$2 AND (a.ended_at IS NOT NULL OR NOT a.can_publish)
      AND m.library='personal' AND m.workspace_id=a.workspace_id AND m.owner_id=a.member_id
      AND g.material_id=m.id AND g.group_id=a.group_id AND g.active`,[workspaceId,assignmentId]);
}

async function review(ctx: AcademicContext, body: Input) {
  const {db, workspaceId} = ctx;
  const { status, canPublish } = body;
  if (!(status === 'approved' || status === 'rejected' || status === 'revoked') ||
      typeof canPublish !== 'boolean') throw new BadRequestException();
  const result = await db.query(`UPDATE teaching_assignments a SET status=$3,can_publish=($3='approved' AND $4),
      ended_at=CASE WHEN $3='approved' THEN NULL ELSE clock_timestamp() END
    WHERE a.workspace_id=$1 AND a.id=$2 AND a.ended_at IS NULL
      AND ((a.status='pending' AND $3 IN ('approved','rejected')) OR (a.status='approved' AND $3 IN ('approved','revoked')))
      AND ($3<>'approved' OR EXISTS (SELECT FROM academic_directory() d WHERE d.role='teacher' AND d.member_id=a.member_id))
    RETURNING id`, [workspaceId, uuid(body.id), status, canPublish]);
  if (!result.rowCount) conflict('任教关系已变化，请刷新后再审核。');
  await endShares(ctx,result.rows[0].id);
  return result.rows[0];
}

async function assign(ctx: AcademicContext, body: Input) {
  const {db, workspaceId} = ctx;
  const groupId = uuid(body.groupId);
  const memberId = uuid(body.memberId);
  if (typeof body.canPublish !== 'boolean') throw new BadRequestException();
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['school-assignment:' + groupId]);
  const match = await db.query(`SELECT FROM teaching_groups WHERE workspace_id=$1 AND id=$2
    AND EXISTS (SELECT FROM academic_directory() d WHERE d.role='teacher' AND d.member_id=$3)`,
  [workspaceId, groupId, memberId]);
  if (!match.rowCount) throw new NotFoundException();
  const active = await db.query(`SELECT id,member_id,kind,status FROM teaching_assignments
    WHERE workspace_id=$1 AND group_id=$2 AND status IN ('pending','approved') AND ended_at IS NULL FOR UPDATE`,
  [workspaceId, groupId]);
  if (active.rows.some(row => row.member_id === memberId)) conflict('该教师已有任教或待审核记录。');
  let kind = active.rows.some(row => row.kind === 'lead') ? 'teacher' : 'lead';
  if (body.replaceId) {
    const oldId = uuid(body.replaceId);
    const old = active.rows.find(row => row.id === oldId && row.status === 'approved');
    if (!old) conflict('原任教关系已变化，请刷新后重试。');
    kind = old.kind;
    await db.query(`UPDATE teaching_assignments SET status='revoked',ended_at=clock_timestamp(),can_publish=false
      WHERE workspace_id=$1 AND group_id=$2 AND id=$3`, [workspaceId, groupId, oldId]);
    await endShares(ctx,oldId);
  }
  return (await db.query(`INSERT INTO teaching_assignments(workspace_id,group_id,member_id,kind,can_publish,status)
    VALUES($1,$2,$3,$4,$5,'approved') RETURNING id`, [workspaceId,groupId,memberId,kind,body.canPublish])).rows[0];
}

async function roster(ctx: AcademicContext, body: Input, confirm: boolean) {
  const { db, workspaceId, memberId, userId } = ctx;
  const groupId = uuid(body.groupId);
  if (!Array.isArray(body.rows) || !body.rows.length || body.rows.length > 200) throw new BadRequestException();
  const input = body.rows.map((item): Entry => {
    if (typeof item?.number !== 'string' || typeof item?.name !== 'string' ||
      item.number.length > 100 || item.name.length > 100 || /\x00/.test(item.number + item.name)) throw new BadRequestException();
    return { number: item.number.trim(), name: item.name.trim() };
  });
  const group = await db.query('SELECT id FROM teaching_groups WHERE workspace_id=$1 AND id=$2', [workspaceId, groupId]);
  if (!group.rowCount) throw new NotFoundException();
  const directory = await db.query<{ number: string; name: string; member_id: string; active: boolean }>(`
    SELECT d.number,d.name,d.member_id, EXISTS (
      SELECT FROM enrollments WHERE workspace_id=$1 AND group_id=$2 AND member_id=d.member_id AND ended_at IS NULL
    ) AS active FROM academic_directory() d WHERE d.role='student' AND d.number=ANY($3::text[])`,
  [workspaceId, groupId, input.map(row => row.number)]);
  const byNumber = new Map(directory.rows.map(row => [row.number, row]));
  const counts = new Map<string, number>();
  for (const { number } of input) counts.set(number, (counts.get(number) || 0) + 1);
  const rows = input.map(({ name, number }, index) => {
    const student = byNumber.get(number);
    const reason = !numberFormat.test(number) ? '请核对学号' : !labelFormat.test(name) ? '请核对姓名'
      : counts.get(number)! > 1 ? '名单内学号重复' : !student ? '未找到本校有效学生，请先邀请'
      : student.name !== name ? '学号与校内姓名不符' : student.active ? '已在教学班内' : '';
    return { line: index + 1, number, name, reason };
  });
  const valid = rows.every(row => !row.reason);
  const members = rows.map(row => byNumber.get(row.number)?.member_id);
  // No row is written by preview. Sign the complete decision, not just the
  // student numbers, so a changed identity or a different actor needs a preview.
  const sign = (expires: string) => createHmac('sha256', signingKey)
    .update(JSON.stringify({ workspaceId, memberId, userId, groupId, expires, rows, members })).digest('hex');
  if (!confirm) {
    const expires = String(Date.now() + 600_000);
    return { rows, valid, version: valid ? expires + '.' + sign(expires) : null };
  }
  const [expires, mac] = text(body.version, /^\d{13}\.[a-f0-9]{64}$/).split('.');
  if (!valid || Number(expires) <= Date.now() || !matches(mac, sign(expires))) {
    conflict('名单或成员状态已变化，请重新预览。');
  }
  const imported = await db.query(`INSERT INTO enrollments(workspace_id,group_id,member_id)
    SELECT $1,$2,d.member_id FROM academic_directory() d WHERE d.member_id=ANY($3::uuid[]) AND d.role='student'
    ON CONFLICT DO NOTHING`, [workspaceId, groupId, members]);
  if (imported.rowCount !== rows.length) conflict('名单已变化，请重新预览。');
  return { imported: imported.rowCount };
}

export async function adminAction(ctx: AcademicContext, action: string, body: Input): Promise<unknown> {
  if (ctx.role !== 'admin' || ctx.personal) throw new ForbiddenException();
  const { db, workspaceId } = ctx;
  switch (action) {
    case 'admin-overview': return overview(ctx);
    case 'admin-assign': return assign(ctx, body);
    case 'admin-review': return review(ctx, body);
    case 'admin-preview': return roster(ctx, body, false);
    case 'admin-import': return roster(ctx, body, true);
    case 'admin-invite': return invite(ctx, body);
    case 'admin-revoke': {
      const result = await db.query(`UPDATE workspace_invitations SET expires_at=clock_timestamp()
        WHERE workspace_id=$1 AND id=$2 AND role IN ('student','teacher')
          AND used_at IS NULL AND expires_at>clock_timestamp() RETURNING id`, [workspaceId, uuid(body.id)]);
      if (!result.rowCount) throw new NotFoundException();
      return result.rows[0];
    }
    case 'admin-class': {
      const result = await db.query(`INSERT INTO admin_classes(workspace_id,college,major,name)
        VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`,
      [workspaceId, text(body.college), text(body.major), text(body.name)]);
      return result.rows[0] ?? conflict('该行政班已存在。');
    }
    case 'admin-term': {
      const start = day(body.startsOn);
      const end = day(body.endsOn);
      if (start >= end) throw new AuthError('INVALID_TERM', '结束日期须晚于开始日期。');
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['term:' + workspaceId]);
      const result = await db.query(`INSERT INTO terms(workspace_id,name,starts_on,ends_on)
        SELECT $1,$2,$3::date,$4::date WHERE NOT EXISTS (
          SELECT FROM terms WHERE workspace_id=$1 AND starts_on <= $4::date AND ends_on >= $3::date
        ) ON CONFLICT DO NOTHING RETURNING id`, [workspaceId, text(body.name), start, end]);
      return result.rows[0] ?? conflict('学期名称重复或日期重叠。');
    }
    default: throw new NotFoundException();
  }
}
