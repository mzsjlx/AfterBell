import { Controller, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiExtraModels, ApiHeader, ApiOkResponse, ApiOperation, ApiParam, ApiProperty,
  ApiPropertyOptional, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import type { Request } from 'express';
import { ErrorDto } from './health';
import { LessonService, lessonPaths } from './lesson-service';
import { commands } from './lesson-write';
import { interactions } from './activity-write';

class ClassroomReplyDto {
  @ApiPropertyOptional({description:'首次参与时间，评价或修改回答不改变此时刻'}) createdAt?: string;
  @ApiProperty() id!: string;
  @ApiProperty() memberId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() revision!: number;
  @ApiProperty({ enum:['raised','withdrawn','approved','confirmed','answered'] }) status!: string;
  @ApiProperty() answer!: string;
  @ApiProperty() label!: string;
  @ApiProperty() points!: number;
}

class ClassroomRoundDto {
  @ApiProperty() id!: string;
  @ApiProperty() round!: number;
  @ApiProperty({ enum:['hand','quiz'] }) kind!: string;
  @ApiProperty() prompt!: string;
  @ApiProperty({ type:String,nullable:true }) closedAt!: string|null;
  @ApiProperty({ type:[ClassroomReplyDto],description:'学生只收到自己的记录' }) responses!: ClassroomReplyDto[];
  @ApiProperty() count!: number;
}

class PaceDto {
  @ApiProperty() round!: number;
  @ApiProperty() fast!: number;
  @ApiProperty() good!: number;
  @ApiProperty() slow!: number;
  @ApiProperty({ type:String,nullable:true,enum:['fast','good','slow'] }) mine!: string|null;
}

class ClassroomQuestionDto {
  @ApiPropertyOptional({description:'署名提问的提交时间，匿名提问不返回'}) createdAt?: string;
  @ApiProperty() id!: string;
  @ApiProperty() round!: number;
  @ApiProperty() body!: string;
  @ApiProperty() author!: string;
  @ApiProperty() anonymous!: boolean;
  @ApiProperty() resolved!: boolean;
  @ApiProperty() votes!: number;
  @ApiProperty() voted!: boolean;
  @ApiProperty() own!: boolean;
}

class RecapDto {
  @ApiProperty() summary!: string;
  @ApiProperty() kind!: string;
  @ApiProperty() revision!: number;
}

class ClassroomActivityDto {
  @ApiProperty({type:[ClassroomRoundDto]}) rounds!: ClassroomRoundDto[];
  @ApiProperty({type:[PaceDto]}) feedback!: PaceDto[];
  @ApiProperty({type:[ClassroomQuestionDto]}) questions!: ClassroomQuestionDto[];
  @ApiPropertyOptional({type:RecapDto}) recap?: RecapDto;
  @ApiProperty() saved!: boolean;
  @ApiProperty() score!: number;
}

const states = ['present','absent','pending','rejected'];
class LessonGroupDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() groupName!: string;
  @ApiPropertyOptional() room?: string;
  @ApiPropertyOptional() lectureNo?: number;
  @ApiPropertyOptional() lectureTitle?: string;
}
class AttendeeDto {
  @ApiProperty() memberId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() number!: string;
  @ApiProperty({enum:states}) status!: string;
}
class LessonSummaryDto {
  @ApiProperty({type:String,nullable:true}) kind!: string|null;
  @ApiProperty() saved!: boolean;
  @ApiProperty() id!: string;
  @ApiProperty() version!: number;
  @ApiProperty() eventId!: string;
  @ApiProperty() startedAt!: string;
  @ApiProperty({type:String,nullable:true}) endedAt!: string|null;
  @ApiProperty({type:String,nullable:true}) expiresAt!: string|null;
  @ApiProperty({type:[LessonGroupDto]}) groups!: LessonGroupDto[];
  @ApiProperty() total!: number;
  @ApiProperty() present!: number;
  @ApiPropertyOptional({type:String,nullable:true}) preview?: string|null;
  @ApiPropertyOptional({enum:states}) myStatus?: string;
  @ApiPropertyOptional() score?: number;
  @ApiPropertyOptional() materialCount?: number;
  @ApiPropertyOptional() taskCount?: number;
  @ApiPropertyOptional({type:Number,nullable:true,description:'同频百分比，无反馈时为 null'}) pacePercent?: number|null;
  @ApiPropertyOptional() unresolved?: number;
}
class LessonSnapshotDto extends LessonSummaryDto {
  @ApiPropertyOptional({type:String,nullable:true}) recapUpdatedAt?: string|null;
  @ApiProperty({type:ClassroomActivityDto}) activity!: ClassroomActivityDto;
  @ApiProperty() serverTime!: string;
  @ApiPropertyOptional({description:'教师在签到开放时可见'}) code?: string;
  @ApiPropertyOptional({type:[AttendeeDto],description:'只有开课教师可见'}) roster?: AttendeeDto[];
  @ApiPropertyOptional({enum:states,description:'学生本人状态'}) status?: string;
}
class LessonListDto {
  @ApiProperty({type:[LessonSummaryDto]}) items!: LessonSummaryDto[];
  @ApiProperty() total!: number;
  @ApiPropertyOptional() allCount?: number;
  @ApiPropertyOptional() savedCount?: number;
  @ApiPropertyOptional({description:'全部匹配课堂中未撤回的抢答参与次数'}) handCount?: number;
  @ApiPropertyOptional({description:'全部匹配课堂的待跟进疑问数'}) unresolvedCount?: number;
}

