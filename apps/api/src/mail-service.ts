import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext as Context, identifier, Input, label, numberIn, page } from './academic-context';
import { AuthError, digest } from './auth-store';
import { flag, teacher, text } from './paper-bank';
import { feed } from './mail-feed';
import { classes, directThread, requireRoom, roomKey, rooms, teamThread, type Room } from './mail-rooms';
import type { MailDetailDto, MailListDto, ReminderTargetDto } from './mail-types';

export const mailReads=['message-feed','message-list','message-detail','message-media','message-preview'];
export const mailWrites=['message-post','message-like','message-remove','message-team','message-send','message-update','message-remind'];

// Only structured notifications in the caller's current rooms. A text prefix
// or a mention never turns a chat message into an official notification.
async function notifications(ctx:Context,visible:Room[],input:Input) {
  const {q,offset,limit}=page(input);
  const scope=visible.filter(r=>r.info.lastSeq).map(r=>({
    room:r.info.room,thread:r.thread,since:r.group.me.since,cleared:r.cleared,seen:r.read,
  }));
  const {rows:[result]}=await ctx.db.query(`
    WITH notices AS (
      SELECT x.room,m.seq,m.kind,m.created_at AS "createdAt",left(m.body,160) AS preview,
        m.member_id=$2 AS mine,m.member_id<>$2 AND m.seq>x.seen AS unread
      FROM jsonb_to_recordset($3::jsonb) x(room text,thread text,since timestamptz,cleared int,seen int)
      JOIN mail_messages m ON m.thread=x.thread AND m.workspace_id=$1
      WHERE m.created_at>=x.since AND m.seq>x.cleared AND m.kind IN ('notice','lesson','task')
        AND strpos(lower(m.body),lower($4))>0
    ), selected AS (SELECT * FROM notices ORDER BY "createdAt" DESC,room,seq DESC OFFSET $5 LIMIT $6)
    SELECT (SELECT count(*)::int FROM notices) AS "notificationTotal",
      coalesce(jsonb_agg(selected ORDER BY "createdAt" DESC,room,seq DESC),'[]') AS notifications FROM selected`,
    [ctx.workspaceId,ctx.memberId,JSON.stringify(scope),q,offset,limit]);
  return result;
}

async function list(ctx:Context,input:Input):Promise<MailListDto> {
  const alertsOnly=flag(input.alertsOnly??false);
  const visible=await rooms(ctx);
  return {
    ...(!alertsOnly && flag(input.notifications??false) && await notifications(ctx,visible,input)),
    items:alertsOnly ? [] : visible.map(r=>r.info).sort((a,b)=>Number(b.pinned)-Number(a.pinned) ||
      (b.lastAt??'').localeCompare(a.lastAt??'') || a.title.localeCompare(b.title,'zh-CN')),
    alerts:visible.reduce((n,r)=>n+r.alerts,0),
    unread:visible.reduce((n,r)=>n+r.info.unread,0),
  };
}

