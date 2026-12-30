import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { ErrorDto } from './health';
import { AuthError } from './auth-store';

// Use an allowlist. URLs, request headers, bodies and raw exceptions can all contain private data.
export function traceRequest(req: Request, res: Response, next: NextFunction) {
  const requestId = randomUUID();
  const started = performance.now();
  res.locals.requestId = requestId;
  res.set('X-Request-Id', requestId);
  res.set('Cache-Control', 'no-store');
  res.on('finish', () => {
    console.log(JSON.stringify({
      event: 'http.request',
      requestId,
      method: req.method,
      route: req.route?.path ?? 'unmatched',
      action: res.locals.lessonAction,
      actorId: res.locals.actorId,
      workspaceId: res.locals.workspaceId,
      status: res.statusCode,
      durationMs: Math.round(performance.now() - started),
    }));
  });
  next();
}

const errors: Record<number, [string, string]> = {
  400: ['BAD_REQUEST', '请检查提交的内容。'],
  401: ['UNAUTHORIZED', '请先登录。'],
  403: ['FORBIDDEN', '没有操作权限。'],
  404: ['NOT_FOUND', '未找到请求的内容。'],
  405: ['METHOD_NOT_ALLOWED', '不支持该请求方式。'],
  409: ['CONFLICT', '内容已更改，请刷新后重试。'],
  413: ['PAYLOAD_TOO_LARGE', '提交内容过大。'],
  429: ['TOO_MANY_REQUESTS', '请求过于频繁，请稍后重试。'],
  500: ['INTERNAL_ERROR', '请求处理失败。'],
  503: ['SERVICE_UNAVAILABLE', '服务暂未就绪，请稍后重试。'],
};

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response<ErrorDto>>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    const [code, message] = error instanceof AuthError ? [error.reason, error.hint] : errors[status] ?? errors[500];
    res.status(status).json({ code, message, requestId: res.locals.requestId });
  }
}
