import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { identifier } from './academic-context';
import { WorkspaceAccess } from './workspace-access';
import { download, listMaterials, materialDetail, optionalId, quiz, recordUse, retrieve } from './material-read';
import { readUpload } from './material-upload';
import { writeMaterial } from './material-write';

@Injectable()
export class MaterialService {
  constructor(private readonly access: WorkspaceAccess) {}

  async upload(req:Request) {
    const key = identifier(req.get('idempotency-key'));
    // No pool client, row lock or receipt is held while the browser sends bytes.
    const identity = await this.access.authorized(req,'check',async ctx=>{
      if (ctx.role==='student') throw new ForbiddenException();
      return [ctx.memberId,ctx.role];
    });
    const {input,file} = await readUpload(req);
    return this.access.authorized(req,'write',async ctx=>{
      if (ctx.memberId!==identity[0] || ctx.role!==identity[1]) throw new ForbiddenException();
      return writeMaterial(ctx,'upload',input,key,file);
    });
  }

  download(req:Request) {
    return this.access.authorized(req,'read',ctx=>download(ctx,this.access.json(req)));
  }

  handle(req:Request,action:string) {
    const input = this.access.json(req);
    const write = ['grant','withdraw','bookmark'].includes(action);
    return this.access.authorized(req,write?'write':'read',async ctx=>{
      switch (action) {
        case 'list': return listMaterials(ctx,input);
        case 'detail': {
          const item = await materialDetail(ctx,identifier(input.id),optionalId(input.groupId));
          await recordUse(ctx,'detail',[item]);
          return item;
        }
        case 'retrieve': return retrieve(ctx,input);
        case 'quiz': return quiz(ctx,input);
        default:
          if (!write) throw new NotFoundException();
          return writeMaterial(ctx,action,input,identifier(req.get('idempotency-key')));
      }
    });
  }
}