async function detail(ctx:Context,entry:Room,input:Input):Promise<MailDetailDto> {
  const {q,offset,limit}=page(input);
  const focus=input.focusSeq===undefined ? null : numberIn(input.focusSeq,1,2147483647);
  const {thread,group,info:room,people,cleared}=entry;
  const {rows:[result]}=await ctx.db.query(`
    WITH visible AS (
      SELECT m.id,m.seq,m.member_id AS "senderId",m.body,m.kind,m.media_type AS "mediaType",m.created_at AS "createdAt",
        CASE WHEN m.member_id=$2 THEN NULL ELSE m.recipient_id END AS "recipientId",t.assignment_id AS "assignmentId"
      FROM mail_messages m LEFT JOIN assignment_recipients r ON r.id=m.recipient_id
        LEFT JOIN assignment_targets t ON t.id=r.target_id
      WHERE m.workspace_id=$1 AND m.thread=$3 AND m.seq>$4 AND m.created_at>=$5
        AND (NOT $6 OR m.kind<>'text' OR m.body ~ '^【[^】]{2,12}】.+')
        AND strpos(lower(m.body),lower($7))>0
    ), target AS (
      SELECT CASE WHEN $10::int IS NULL THEN $8::int
        WHEN EXISTS(SELECT FROM visible WHERE seq=$10) THEN
          (SELECT count(*)::int FROM visible WHERE seq>$10) / $9::int * $9
      END AS start
    ), selected AS (SELECT * FROM visible WHERE (SELECT start FROM target) IS NOT NULL
        ORDER BY seq DESC OFFSET (SELECT start FROM target) LIMIT $9)
    SELECT (SELECT count(*)::int FROM visible) AS total,
      (SELECT start FROM target) AS "offset",
      coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(selected)) ORDER BY seq),'[]') AS items FROM selected`,
    [ctx.workspaceId,ctx.memberId,thread,cleared,group.me.since,flag(input.shared??false),q,offset,limit,focus]);
  if (focus===null || result.offset===null) delete result.offset;
  const members=people.map(({memberId,name,role})=>({memberId,name,role}));
  const names=new Map(members.map(m=>[m.memberId,m.name]));
  for(const item of result.items) item.sender=names.get(item.senderId)??'原班级成员';
  return {room,members,...result};
}

async function createTeam(ctx:Context,input:Input,replay?:Input) {
  const group=(await classes(ctx)).get(identifier(input.groupId));
  if (!group) throw new NotFoundException();
  if (replay) { await requireRoom(ctx,replay.room); return replay; }
  if (!Array.isArray(input.memberIds) || !input.memberIds.length || input.memberIds.length>49)
    throw new BadRequestException();
  const ids=[ctx.memberId,...input.memberIds.map(identifier)];
  if (new Set(ids).size!==ids.length) throw new BadRequestException();
  const members=ids.map(id=>{
    const person=group.people.get(id);
    if (!person) throw new NotFoundException();
    return {member:id,link:person.link};
  });
  const {rows:[team]}=await ctx.db.query(`INSERT INTO mail_teams (workspace_id,member_id,group_id,title)
    VALUES ($1,$2,$3,$4) RETURNING id`,[ctx.workspaceId,ctx.memberId,group.id,label(input.title,30)]);
  await ctx.db.query(`INSERT INTO mail_participants(workspace_id,team_id,member_id,link_id)
    SELECT $1,$2,member,link FROM jsonb_to_recordset($3::jsonb) x(member uuid,link uuid)`,
    [ctx.workspaceId,team.id,JSON.stringify(members)]);
  return {room:roomKey(teamThread(team.id),group),seq:0};
}

