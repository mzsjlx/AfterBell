import { BadRequestException, ForbiddenException, HttpException, NotFoundException } from '@nestjs/common';
import { AcademicContext as Context, identifier, Input, numberIn, page } from './academic-context';
import { AuthError, digest } from './auth-store';
import { groupChoices } from './material-read';
import { save, text } from './paper-bank';
import { generateReply, modelMode } from './agent-model';
import { redactAgentText, resolveSource, sourceList } from './agent-source';

// An assistant can suggest a draft, never supply a URL, role or tool to execute.
// Every exposed choice is checked again against the current course on invocation.
export const tools = [
  ['courses','我的课程','query','', 'teacher student'],
  ['open','打开课程','navigation','groupId','teacher student'],
  ['ask','课程提问','draft','prompt,materialId/lessonId','teacher student'],
  ['outline','资料提纲','draft','prompt,materialId/lessonId','teacher student'],
  ['plan','复习清单','draft','prompt,recipientId','student'],
  ['explain','错题讲解','draft','prompt,recipientId','student'],
  ['hint','同问思路','draft','prompt,questionId','student'],
  ['quiz','拟一份练习','draft','prompt,materialId/lessonId','teacher'],
  ['review','批改建议','draft','prompt,recipientId','teacher'],
  ['paper','发放作业','approval','versionId,targets','teacher'],
  ['notice','班级通知','approval','groupId,body','teacher'],
  ['direct','定向私信','approval','groupId,body,memberIds','teacher'],
  ['finish','确认下课','approval','groupId,lessonId','teacher'],
  ['weekly','私有周报','schedule','groupId,timeZone,quota,expiresAt','teacher'],
].map(([name,title,level,parameters,roles])=>({name,title,level,parameters,roles:roles.split(' ')}));

export const agentReads=['context','history','result','sources','memory'];
export const agentWrites=['start','cancel','check','memory-save','memory-delete'];
const limit=30;
const owner=(ctx:Context)=>[ctx.workspaceId,ctx.memberId];
const conflict=(hint:string)=>new AuthError('AGENT_CHANGED',hint,409);
export function mode(ctx:Context) {
  const mode=modelMode();
  if (mode!=='model') return mode;
  // External processing is opt-in per school, never enabled implicitly for all tenants.
  const allowed=(process.env.AGENT_MODEL_WORKSPACES??'').split(',').map(x=>x.trim());
  return allowed.includes(ctx.workspaceId) ? mode : 'off';
}
function useTool(ctx:Context,kind:unknown) {
  const tool=tools.find(t=>t.name===kind && t.level==='draft');
  if (!tool || !tool.roles.includes(ctx.role)) throw new ForbiddenException();
  return tool.name;
}
async function group(ctx:Context,input:Input) {
  const id=identifier(input.groupId);
  const entries=await groupChoices(ctx);
  const current=entries.find(g=>g.id===id);
  if (!current) throw new NotFoundException();
  return current;
}
async function memory(ctx:Context) {
  const row=(await ctx.db.query('SELECT id,revision,body FROM agent_memories WHERE workspace_id=$1 AND member_id=$2',owner(ctx))).rows[0];
  return row??{revision:0,body:''};
}
async function changeMemory(ctx:Context,input:Input,remove:boolean) {
  const old=await memory(ctx);
  if (numberIn(input.revision,0,2147483646)!==old.revision || (input.id??undefined)!==old.id)
    throw conflict('记忆已更改，请重新读取。');
  if (remove) {
    if (!old.id) throw new NotFoundException();
    await ctx.db.query('DELETE FROM agent_memories WHERE id=$1',[old.id]);
    return {revision:0};
  }
  const body=text(input.body,500,true).trim();
  const {rows}=await ctx.db.query(`INSERT INTO agent_memories(workspace_id,member_id,body,revision)
    VALUES($1,$2,$3,1) ON CONFLICT(workspace_id,member_id) DO UPDATE
    SET body=excluded.body,revision=agent_memories.revision+1,updated_at=clock_timestamp() RETURNING id,revision`,
    [...owner(ctx),body]);
  return rows[0];
}

