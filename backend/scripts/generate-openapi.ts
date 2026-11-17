/**
 * Writes docs/openapi.json from the real controllers and DTOs.
 *
 * Nest "preview" mode builds the module graph without instantiating
 * providers, so no database, Redis or provider credentials are needed.
 * Placeholder values are only used for env vars that are not set, purely so
 * configuration validation passes; nothing connects anywhere.
 */
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

const placeholders: Record<string, string> = {
  MONGODB_URI: 'mongodb://localhost:27017/slotty-docs',
  JWT_ACCESS_SECRET: 'docs-placeholder-access-secret-000000000000',
  JWT_REFRESH_SECRET: 'docs-placeholder-refresh-secret-00000000000',
  QR_SIGNING_SECRET: 'docs-placeholder-qr-secret-0000000000000000',
  DATA_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
  OTP_PEPPER: 'docs-placeholder-pepper',
  PAYSTACK_SECRET_KEY: 'sk_test_docs_placeholder',
  QUEUE_DRIVER: 'inline',
  NODE_ENV: 'development',
};
for (const [key, value] of Object.entries(placeholders)) process.env[key] ??= value;

async function main(): Promise<void> {
  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../src/app.module');
  const { applyRouting, buildOpenApiDocument } = await import('../src/bootstrap/setup-app');
  const { loadConfiguration } = await import('../src/config/configuration');
  const app = await NestFactory.create(AppModule, { preview: true, logger: ['error'], abortOnError: false });
  applyRouting(app, loadConfiguration().apiPrefix);
  const document = buildOpenApiDocument(app);
  const outDir = join(__dirname, '..', 'docs');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'openapi.json'), `${JSON.stringify(document, null, 2)}\n`);
  const operations = Object.values(document.paths).reduce((n, item) => n + Object.keys(item).length, 0);
  console.error(`Wrote docs/openapi.json: ${Object.keys(document.paths).length} paths, ${operations} operations`);
  await app.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
