import { applyDecorators, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthService } from './auth-service';
import {
  BindBody, ChangeBody, InviteBody, LoginBody, MeDto, PhoneBody, ProofBody,
  ResetBody, RevokeBody, SessionsDto, SmsBody, SmsResult, SwitchBody,
  QrStartBody, QrChallengeBody, QrScanBody, QrDecisionBody, QrStatusDto, QrStartDto,
} from './auth-types';
import { ErrorDto } from './health';

const csrf = () => ApiHeader({
  name: 'X-CSRF-Token', required: true, description: '取自当前浏览器最近一次返回的 MeDto。',
});
const write = (action: string, summary: string, type?: new () => object, result?: new () => object) => applyDecorators(
  Post(action), HttpCode(200), ApiOperation({ summary }), csrf(),
  type ? ApiBody({ type }) : ApiBody({ schema: { type: 'object', additionalProperties: false } }),
  ApiOkResponse({ type: result ?? (action === 'sms' ? SmsResult : MeDto) }),
);

@ApiTags('账号与会话')
@Controller('auth')
@ApiResponse({ status: 400, type: ErrorDto, description: '输入或验证信息不正确' })
@ApiResponse({ status: 401, type: ErrorDto, description: '会话失效' })
@ApiResponse({ status: 403, type: ErrorDto, description: '无权限、来源或令牌不匹配' })
@ApiResponse({ status: 409, type: ErrorDto, description: '状态冲突或邀请无效' })
@ApiResponse({ status: 429, type: ErrorDto, description: '请求过于频繁' })
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Get('me')
  @ApiOperation({ summary: '查询本人、有效身份与防跨站请求令牌' })
  @ApiOkResponse({ type: MeDto })
  me(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('me', req, res);
  }

  @Get('sessions')
  @csrf()
  @ApiOperation({ summary: '本人当前有效的登录设备' })
  @ApiOkResponse({ type: SessionsDto })
  sessions(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('sessions', req, res);
  }

  @write('sms', '发送验证码', SmsBody)
  sms(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('sms', req, res);
  }

  @write('qr-start', '电脑生成两分钟内有效的登录码', QrStartBody, QrStartDto)
  qrStart(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('qr-start', req, res);
  }

  @write('qr-status', '发起电脑查询扫码状态', QrChallengeBody, QrStatusDto)
  qrStatus(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('qr-status', req, res);
  }

  @write('qr-cancel', '发起电脑取消待登录请求', QrChallengeBody, QrStatusDto)
  qrCancel(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('qr-cancel', req, res);
  }

  @write('qr-scan', '登录设备扫码并查看待登录电脑', QrScanBody, QrStatusDto)
  qrScan(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('qr-scan', req, res);
  }

  @write('qr-decide', '原扫码设备确认或拒绝电脑登录', QrDecisionBody, QrStatusDto)
  qrDecide(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('qr-decide', req, res);
  }

  @write('qr-exchange', '原电脑领取已授权的公共会话', QrChallengeBody)
  qrExchange(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('qr-exchange', req, res);
  }

  @write('password', '账号或手机号密码登录', LoginBody)
  password(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('password', req, res);
  }

  @write('phone', '验证码登录或首次注册', PhoneBody)
  phone(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('phone', req, res);
  }

  @write('reset', '通过手机号重设密码并撤销全部会话', ResetBody)
  reset(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('reset', req, res);
  }

  @write('personal', '创建或进入本人教学空间')
  personal(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('personal', req, res);
  }

  @write('leave', '退出当前教学空间，保留成员资格')
  leave(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('leave', req, res);
  }

  @write('join', '接受学校邀请', InviteBody)
  join(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('join', req, res);
  }

  @write('switch', '切换已授权身份', SwitchBody)
  switch(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('switch', req, res);
  }

  @write('bind', '绑定或更换手机号', BindBody)
  bind(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('bind', req, res);
  }

  @write('change-password', '设置或修改密码', ChangeBody)
  changePassword(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('change-password', req, res);
  }

  @write('revoke', '撤销另一台设备的会话', RevokeBody)
  revoke(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('revoke', req, res);
  }

  @write('delete-request', '申请注销账号', ProofBody)
  deleteRequest(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('delete-request', req, res);
  }

  @write('logout', '退出当前设备')
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.handle('logout', req, res);
  }
}
