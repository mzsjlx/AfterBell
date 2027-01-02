// Composed into the lesson SELECT so the visible content and event version come
// from the same MVCC snapshot even when another tab submits an answer concurrently.
export const isSaved = `EXISTS(SELECT FROM lesson_bookmarks b WHERE b.lesson_id=l.id
  AND b.member_id=$2 AND b.saved)`;
export const lessonKind = 'COALESCE((SELECT kind FROM lesson_recaps c WHERE c.lesson_id=l.id),l.launch_kind)';

export function activityView(teacher: boolean) {
  return `jsonb_build_object(
    'rounds',coalesce((
      SELECT jsonb_agg(jsonb_build_object('id',a.id,'round',a.round,'kind',a.kind,
        'prompt',a.prompt,'closedAt',a.closed_at,
        'count',(SELECT count(*) FROM responses r WHERE r.activity_id=a.id AND r.status<>'withdrawn'),
        'responses',coalesce((SELECT jsonb_agg(jsonb_build_object(
          'id',r.id,'createdAt',r.created_at,'memberId',r.member_id,'name',m.name,'revision',r.revision,'status',r.status,
          'answer',r.answer,'label',r.label,'points',r.points) ORDER BY r.created_at,r.id)
          FROM responses r JOIN lesson_members m USING(workspace_id,lesson_id,member_id)
          WHERE r.activity_id=a.id ${teacher ? '' : 'AND r.member_id=$2'}),'[]'))
          ORDER BY a.round) FROM activities a WHERE a.lesson_id=l.id),'[]'),
    'feedback',coalesce((SELECT jsonb_agg(f ORDER BY f.round) FROM (
        SELECT round,count(*) FILTER(WHERE pace='fast') AS fast,
          count(*) FILTER(WHERE pace='good') AS good,count(*) FILTER(WHERE pace='slow') AS slow,
          max(pace) FILTER(WHERE member_id=$2) AS mine
        FROM lesson_feedback WHERE lesson_id=l.id GROUP BY round) f),'[]'),
    'questions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'body',q.body,'round',q.round,
        'author',CASE WHEN q.anonymous THEN '匿名同学' ELSE m.name END,
        'anonymous',q.anonymous,'resolved',q.resolved,'own',q.member_id=$2,
        'votes',(SELECT count(*) FROM question_votes WHERE question_id=q.id),
        'voted',EXISTS(SELECT FROM question_votes WHERE question_id=q.id AND member_id=$2))
        || CASE WHEN q.anonymous THEN '{}'::jsonb ELSE jsonb_build_object('createdAt',q.created_at) END
        ORDER BY q.created_at,q.id) FROM lesson_questions q
        JOIN lesson_members m USING(workspace_id,lesson_id,member_id) WHERE q.lesson_id=l.id),'[]'),
    'saved',${isSaved},
    'score',coalesce((SELECT sum(r.points) FROM responses r WHERE r.lesson_id=l.id
      ${teacher ? '' : 'AND r.member_id=$2'}),0)
  ) || coalesce((SELECT jsonb_build_object('recap',jsonb_build_object('summary',c.summary,
    'kind',c.kind,'revision',c.revision)) FROM lesson_recaps c WHERE c.lesson_id=l.id),'{}'::jsonb) AS activity`;
}
