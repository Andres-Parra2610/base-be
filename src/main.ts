import { NestFactory } from '@nestjs/core';
import fastifyCookie from '@fastify/cookie';
import { AppModule } from './app.module';
import { SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { ValidationPipe } from '@nestjs/common';
import { env } from './config/env';
import { Logger } from '@nestjs/common';
import { globalValidationExceptionFactory } from './core/exceptions/exception-factory';
import { AllExceptionsFilter } from './core/exceptions/exception-filter';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import qs from 'qs';
import { setupDocs } from './core/docs/setup-docs';

async function bootstrap() {
  try {
    const metadata = await import('./metadata');
    await SwaggerModule.loadPluginMetadata(metadata.default);
  } catch (e) {
    new Logger('Bootstrap').warn(`Swagger plugin metadata not loaded: ${(e as Error).message}`);
  }

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      logger: true,
      routerOptions: {
        querystringParser: (queryString) => qs.parse(queryString),
      },
    }),
    {
      cors: {
        origin: true,
        allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'x-device'],
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
        credentials: true,
      },
    },
  );

  app.setGlobalPrefix('api/v1');

  // Must run before helmet: its CSP would block the docs UI assets
  setupDocs(app);

  await app.register(fastifyCookie, {
    secret: env.JWT_SECRET,
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
      transform: true,
      exceptionFactory: globalValidationExceptionFactory,
    }),
  );

  const logger = app.get(Logger);
  app.useLogger(logger);

  logger.log(`Base Backend is running on port ${env.PORT}`);
  await app.listen(env.PORT, '0.0.0.0');
}
void bootstrap();
