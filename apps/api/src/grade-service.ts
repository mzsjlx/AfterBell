import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { AcademicContext, identifier, Input, numberIn } from './academic-context';
import { digest } from './auth-store';
import { WorkspaceAccess } from './workspace-access';
import { conflict, flag } from './paper-bank';
import { attachment, batch, detail, review, reviewProgress, roster } from './grade-review';
import { ledger } from './grade-ledger';
import { personalMaterialCount } from './material-read';

const reads=['summary','roster','detail','preferences','ledger'];
const writes=['precheck','review','batch','preference','rule','record','release','export'];
export const gradeActions=[...reads,...writes];

async function preferences(ctx:AcademicContext,input?:Input) {
  const {db,workspaceId,memberId,role}=ctx;
  if (role!=='teacher' && role!=='student') throw new ForbiddenException();
  const prev=(await db.query(`SELECT revision,study_minutes AS "studyMinutes",assist FROM grade_preferences
    WHERE workspace_id=$1 AND member_id=$2 ORDER BY revision DESC LIMIT 1`,[workspaceId,memberId])).rows[0]
    ?? {revision:0,studyMinutes:30,assist:false};
  if (!input) return prev;
  if (input.revision!==prev.revision) conflict('偏好已更改，请刷新后再试。');
  const next={revision:prev.revision+1,studyMinutes:role==='student'?numberIn(input.studyMinutes,0,600):prev.studyMinutes,
    assist:role==='teacher'?flag(input.assist):prev.assist};
  await db.query(`INSERT INTO grade_preferences(workspace_id,member_id,revision,study_minutes,assist)
    VALUES ($1,$2,$3,$4,$5)`,[workspaceId,memberId,next.revision,next.studyMinutes,next.assist]);
  return next;
}

async function write(ctx:AcademicContext,action:string,input:Input,key:string) {
  const {db,workspaceId,memberId}=ctx;
  const args=[workspaceId,memberId,key];
  const hash=digest(JSON.stringify([ctx.role,action,input]));
  const old=(await db.query(`SELECT digest,result FROM grade_actions
    WHERE workspace_id=$1 AND member_id=$2 AND request_key=$3`,args)).rows[0];
  if (old && old.digest!==hash) conflict('请求已经处理，请重新核对本次内容。');
  // Always re-read with current permissions. Retain only batch IDs and skip reasons.
  let result;
  if (action==='batch') result=await batch(ctx,input,old?.result);
  else if (action==='preference') result=await preferences(ctx,old?undefined:input);
  else if (action==='precheck'|| action==='review') {
    if (ctx.role!=='teacher') throw new ForbiddenException();
    result=old?await detail(ctx,identifier(input.recipientId)):await review(ctx,input,action==='precheck');
  } else {
    if (ctx.role!=='teacher') throw new ForbiddenException();
    result=old && action!=='export' ? await ledger(ctx,'ledger',{groupId:input.groupId})
      :await ledger(ctx,action,input,!!old);
  }
  if (!old) await db.query(`INSERT INTO grade_actions(workspace_id,member_id,request_key,action,digest,result)
    VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,[...args,action,hash,JSON.stringify(action==='batch'?result:{})]);
  return result;
}

@Injectable()
export class GradeService {
  constructor(private readonly access: WorkspaceAccess) {}
  photo(req:Request) {
    return this.access.authorized(req,'read',ctx=>attachment(ctx,this.access.json(req)));
  }
  handle(req:Request,action:string) {
    if (!gradeActions.includes(action)) throw new NotFoundException();
    const input=this.access.json(req);
    const mutate=writes.includes(action);
    return this.access.authorized(req,mutate?'write':'read',async ctx=>{
      if (mutate) return write(ctx,action,input,identifier(req.get('idempotency-key')));
      if (action==='summary') {
        return {...await reviewProgress(ctx,input),personalMaterials:await personalMaterialCount(ctx)};
      }
      if (action==='roster') return roster(ctx,input);
      if (action==='preferences') return preferences(ctx);
      if (action==='detail') return detail(ctx,identifier(input.recipientId));
      return ledger(ctx,'ledger',input);
    });
  }
}
