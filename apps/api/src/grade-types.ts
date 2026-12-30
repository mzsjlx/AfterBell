import { ApiProperty } from '@nestjs/swagger';
import { AnswerDraftDto, PaperGroupDto } from './paper-types';

export class ReviewMarkDto {
  @ApiProperty({ type: String }) questionId!: string;
  @ApiProperty({ type: Number, nullable: true }) points!: number | null;
  @ApiProperty({ type: String }) comment!: string;
}

export class ReviewQuestionDto {
  @ApiProperty({ type: String, enum: ['rc'], required: false }) diagram?: 'rc';
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String, enum: ['choice', 'blank', 'text'] }) kind!: 'choice' | 'blank' | 'text';
  @ApiProperty({ type: String }) prompt!: string;
  @ApiProperty({ type: [String] }) options!: string[];
  @ApiProperty({ type: [String] }) parts!: string[];
  @ApiProperty({ type: Number }) points!: number;
  @ApiProperty({ type: String }) extension!: string;
  @ApiProperty({ type: String }) knowledge!: string;
  @ApiProperty({ type: String, required: false }) answer?: string;
  @ApiProperty({ type: String, required: false }) rubric?: string;
}

export class ReviewRowDto {
  @ApiProperty({ type: String, enum: ['manual','lesson','materials'], required: false }) source?: 'manual' | 'lesson' | 'materials';
  @ApiProperty({ type: String, enum: ['homework','quiz','exam'], required: false }) paperType?: 'homework' | 'quiz' | 'exam';
  @ApiProperty({ type: Number, required: false }) minutes?: number;
  @ApiProperty({ type: Boolean, required: false }) extension?: boolean;
  @ApiProperty({ type: String, required: false, nullable: true }) previewFileId?: string | null;
  @ApiProperty({ type: String, required: false }) feedback?: string;
  @ApiProperty({ type: String }) recipientId!: string;
  @ApiProperty({ type: String }) assignmentId!: string;
  @ApiProperty({ type: String }) groupId!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) course!: string;
  @ApiProperty({ type: String }) title!: string;
  @ApiProperty({ type: String }) student!: string;
  @ApiProperty({ type: String }) number!: string;
  @ApiProperty({ type: String, nullable: true }) submittedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) submissionId!: string | null;
  @ApiProperty({ type: Number }) attempt!: number;
  @ApiProperty({ type: Boolean }) late!: boolean;
  @ApiProperty({ type: String, enum: ['none', 'ai', 'objective', 'draft', 'returned', 'confirmed', 'published', 'corrected'] }) state!: 'none' | 'ai' | 'objective' | 'draft' | 'returned' | 'confirmed' | 'published' | 'corrected';
  @ApiProperty({ type: Number }) revision!: number;
  @ApiProperty({ type: Number, nullable: true }) score!: number | null;
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: String }) dueAt!: string;
}

export class ReviewRecordDto {
  @ApiProperty({ type: String, enum: ['ai', 'objective', 'draft', 'returned', 'confirmed', 'published', 'corrected'] }) state!: 'ai' | 'objective' | 'draft' | 'returned' | 'confirmed' | 'published' | 'corrected';
  @ApiProperty({ type: Number }) revision!: number;
  @ApiProperty({ type: Number, nullable: true }) score!: number | null;
  @ApiProperty({ type: [ReviewMarkDto] }) marks!: ReviewMarkDto[];
  @ApiProperty({ type: String }) feedback!: string;
  @ApiProperty({ type: String }) reason!: string;
  @ApiProperty({ type: Boolean }) revealAnswers!: boolean;
  @ApiProperty({ type: String, nullable: true }) returnUntil!: string | null;
  @ApiProperty({ type: String }) createdAt!: string;
  @ApiProperty({ type: String }) reviewer!: string;
}

export class ReviewAttemptDto {
  @ApiProperty({ type: String }) submissionId!: string;
  @ApiProperty({ type: Number }) attempt!: number;
  @ApiProperty({ type: Boolean }) late!: boolean;
  @ApiProperty({ type: String }) submittedAt!: string;
  @ApiProperty({ type: [AnswerDraftDto] }) answers!: AnswerDraftDto[];
  @ApiProperty({ type: [ReviewRecordDto] }) history!: ReviewRecordDto[];
}

export class ReviewDetailDto {
  @ApiProperty({ type: ReviewRowDto }) row!: ReviewRowDto;
  @ApiProperty({ type: [ReviewQuestionDto] }) questions!: ReviewQuestionDto[];
  @ApiProperty({ type: [ReviewAttemptDto] }) attempts!: ReviewAttemptDto[];
  @ApiProperty({ type: String }) serverTime!: string;
}

export class ReviewRosterDto {
  @ApiProperty({ type: [ReviewRowDto] }) items!: ReviewRowDto[];
  @ApiProperty({ type: [PaperGroupDto] }) groups!: PaperGroupDto[];
  @ApiProperty({ type: String }) serverTime!: string;
}

export class ReviewSkipDto {
  @ApiProperty({ type: String }) recipientId!: string;
  @ApiProperty({ type: String }) reason!: string;
}

export class ReviewBatchDto {
  @ApiProperty({ type: [String] }) accepted!: string[];
  @ApiProperty({ type: [ReviewSkipDto] }) skipped!: ReviewSkipDto[];
}

export class GradePreferenceDto {
  @ApiProperty({ type: Number }) revision!: number;
  @ApiProperty({ type: Number }) studyMinutes!: number;
  @ApiProperty({ type: Boolean }) assist!: boolean;
}
