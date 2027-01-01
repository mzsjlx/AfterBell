import { ApiProperty } from '@nestjs/swagger';

export const recordStates = ['estimated', 'provisional', 'confirmed', 'published', 'corrected'] as const;
export type RecordState = typeof recordStates[number];

export class LedgerGroupDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() course!: string;
  @ApiProperty() term!: string;
  @ApiProperty({type:Number,nullable:true,required:false}) releasedScore?: number|null;
  @ApiProperty() canPublish!: boolean;
}

export class LedgerWeightsDto {
  @ApiProperty() classroom!: number;
  @ApiProperty() homework!: number;
  @ApiProperty() test!: number;
  @ApiProperty() exam!: number;
}

export class LedgerRuleDto {
  @ApiProperty() revision!: number;
  @ApiProperty() weights!: LedgerWeightsDto;
  @ApiProperty({type:String,nullable:true}) createdAt!: string|null;
}

export class LedgerValuesDto {
  @ApiProperty({type:Number,nullable:true}) classroom!: number|null;
  @ApiProperty({type:Number,nullable:true}) test!: number|null;
  @ApiProperty({type:Number,nullable:true}) exam!: number|null;
  @ApiProperty({type:[String]}) missingIds!: string[];
}

export class LedgerScoresDto {
  @ApiProperty({type:Number,nullable:true}) classroom!: number|null;
  @ApiProperty({type:Number,nullable:true}) homework!: number|null;
  @ApiProperty({type:Number,nullable:true}) test!: number|null;
  @ApiProperty({type:Number,nullable:true}) exam!: number|null;
  @ApiProperty({type:Number,nullable:true}) total!: number|null;
}

export class LedgerBonusDto {
  @ApiProperty() lessonId!: string;
  @ApiProperty() title!: string;
  @ApiProperty() delta!: number;
  @ApiProperty() createdAt!: string;
}

export class LedgerTaskDto {
  @ApiProperty({required:false}) assignmentId?: string;
  @ApiProperty() recipientId!: string;
  @ApiProperty() title!: string;
  @ApiProperty() attempt!: number;
  @ApiProperty({required:false,description:'本次已退回，等待重交'}) returned?: boolean;
  @ApiProperty() late!: boolean;
  @ApiProperty() canMarkMissing!: boolean;
  @ApiProperty() published!: boolean;
  @ApiProperty({type:Number,nullable:true}) score!: number|null;
  @ApiProperty({type:String,nullable:true}) submittedAt!: string|null;
}

export class LedgerSourceQuestionDto {
  @ApiProperty() recipientId!: string;
  @ApiProperty() title!: string;
  @ApiProperty() prompt!: string;
  @ApiProperty({type:String,nullable:true,required:false}) lessonId?: string|null;
}

export class LedgerTopicDto {
  @ApiProperty({type:[LedgerSourceQuestionDto],required:false}) sources?: LedgerSourceQuestionDto[];
  @ApiProperty() name!: string;
  @ApiProperty() count!: number;
  @ApiProperty() errors!: number;
  @ApiProperty() percent!: number;
}

export class LedgerFollowUpDto {
  @ApiProperty({required:false}) recipientId?: string;
  @ApiProperty() memberId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() number!: string;
}

export class LedgerProblemDto {
  @ApiProperty({required:false}) topic?: string;
  @ApiProperty({required:false}) chapter?: string;
  @ApiProperty() key!: string;
  @ApiProperty() title!: string;
  @ApiProperty() prompt!: string;
  @ApiProperty() count!: number;
  @ApiProperty() errors!: number;
  @ApiProperty({type:[LedgerFollowUpDto]}) students!: LedgerFollowUpDto[];
}

export class LedgerHistoryDto {
  @ApiProperty() revision!: number;
  @ApiProperty({type:String,enum:recordStates}) status!: RecordState;
  @ApiProperty() teacher!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty() reason!: string;
  @ApiProperty() rule!: LedgerRuleDto;
  @ApiProperty() scores!: LedgerScoresDto;
}

export class LedgerSourceDto {
  @ApiProperty() values!: LedgerValuesDto;
  @ApiProperty() bonus!: number;
  @ApiProperty({type:[LedgerBonusDto]}) bonuses!: LedgerBonusDto[];
  @ApiProperty({type:[LedgerTaskDto]}) tasks!: LedgerTaskDto[];
  @ApiProperty({type:[LedgerTopicDto]}) topics!: LedgerTopicDto[];
}

export class LedgerRowDto {
  @ApiProperty({required:false}) attended?: number;
  @ApiProperty({required:false}) meetings?: number;
  @ApiProperty() memberId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() number!: string;
  @ApiProperty({type:String,enum:recordStates}) status!: RecordState;
  @ApiProperty() rule!: LedgerRuleDto;
  @ApiProperty() scores!: LedgerScoresDto;
  @ApiProperty() values!: LedgerValuesDto;
  @ApiProperty() bonus!: number;
  @ApiProperty({type:[LedgerBonusDto]}) bonuses!: LedgerBonusDto[];
  @ApiProperty({type:[LedgerTaskDto]}) tasks!: LedgerTaskDto[];
  @ApiProperty({type:[LedgerHistoryDto]}) history!: LedgerHistoryDto[];
  @ApiProperty({type:[LedgerTopicDto]}) topics!: LedgerTopicDto[];
  @ApiProperty() ready!: boolean;
  @ApiProperty() stale!: boolean;
  @ApiProperty({type:LedgerSourceDto,required:false}) current?: LedgerSourceDto;
}

export class LedgerQuestionDto {
  @ApiProperty() id!: string;
  @ApiProperty() body!: string;
  @ApiProperty() votes!: number;
  @ApiProperty() resolved!: boolean;
  @ApiProperty() lessonId!: string;
  @ApiProperty() startedAt!: string;
  @ApiProperty({type:Number,nullable:true}) lectureNo!: number|null;
  @ApiProperty({type:String,nullable:true}) lectureTitle!: string|null;
}

export class LedgerDto {
  @ApiProperty({type:[LedgerQuestionDto],required:false}) questions?: LedgerQuestionDto[];
  @ApiProperty({type:[Number],required:false}) bands?: number[];
  @ApiProperty({type:Number,nullable:true,required:false}) average?: number|null;
  @ApiProperty({required:false}) rosterTotal?: number;
  @ApiProperty({required:false}) attended?: number;
  @ApiProperty({required:false}) meetings?: number;
  @ApiProperty({type:[LedgerTopicDto]}) chapters!: LedgerTopicDto[];
  @ApiProperty({type:[LedgerProblemDto]}) problems!: LedgerProblemDto[];
  @ApiProperty({type:[LedgerGroupDto]}) groups!: LedgerGroupDto[];
  @ApiProperty({type:String,nullable:true}) groupId!: string|null;
  @ApiProperty() canEdit!: boolean;
  @ApiProperty() rule!: LedgerRuleDto;
  @ApiProperty({type:[LedgerRowDto]}) rows!: LedgerRowDto[];
  @ApiProperty({type:[LedgerTopicDto]}) topics!: LedgerTopicDto[];
  @ApiProperty({type:[String]}) releasableIds!: string[];
  @ApiProperty() token!: string;
  @ApiProperty() total!: number;
  @ApiProperty() serverTime!: string;
}
