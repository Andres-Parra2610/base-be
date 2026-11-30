import { IncomingMessage, ServerResponse } from 'http';
import { Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { apiReference } from '@scalar/nestjs-api-reference';
import { env } from '@/src/config/env';
import { NODE_ENV } from '@/src/shared/types/node_env.type';
import { safeEqual } from '@/src/utils/hashes/safe-equal';

const DOCS_PATH = '/reference';

// Docs are open outside production; in production they require Basic Auth or stay disabled
export function setupDocs(app: NestFastifyApplication) {
  const isProduction = env.NODE_ENV === NODE_ENV.PRODUCTION;
  const { DOCS_USER, DOCS_PASSWORD } = env;

  if (isProduction && (!DOCS_USER || !DOCS_PASSWORD)) {
    new Logger('Docs').warn('API docs disabled: set DOCS_USER and DOCS_PASSWORD to enable them');
    return;
  }

  if (isProduction) {
    const expected = 'Basic ' + Buffer.from(`${DOCS_USER}:${DOCS_PASSWORD}`).toString('base64');
    // Registered as middleware (not a Fastify hook) so it runs before the docs middleware below
    app.use(DOCS_PATH, (req: IncomingMessage, res: ServerResponse, next: () => void) => {
      if (safeEqual(req.headers.authorization ?? '', expected)) return next();
      res.statusCode = 401;
      res.setHeader('WWW-Authenticate', 'Basic realm="docs"');
      res.end();
    });
  }

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Base API')
    .setDescription('API documentation')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);

  app.use(
    DOCS_PATH,
    apiReference({
      spec: {
        content: swaggerDocument,
      },
      withFastify: true,
    }),
  );
}
