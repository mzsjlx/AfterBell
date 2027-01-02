import 'reflect-metadata';
import { AgentController } from './agent-controller';
import { WeeklyScheduler } from './agent-weekly';
import { CommunityController } from './community-controller';
import { GradeService } from './grade-service';
import { GradeController } from './grade-controller';
import { json, type NextFunction, type Request, type Response } from 'express';
import { WorkspaceAccess } from './workspace-access';
import { PaperService } from './paper-service';
import { PaperController } from './paper-controller';
import { BadRequestException, INestApplication, Module, PayloadTooLargeException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Pool } from 'pg';
import type { AppConfig } from './config';
import { DatabaseProbe, HealthController } from './health';
import { HttpErrorFilter, traceRequest } from './http';
import { AuthController } from './auth-controller';
import { PrivacyController } from './privacy-controller';
import { AuthService, AUTH_CONFIG } from './auth-service';
import { AcademicService } from './academic-service';
import { AcademicController } from './academic-controller';
import { LessonController } from './lesson-controller';
import { LessonService } from './lesson-service';
import { MaterialController } from './material-controller';
import { MaterialService } from './material-service';

@Module({})
class AppModule {}

export function createOpenApi(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('铃后 AfterBell API')
    .setDescription('运行状态、登录、教务、课堂签到、互动、复盘、教学资料、练习命题、交卷、批阅、成绩、消息、研学、设置与小铃。写入使用同源 JSON 或文件表单、会话 Cookie 和 X-CSRF-Token。响应提供 X-Request-Id。')
    .setVersion('0.11.0')
    .build();
  return SwaggerModule.createDocument(app, config);
}

export async function createApp(config: AppConfig) {
  const app = await NestFactory.create({
    module: AppModule,
    controllers: [HealthController, AuthController, PrivacyController, AcademicController, LessonController, MaterialController, PaperController, GradeController, CommunityController, AgentController],
    providers: [
      DatabaseProbe,
      WeeklyScheduler,
      AuthService,
      AcademicService,
      LessonService,
      WorkspaceAccess,
      MaterialService,
      PaperService,
      GradeService,
      { provide: AUTH_CONFIG, useValue: config.auth ?? { origin: 'https://localhost' } },
      {
        provide: Pool,
        useFactory: () => new Pool({
          connectionString: config.databaseUrl,
          max: 5,
          idleTimeoutMillis: 10_000,
          connectionTimeoutMillis: 1_500,
          statement_timeout: 1_000,
          query_timeout: 1_500,
        }),
      },
    ],
  }, { logger: false, abortOnError: false });
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  app.use(traceRequest);
  // A named wrapper keeps Nest's default JSON parser registered for other routes.
  const parsePaper = json({ limit: '3mb' });
  const parseMessage = json({ limit: '700kb' });
  app.use(['/papers','/grades','/community/message-send'], function appBody(req: Request, res: Response, next: NextFunction) {
    const parse = req.originalUrl.startsWith('/community/') ? parseMessage : parsePaper;
    parse(req, res, error => {
      if (!error) return next();
      next(error.status === 413 ? new PayloadTooLargeException() : new BadRequestException());
    });
  });
  app.useGlobalFilters(new HttpErrorFilter());
  SwaggerModule.setup('docs', app, createOpenApi(app), {
    jsonDocumentUrl: 'openapi.json',
    raw: ['json'],
  });
  return app;
}
