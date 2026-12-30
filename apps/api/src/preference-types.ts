import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const categories = ['suggestion','experience','issue'];
export const statuses = ['submitted','accepted','resolved'];
export const densities = ['compact','standard','comfortable'];
export const quietModes = ['off','schedule','lesson-only'];

export class PreferenceDto {
  @ApiProperty() revision!: number;
  @ApiProperty() feedbackEnabled!: boolean;
  @ApiProperty() message!: boolean;
  @ApiProperty() lesson!: boolean;
  @ApiProperty() task!: boolean;
  @ApiProperty({enum:quietModes}) quietMode!: string;
  @ApiProperty({minimum:0,maximum:1439}) quietStart!: number;
  @ApiProperty({minimum:0,maximum:1439}) quietEnd!: number;
  @ApiProperty() timeZone!: string;
  @ApiProperty({enum:densities}) density!: string;
  @ApiProperty() eyeCare!: boolean;
}

export class HelpArticleDto {
  @ApiProperty() article!: string;
  @ApiProperty() section!: string;
  @ApiProperty() title!: string;
  @ApiProperty() answer!: string;
  @ApiProperty() helpful!: boolean;
}

export class HelpListDto {
  @ApiProperty({type:[String]}) sections!: string[];
  @ApiProperty({type:[HelpArticleDto]}) items!: HelpArticleDto[];
}

export class SupportEventDto {
  @ApiProperty() revision!: number;
  @ApiProperty({enum:statuses}) status!: string;
  @ApiProperty() reply!: string;
  @ApiProperty({format:'date-time'}) createdAt!: string;
}

export class SupportTicketDto {
  @ApiProperty({format:'uuid'}) ticketId!: string;
  @ApiProperty({format:'date-time'}) createdAt!: string;
  @ApiProperty({enum:categories}) category!: string;
  @ApiProperty({enum:statuses}) status!: string;
  @ApiProperty() revision!: number;
  @ApiProperty() body!: string;
  @ApiProperty({type:String,nullable:true}) article!: string|null;
  @ApiProperty({type:String,nullable:true}) source!: string|null;
  @ApiProperty({type:[SupportEventDto]}) history!: SupportEventDto[];
}

export class SupportListDto {
  @ApiProperty() total!: number;
  @ApiProperty({type:[SupportTicketDto]}) items!: SupportTicketDto[];
}

// Write receipts contain only identifiers or a version. Bodies and replies
// live exclusively in the restricted ticket tables.
export class PreferenceReceiptDto {
  @ApiPropertyOptional() revision?: number;
  @ApiPropertyOptional({format:'uuid'}) ticketId?: string;
  @ApiPropertyOptional() helpful?: boolean;
}

export const preferenceModels = [PreferenceDto,HelpListDto,SupportListDto,PreferenceReceiptDto];
