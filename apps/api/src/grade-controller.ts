import { Controller, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { ApiBody, ApiExtraModels, ApiHeader, ApiOkResponse, ApiOperation, ApiParam, ApiProperty, ApiResponse,
  ApiTags, getSchemaPath } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ErrorDto } from './health';
import { GradeService, gradeActions } from './grade-service';
import { GradePreferenceDto, ReviewBatchDto, ReviewDetailDto, ReviewMarkDto, ReviewRosterDto } from './grade-types';
import { LedgerDto, LedgerValuesDto, LedgerWeightsDto } from './grade-ledger-types';

class AssignmentProgressDto {
  @ApiProperty() assignmentId!:string;
  @ApiProperty() title!:string;
  @ApiProperty() submitted!:number;
  @ApiProperty() assigned!:number;
  @ApiProperty() pending!:number;
  @ApiProperty() returned!:number;
}
class DashboardProgressDto extends AssignmentProgressDto {
  @ApiProperty() groupId!:string;
  @ApiProperty() name!:string;
  @ApiProperty() course!:string;
  @ApiProperty({format:'date-time',description:'该教学班的发放截止时间，不含个人补交延期。'}) dueAt!:string;
}
class ClassProgressDto {
  @ApiProperty() groupId!:string;
  @ApiProperty({minimum:0}) pending!:number;
}
class SummaryDto {
  @ApiProperty({required:false,type:[DashboardProgressDto],maxItems:5}) dashboard?:DashboardProgressDto[];
  @ApiProperty({required:false,description:'当前至少有一个具备批阅权限的教学班。'}) dashboardCanReview?:boolean;
  @ApiProperty({required:false,type:[ClassProgressDto]}) classes?:ClassProgressDto[];
  @ApiProperty({minimum:0}) pending!:number;
  @ApiProperty({minimum:0}) personalMaterials!:number;
  @ApiProperty({required:false,type:[AssignmentProgressDto]}) recent?:AssignmentProgressDto[];
  @ApiProperty({required:false}) groupPending?:number;
  @ApiProperty({required:false}) groupAssigned?:number;
  @ApiProperty({required:false}) groupSubmitted?:number;
  @ApiProperty({required:false}) groupAssignments?:number;
}
const responseTypes=[SummaryDto,GradePreferenceDto,ReviewBatchDto,ReviewDetailDto,ReviewRosterDto,LedgerDto];
const uuid={type:'string',format:'uuid'};
const revision={type:'integer',minimum:0};

@ApiTags('批阅与成绩')
@ApiHeader({name:'X-Workspace-Id',required:true})
@ApiHeader({name:'X-CSRF-Token',required:true})
@ApiHeader({name:'Idempotency-Key',required:false,description:'写请求使用 UUID，重试沿用原请求号。'})
@ApiExtraModels(...responseTypes)
@ApiResponse({status:400,type:ErrorDto})
@ApiResponse({status:401,type:ErrorDto})
@ApiResponse({status:403,type:ErrorDto})
@ApiResponse({status:404,type:ErrorDto})
@ApiResponse({status:409,type:ErrorDto})
@Controller('grades')
export class GradeController {
  constructor(private readonly service:GradeService) {}

  @Post('photo')
  @HttpCode(200)
  @ApiOperation({summary:'读取指定交卷版本实际提交的图片'})
  @ApiBody({schema:{type:'object',properties:{recipientId:uuid,submissionId:uuid,fileId:uuid},
    required:['recipientId','submissionId','fileId']}})
  @ApiOkResponse({content:{'image/png':{schema:{type:'string',format:'binary'}},'image/jpeg':{schema:{type:'string',format:'binary'}}}})
  async photo(@Req() req:Request,@Res() res:Response) {
    const {content,format}=await this.service.photo(req);
    res.set('X-Content-Type-Options','nosniff');
    res.set('Content-Disposition','attachment; filename="answer.'+(format==='png'?'png':'jpg')+'"');
    res.type(format==='png'?'image/png':'image/jpeg').send(content);
  }

  @Post(':action')
  @HttpCode(200)
  @ApiOperation({summary:'逐题复核、退回订正、成绩台账与导出',description:[
    'summary 返回本人待过目数、资料数。传 groupId 时附该班本人可批阅作业的统计和最近三项。传 byGroup=true 时仅附按班待复核数，不返回学生信息。',
    'summary 单独传 dashboard=true 时附跨班批阅进度和当前批阅权限。按作业与教学班分行，有待过目的优先，其次按发放时间倒序，最多五行。待过目总数包含所有可见任务。',
    'roster 查询批阅范围。detail 按接收记录读取历次提交和可见反馈。',
    'precheck 进行客观题核对。review 按提交编号与批阅版本写入。batch 默认只处理 AI 初审。',
    'ledger 读取台账和校验凭据。rule、record、release 与 export 写入前重查范围、规则和版本。',
    'preferences、preference 分别读取与更新教学偏好，不修改历史成绩。'
  ].join(' ')})
  @ApiParam({name:'action',enum:gradeActions})
  @ApiBody({schema:{type:'object',properties:{
    questions:{type:'boolean',description:'仅教师查看本人已结束且仍有权限的课堂疑问，不返回提问者。'},
    metrics:{type:'boolean',description:'教师成绩分布与当期出勤，分段仅统计已发布或已更正的总评。'},
    classId:uuid,band:{type:'integer',minimum:0,maximum:4},gradeOrder:{type:'string',enum:['name','number','high','low','bonus']},
    learning:{type:'boolean',description:'学生本人学情。无班级时仅列各班已发布总评，有班级时附本班出勤。'},
    groupId:uuid,byGroup:{type:'boolean'},dashboard:{type:'boolean'},assignmentId:uuid,recipientId:uuid,submissionId:uuid,revision,memberId:uuid,
    memberIds:{type:'array',items:uuid},source:{type:'string',enum:['ai','objective']},
    items:{type:'array',maxItems:500,items:{type:'object',properties:{recipientId:uuid,submissionId:uuid,revision}}},
    state:{type:'string',enum:['draft','returned','confirmed','published','corrected']},
    marks:{type:'array',items:{$ref:getSchemaPath(ReviewMarkDto)}},feedback:{type:'string',maxLength:2000},
    reason:{type:'string'},returnUntil:{type:'string',format:'date-time'},revealAnswers:{type:'boolean'},
    token:{type:'string'},q:{type:'string'},status:{type:'string'},format:{type:'string',enum:['csv','print']},
    offset:revision,limit:{type:'integer'},weights:{$ref:getSchemaPath(LedgerWeightsDto)},
    values:{$ref:getSchemaPath(LedgerValuesDto)},confirmed:{type:'boolean'},
    assist:{type:'boolean'},studyMinutes:{type:'integer',minimum:0,maximum:600}
  }}})
  @ApiOkResponse({schema:{oneOf:responseTypes.map(model=>({$ref:getSchemaPath(model)}))}})
  handle(@Req() req:Request,@Param('action') action:string) { return this.service.handle(req,action); }
}