@ApiTags('课堂与出勤')
@ApiExtraModels(LessonListDto,LessonSnapshotDto)
@Controller('lessons')
export class LessonController {
  constructor(private readonly service: LessonService) {}

  @Post(':action')
  @HttpCode(200)
  @ApiOperation({summary:'已授权课次的开课、签到与更新',description:[
    'list 用 groupId 筛选，history=true 查已下课，可传 month、kind、savedOnly，q 按课程、班级、讲次、主题、日期或小结检索，ascending=true 按时间升序。detail 传 lessonId。',
    '学生查已下课时可传 journal=true，附小结节选、本人出勤与互动分、指定班或首个可见班的资料与练习数量。',
    '开课教师查已下课时可传 teaching=true，附开课时讲次、同频、待跟进疑问与符合筛选条件的统计。',
    'watch 传 lessonId 和已读 version，变更或约 4 秒后返回本身份最新快照，重连可直接续读。',
    'start 提交同一学期开课下的 groupIds，可选 kind 记录开课课型。check-in 传 lessonId、四位字符串 code。',
    'command 使用 lessonId、command。教师可提交原 version。approve、reject、mark 需 memberId，mark 另传 status。',
    'interact 传 lessonId、action。launch 使用 kind 和 prompt。raise、call、answer、collect 按 activityId 操作。',
    'withdraw、approve、confirm 和 evaluate 使用 responseId 与 revision。首次 answer 或 recap 传 revision=0。',
    'pace 指定 round。ask 提交 round、body 和 anonymous。vote、resolve 传 questionId。bookmark 传 saved。',
  ].join('\n')})
  @ApiParam({name:'action',enum:lessonPaths})
  @ApiHeader({name:'X-Workspace-Id',required:true})
  @ApiHeader({name:'X-CSRF-Token',required:true})
  @ApiHeader({name:'Idempotency-Key',required:false,description:'写入必传 UUID，同一会话内重试沿用原值。'})
  @ApiBody({schema:{type:'object',properties:{
    groupIds:{type:'array',items:{type:'string',format:'uuid'},minItems:1,maxItems:20},
    groupId:{type:'string',format:'uuid'},lessonId:{type:'string',format:'uuid'},
    version:{type:'integer',minimum:0},history:{type:'boolean'},limit:{type:'integer',minimum:1,maximum:100},
    offset:{type:'integer',minimum:0},code:{type:'string',pattern:'^[0-9]{4}$',writeOnly:true},
    command:{type:'string',enum:commands},memberId:{type:'string',format:'uuid'},status:{type:'string',enum:['present','absent']},
    action:{type:'string',enum:interactions},kind:{type:'string',maxLength:24},month:{type:'string',pattern:'^[0-9]{4}-(0[1-9]|1[0-2])$'},
    q:{type:'string',maxLength:80},ascending:{type:'boolean'},
    teaching:{type:'boolean'},journal:{type:'boolean'},savedOnly:{type:'boolean'},saved:{type:'boolean'},activityId:{type:'string',format:'uuid'},
    responseId:{type:'string',format:'uuid'},questionId:{type:'string',format:'uuid'},
    answer:{type:'string',maxLength:6000},prompt:{type:'string',maxLength:500},label:{type:'string',maxLength:60},
    points:{type:'integer',minimum:0,maximum:10},revision:{type:'integer',minimum:0},round:{type:'integer',minimum:0},
    pace:{type:'string',enum:['fast','good','slow']},body:{type:'string',maxLength:500},anonymous:{type:'boolean'},
    summary:{type:'string',maxLength:2000},
  }}})
  @ApiOkResponse({schema:{oneOf:[{$ref:getSchemaPath(LessonListDto)},{$ref:getSchemaPath(LessonSnapshotDto)}]}})
  @ApiResponse({status:400,type:ErrorDto})
  @ApiResponse({status:401,type:ErrorDto})
  @ApiResponse({status:403,type:ErrorDto})
  @ApiResponse({status:404,type:ErrorDto})
  @ApiResponse({status:409,type:ErrorDto})
  @ApiResponse({status:429,type:ErrorDto})
  handle(@Req() req: Request, @Param('action') action: string) {
    return this.service.handle(req,action);
  }
}