function reference(input:Input) {
  const ref:Input={};
  const keys=['materialId','lessonId','questionId','recipientId'].filter(k=>input[k]!=null);
  if (keys.length>1) throw new BadRequestException();
  for (const key of keys) ref[key]=identifier(input[key]);
  if (ref.materialId) ref.revision=numberIn(input.revision,1,2147483647);
  return ref;
}
async function remaining(ctx:Context) {
  const row=(await ctx.db.query(`SELECT count(*)::int AS used FROM agent_runs
    WHERE workspace_id=$1 AND member_id=$2 AND created_at>=now()-interval '24 hours'`,owner(ctx))).rows[0];
  return Math.max(0,limit-row.used);
}
export async function start(ctx:Context,input:Input,key:string) {
  const kind=useTool(ctx,input.kind);
  const current=await group(ctx,input);
  if (kind==='quiz' && !current.canPublish) throw new ForbiddenException();
  if (!await remaining(ctx)) throw new AuthError('AGENT_LIMIT','过去 24 小时的生成次数已用完。',429);
  const selected=mode(ctx);
  if (selected==='off') throw new AuthError('MODEL_DISABLED','本空间未启用生成，请使用手动操作。',409);
  const prompt=text(input.prompt,1500,true).trim();
  const ref=reference(input);
  const source=await resolveSource(ctx,current.id,kind,ref,true);
  if (source.lessonFiles) ref.lessonFiles=source.lessonFiles;
  const mem=await memory(ctx);
  const {rows:[{id}]}=await ctx.db.query(`INSERT INTO agent_runs
    (workspace_id,member_id,group_id,request_key,kind,source,fingerprint,prompt,state,mode)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,'running',$9) RETURNING id`,
    [...owner(ctx),current.id,key,kind,ref,source.fingerprint,prompt,selected]);
  const clean=async(s:string)=>selected==='model'?redactAgentText(ctx,s):s;
  return {id,memId:mem.id,revision:mem.revision,selected,actor:ctx.memberId,
    args:{kind,prompt:await clean(prompt),title:source.title,label:source.label,text:source.text,memory:await clean(mem.body)}};
}
type Job=Awaited<ReturnType<typeof start>>;
const duration='least(2147483647,greatest(0,extract(epoch FROM (clock_timestamp()-created_at))*1000))::int';
async function mark(ctx:Context,id:string,state:string) {
  await ctx.db.query(`UPDATE agent_runs SET state=$2,duration_ms=${duration}
    WHERE id=$1 AND state='running'`,[id,state]);
}
export async function processJob(job:Job,transaction:(fn:(ctx:Context)=>Promise<void>)=>Promise<void>) {
  // Model I/O stays outside the transaction. Check the session, source version
  // and memory again before publishing any draft, including after cancellation.
  try {
    const result=await generateReply(job.args);
    await transaction(async ctx=>{
      if (ctx.memberId!==job.actor) throw new ForbiddenException();
      const {row,source}=await verified(ctx,job.id);
      if (row.state!=='running') return;
      const mem=await memory(ctx);
      if (row.expired || mem.id!==job.memId || mem.revision!==job.revision ||
          job.selected!==mode(ctx) || result.mode!==job.selected) {
        await mark(ctx,job.id,'failed'); return;
      }
      const output:Input={answer:result.answer,checklist:result.checklist};
      if (row.kind==='quiz') {
        if (!result.questions?.length || !(await group(ctx,{groupId:row.group_id})).canPublish) throw new ForbiddenException();
        const ref=row.source;
        const draft=await save(ctx,{source:ref.materialId?'materials':ref.lessonId?'lesson':'manual',
          ...(ref.materialId?{materials:[{id:ref.materialId,revision:ref.revision,groupId:row.group_id}]}:{}),
          ...(source.lessonFiles && {materials:source.lessonFiles.map(({id,revision})=>({id,revision,groupId:row.group_id}))}),
          lessonId:ref.lessonId,title:source.title.replace(/[\x00-\x1f]/g,' ').trim().slice(0,88)+' · 小铃练习',
          questions:result.questions,revision:0,extension:false,minutes:0});
        output.paperId=draft.paperId;
        output.versionId=draft.versionId;
      }
      await ctx.db.query(`UPDATE agent_runs SET state='completed',output=$2,usage=$3,duration_ms=${duration}
        WHERE id=$1 AND state='running'`,[job.id,output,result.usage]);
    });
  } catch {
    await transaction(async ctx=>{ if(ctx.memberId===job.actor) await mark(ctx,job.id,'failed'); });
  }
}
async function verified(ctx:Context,id:string) {
  const {rows:[row]}=await ctx.db.query(`SELECT *, created_at<now()-interval '90 seconds' AS expired FROM agent_runs
    WHERE workspace_id=$1 AND member_id=$2 AND id=$3`,[...owner(ctx),id]);
  if (!row) throw new NotFoundException();
  useTool(ctx,row.kind);
  const current=await group(ctx,{groupId:row.group_id});
  if (row.kind==='quiz' && !current.canPublish) throw new NotFoundException();
  const source=await resolveSource(ctx,row.group_id,row.kind,row.source);
  if (source.fingerprint!==row.fingerprint) throw new NotFoundException();
  return {row,source};
}
async function view(ctx:Context,id:string,reading?:string) {
  const {row:r,source}=await verified(ctx,id);
  // Reading beside an existing answer must not record a new material open.
  if (reading && r.source.materialId!==reading) throw new NotFoundException();
  const state=r.state==='running' && r.expired?'failed':r.state;
  return {id:r.id,groupId:r.group_id,kind:r.kind,prompt:r.prompt,state,mode:r.mode,usage:r.usage,
    durationMs:r.duration_ms,createdAt:r.created_at,source:r.source,title:source.title,label:source.label,
    ...((r.source.recipientId || reading) && {original:source.text}),
    revision:r.revision,checked:r.checked,...(state==='completed'?r.output:{})};
}
async function history(ctx:Context,input:Input) {
  const {offset,limit,q}=page(input);
  const current=await group(ctx,input);
  const {rows}=await ctx.db.query(`SELECT id FROM agent_runs WHERE workspace_id=$1 AND member_id=$2 AND group_id=$3
    AND strpos(lower(prompt),lower($6))>0
    ORDER BY created_at DESC,id DESC OFFSET $4 LIMIT $5`,[...owner(ctx),current.id,offset,Math.min(limit,10)+1,q]);
  const more=rows.length>Math.min(limit,10);
  if (more) rows.pop();
  const items=[];
  for (const {id} of rows) {
    try { items.push(await view(ctx,id)); }
    catch(e) {
      if (!(e instanceof HttpException) || ![400,403,404,409].includes(e.getStatus())) throw e;
    }
  }
  return {items,more};
}

