// Must be the first import: configuration is validated when AppModule is imported.
import './load-env';
import { ConsoleLogger, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp, setupSwagger, SWAGGER_PATH } from './bootstrap/setup-app';
import { AppConfig } from './config/configuration';

async function bootstrap(): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';
  const logLevel = (process.env.LOG_LEVEL ?? 'log') as 'log' | 'error' | 'warn' | 'debug' | 'verbose';
  const levels = ['error', 'warn', 'log', 'debug', 'verbose'] as const;
  const logger = new ConsoleLogger({
    // Structured JSON logs in production (one object per line for log shippers).
    json: isProduction,
    colors: !isProduction,
    logLevels: levels.slice(0, Math.max(1, levels.indexOf(logLevel) + 1)),
  });

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Raw body is required to verify Paystack webhook signatures byte-for-byte.
    rawBody: true,
    bufferLogs: true,
    logger,
  });
  configureApp(app);

  const config = app.get<ConfigService<AppConfig, true>>(ConfigService);
  if (config.get('swaggerEnabled', { infer: true })) setupSwagger(app);

  const port = config.get('port', { infer: true });
  await app.listen(port, '0.0.0.0');
  const log = new Logger('Bootstrap');
  log.log(`Slotty API listening on :${port}/${config.get('apiPrefix', { infer: true })}`);
  if (config.get('swaggerEnabled', { infer: true })) log.log(`Swagger UI at /${SWAGGER_PATH}`);
}

bootstrap().catch((error: unknown) => {
  console.error('Fatal startup error', error);
  process.exit(1);
});
