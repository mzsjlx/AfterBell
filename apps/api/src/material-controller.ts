import { Controller, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiExtraModels, ApiHeader, ApiOkResponse, ApiOperation, ApiParam, ApiProperty,
  ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ErrorDto } from './health';
import { MaterialService } from './material-service';

class MaterialItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() folder!: string;
  @ApiProperty() category!: string;
  @ApiProperty() filename!: string;
  @ApiProperty() format!: string;
  @ApiProperty() sha256!: string;
  @ApiProperty() byteSize!: number;
  @ApiProperty() updatedAt!: string;
  @ApiProperty() revision!: number;
  @ApiProperty({enum:['personal','course','school']}) library!: string;
  @ApiProperty({type:String,nullable:true}) groupId!: string|null;
  @ApiProperty({type:String,nullable:true}) lessonId!: string|null;
  @ApiProperty({type:String,nullable:true}) lessonAt!: string|null;
  @ApiProperty() saved!: boolean;
  @ApiProperty() manage!: boolean;
  @ApiProperty() download!: boolean;
  @ApiProperty() retrieve!: boolean;
  @ApiProperty() quiz!: boolean;
  @ApiProperty({required:false}) opened?: boolean;
  @ApiProperty({required:false}) sharedCount?: number;
  @ApiProperty({required:false}) viewerCount?: number;
  @ApiProperty({required:false}) audienceCount?: number;
}
class MaterialVersionDto {
  @ApiProperty() revision!: number;
  @ApiProperty() filename!: string;
  @ApiProperty() createdAt!: string;
}
class MaterialGrantDto {
  @ApiProperty({type:String,nullable:true}) groupId!: string|null;
  @ApiProperty() active!: boolean;
  @ApiProperty() download!: boolean;
  @ApiProperty() retrieve!: boolean;
  @ApiProperty() quiz!: boolean;
}
class MaterialDetailDto extends MaterialItemDto {
  @ApiProperty() body!: string;
  @ApiProperty() summary!: string;
  @ApiProperty({type:[MaterialGrantDto]}) grants!: MaterialGrantDto[];
  @ApiProperty({type:[MaterialVersionDto]}) versions!: MaterialVersionDto[];
}
class MaterialGroupDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() course!: string;
  @ApiProperty() canPublish!: boolean;
}
class MaterialLessonDto {
  @ApiProperty() id!: string;
  @ApiProperty() startedAt!: string;
}
class MaterialListDto {
  @ApiProperty({type:[MaterialItemDto]}) items!: MaterialItemDto[];
  @ApiProperty({required:false,type:[MaterialItemDto]}) recent?: MaterialItemDto[];
  @ApiProperty({required:false}) readTotal?: number;
  @ApiProperty({required:false,type:Object,additionalProperties:{type:'integer'}}) categoryCounts?: Record<string,number>;
  @ApiProperty() total!: number;
  @ApiProperty({type:[String]}) folders!: string[];
  @ApiProperty({type:[String]}) categories!: string[];
  @ApiProperty({type:[String]}) formats!: string[];
  @ApiProperty({type:[MaterialGroupDto]}) groups!: MaterialGroupDto[];
  @ApiProperty({type:[MaterialLessonDto]}) lessons!: MaterialLessonDto[];
  @ApiProperty() canUpload!: boolean;
}
class MaterialHitDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() revision!: number;
  @ApiProperty({type:String,nullable:true}) groupId!: string|null;
  @ApiProperty() excerpt!: string;
}
const reference = {id:{type:'string',format:'uuid'},revision:{type:'integer',minimum:1},
  groupId:{type:'string',format:'uuid',nullable:true}};

@ApiTags('教学资料')
@ApiExtraModels(MaterialDetailDto,MaterialListDto,MaterialHitDto)
@ApiHeader({name:'X-Workspace-Id',required:true})
@ApiHeader({name:'X-CSRF-Token',required:true})
@ApiHeader({name:'Idempotency-Key',required:false,description:'写入时传 UUID，重试复用同一个值。'})
@ApiResponse({status:400,type:ErrorDto})
@ApiResponse({status:401,type:ErrorDto})
@ApiResponse({status:403,type:ErrorDto})
@ApiResponse({status:404,type:ErrorDto})
@ApiResponse({status:409,type:ErrorDto})
@Controller('materials')
export class MaterialController {
  constructor(private readonly service:MaterialService) {}

  @Post('upload')
  @HttpCode(200)
  @ApiOperation({summary:'校验原件并建立资料或新版本',description:'单文件最多 12 MiB，每空间累计 512 MiB。UTF-8 txt/md、PDF、PNG、JPEG、DOCX、PPTX、XLSX。'})
  @ApiConsumes('multipart/form-data')
  @ApiBody({schema:{type:'object',required:['file','meta'],properties:{
    file:{type:'string',format:'binary'},meta:{type:'string',description:'JSON 字符串。必填 library、title、download、retrieve、quiz。可选 folder、category、body、summary。course 需 groupId，可选 lessonId。替换需 id、revision。'}
  }}})
  @ApiOkResponse({type:MaterialDetailDto})
  @ApiResponse({status:413,type:ErrorDto})
  upload(@Req() req:Request) { return this.service.upload(req); }

  @Post('download')
  @HttpCode(200)
  @ApiOperation({summary:'按当前班级授权下载指定版本原件'})
  @ApiBody({schema:{type:'object',properties:reference,required:['id','revision']}})
  @ApiOkResponse({content:{'application/octet-stream':{schema:{type:'string',format:'binary'}}}})
  async download(@Req() req:Request,@Res() res:Response) {
    const {filename,content} = await this.service.download(req);
    const encoded = encodeURIComponent(filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
    res.set('X-Content-Type-Options','nosniff');
    res.set('Content-Disposition',"attachment; filename*=UTF-8''"+encoded);
    res.type('application/octet-stream').send(content);
  }

  @Post(':action')
  @HttpCode(200)
  @ApiOperation({summary:'按资料来源查询、授权和撤回',description:'课程或班级分享需 groupId。grant 修改指定范围授权，withdraw 撤回所有范围。quiz 整批核对版本和命题权。retrieve 只检索授权正文。'})
  @ApiParam({name:'action',enum:['list','detail','bookmark','grant','withdraw','quiz','retrieve']})
  @ApiBody({schema:{type:'object',properties:{...reference,library:{type:'string',enum:['personal','course','school','tool']},
    lessonId:{type:'string',format:'uuid'},category:{type:'string'},folder:{type:'string'},format:{type:'string'},
    q:{type:'string'},limit:{type:'integer',minimum:1,maximum:50},offset:{type:'integer',minimum:0},savedOnly:{type:'boolean'},
    shelf:{type:'boolean'},categorySet:{type:'string',enum:['slides','practice']},
    orderBy:{type:'string',enum:['lesson','category','recent']},active:{type:'boolean'},download:{type:'boolean'},retrieve:{type:'boolean'},
    quiz:{type:'boolean'},saved:{type:'boolean'},items:{type:'array',maxItems:100,items:{type:'object',properties:reference}}
  }}})
  @ApiOkResponse({schema:{oneOf:[{$ref:getSchemaPath(MaterialListDto)},{$ref:getSchemaPath(MaterialDetailDto)},
    {type:'object',properties:{ok:{type:'boolean'}}},
    {type:'object',properties:{items:{type:'array',items:{oneOf:[{$ref:getSchemaPath(MaterialItemDto)},{$ref:getSchemaPath(MaterialHitDto)}]}}}}]}})
  handle(@Req() req:Request,@Param('action') action:string) { return this.service.handle(req,action); }
}
