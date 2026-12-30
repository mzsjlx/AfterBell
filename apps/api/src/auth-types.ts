import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const roles = ['student', 'teacher', 'admin'] as const;
export const purposes = ['login', 'reset', 'bind'] as const;
export type Role = typeof roles[number];
export type Purpose = typeof purposes[number];

export class MemberDto {
  @ApiProperty({ format: 'uuid' }) memberId!: string;
  @ApiProperty({ format: 'uuid' }) workspaceId!: string;
  @ApiProperty() workspaceName!: string;
  @ApiProperty({ enum: [...roles] }) role!: Role;
  @ApiProperty() number!: string;
}

export class UserDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) account!: string | null;
  @ApiProperty({ type: String, nullable: true, description: '仅返回掩码' }) phone!: string | null;
  @ApiProperty() hasPassword!: boolean;
  @ApiProperty() deletionRequested!: boolean;
  @ApiProperty({ format: 'uuid' }) sessionId!: string;
  @ApiProperty() personal!: boolean;
  @ApiProperty({ description: '距空闲或最长有效期中较早者的剩余毫秒数' }) remainingMs!: number;
  @ApiProperty({ type: [MemberDto] }) members!: MemberDto[];
  @ApiProperty({ type: MemberDto, nullable: true }) active!: MemberDto | null;
}

export class MeDto {
  @ApiProperty() csrf!: string;
  @ApiProperty({ type: UserDto, nullable: true }) user!: UserDto | null;
}

export class SessionDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() device!: string;
  @ApiProperty() personal!: boolean;
  @ApiProperty() current!: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) lastSeenAt!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}

export class SessionsDto {
  @ApiProperty({ type: [SessionDto] }) sessions!: SessionDto[];
}

const secret = { type: String, writeOnly: true, format: 'password' };
const code = { ...secret, pattern: '^[0-9]{6}$' };
const phone = { pattern: '^1[3-9][0-9]{9}$' };
const newPassword = { ...secret, minLength: 10, maxLength: 128 };

export class SmsBody {
  @ApiProperty(phone) phone!: string;
  @ApiProperty({ enum: [...purposes] }) purpose!: Purpose;
}
export class SmsResult {
  @ApiProperty() ok!: boolean;
  @ApiPropertyOptional({ enum: ['local','gateway'] }) delivery?: 'local' | 'gateway';
}
export class QrStartBody {
  @ApiProperty() consent!: boolean;
  @ApiProperty({ enum: ['trial-v2'] }) trialVersion!: 'trial-v2';
}
export class QrChallengeBody {
  @ApiProperty({ format: 'uuid' }) id!: string;
}
export class QrScanBody {
  @ApiProperty({ ...secret, pattern: '^[0-9a-f]{64}$' }) scan!: string;
}
export class QrDecisionBody extends QrScanBody {
  @ApiProperty() approve!: boolean;
}
export class QrStatusDto extends QrChallengeBody {
  @ApiProperty() device!: string;
  @ApiProperty() matchCode!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ enum: ['pending','scanned','approved','cancelled','used','expired'] }) state!: string;
}
export class QrStartDto extends QrStatusDto {
  @ApiProperty({ description: '一次性扫码材料，仅在生成时返回。' }) scan!: string;
}
export class LoginBody {
  @ApiProperty() account!: string;
  @ApiProperty(secret) password!: string;
  @ApiProperty() personal!: boolean;
  @ApiProperty() consent!: boolean;
  @ApiPropertyOptional() trialVersion?: string;
}
export class PhoneBody {
  @ApiProperty(phone) phone!: string;
  @ApiProperty(code) code!: string;
  @ApiProperty() personal!: boolean;
  @ApiProperty() consent!: boolean;
  @ApiPropertyOptional() trialVersion?: string;
  @ApiPropertyOptional({ maxLength: 32 }) name?: string;
}
export class ResetBody {
  @ApiProperty(phone) phone!: string;
  @ApiProperty(code) code!: string;
  @ApiProperty(newPassword) newPassword!: string;
}
export class BindBody {
  @ApiProperty(phone) phone!: string;
  @ApiProperty(code) code!: string;
  @ApiPropertyOptional(secret) password?: string;
  @ApiPropertyOptional(code) oldCode?: string;
}
export class ProofBody {
  @ApiPropertyOptional(secret) password?: string;
  @ApiPropertyOptional(code) code?: string;
}
export class ChangeBody extends ProofBody {
  @ApiProperty(newPassword) newPassword!: string;
}
export class SwitchBody {
  @ApiProperty({ format: 'uuid' }) memberId!: string;
  @ApiProperty({ enum: [...roles] }) role!: Role;
}
export class InviteBody {
  @ApiProperty({ ...secret, minLength: 16, maxLength: 128 }) invite!: string;
}
export class RevokeBody {
  @ApiProperty({ format: 'uuid' }) sessionId!: string;
}
