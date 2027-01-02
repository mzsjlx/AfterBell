import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext as Context, identifier, Input, page } from './academic-context';
import { classes, type Class } from './mail-rooms';
import type { FeedPageDto } from './mail-types';
import { flag, text } from './paper-bank';

// A former member cannot use an old link to see or interact with a post, even
// after rejoining. Recheck both the author and reader on every load or retry.
async function visible(ctx:Context,group:Class,id:string) {
  const {rows:[post]}=await ctx.db.query(`
    SELECT member_id,link_id,parent_id,body FROM feed_posts
     WHERE workspace_id=$1 AND group_id=$2 AND id=$3 AND created_at>=$4`,
    [ctx.workspaceId,group.id,id,group.me.since]);
  if (!post || group.people.get(post.member_id)?.link!==post.link_id) throw new NotFoundException();
  return post;
}

async function root(ctx:Context,group:Class,id:string) {
  const post=await visible(ctx,group,id);
  if (post.parent_id || !post.body) throw new NotFoundException();
}

async function list(ctx:Context,groups:Class[],input:Input,parent:string|null):Promise<FeedPageDto> {
  const {offset,limit}=page(input);
  const scope=groups.map(g=>({gid:g.id,since:g.me.since,me:g.me.link,
    links:[...g.people.values()].map(p=>p.link)}));
  const {rows}=await ctx.db.query(`
    WITH scope AS (SELECT * FROM jsonb_to_recordset($2::jsonb)
      x(gid uuid,since timestamptz,me uuid,links uuid[])),
    posts AS (
      SELECT p.*,s.me,s.since,s.links
      FROM scope s JOIN feed_posts p ON p.group_id=s.gid AND p.workspace_id=$1
      WHERE p.parent_id IS NOT DISTINCT FROM $3::uuid AND p.body IS NOT NULL
        AND p.created_at>=s.since AND p.link_id=ANY(s.links)
      ORDER BY p.created_at DESC,p.id DESC LIMIT $4 OFFSET $5
    )
    SELECT p.id,p.group_id AS "groupId",p.member_id,p.body,p.created_at AS "createdAt",
      p.me=p.link_id AS mine,l.likes,l.liked,
      (SELECT count(*)::int FROM feed_posts r
       WHERE r.workspace_id=$1 AND r.group_id=p.group_id AND r.parent_id=p.id
         AND r.body IS NOT NULL AND r.link_id=ANY(p.links) AND r.created_at>=p.since) AS replies
    FROM posts p CROSS JOIN LATERAL (
      SELECT count(*)::int AS likes,coalesce(bool_or(a.link_id=p.me),false) AS liked
        FROM feed_likes a WHERE a.workspace_id=$1 AND a.post_id=p.id AND a.active AND a.link_id=ANY(p.links)
    ) l ORDER BY p.created_at DESC,p.id DESC`,[ctx.workspaceId,JSON.stringify(scope),parent,limit+1,offset]);
  const current=new Map(groups.map(g=>[g.id,g]));
  return {more:rows.length>limit,items:rows.slice(0,limit).map(({member_id,...row})=>({
    ...row,author:current.get(row.groupId)!.people.get(member_id)!.name,
  }))};
}

export async function feed(ctx:Context,action:string,input:Input,replay?:Input) {
  const groups=await classes(ctx);
  if (action==='message-feed' && input.groupId===undefined && input.parentId===undefined)
    return list(ctx,[...groups.values()],input,null);
  const group=groups.get(identifier(input.groupId));
  if (!group) throw new NotFoundException();
  const args=[ctx.workspaceId,group.id,ctx.memberId,group.me.link];
  const parent=input.parentId===undefined?null:identifier(input.parentId);
  if (parent) await root(ctx,group,parent);
  if (action==='message-feed') return list(ctx,[group],input,parent);
  if (action==='message-post') {
    if (replay) {
      const old=await visible(ctx,group,identifier(replay.id));
      if (old.member_id!==ctx.memberId) throw new NotFoundException();
      return replay;
    }
    const body=text(input.body,1000,true).trim();
    const {rows:[created]}=await ctx.db.query(`
      INSERT INTO feed_posts(workspace_id,group_id,member_id,link_id,parent_id,body)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,[...args,parent,body]);
    return {id:created.id};
  }
  const id=identifier(input.id);
  if (action==='message-like') {
    await root(ctx,group,id);
    if (replay) return replay;
    await ctx.db.query(`
      INSERT INTO feed_likes(workspace_id,group_id,member_id,link_id,post_id,active)
      VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT (workspace_id,post_id,link_id) DO UPDATE SET active=EXCLUDED.active`,
      [...args,id,flag(input.active)]);
    return {id};
  }
  if (action==='message-remove') {
    const post=await visible(ctx,group,id);
    if (post.member_id!==ctx.memberId) throw new ForbiddenException();
    if (replay) return replay;
    await ctx.db.query(`
      UPDATE feed_posts SET body=NULL WHERE workspace_id=$1 AND group_id=$2 AND member_id=$3 AND link_id=$4 AND id=$5`,
      [...args,id]);
    return {id};
  }
  throw new NotFoundException();
}
