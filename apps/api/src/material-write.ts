import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext, identifier, Input, label, numberIn } from './academic-context';
import { AuthError, digest } from './auth-store';
import { materialDetail, optionalId, publisher } from './material-read';
import { Upload, workspaceQuota } from './material-upload';

function checkRevision(actual:number, value:unknown) {
  if (numberIn(value,1,2147483647)!==actual) throw new ConflictException();
}
function flag(value:unknown) {
  if (typeof value!=='boolean') throw new BadRequestException();
  return value;
}
function optional(value:unknown,max:number) {
  return value == null || value==='' ? '' : label(value,max);
}
function prose(value:unknown,max:number) {
  if (value == null) return '';
  if (typeof value!=='string' || value.length>max || value.includes('\0')) throw new BadRequestException();
  return value.trim();
}

async function mainRecord(ctx:AcademicContext,id:string) {
  const item = (await ctx.db.query(`SELECT group_id FROM materials WHERE workspace_id=$1 AND id=$2 AND NOT withdrawn`,
    [ctx.workspaceId,id])).rows[0];
  if (!item) throw new NotFoundException();
  const detail = await materialDetail(ctx,id,item.group_id);
  if (!detail.manage) throw new ForbiddenException();
  return detail;
}

async function setGrant(ctx:AcademicContext,id:string,group:string|null,input:Input,active:boolean) {
  await ctx.db.query(`INSERT INTO resource_grants(workspace_id,material_id,group_id,active,download,retrieve,quiz)
    VALUES ($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT (workspace_id,material_id,group_id) DO UPDATE SET active=excluded.active,
    download=excluded.download,retrieve=excluded.retrieve,quiz=excluded.quiz,updated_at=clock_timestamp()`,
    [ctx.workspaceId,id,group,active,active && flag(input.download),active && flag(input.retrieve),active && flag(input.quiz)]);
}

async function saveFile(ctx:AcademicContext, input:Input, file:Upload) {
  const {db,memberId,workspaceId,role} = ctx;
  const group = optionalId(input.groupId);
  const lesson = optionalId(input.lessonId);
  const library = input.library;
  if (library==='course') {
    if (!group) throw new BadRequestException();
    await publisher(ctx,group);
    if (lesson && !(await db.query('SELECT FROM lesson_groups WHERE lesson_id=$1 AND group_id=$2',[lesson,group])).rowCount)
      throw new NotFoundException();
  } else {
    if (lesson || group) throw new BadRequestException();
    if (!(library==='school' && role==='admin' && !ctx.personal || library==='personal' && role==='teacher'))
      throw new ForbiddenException();
  }
  const title = label(input.title,120);
  const folder = optional(input.folder,60);
  const category = optional(input.category,40);
  const body = file.text ?? prose(input.body,60000);
  const summary = prose(input.summary,1000);
  let id = optionalId(input.id);
  let revision = 1;
  if (id) {
    const existing = await mainRecord(ctx,id);
    if (existing.library!==library || existing.groupId!==group) throw new ForbiddenException();
    checkRevision(existing.revision,input.revision);
    revision = existing.revision+1;
  } else if (input.revision!=null && input.revision!==0) throw new BadRequestException();
  const used = (await db.query('SELECT coalesce(sum(byte_size),0) AS used FROM files WHERE workspace_id=$1',
    [workspaceId])).rows[0].used;
  if (Number(used)+file.content.length>workspaceQuota)
    throw new AuthError('MATERIAL_QUOTA','当前空间的文件已达 512 MiB 上限。',413);

  // Immutable originals, version, catalog entry, grant and receipt all commit
  // together. Any constraint, permission or quota error rolls back the lot.
  const object = (await db.query(`INSERT INTO files(workspace_id,owner_id,filename,format,byte_size,sha256,content)
    VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [workspaceId,memberId,file.filename,file.format,file.content.length,file.sha256,file.content])).rows[0];
  if (id) {
    await db.query(`UPDATE materials SET title=$2,folder=$3,category=$4,revision=$5,lesson_id=$6,
      updated_at=clock_timestamp() WHERE id=$1`,[id,title,folder,category,revision,lesson]);
  } else {
    id = (await db.query(`INSERT INTO materials(workspace_id,owner_id,library,group_id,lesson_id,title,folder,category)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [workspaceId,memberId,library,group,lesson,title,folder,category])).rows[0].id as string;
  }
  await db.query(`INSERT INTO resource_versions(workspace_id,material_id,revision,file_id,body,summary)
    VALUES ($1,$2,$3,$4,$5,$6)`,[workspaceId,id,revision,object.id,body,summary]);
  await setGrant(ctx,id,group,input,true);
  return {id,revision,group};
}

async function mutate(ctx:AcademicContext,action:string,input:Input,file?:Upload) {
  if (file) return saveFile(ctx,input,file);
  const id = identifier(input.id);
  const group = optionalId(input.groupId);
  if (action==='bookmark') {
    const {revision} = await materialDetail(ctx,id,group);
    await ctx.db.query(`INSERT INTO material_bookmarks(workspace_id,member_id,material_id,saved)
      VALUES ($1,$2,$3,$4) ON CONFLICT (workspace_id,member_id,material_id) DO UPDATE SET saved=excluded.saved`,
      [ctx.workspaceId,ctx.memberId,id,flag(input.saved)]);
    return { id,revision,group };
  }
  const original = await mainRecord(ctx,id);
  const { revision, library, groupId } = original;
  checkRevision(revision,input.revision);
  if (action==='withdraw') {
    await ctx.db.query('UPDATE materials SET withdrawn=true,updated_at=clock_timestamp() WHERE id=$1',[id]);
    await ctx.db.query(`UPDATE resource_grants SET active=false,download=false,retrieve=false,quiz=false,
      updated_at=clock_timestamp() WHERE material_id=$1`,[id]);
  } else if (action==='grant') {
    const active = flag(input.active);
    if (group && library==='personal') {
      if (active) await publisher(ctx,group);
      else if (!original.grants.some((g:{groupId:string|null})=>g.groupId===group)) throw new NotFoundException();
    } else if (!active || group!==groupId) throw new ForbiddenException();
    await setGrant(ctx,id,group,input,active);
    await ctx.db.query('UPDATE materials SET updated_at=clock_timestamp() WHERE id=$1',[id]);
  } else throw new NotFoundException();
  return { id,revision,group:groupId };
}

export async function writeMaterial(ctx:AcademicContext,action:string,input:Input,key:string,file?:Upload) {
  const {db,workspaceId,memberId,role} = ctx;
  const fingerprint = digest(JSON.stringify([role,action,Object.entries(input).sort(([a],[b])=>a.localeCompare(b)),
    file?.filename,file?.sha256]));
  const args = [workspaceId,memberId,key];
  const prior = (await db.query(`SELECT digest,material_id FROM material_actions
    WHERE workspace_id=$1 AND member_id=$2 AND request_key=$3`,args)).rows[0];
  if (prior) {
    if (prior.digest!==fingerprint) throw new ConflictException();
    if (action==='withdraw') return {ok:true};
    // Receipts contain no reusable content. Re-read under the current grant.
    if (action==='bookmark') return materialDetail(ctx,prior.material_id,optionalId(input.groupId));
    return mainRecord(ctx,prior.material_id);
  }
  const result = await mutate(ctx,action,input,file);
  await db.query(`INSERT INTO material_actions(workspace_id,member_id,request_key,action,digest,material_id,revision)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`,[...args,action,fingerprint,result.id,result.revision]);
  if (action==='withdraw') return {ok:true};
  return materialDetail(ctx,result.id,result.group);
}
