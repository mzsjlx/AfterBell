import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AcademicContext as Context } from './academic-context';
import { digest } from './auth-store';
import type { MailMemberDto, MailRoomDto } from './mail-types';
import { reminderPolicy } from './preference-service';

export type Person = MailMemberDto & {link:string; since:Date; publish:boolean};
export type Class = {id:string; label:string; people:Map<string,Person>; me:Person};
export type Room = {
  info:MailRoomDto; thread:string; group:Class; people:Person[];
  revision:number; read:number; cleared:number; alerts:number;
};

export async function classes(ctx:Context) {
  if (ctx.role!=='teacher' && ctx.role!=='student') throw new ForbiddenException();
  // The caller and each peer must still have a live relationship to this class.
  // A new enrolment has a fresh link, including when the member ID is unchanged.
  const {rows}=await ctx.db.query<Person & {groupId:string;label:string}>(`
    WITH links AS (
      SELECT id,member_id,group_id,started_at,'teacher' AS role,can_publish FROM teaching_assignments
       WHERE workspace_id=$1 AND status='approved' AND ended_at IS NULL AND started_at<=now()
      UNION ALL
      SELECT id,member_id,group_id,started_at,'student',false FROM enrollments
       WHERE workspace_id=$1 AND ended_at IS NULL AND started_at<=now()
    )
    SELECT g.id AS "groupId",c.name || ' · ' || g.name AS label,d.name,l.role,l.member_id AS "memberId",
      l.id AS link,l.started_at AS since,l.can_publish AS publish FROM links l
      JOIN academic_directory() d ON d.member_id=l.member_id AND d.role::text=l.role
      JOIN teaching_groups g ON g.id=l.group_id
      JOIN course_offerings o ON o.id=g.offering_id JOIN courses c ON c.id=o.course_id
      WHERE EXISTS (SELECT FROM links mine WHERE mine.group_id=l.group_id AND mine.member_id=$2 AND mine.role=$3)
      ORDER BY g.id,l.role,d.name,l.member_id`,[ctx.workspaceId,ctx.memberId,ctx.role]);
  const all=new Map<string,Map<string,Person>>();
  for(const row of rows) {
    const people=all.get(row.groupId) ?? new Map<string,Person>();
    people.set(row.memberId,row);
    all.set(row.groupId,people);
  }
  const groups=new Map<string,Class>();
  for(const {groupId:id,label} of rows) {
    if (groups.has(id)) continue;
    const people=all.get(id)!;
    const me=people.get(ctx.memberId);
    if (me) groups.set(id,{id,label,people,me});
  }
  return groups;
}

export const directThread=(group:Class,peer:Person)=>
  digest(['direct',group.id,...[group.me.link,peer.link].sort()].join('/'));
export const teamThread=(teamId:string)=>digest('team/'+teamId);
export const roomKey=(thread:string,group:Class)=>digest(thread+'/'+group.me.link);

export async function rooms(ctx:Context,only?:unknown) {
  const groups=await classes(ctx);
  const result:Room[]=[];
  function add(group:Class,kind:MailRoomDto['kind'],thread:string,title:string,people:Person[],peer?:Person) {
    const room=roomKey(thread,group);
    if (only!==undefined && room!==only) return;
    result.push({thread,group,people,revision:0,read:0,cleared:0,alerts:0,info:{
      room,kind,title,groupId:group.id,group:group.label,canPublish:kind==='class' && group.me.publish,
      unread:0,pinned:false,muted:false,
      lastSeq:0,lastAt:null,lastText:'',...(peer && {role:peer.role,peerId:peer.memberId}),
    }});
  }
  for(const group of groups.values()) {
    const members=[...group.people.values()];
    add(group,'class',digest('class/'+group.id),group.label,members);
    for(const peer of members) if (peer.memberId!==ctx.memberId)
      add(group,'direct',directThread(group,peer),peer.name,[group.me,peer],peer);
  }
  const teams=await ctx.db.query(`
    SELECT t.id,t.title,t.group_id,array_agg(p.link_id) AS links
    FROM mail_teams t JOIN mail_participants p ON p.team_id=t.id
    WHERE t.workspace_id=$1 AND EXISTS(SELECT FROM mail_participants mine
      WHERE mine.team_id=t.id AND mine.member_id=$2)
    GROUP BY t.id ORDER BY t.created_at,t.id`,[ctx.workspaceId,ctx.memberId]);
  for(const t of teams.rows) {
    const group=groups.get(t.group_id);
    if (!group || !t.links.includes(group.me.link)) continue;
    const members=[...group.people.values()].filter(p=>t.links.includes(p.link));
    add(group,'team',teamThread(t.id),t.title,members);
  }
  if (!result.length) return result;
  const policy=await reminderPolicy(ctx);
  const allowed=[...(policy.message?['text','notice']:[]),...(policy.task?['task']:[]),...(policy.lesson?['lesson']:[])];
  // Only count unseen inbound items. A mute affects the badge, never the inbox.
  const rows=await ctx.db.query(`
    SELECT x.room,s.revision,s.pinned,s.muted,s.contact,s.read_seq,s.clear_seq,
      recent.seq,recent.created_at,recent.body,recent.kind,unseen.unread,unseen.alerts
    FROM jsonb_to_recordset($3::jsonb) x(room text, thread text, since timestamptz)
    LEFT JOIN LATERAL (SELECT * FROM mail_states
      WHERE workspace_id=$1 AND member_id=$2 AND room=x.room ORDER BY revision DESC LIMIT 1) s ON true
    LEFT JOIN LATERAL (SELECT seq,kind,created_at,left(body,120) AS body FROM mail_messages
      WHERE workspace_id=$1 AND thread=x.thread AND seq>coalesce(s.clear_seq,0)
        AND created_at>=x.since ORDER BY seq DESC LIMIT 1) recent ON true
    LEFT JOIN LATERAL (SELECT count(*)::int AS unread,
        count(*) FILTER(WHERE kind=ANY($4::text[]))::int AS alerts FROM mail_messages
      WHERE workspace_id=$1 AND thread=x.thread AND seq>coalesce(s.read_seq,0)
        AND created_at>=x.since AND member_id<>$2) unseen ON true`,
    [ctx.workspaceId,ctx.memberId,JSON.stringify(result.map(r=>({
      room:r.info.room,thread:r.thread,since:r.group.me.since,
    }))),allowed]);
  const indexed=new Map(rows.rows.map(r=>[r.room,r]));
  for (const entry of result) {
    const r=indexed.get(entry.info.room);
    entry.revision=r.revision??0;
    entry.read=r.read_seq??0;
    entry.cleared=r.clear_seq??0;
    if (r.contact && entry.info.kind==='direct') entry.info.contact=true;
    entry.alerts=policy.quiet || r.muted ? 0 : r.alerts;
    Object.assign(entry.info,{unread:r.unread,muted:!!r.muted,pinned:!!r.pinned,lastText:r.body??'',
      ...(r.kind && {lastKind:r.kind}),lastSeq:r.seq??0,lastAt:r.created_at?.toISOString()??null});
  }
  return result;
}

export async function requireRoom(ctx:Context,key:unknown) {
  if (typeof key!=='string' || !/^[a-f0-9]{64}$/.test(key)) throw new NotFoundException();
  const [room]=await rooms(ctx,key);
  if (!room) throw new NotFoundException();
  return room;
}
