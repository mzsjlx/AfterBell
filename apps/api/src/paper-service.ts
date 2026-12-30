import { Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { AcademicContext as Context, identifier, Input } from './academic-context';
import { digest } from './auth-store';
import { WorkspaceAccess } from './workspace-access';
import { readUpload, Upload } from './material-upload';
import { conflict, generate, paper, save, teacher } from './paper-bank';
import { assignment, catalog, decide, preview, publish } from './paper-distribution';
import { drafts, image, photo, requestExtra, start, student, submit, tasks, view } from './paper-student';

export const actions=['catalog','paper','assignment','preview','generate','tasks','view','save','publish',
  'decide','start','draft','submit','request'];
const mutations=['save','publish','decide','start','draft','submit','request'];

async function write(ctx:Context,action:string,input:Input,key:string,file?:Upload) {
  if (['save','publish','decide'].includes(action)) teacher(ctx);
  else student(ctx);
  const {db,memberId,workspaceId}=ctx;
  const args=[workspaceId,memberId,key];
  const fingerprint=digest(JSON.stringify([ctx.role,action,input,file?.filename,file?.sha256]));
  const previous=(await db.query(`SELECT object_id,digest,details FROM paper_actions
    WHERE workspace_id=$1 AND member_id=$2 AND request_key=$3`,args)).rows[0];
  // Return a freshly authorized view, never cached answers or file bytes.
  if (previous) {
    if(previous.digest!==fingerprint) conflict('此请求已处理，请核对当前内容。');
    const id=previous.object_id;
    if (action==='save') return paper(ctx,id,true);
    if (action==='publish' || action==='decide') return assignment(ctx,id);
    const current=await view(ctx,id);
    return file?{fileId:previous.details.fileId}:current;
  }
  let result:unknown;
  let id:string;
  let details:object={};
  if (action==='save') {
    const saved=await save(ctx,input);
    id=saved.versionId;
    result=saved;
  } else if (action==='publish') {
    id=await publish(ctx,input);
    result=await assignment(ctx,id);
  } else if (action==='decide') {
    const decision=await decide(ctx,input);
    id=decision.assignmentId;
    details=decision.details;
    result=await assignment(ctx,id);
  } else {
    id=identifier(input.recipientId);
    if (file) details={fileId:await image(ctx,id,input,file)};
    else if (action==='start') await start(ctx,id);
    else if (action==='draft') await drafts(ctx,id,input);
    else if (action==='submit') await submit(ctx,id,input);
    else if (action==='request') details=await requestExtra(ctx,id,input);
    else throw new NotFoundException();
    result=file?details:await view(ctx,id);
  }
  await db.query(`INSERT INTO paper_actions(workspace_id,member_id,request_key,action,digest,object_id,details)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`,[...args,action,fingerprint,id,JSON.stringify(details)]);
  return result;
}

@Injectable()
export class PaperService {
  constructor(private readonly access:WorkspaceAccess) {}

  async image(req:Request) {
    const key=identifier(req.get('idempotency-key'));
    const member=await this.access.authorized(req,'check',async ctx=>{
      student(ctx);
      return ctx.memberId;
    });
    const {file,input}=await readUpload(req);
    return this.access.authorized(req,'write',async ctx=>{
      if (member!==ctx.memberId) throw new NotFoundException();
      return write(ctx,'image',input,key,file);
    });
  }

  photo(req:Request) {
    return this.access.authorized(req,'read',ctx=>photo(ctx,this.access.json(req)));
  }

  handle(req:Request,action:string) {
    if (!actions.includes(action)) throw new NotFoundException();
    const input=this.access.json(req);
    // Session validation serializes a single student's devices. Keep the
    // shared roster lock for independent students writing their own drafts.
    const mode=['save','publish','decide'].includes(action)?'write':'read';
    return this.access.authorized(req,mode,async ctx=>{
      if (mutations.includes(action)) return write(ctx,action,input,identifier(req.get('idempotency-key')));
      switch (action) {
        case 'catalog': return catalog(ctx,input);
        case 'paper': return paper(ctx,identifier(input.paperId));
        case 'generate': return generate(ctx,input);
        case 'preview': return preview(ctx,input);
        case 'assignment': return assignment(ctx,identifier(input.assignmentId));
        case 'tasks': return tasks(ctx,input);
        case 'view': return view(ctx,identifier(input.recipientId));
        default: throw new NotFoundException();
      }
    });
  }
}