export async function agent(ctx:Context,action:string,input:Input,replay?:Input) {
  if (action==='context') return {groups:await groupChoices(ctx),mode:mode(ctx),remaining:await remaining(ctx),
    tools:tools.filter(t=>t.roles.includes(ctx.role))};
  if (action==='memory') return memory(ctx);
  if (action==='memory-save' || action==='memory-delete') return replay??changeMemory(ctx,input,action==='memory-delete');
  if (action==='sources') {
    const current=await group(ctx,input);
    const kind=useTool(ctx,input.kind);
    if (kind==='quiz' && !current.canPublish) throw new ForbiddenException();
    return sourceList(ctx,current.id,kind,input);
  }
  if (action==='history') return history(ctx,input);
  if (action==='result' || action==='start') return view(ctx,identifier(replay?.id??input.id),
    action==='result' && input.materialId!=null ? identifier(input.materialId) : undefined);
  if (action==='cancel') {
    const key=identifier(input.requestKey);
    const {rows:[job]}=await ctx.db.query('SELECT id FROM agent_runs WHERE request_key=$1 AND workspace_id=$2 AND member_id=$3',
      [key,...owner(ctx)]);
    if (!job) throw new NotFoundException();
    await mark(ctx,job.id,'cancelled');
    return {id:job.id};
  }
  if (action==='check') {
    const {row}=await verified(ctx,identifier(input.id));
    if (replay) return replay;
    if (row.state!=='completed' || row.revision!==input.revision) throw conflict('清单已更改，请重新读取。');
    if (!Array.isArray(input.checked)) throw new BadRequestException();
    const checked=[...new Set(input.checked.map(x=>numberIn(x,0,row.output.checklist.length-1)))];
    await ctx.db.query('UPDATE agent_runs SET checked=$2,revision=revision+1 WHERE id=$1',[row.id,checked]);
    return {id:row.id,revision:row.revision+1};
  }
  throw new NotFoundException();
}
