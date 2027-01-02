import { ApiProperty } from '@nestjs/swagger';

export class MailMemberDto {
  @ApiProperty() memberId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({enum:['teacher','student']}) role!: 'teacher'|'student';
}

export class MailRoomDto {
  @ApiProperty() room!: string;
  @ApiProperty({enum:['class','direct','team']}) kind!: 'class'|'direct'|'team';
  @ApiProperty() groupId!: string;
  @ApiProperty() canPublish!: boolean;
  @ApiProperty() group!: string;
  @ApiProperty() title!: string;
  @ApiProperty({required:false}) peerId?: string;
  @ApiProperty({enum:['teacher','student'],required:false}) role?: 'teacher'|'student';
  @ApiProperty() unread!: number;
  @ApiProperty() pinned!: boolean;
  @ApiProperty({required:false}) contact?: boolean;
  @ApiProperty() muted!: boolean;
  @ApiProperty() lastSeq!: number;
  @ApiProperty() lastText!: string;
  @ApiProperty({required:false,enum:['text','notice','lesson','task']}) lastKind?: MailItemDto['kind'];
  @ApiProperty({type:String,nullable:true}) lastAt!: string|null;
}

export class MailItemDto {
  @ApiProperty({required:false,enum:['image/jpeg','audio/webm','audio/ogg','audio/mp4']})
  mediaType?: string;
  @ApiProperty() id!: string;
  @ApiProperty() seq!: number;
  @ApiProperty() senderId!: string;
  @ApiProperty() sender!: string;
  @ApiProperty() body!: string;
  @ApiProperty({enum:['text','notice','lesson','task']}) kind!: 'text'|'notice'|'lesson'|'task';
  @ApiProperty() createdAt!: string;
  @ApiProperty({required:false}) recipientId?: string;
  @ApiProperty({required:false}) assignmentId?: string;
}

export class MailMediaDto {
  @ApiProperty() mediaType!: string;
  @ApiProperty({format:'byte'}) media!: string;
}

export class MailNotificationDto {
  @ApiProperty() room!: string;
  @ApiProperty() seq!: number;
  @ApiProperty({enum:['notice','lesson','task']}) kind!: 'notice'|'lesson'|'task';
  @ApiProperty() createdAt!: string;
  @ApiProperty() preview!: string;
  @ApiProperty() unread!: boolean;
  @ApiProperty() mine!: boolean;
}

export class MailListDto {
  @ApiProperty({type:[MailRoomDto]}) items!: MailRoomDto[];
  @ApiProperty() unread!: number;
  @ApiProperty() alerts!: number;
  @ApiProperty({required:false,type:[MailNotificationDto]}) notifications?: MailNotificationDto[];
  @ApiProperty({required:false}) notificationTotal?: number;
}

export class MailDetailDto {
  @ApiProperty() room!: MailRoomDto;
  @ApiProperty({type:[MailMemberDto]}) members!: MailMemberDto[];
  @ApiProperty({type:[MailItemDto]}) items!: MailItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty({required:false}) offset?: number;
}

export class MailReceiptDto {
  @ApiProperty() room!: string;
  @ApiProperty() seq!: number;
}

export class ReminderTargetDto {
  @ApiProperty() recipientId!: string;
  @ApiProperty() student!: string;
  @ApiProperty() number!: string;
  @ApiProperty() group!: string;
}

export class ReminderPreviewDto {
  @ApiProperty() token!: string;
  @ApiProperty() title!: string;
  @ApiProperty({type:[ReminderTargetDto]}) items!: ReminderTargetDto[];
}

export class ReminderSentDto {
  @ApiProperty() sent!: number;
}

export class FeedPostDto {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() body!: string;
  @ApiProperty() author!: string;
  @ApiProperty() mine!: boolean;
  @ApiProperty() createdAt!: string;
  @ApiProperty() likes!: number;
  @ApiProperty() replies!: number;
  @ApiProperty() liked!: boolean;
}

export class FeedPageDto {
  @ApiProperty({type:[FeedPostDto]}) items!: FeedPostDto[];
  @ApiProperty() more!: boolean;
}

export class FeedReceiptDto {
  @ApiProperty() id!: string;
}

export const mailModels = [FeedPageDto,FeedReceiptDto,MailListDto,MailDetailDto,MailReceiptDto,MailMediaDto,ReminderPreviewDto,ReminderSentDto];
