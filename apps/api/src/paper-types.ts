import { ApiProperty } from '@nestjs/swagger';

export class PaperMaterialRefDto {
  @ApiProperty({type:String}) id!: string;
  @ApiProperty({type:Number}) revision!: number;
  @ApiProperty({type:String,required:false}) groupId?: string;
}

export class PaperQuestionDto {
  @ApiProperty({type:String,enum:['rc'],required:false}) diagram?: 'rc';
  @ApiProperty({type:String,required:false,maxLength:80}) chapter?: string;
  @ApiProperty({type:String,required:false,maxLength:80}) knowledge?: string;
  @ApiProperty({type:String}) id!: string;
  @ApiProperty({type:String,enum:['choice','blank','text']}) kind!: 'choice'|'blank'|'text';
  @ApiProperty({type:String}) prompt!: string;
  @ApiProperty({type:[String]}) options!: string[];
  @ApiProperty({type:[String]}) parts!: string[];
  @ApiProperty({type:Number}) points!: number;
  @ApiProperty({type:String}) extension!: string;
}

export class TeacherQuestionDto extends PaperQuestionDto {
  @ApiProperty({type:String}) answer!: string;
  @ApiProperty({type:String}) rubric!: string;
}

export class PaperInfoDto {
  @ApiProperty({type:String,enum:['homework','quiz','exam'],required:false}) paperType?: 'homework'|'quiz'|'exam';
  @ApiProperty({type:String,format:'date-time',required:false,nullable:true}) defaultDueAt?: string|null;
  @ApiProperty({type:String}) paperId!: string;
  @ApiProperty({type:String}) versionId!: string;
  @ApiProperty({type:Number}) revision!: number;
  @ApiProperty({type:String,enum:['manual','lesson','materials']}) source!: 'manual'|'lesson'|'materials';
  @ApiProperty({type:String}) title!: string;
  @ApiProperty({type:String,nullable:true}) lessonId!: string|null;
  @ApiProperty({type:Number}) minutes!: number;
  @ApiProperty({type:Boolean}) extension!: boolean;
  @ApiProperty({type:Number}) count!: number;
  @ApiProperty({type:String}) createdAt!: string;
  @ApiProperty({type:String,nullable:true}) assignmentId!: string|null;
}

export class PaperDto extends PaperInfoDto {
  @ApiProperty({type:[PaperMaterialRefDto]}) materials!: PaperMaterialRefDto[];
  @ApiProperty({type:String}) focus!: string;
  @ApiProperty({type:[TeacherQuestionDto]}) questions!: TeacherQuestionDto[];
}

export class PaperGroupDto {
  @ApiProperty({type:Number,required:false}) count?: number;
  @ApiProperty({type:String,required:false}) room?: string;
  @ApiProperty({type:String}) id!: string;
  @ApiProperty({type:String}) name!: string;
  @ApiProperty({type:String}) course!: string;
  @ApiProperty({type:Boolean}) canPublish!: boolean;
}

export class AssignmentTargetDto {
  @ApiProperty({type:String}) groupId!: string;
  @ApiProperty({type:String}) name!: string;
  @ApiProperty({type:String}) course!: string;
  @ApiProperty({type:String}) dueAt!: string;
  @ApiProperty({type:Number}) count!: number;
}

export class PaperPreviewDto {
  @ApiProperty({type:[AssignmentTargetDto]}) targets!: AssignmentTargetDto[];
  @ApiProperty({type:Number}) total!: number;
  @ApiProperty({type:String}) token!: string;
}

export class AssignmentInfoDto {
  @ApiProperty({type:String,enum:['homework','quiz','exam'],required:false}) paperType?: 'homework'|'quiz'|'exam';
  @ApiProperty({type:String}) assignmentId!: string;
  @ApiProperty({type:String}) title!: string;
  @ApiProperty({type:String,enum:['manual','lesson','materials']}) source!: 'manual'|'lesson'|'materials';
  @ApiProperty({type:Number}) revision!: number;
  @ApiProperty({type:String}) createdAt!: string;
  @ApiProperty({type:[AssignmentTargetDto]}) targets!: AssignmentTargetDto[];
  @ApiProperty({type:Number}) total!: number;
  @ApiProperty({type:Number}) submitted!: number;
}

export class PaperCatalogDto {
  @ApiProperty({type:[PaperInfoDto]}) papers!: PaperInfoDto[];
  @ApiProperty({type:[AssignmentInfoDto]}) assignments!: AssignmentInfoDto[];
  @ApiProperty({type:[PaperGroupDto]}) groups!: PaperGroupDto[];
  @ApiProperty({type:String}) serverTime!: string;
}