async function update(ctx:Context,entry:Room,input:Input) {
  const {info,revision}=entry;
  if (['pinned','muted','readSeq','clearSeq','contact'].every(key=>input[key]===undefined)) throw new BadRequestException();
  if (input.contact!==undefined && info.kind!=='direct') throw new BadRequestException();
  const contact=input.contact===undefined?!!info.contact:flag(input.contact);
  const seq=(key:string)=>{
    if (input[key]===undefined) return 0;
    const value=numberIn(input[key],0,2147483647);
    if (value>Math.max(info.lastSeq,entry.cleared)) throw new BadRequestException();
    return value;
  };
  // Clear only the portion that the member actually saw when confirming.
  const cleared=Math.max(entry.cleared,seq('clearSeq'));
  const read=Math.max(entry.read,cleared,seq('readSeq'));
  const pinned=flag(input.pinned??info.pinned),muted=flag(input.muted??info.muted);
  if (read!==entry.read || cleared!==entry.cleared || pinned!==info.pinned || muted!==info.muted || contact!==!!info.contact)
    await ctx.db.query(`INSERT INTO mail_states(workspace_id,member_id,room,revision,read_seq,clear_seq,pinned,muted,contact)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[ctx.workspaceId,ctx.memberId,info.room,revision+1,read,cleared,pinned,muted,contact]);
  return {room:info.room,seq:read};
}

type Target = ReminderTargetDto & {groupId:string;memberId:string;title:string;submitted:boolean};
async function remind(ctx:Context,input:Input,send:boolean,replay?:Input) {
  teacher(ctx);
  const assignment=identifier(input.assignmentId);
  const groupId=input.groupId==null?null:identifier(input.groupId);
  const single=input.recipientId==null?null:identifier(input.recipientId);
  const {rows}=await ctx.db.query<Target>(`
    SELECT r.id AS "recipientId", r.member_id AS "memberId", t.group_id AS "groupId",
      g.name AS "group",d.name AS student,d.number,v.title,
      EXISTS (SELECT FROM submission_attempts s WHERE s.recipient_id=r.id) AS submitted
    FROM assignment_recipients r JOIN assignment_targets t ON r.target_id=t.id
      JOIN assignments a ON t.assignment_id=a.id JOIN paper_versions v ON a.version_id=v.id
      JOIN teaching_groups g ON g.id=t.group_id JOIN enrollments e ON e.id=r.enrollment_id
      JOIN academic_directory() d ON d.member_id=r.member_id AND d.role='student'
    WHERE r.workspace_id=$1 AND a.teacher_id=$2 AND a.id=$3 AND e.ended_at IS NULL AND e.started_at<=now()
      AND ($4::uuid IS NULL OR t.group_id=$4) AND ($5::uuid IS NULL OR r.id=$5)
      AND EXISTS (SELECT FROM teaching_assignments ta WHERE ta.group_id=t.group_id AND ta.member_id=$2
        AND ta.can_publish AND ta.status='approved' AND ta.ended_at IS NULL AND ta.started_at<=a.created_at)
    ORDER BY t.group_id,d.number,r.id`,[ctx.workspaceId,ctx.memberId,assignment,groupId,single]);
  if (!rows.length) throw new NotFoundException();
  const scope=digest(JSON.stringify(rows.map(r=>r.recipientId)));
  // A lost reply may be retried after submission. Return its count only if the
  // original membership scope is still authorized; never send the messages again.
  if (replay) {
    if (replay.scope!==scope) throw new ForbiddenException();
    return {sent:replay.sent,scope};
  }
  const missing=rows.filter(r=>!r.submitted);
  const items=missing.map(({recipientId,student,number,group})=>({recipientId,student,number,group}));
  const token=digest(JSON.stringify([ctx.workspaceId,ctx.memberId,assignment,groupId,single,scope,items]));
  if (!send) return {token,title:rows[0].title,items};
  if (!items.length || input.token!==token)
    throw new AuthError('REMINDER_CHANGED','未交名单已变化，请重新核对后再发送。',409);
  const groups=await classes(ctx);
  const recipients=missing.map(row=>{
    const group=groups.get(row.groupId);
    const peer=group?.people.get(row.memberId);
    if (!peer || !group) throw new ForbiddenException();
    return {thread:directThread(group,peer),gid:group.id,rid:row.recipientId};
  });
  await ctx.db.query(`INSERT INTO mail_messages(workspace_id,member_id,thread,seq,group_id,recipient_id,body,kind)
    SELECT $1,$2,x.thread,1+coalesce((SELECT max(m.seq) FROM mail_messages m
      WHERE m.workspace_id=$1 AND m.thread=x.thread),0),x.gid,x.rid,$4,'task'
    FROM jsonb_to_recordset($3::jsonb) x(thread text,gid uuid,rid uuid)`,
    [ctx.workspaceId,ctx.memberId,JSON.stringify(recipients),text(input.body,2000,true).trim()]);
  return {sent:items.length,scope};
}

async function attachment(ctx:Context,input:Input) {
  const {media,mediaType}=input;
  if (media===undefined && mediaType===undefined)
    return {body:text(input.body,2000,true).trim(),format:null,bytes:null};
  if (input.body!==undefined || (input.kind??'text')!=='text' || typeof media!=='string' ||
      media.length>699052 || typeof mediaType!=='string') throw new BadRequestException();
  const bytes=Buffer.from(media,'base64');
  if (bytes.length>524288 || bytes.length<16 || bytes.toString('base64')!==media) throw new BadRequestException();
  const {fileTypeFromBuffer}=await import('file-type');
  const ext=(await fileTypeFromBuffer(bytes).catch(()=>undefined))?.ext;
  const photo=mediaType==='image/jpeg' && ext==='jpg' && bytes.readUInt16BE(bytes.length-2)===0xffd9;
  const opus=bytes.subarray(0,4096).includes('OpusHead');
  const voice=(mediaType==='audio/webm' && ext==='webm' && opus) ||
    (mediaType==='audio/ogg' && ext==='opus' && opus) ||
    (mediaType==='audio/mp4' && (ext==='mp4'||ext==='m4a') && bytes.includes('soun'));
  if (!photo && !voice) throw new BadRequestException();
  // The workspace write lock also serializes quota checks across senders.
  const {rows:[usage]}=await ctx.db.query(`SELECT sum(octet_length(media)) AS total
    FROM mail_messages WHERE workspace_id=$1 AND media_type IS NOT NULL`,[ctx.workspaceId]);
  if (Number(usage.total)+bytes.length>512*1024*1024)
    throw new AuthError('FILE_LIMIT','聊天附件空间不足，请联系管理员。',413);
  return {body:photo?'[图片]':'[语音]',format:mediaType,bytes};
}

export async function mail(ctx:Context,action:string,input:Input,replay?:Input) {
  if (['message-feed','message-post','message-like','message-remove'].includes(action)) return feed(ctx,action,input,replay);
  if (action==='message-list') return list(ctx,input);
  if (action==='message-team') return createTeam(ctx,input,replay);
  if (action==='message-remind' || action==='message-preview') return remind(ctx,input,action==='message-remind',replay);
  const entry=await requireRoom(ctx,input.room);
  if (action==='message-detail') return detail(ctx,entry,input);
  const {info,group,thread}=entry;
  if (action==='message-media') {
    const {rows:[file]}=await ctx.db.query(`SELECT media_type,media FROM mail_messages
      WHERE workspace_id=$1 AND thread=$2 AND id=$3 AND seq>$4 AND created_at>=$5 AND media_type IS NOT NULL`,
      [ctx.workspaceId,thread,identifier(input.id),entry.cleared,group.me.since]);
    if (!file) throw new NotFoundException();
    return {mediaType:file.media_type as string,media:(file.media as Buffer).toString('base64')};
  }
  if (action==='message-update') return replay??update(ctx,entry,input);
  if (action!=='message-send') throw new NotFoundException();
  const kind=input.kind??'text';
  if (!['text','lesson','notice'].includes(String(kind)) || typeof kind!=='string') throw new BadRequestException();
  if (kind!=='text' && (info.kind!=='class' || ctx.role!=='teacher' || !group.me.publish))
    throw new ForbiddenException();
  if (replay) return replay;
  const {body,format,bytes}=await attachment(ctx,input);
  const {rows:[row]}=await ctx.db.query(`INSERT INTO mail_messages(workspace_id,member_id,thread,seq,group_id,body,kind,media_type,media)
    SELECT $1,$2,$3,coalesce(max(seq),0)+1,$4,$5,$6,$7,$8 FROM mail_messages WHERE workspace_id=$1 AND thread=$3
    RETURNING seq`,[ctx.workspaceId,ctx.memberId,thread,group.id,body,kind,format,bytes]);
  return {room:info.room,seq:row.seq};
}
