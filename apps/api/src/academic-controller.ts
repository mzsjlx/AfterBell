import { Controller, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOkResponse, ApiOperation, ApiParam, ApiProperty,
  ApiResponse, ApiTags, ApiExtraModels, getSchemaPath } from '@nestjs/swagger';
import type { Request } from 'express';
import { AcademicService } from './academic-service';
import { ErrorDto } from './health';

export class TermDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() startsOn!: string;
  @ApiProperty() endsOn!: string;
  @ApiProperty() current!: boolean;
}
export class GroupDto {
  @ApiProperty() id!: string;
  @ApiProperty() courseId!: string;
  @ApiProperty() offeringId!: string;
  @ApiProperty() termId!: string;
  @ApiProperty() termName!: string;
  @ApiProperty() name!: string;
  @ApiProperty() groupName!: string;
  @ApiProperty({ type:String, nullable:true, description:'本班指定的授课日' }) lectureOn!: string | null;
  @ApiProperty({ type:Number, nullable:true }) lectureNo!: number | null;
  @ApiProperty({ type:String, nullable:true }) lectureTitle!: string | null;
  @ApiProperty({ type:String, nullable:true, description:'学期内指定授课日或按周课表计算的最近日期，上海时间' }) nextOn!: string | null;
  @ApiProperty() code!: string;
  @ApiProperty() room!: string;
  @ApiProperty() weekday!: number;
  @ApiProperty() startMin!: number;
  @ApiProperty() endMin!: number;
  @ApiProperty({ type: [String] }) teacherNames!: string[];
  @ApiProperty() memberCount!: number;
  @ApiProperty() canPublish!: boolean;
  @ApiProperty() canEdit!: boolean;
  @ApiProperty() scheduleVersion!: string;
  @ApiProperty() termProgress!: number;
  @ApiProperty() termCurrent!: boolean;
  @ApiProperty({ enum: ['approved','pending'] }) status!: 'approved' | 'pending';
}
export class CatalogDto {
  @ApiProperty({ required:false, description:'教师授课安排当前筛选的去重学生数' }) people?: number;
  @ApiProperty({ required:false }) offerings?: number;
  @ApiProperty({ type: [TermDto] }) terms!: TermDto[];
  @ApiProperty({ type: String, nullable: true }) termId!: string | null;
  @ApiProperty({ type: [GroupDto] }) items!: GroupDto[];
  @ApiProperty() total!: number;
  @ApiProperty() personal!: boolean;
}
export class StudentDto {
  @ApiProperty() memberId!: string;
  @ApiProperty() number!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) classId!: string | null;
  @ApiProperty({ type: String, nullable: true }) className!: string | null;
  @ApiProperty({ type: String, nullable: true }) major!: string | null;
  @ApiProperty({ type: String, nullable: true }) college!: string | null;
  @ApiProperty({ required:false }) attended?: number;
  @ApiProperty({ required:false }) meetings?: number;
  @ApiProperty({ required:false }) bonus?: number;
  @ApiProperty({ required:false, type:Number, nullable:true }) released?: number | null;
}
class ClassDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}
class RosterDto {
  @ApiProperty({ required:false, type:[Number] }) bands?: number[];
  @ApiProperty({ required:false, type:Number, nullable:true }) average?: number | null;
  @ApiProperty({ required:false }) groupName?: string;
  @ApiProperty({ type: [ClassDto] }) classes!: ClassDto[];
  @ApiProperty({ type: [StudentDto] }) items!: StudentDto[];
  @ApiProperty() total!: number;
}

const actions = {
  catalog: '我的课程，可传 termId、offeringId、q、offset、limit，教师可传 agenda=true 按最近授课日期查询并统计',
  schedule: '按周几、分钟排序的已授权课表，参数同 catalog',
  detail: '课程和教学班详情，传 groupId',
  members: '教师分页查询成员，传 groupId，可选 q、classId、sort、offset、limit，metrics 为 true 时返回出勤和已发布成绩，band 可筛选 0–4 分数段',
  member: '查询获授权班级中的一个成员，传 groupId 和 memberId',
  tool: '只读调用，name 为 list_my_courses 或 open_course，后者需要 groupId',
  create: '教师开课，传 code、name、groupName、room、weekday、startMin、endMin，可选 termId',
  edit: '主讲教师编辑教学班与授课安排，传 groupId、scheduleVersion、groupName、room、weekday、startMin、endMin。可另传 lectureOn (YYYY-MM-DD)、lectureNo、lectureTitle，省略保留原安排，日期传 null 清除本讲',
  invite: '任课教师签发一次性选课码，传 groupId',
  enroll: '使用选课码，传 invite',
  drop: '本人退课，传 groupId',
  'admin-overview': '本校组织、学期、班级、任教与邀请',
  'admin-preview': '预检教学班名单，传 groupId 与 rows，行内为 number 和 name',
  'admin-import': '确认预检，提交原数据和 version',
  'admin-assign': '指定任教教师，传 groupId、memberId、canPublish，可选 replaceId',
  'admin-review': '审核任教，传 id、status、canPublish',
  'admin-class': '建立行政班，传 college、major、name',
  'admin-term': '建立学期，传 name、startsOn、endsOn',
  'admin-invite': '邀请学校成员，传 name、number、role，可选 classId',
  'admin-revoke': '作废学校邀请，传 id',
};

@ApiTags('学校与课程')
@Controller('academic')
@ApiExtraModels(CatalogDto, GroupDto, RosterDto, StudentDto)
export class AcademicController {
  constructor(private readonly service: AcademicService) {}

  @Post(':action')
  @HttpCode(200)
  @ApiOperation({ summary: '当前会话的教务操作', description: Object.entries(actions)
    .map(([key, help]) => '- **' + key + '** ' + help).join('\n') })
  @ApiParam({ name: 'action', enum: Object.keys(actions) })
  @ApiHeader({ name: 'X-Workspace-Id', description: '当前空间。首次加入个人课程时可没有。' })
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiHeader({ name: 'Idempotency-Key', description: '写入必传。同一操作重试沿用同一 UUID。' })
  @ApiBody({ schema: { type: 'object', additionalProperties: true } })
  @ApiOkResponse({ schema: { anyOf: [
    ...[CatalogDto, GroupDto, RosterDto, StudentDto].map(type => ({ $ref: getSchemaPath(type) })),
    { type: 'object', additionalProperties: true, description: '学校管理结果或写入回执' },
  ] } })
  @ApiResponse({ status: 401, type: ErrorDto })
  @ApiResponse({ status: 403, type: ErrorDto })
  @ApiResponse({ status: 404, type: ErrorDto })
  @ApiResponse({ status: 409, type: ErrorDto })
  handle(@Req() req: Request, @Param('action') action: string) {
    return this.service.handle(req, action);
  }
}
