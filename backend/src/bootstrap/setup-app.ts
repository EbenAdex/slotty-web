import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AppConfig } from '../config/configuration';

function readAppVersion(): string {
  try {
    return (JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')) as { version: string }).version;
  } catch {
    return '1.0.0';
  }
}

export const SWAGGER_PATH = 'api/docs';
export const SWAGGER_JSON_PATH = 'api/docs-json';

/**
 * HTTP pipeline shared by main.ts, the integration tests and the OpenAPI
 * generator, so all three exercise exactly the same configuration.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<AppConfig, true>>(ConfigService);
  if (config.get('trustProxy', { infer: true })) app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.enableCors({
    origin: config.get('corsOrigins', { infer: true }),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-Id', 'X-Device-Id'],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    maxAge: 600,
  });
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '100kb', extended: false });

  applyRouting(app, config.get('apiPrefix', { infer: true }));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strips unknown properties: protects against mass assignment
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      stopAtFirstError: false,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
}

/** URL layout: everything under /api/v1 except the health probes. */
export function applyRouting(app: INestApplication, apiPrefix: string): void {
  app.setGlobalPrefix(apiPrefix, {
    exclude: [
      { path: 'health/live', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
    ],
  });
}

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle('Slotty Backend API')
    .setDescription(
      [
        'Backend API for Slotty, the event ticketing platform by SlottyAfrica Limited.',
        '',
        '**Conventions**',
        '- All amounts are integer minor units (kobo for NGN), in fields ending in `Minor`.',
        '- Successful responses: `{ success: true, message, data, meta? }`. Errors: `{ success: false, message, error: { code, details? }, correlationId }`.',
        '- Authenticate with `Authorization: Bearer <accessToken>`. Admin routes additionally need a session verified with TOTP (`/auth/mfa/verify`).',
        '- Send `Idempotency-Key` on checkout to make retries safe.',
        '- Times are ISO 8601 UTC; events carry their own `timezone` (default Africa/Lagos).',
      ].join('\n'),
    )
    .setVersion(readAppVersion())
    .addServer(`/`, 'This server')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
  return SwaggerModule.createDocument(app, builder.build(), { operationIdFactory: (controller, method) => `${controller.replace(/Controller$/, '')}_${method}` });
}

export function setupSwagger(app: INestApplication): void {
  const document = buildOpenApiDocument(app);
  SwaggerModule.setup(SWAGGER_PATH, app, document, {
    jsonDocumentUrl: SWAGGER_JSON_PATH,
    swaggerOptions: { persistAuthorization: true },
  });
}
