import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Input, identifier, label, numberIn } from './academic-context';
import { conflict, LessonContext, lockLesson } from './lesson-state';

const teachers = ['launch','collect','approve','call','evaluate','resolve','recap'];
export const interactions = [...teachers,'raise','withdraw','confirm','answer','pace','ask','vote','bookmark'];
const stale = (): never => conflict('内容已经更新，请核对最新记录。');
const revision = (body: Input) => numberIn(body.revision,0,2147483647);
const text = (value: unknown, max: number) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max || value.includes('\0'))
    throw new BadRequestException();
  return value.trim();
};

// All decisions below execute after locking this lesson, including checking that
// an answer was received before collection and recording only the scoring delta.
export async function interact(ctx: LessonContext, body: Input, action: string) {
  const { db, workspaceId, memberId, role } = ctx;
  if (!interactions.includes(action)) throw new BadRequestException();
  if (role !== (teachers.includes(action) ? 'teacher' : 'student')) throw new ForbiddenException();
  const id = identifier(body.lessonId);
  await lockLesson(ctx,id,action === 'bookmark' || action === 'recap');
  const args = [workspaceId,id];
  const run = (sql:string,...more:unknown[]) => db.query(sql,[...args,...more]);
  const one = async (sql:string,...more:unknown[]) => (await run(sql,...more)).rows[0];
  const find = async (sql:string,...more:unknown[]) => {
    const row = await one(sql,...more);
    if (!row) throw new NotFoundException();
    return row;
  };
  const currentRound = async () => (await one(
    'SELECT coalesce(max(round),0) AS n FROM activities WHERE workspace_id=$1 AND lesson_id=$2')).n;
  const here = async (member:string) => {
    if (!await one(`SELECT FROM attendance WHERE workspace_id=$1 AND lesson_id=$2 AND member_id=$3
      AND status='present'`,member)) conflict('只能由本节课已到的学生参与。');
  };
  if (role === 'student' && action !== 'bookmark') await here(memberId);

  switch (action) {
    case 'bookmark': {
      if (typeof body.saved !== 'boolean') throw new BadRequestException();
      const result = await run(`INSERT INTO lesson_bookmarks(workspace_id,lesson_id,member_id,saved)
        VALUES ($1,$2,$3,$4) ON CONFLICT (workspace_id,lesson_id,member_id)
        DO UPDATE SET saved=excluded.saved WHERE lesson_bookmarks.saved<>excluded.saved`,memberId,body.saved);
      return !!result.rowCount;
    }
    case 'recap': {
      const kind = label(body.kind,24);
      const summary = text(body.summary,2000);
      const version = revision(body);
      if (!version) {
        const result = await run(`INSERT INTO lesson_recaps(workspace_id,lesson_id,kind,summary)
          VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,kind,summary);
        if (!result.rowCount) stale();
      } else {
        const result = await run(`UPDATE lesson_recaps SET summary=$3,kind=$4,
          revision=revision+1,updated_at=clock_timestamp()
          WHERE workspace_id=$1 AND lesson_id=$2 AND revision=$5`,summary,kind,version);
        if (!result.rowCount) stale();
      }
      return true;
    }
    case 'pace': {
      if (typeof body.pace !== 'string' || !['fast','slow','good'].includes(body.pace))
        throw new BadRequestException();
      const round = await currentRound();
      if (body.round !== round) stale();
      const result = await run(`INSERT INTO lesson_feedback(workspace_id,lesson_id,round,member_id,pace)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (workspace_id,lesson_id,round,member_id)
        DO UPDATE SET pace=excluded.pace WHERE lesson_feedback.pace<>excluded.pace`,round,memberId,body.pace);
      return !!result.rowCount;
    }
    case 'ask':
      if (typeof body.anonymous !== 'boolean') throw new BadRequestException();
      if (body.round !== await currentRound()) stale();
      await run(`INSERT INTO lesson_questions(workspace_id,lesson_id,member_id,body,anonymous,round)
        VALUES ($1,$2,$3,$4,$5,$6)`,memberId,text(body.body,500),body.anonymous,body.round);
      return true;
    case 'vote':
    case 'resolve': {
      const q = await find(`SELECT id,member_id,resolved FROM lesson_questions
        WHERE workspace_id=$1 AND lesson_id=$2 AND id=$3`,identifier(body.questionId));
      if (q.resolved) return false;
      if (action === 'resolve') {
        await run('UPDATE lesson_questions SET resolved=true WHERE workspace_id=$1 AND lesson_id=$2 AND id=$3',q.id);
        return true;
      }
      if (q.member_id === memberId) throw new ForbiddenException();
      return !!(await run(`INSERT INTO question_votes(workspace_id,lesson_id,question_id,member_id)
        VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,q.id,memberId)).rowCount;
    }
    case 'launch': {
      const kind = body.kind;
      if (kind !== 'hand' && kind !== 'quiz') throw new BadRequestException();
      const prompt = kind === 'hand' && !body.prompt ? '' : text(body.prompt,500);
      const result = await run(`INSERT INTO activities(workspace_id,lesson_id,round,kind,prompt)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,await currentRound()+1,kind,prompt);
      if (!result.rowCount) conflict('请先结束同类互动的上一轮。');
      return true;
    }
  }

  if (['collect','raise','call','answer'].includes(action)) {
    const round = await find(`SELECT id,kind,closed_at FROM activities
      WHERE workspace_id=$1 AND lesson_id=$2 AND id=$3`,identifier(body.activityId));
    if (round.closed_at) conflict('本轮已结束。');
    if (action === 'collect') {
      await run('UPDATE activities SET closed_at=clock_timestamp() WHERE workspace_id=$1 AND lesson_id=$2 AND id=$3',round.id);
      return true;
    }
    if (round.kind !== (action === 'answer' ? 'quiz' : 'hand')) throw new BadRequestException();
    let target = memberId;
    if (action === 'call') {
      const picked = await one(`SELECT t.member_id FROM attendance t
        WHERE t.workspace_id=$1 AND t.lesson_id=$2 AND t.status='present'
          AND ($3::uuid IS NULL OR t.member_id=$3) AND NOT EXISTS (
            SELECT FROM responses r WHERE r.activity_id=$4 AND r.member_id=t.member_id
              AND r.status IN ('approved','confirmed'))
        ORDER BY random() LIMIT 1`,body.memberId === undefined ? null : identifier(body.memberId),round.id);
      if (!picked) conflict('没有可点名的已到学生。');
      target = picked.member_id;
    }
    const old = await one(`SELECT id,status,revision FROM responses
      WHERE workspace_id=$1 AND lesson_id=$2 AND activity_id=$3 AND member_id=$4`,round.id,target);
    if (action === 'raise' && old && old.status !== 'withdrawn') stale();
    if (action === 'answer' && (old?.revision ?? 0) !== revision(body)) stale();
    const answer = action === 'answer' ? text(body.answer,6000) : '';
    const status = action === 'answer' ? 'answered' : action === 'raise' ? 'raised' : 'approved';
    const saved = await find(`INSERT INTO responses(workspace_id,lesson_id,activity_id,member_id,status,answer)
      VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (workspace_id,lesson_id,activity_id,member_id)
      DO UPDATE SET answer=excluded.answer,status=excluded.status,revision=responses.revision+1,
        updated_at=clock_timestamp() RETURNING id,revision`,round.id,target,status,answer);
    if (action === 'answer') {
      await run(`INSERT INTO response_versions(workspace_id,lesson_id,response_id,revision,answer)
        VALUES ($1,$2,$3,$4,$5)`,saved.id,saved.revision,answer);
    }
    return true;
  }

  const reply = await find(`SELECT r.*,a.closed_at FROM responses r JOIN activities a ON r.activity_id=a.id
    WHERE r.workspace_id=$1 AND r.lesson_id=$2 AND r.id=$3`,identifier(body.responseId));
  if (role === 'student' && reply.member_id !== memberId) throw new NotFoundException();
  if (reply.revision !== revision(body)) stale();
  if (action === 'evaluate') {
    if (!(reply.status === 'confirmed' || (reply.status === 'answered' && reply.closed_at)))
      conflict('请在确认回答或收卷后评价。');
    const points = numberIn(body.points,0,10);
    const note = body.label === '' ? '' : label(body.label,60);
    if (reply.points === points && reply.label === note) return false;
    await run(`UPDATE responses SET points=$4,label=$5,revision=revision+1,updated_at=clock_timestamp()
      WHERE workspace_id=$1 AND lesson_id=$2 AND id=$3`,reply.id,points,note);
    if (points !== reply.points)
      await run(`INSERT INTO score_entries(workspace_id,lesson_id,response_id,actor_id,delta)
        VALUES ($1,$2,$3,$4,$5)`,reply.id,memberId,points-reply.points);
    return true;
  }
  if (reply.closed_at || reply.status !== (action === 'confirm' ? 'approved' : 'raised')) stale();
  if (action === 'approve') await here(reply.member_id);
  const status = action === 'confirm' ? 'confirmed' : action === 'approve' ? 'approved' : 'withdrawn';
  await run(`UPDATE responses SET status=$4,revision=revision+1,updated_at=clock_timestamp()
    WHERE workspace_id=$1 AND lesson_id=$2 AND id=$3`,reply.id,status);
  return true;
}
