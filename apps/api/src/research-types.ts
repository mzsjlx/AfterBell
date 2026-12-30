import { ApiProperty } from '@nestjs/swagger';

export class ResearchGroupDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() course!: string;
  @ApiProperty() canPublish!: boolean;
}

export class ResearchSlotDto {
  @ApiProperty() id!: string;
  @ApiProperty() room!: string;
  @ApiProperty() startsAt!: string;
  @ApiProperty() endsAt!: string;
  @ApiProperty() capacity!: number;
  @ApiProperty() remaining!: number;
  @ApiProperty() closed!: boolean;
  @ApiProperty({type:String,nullable:true}) bookingId!: string|null;
  @ApiProperty({type:[String]}) attendees!: string[];
}

export const projectKinds=['simulation','case','video','preview'] as const;
export class ResearchProjectDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({type:String,enum:projectKinds}) kind!: typeof projectKinds[number];
  @ApiProperty() body!: string;
  @ApiProperty() linked!: boolean;
  @ApiProperty() attached!: boolean;
  @ApiProperty() expired!: boolean;
  @ApiProperty({type:String,nullable:true}) expiresAt!: string|null;
  @ApiProperty({type:[ResearchSlotDto]}) slots!: ResearchSlotDto[];
}

export class ResearchResourceDto {
  @ApiProperty() url!: string;
  @ApiProperty({type:String,nullable:true}) materialId!: string|null;
  @ApiProperty() title!: string;
}

export const questionKinds=['concept','exercise','experiment','other'] as const;
export class ResearchQuestionDto {
  @ApiProperty() id!: string;
  @ApiProperty() body!: string;
  @ApiProperty() topic!: string;
  @ApiProperty({type:String,enum:questionKinds}) kind!: typeof questionKinds[number];
  @ApiProperty() createdAt!: string;
  @ApiProperty() anonymous!: boolean;
  @ApiProperty() author!: string;
  @ApiProperty() mine!: boolean;
  @ApiProperty() voted!: boolean;
  @ApiProperty() votes!: number;
  @ApiProperty() revision!: number;
  @ApiProperty() answer!: string;
  @ApiProperty() teacher!: string;
  @ApiProperty({type:String,enum:['waiting','answered','confused','solved']})
  status!: 'waiting'|'answered'|'confused'|'solved';
}

export class ResearchPageDto {
  @ApiProperty({type:[ResearchGroupDto]}) groups!: ResearchGroupDto[];
  @ApiProperty({type:String,nullable:true}) groupId!: string|null;
  @ApiProperty({type:[ResearchQuestionDto]}) questions!: ResearchQuestionDto[];
  @ApiProperty({type:[ResearchProjectDto]}) projects!: ResearchProjectDto[];
  @ApiProperty({type:[String]}) topics!: string[];
  @ApiProperty() total!: number;
  @ApiProperty() serverTime!: string;
}

export class ResearchReceiptDto {
  @ApiProperty() id!: string;
}
