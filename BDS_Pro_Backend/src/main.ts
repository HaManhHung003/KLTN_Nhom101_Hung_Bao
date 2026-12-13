import 'reflect-metadata';
import * as dns from 'dns';
import { ValidationPipe, VersioningType, Logger } from '@nestjs/common';

// Ưu tiên IPv4 trên các container cloud (như Render) không có outbound IPv6
dns.setDefaultResultOrder('ipv4first');
import { ConfigService } from '@nestjs/config';
import { NestFactory, Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from './modules/auth/guards/roles.guard';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  const apiPrefix = config.get<string>('apiPrefix') ?? 'api/v1';
  app.setGlobalPrefix(apiPrefix);

  // Bảo mật header cơ bản
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // CORS: cho phép theo danh sách CORS_ORIGINS trên production, linh hoạt ở dev & mobile app (không có origin header)
  const isProd = config.get<string>('env') === 'production';
  const corsOrigins = config.get<string[]>('corsOrigins') ?? [];
  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || !isProd || corsOrigins.includes('*') || corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin không được phép bởi CORS: ${origin}`), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // Validation toàn cục: loại field lạ, tự chuyển kiểu
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Envelope + xử lý lỗi thống nhất
  app.useGlobalInterceptors(new TransformInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());

  // Guard JWT + Roles áp dụng toàn cục
  const reflector = app.get(Reflector);
  app.useGlobalGuards(new JwtAuthGuard(reflector), new RolesGuard(reflector));

  // Swagger / OpenAPI: tài liệu API cho cả web & mobile
  const swaggerConfig = new DocumentBuilder()
    .setTitle('BDS Pro API')
    .setDescription('API hệ thống mua bán & cho thuê bất động sản (web + mobile)')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup(`${apiPrefix}/docs`, app, document);

  const port = config.get<number>('port') ?? 4000;
  await app.listen(port, '0.0.0.0');
  logger.log(`Server chạy tại http://0.0.0.0:${port}/${apiPrefix}`);
  logger.log(`Health check: http://0.0.0.0:${port}/${apiPrefix}/health`);
  logger.log(`Swagger docs: http://0.0.0.0:${port}/${apiPrefix}/docs`);
}

bootstrap();
