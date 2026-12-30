import { Controller, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiExtraModels, ApiHeader, ApiOkResponse, ApiOperation, ApiParam, ApiResponse,
  ApiTags, getSchemaPath } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ErrorDto } from './health';
import { AnswerImageDto, AssignmentDto, GeneratedQuestionsDto, PaperCatalogDto, PaperDto,
  PaperPreviewDto, StudentPaperDto, StudentTasksDto, TeacherQuestionDto, PaperMaterialRefDto } from './paper-types';
import { actions, PaperService } from './paper-service';

const responseTypes=[PaperCatalogDto,PaperDto,AssignmentDto,GeneratedQuestionsDto,PaperPreviewDto,StudentTasksDto,StudentPaperDto];
const uuid={type:'string',format:'uuid'};
const dateTime={type:'string',format:'date-time'};
const bool={type:'boolean'};
const quota={type:'integer',minimum:0,maximum:50};

@ApiTags('命题与练习')
@ApiHeader({name:'X-Workspace-Id',required:true})
@ApiHeader({name:'X-CSRF-Token',required:true})
@ApiHeader({name:'Idempotency-Key',required:false,description:'写入必传 UUID。相同操作重试时使用原值。'})
@ApiExtraModels(...responseTypes)
@ApiResponse({status:400,type:ErrorDto})
@ApiResponse({status:401,type:ErrorDto})
@ApiResponse({status:403,type:ErrorDto})
@ApiResponse({status:404,type:ErrorDto})
@ApiResponse({status:409,type:ErrorDto})
@ApiResponse({status:413,type:ErrorDto})
@Controller('papers')
export class PaperController {
  constructor(private readonly service:PaperService) {}

  @Post('image')
  @HttpCode(200)
  @ApiOperation({summary:'在本人题目或小问下保存一张答题图片'})
  @ApiConsumes('multipart/form-data')
  @ApiBody({schema:{type:'object',required:['meta','file'],properties:{
    meta:{type:'string',description:'JSON 包含 recipientId、questionId、part、extension，订正时含 attempt'},
    file:{type:'string',format:'binary',description:'JPEG 或 PNG，最多 5 MiB'}
  }}})
  @ApiOkResponse({type:AnswerImageDto})
  image(@Req() req:Request) { return this.service.image(req); }

  @Post('photo')
  @HttpCode(200)
  @ApiOperation({summary:'读取本人答题附件'})
  @ApiBody({schema:{type:'object',properties:{recipientId:uuid,fileId:uuid},required:['recipientId','fileId']}})
  @ApiOkResponse({content:{'image/png':{schema:{type:'string',format:'binary'}},'image/jpeg':{schema:{type:'string',format:'binary'}}}})
  async photo(@Req() req:Request,@Res() res:Response) {
    const {content,format}=await this.service.photo(req);
    res.set('X-Content-Type-Options','nosniff');
    res.set('Content-Disposition','attachment; filename="answer.'+(format==='png'?'png':'jpg')+'"');
    res.type(format==='png'?'image/png':'image/jpeg').send(content);
  }

  @Post(':action')
  @HttpCode(200)
  @ApiOperation({summary:'题库、整批发放、本人草稿与交卷',description:[
    'generate 生成供审阅的题目草稿，save 追加不可变版本。preview 核查班级名单，publish 原样提交目标和 token。',
    'tasks 和 view 读取本人练习，start 开始服务器计时。draft 仅发送修改的条目。submit 发送全部正式草稿的题号、小问和版本。',
    'tasks 可同时传 materialId、materialRevision 查当前可读资料关联的练习，班级资料还需传 groupId。',
    'generate 可用 counts 指定三种题型的数量，合计 1 至 50 题。单传 count 时仍按原模板生成简答题。',
    'paperType 仅标记用途。defaultDueAt 保存默认截止时间，发放后以各班 dueAt 为准。',
    '响应丢失时先 view 查回执。request 申请补交，decide 审批。'
  ].join(' ')})
  @ApiParam({name:'action',enum:actions})
  @ApiBody({schema:{type:'object',properties:{
    paperId:uuid,versionId:uuid,assignmentId:uuid,recipientId:uuid,groupId:uuid,lessonId:uuid,
    materialId:uuid,materialRevision:{type:'integer',minimum:1,maximum:2147483647},
    attempt:{type:'integer',minimum:0,description:'订正时传入最近一次已交卷的次数'},
    revision:{type:'integer',minimum:0},title:{type:'string',maxLength:120},focus:{type:'string',maxLength:500},
    source:{type:'string',enum:['manual','lesson','materials']},count:{type:'integer',minimum:1,maximum:50},
    counts:{type:'object',required:['choice','blank','text'],additionalProperties:false,
      properties:{choice:quota,blank:quota,text:quota}},
    paperType:{type:'string',enum:['homework','quiz','exam']},defaultDueAt:{...dateTime,nullable:true},
    minutes:{type:'integer',minimum:0,maximum:1440},extension:bool,
    materials:{type:'array',maxItems:100,items:{$ref:getSchemaPath(PaperMaterialRefDto)}},
    questions:{type:'array',maxItems:50,items:{$ref:getSchemaPath(TeacherQuestionDto)}},
    targets:{type:'array',maxItems:50,items:{type:'object',properties:{groupId:uuid,dueAt:dateTime}}},
    token:{type:'string'},entries:{type:'array',items:{type:'object',properties:{
      questionId:uuid,part:{type:'integer',minimum:0,maximum:12},extension:bool,revision:{type:'integer',minimum:0},
      body:{type:'string',maxLength:30000},fileIds:{type:'array',maxItems:6,items:uuid}
    }}},allowMissing:bool,reason:{type:'string',maxLength:300},approve:bool,extraUntil:dateTime
  }}})
  @ApiOkResponse({schema:{oneOf:responseTypes.map(model=>({$ref:getSchemaPath(model)}))}})
  handle(@Req() req:Request,@Param('action') action:string) { return this.service.handle(req,action); }
}