class TaskFieldsDto {
  @ApiProperty({type:String,enum:['homework','quiz','exam'],required:false}) paperType?: 'homework'|'quiz'|'exam';
  @ApiProperty({type:Number}) attempt!: number;
  @ApiProperty({type:Boolean}) returned!: boolean;
  @ApiProperty({type:String,nullable:true}) correctionUntil!: string|null;
  @ApiProperty({type:String}) recipientId!: string;
  @ApiProperty({type:String}) assignmentId!: string;
  @ApiProperty({type:String}) groupId!: string;
  @ApiProperty({type:String}) name!: string;
  @ApiProperty({type:String}) course!: string;
  @ApiProperty({type:String}) title!: string;
  @ApiProperty({type:String,enum:['manual','lesson','materials']}) source!: 'manual'|'lesson'|'materials';
  @ApiProperty({type:String,nullable:true}) lessonId!: string|null;
  @ApiProperty({type:Number}) minutes!: number;
  @ApiProperty({type:Boolean}) extension!: boolean;
  @ApiProperty({type:Number}) count!: number;
  @ApiProperty({type:String,enum:['open','submitted','graded']}) status!: 'open'|'submitted'|'graded';
  @ApiProperty({type:String,enum:['none','requested','approved','rejected']}) exception!: 'none'|'requested'|'approved'|'rejected';
  @ApiProperty({type:String}) dueAt!: string;
  @ApiProperty({type:String,nullable:true}) startedAt!: string|null;
  @ApiProperty({type:String}) deadline!: string;
  @ApiProperty({type:String,nullable:true}) extraUntil!: string|null;
  @ApiProperty({type:Boolean}) expired!: boolean;
}

export class StudentTaskDto extends TaskFieldsDto {
  @ApiProperty({type:String,nullable:true,required:false,description:'当前班级仍可读取的关联资料标题'})
  sourceTitle?: string|null;
  @ApiProperty({type:String,nullable:true,required:false}) submittedAt?: string|null;
  @ApiProperty({type:Number,nullable:true,required:false,description:'已批试卷满分，用于识别失分卷'}) possibleScore?: number|null;
  @ApiProperty({type:Number,nullable:true,required:false}) publishedScore?: number|null;
}

export class PaperRecipientDto extends TaskFieldsDto {
  @ApiProperty({type:String}) student!: string;
  @ApiProperty({type:String}) number!: string;
  @ApiProperty({type:String}) reason!: string;
  @ApiProperty({type:String,nullable:true}) submittedAt!: string|null;
}

export class AssignmentDto extends AssignmentInfoDto {
  @ApiProperty({type:PaperDto}) paper!: PaperDto;
  @ApiProperty({type:[PaperRecipientDto]}) recipients!: PaperRecipientDto[];
  @ApiProperty({type:String}) serverTime!: string;
}

export class StudentTasksDto {
  @ApiProperty({type:[StudentTaskDto]}) items!: StudentTaskDto[];
  @ApiProperty({type:String}) serverTime!: string;
  @ApiProperty({type:String,format:'uuid',required:false,description:'仅在资料关联查询时回显请求中的资料编号'}) materialId?: string;
}

export class AnswerDraftDto {
  @ApiProperty({type:String}) questionId!: string;
  @ApiProperty({type:Number}) part!: number;
  @ApiProperty({type:Boolean}) extension!: boolean;
  @ApiProperty({type:Number}) revision!: number;
  @ApiProperty({type:String}) body!: string;
  @ApiProperty({type:[String]}) fileIds!: string[];
}

export class SubmissionDto {
  @ApiProperty({type:String}) id!: string;
  @ApiProperty({type:String}) submittedAt!: string;
  @ApiProperty({type:Boolean}) late!: boolean;
  @ApiProperty({type:Number}) attempt!: number;
}

export class StudentPaperDto extends TaskFieldsDto {
  @ApiProperty({isArray:true,enum:['choice','blank','text'],required:false,description:'开答前仅列题型，不提供题干、选项、题号标识或答案'})
  questionKinds?: ('choice'|'blank'|'text')[];
  @ApiProperty({type:String}) serverTime!: string;
  @ApiProperty({type:[PaperQuestionDto]}) questions!: PaperQuestionDto[];
  @ApiProperty({type:[AnswerDraftDto]}) drafts!: AnswerDraftDto[];
  @ApiProperty({type:SubmissionDto,nullable:true}) receipt!: SubmissionDto|null;
}

export class GeneratedQuestionsDto {
  @ApiProperty({type:[TeacherQuestionDto]}) questions!: TeacherQuestionDto[];
}

export class AnswerImageDto {
  @ApiProperty({type:String}) fileId!: string;
}
