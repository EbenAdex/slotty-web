import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export enum NodeEnvironment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

const toBoolean = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? ['true', '1', 'yes'].includes(value.toLowerCase()) : value;
const toInt = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

/**
 * Every environment variable the application reads. Validation runs once at
 * startup so a misconfigured deployment fails immediately instead of at the
 * first payment or login.
 */
export class EnvironmentVariables {
  @IsEnum(NodeEnvironment)
  NODE_ENV: NodeEnvironment = NodeEnvironment.Development;

  @Transform(toInt) @IsInt() @Min(1) @Max(65535)
  PORT = 4000;

  @IsString()
  API_PREFIX = 'api/v1';

  @IsString() @IsNotEmpty()
  MONGODB_URI!: string;

  // Secrets: minimum lengths stop obviously weak placeholder values.
  @IsString() @MinLength(32)
  JWT_ACCESS_SECRET!: string;

  @IsString() @MinLength(32)
  JWT_REFRESH_SECRET!: string;

  @IsString()
  JWT_ACCESS_EXPIRATION = '15m';

  @IsString()
  JWT_REFRESH_EXPIRATION = '30d';

  @IsString()
  JWT_ISSUER = 'slotty-api';

  @IsString() @MinLength(32)
  QR_SIGNING_SECRET!: string;

  /** 32 bytes, base64 encoded. Encrypts TOTP secrets and bank account numbers at rest. */
  @IsString() @MinLength(44)
  DATA_ENCRYPTION_KEY!: string;

  /** Mixed into OTP hashes so a database leak alone does not allow offline brute force of 6-digit codes. */
  @IsString() @MinLength(16)
  OTP_PEPPER!: string;

  @IsString()
  REDIS_HOST = 'localhost';

  @Transform(toInt) @IsInt()
  REDIS_PORT = 6379;

  @IsOptional() @IsString()
  REDIS_PASSWORD?: string;

  @Transform(toBoolean) @IsBoolean()
  REDIS_TLS = false;

  @IsString() @IsNotEmpty()
  PAYSTACK_SECRET_KEY!: string;

  @IsOptional() @IsString()
  PAYSTACK_PUBLIC_KEY?: string;

  /** Paystack signs webhooks with the secret key; this only needs setting if a separate key is used. */
  @IsOptional() @IsString()
  PAYSTACK_WEBHOOK_SECRET?: string;

  @IsUrl({ require_tld: false })
  PAYSTACK_BASE_URL = 'https://api.paystack.co';

  @IsOptional() @IsString()
  GOOGLE_CLIENT_ID?: string;

  @IsOptional() @IsString()
  GOOGLE_CLIENT_SECRET?: string;

  @IsIn(['resend', 'log'])
  EMAIL_PROVIDER: 'resend' | 'log' = 'log';

  @IsOptional() @IsString()
  RESEND_API_KEY?: string;

  @IsString()
  EMAIL_FROM = 'Slotty <tickets@slotty.africa>';

  @IsIn(['termii', 'log', 'disabled'])
  SMS_PROVIDER: 'termii' | 'log' | 'disabled' = 'log';

  @IsOptional() @IsString()
  TERMII_API_KEY?: string;

  @IsString()
  TERMII_SENDER_ID = '';

  /** Your account's base URL from the Termii dashboard (each account has its own). Required when SMS_PROVIDER=termii. */
  @IsOptional() @IsUrl({ require_tld: true, protocols: ['https'], require_protocol: true })
  TERMII_BASE_URL?: string;

  /**
   * Termii route when a sender ID is set: generic (cheaper; does not reach
   * numbers on DND) or dnd (reaches every number; needs DND activation on the
   * sender ID). Without a sender ID, Termii's Number API is used instead.
   */
  @IsOptional() @IsIn(['generic', 'dnd'])
  TERMII_CHANNEL: 'generic' | 'dnd' = 'generic';

  @Transform(toBoolean) @IsBoolean()
  WHATSAPP_ENABLED = false;

  @IsOptional() @IsString()
  CLOUDINARY_CLOUD_NAME?: string;

  @IsOptional() @IsString()
  CLOUDINARY_API_KEY?: string;

  @IsOptional() @IsString()
  CLOUDINARY_API_SECRET?: string;

  @IsUrl({ require_tld: false })
  FRONTEND_URL = 'http://localhost:3000';

  /** Comma separated list of allowed browser origins. */
  @IsString()
  CORS_ORIGINS = 'http://localhost:3000';

  @Transform(toInt) @IsInt() @Min(60)
  OTP_TTL_SECONDS = 600;

  @Transform(toInt) @IsInt() @Min(1) @Max(10)
  OTP_MAX_ATTEMPTS = 5;

  @Transform(toInt) @IsInt() @Min(60) @Max(3600)
  RESERVATION_TTL_SECONDS = 600;

  // Defaults for admin-configurable platform settings (open business decisions, see README).
  @Transform(toInt) @IsInt() @Min(0) @Max(5000)
  DEFAULT_FEE_PERCENT_BPS = 500;

  @Transform(toInt) @IsInt() @Min(0)
  DEFAULT_FEE_FLAT_MINOR = 0;

  @Transform(toInt) @IsInt() @Min(1)
  DEFAULT_UNVERIFIED_HOST_MAX_CAPACITY = 200;

  @Transform(toInt) @IsInt() @Min(0)
  DEFAULT_LARGE_REFUND_THRESHOLD_MINOR = 50_000_00;

  @Transform(toBoolean) @IsBoolean()
  DEFAULT_REQUIRE_EVENT_APPROVAL = false;

  @Transform(toInt) @IsInt() @Min(0)
  DEFAULT_PAYOUT_HOLD_HOURS = 24;

  @Transform(toBoolean) @IsBoolean()
  SWAGGER_ENABLED = true;

  @Transform(toBoolean) @IsBoolean()
  TRUST_PROXY = false;

  /** Per-IP rate limiting. Only for automated tests; refused in production. */
  @Transform(toBoolean) @IsBoolean()
  RATE_LIMIT_ENABLED = true;

  /** Run queue workers in this process. Set false on API-only instances when workers run separately. */
  @Transform(toBoolean) @IsBoolean()
  JOBS_ENABLED = true;

  /** `bullmq` (Redis, durable) or `inline` (in-process, tests only; rejected in production). */
  @IsIn(['bullmq', 'inline'])
  QUEUE_DRIVER: 'bullmq' | 'inline' = 'bullmq';

  @IsIn(['log', 'error', 'warn', 'debug', 'verbose'])
  LOG_LEVEL: 'log' | 'error' | 'warn' | 'debug' | 'verbose' = 'log';

  @IsOptional() @IsString()
  ERROR_MONITORING_DSN?: string;
}

export function validateEnvironment(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, { enableImplicitConversion: false });
  const errors = validateSync(validated, { skipMissingProperties: false, whitelist: false });
  if (errors.length > 0) {
    const details = errors
      .map((e) => `${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`)
      .join('\n  ');
    throw new Error(`Invalid environment configuration:\n  ${details}`);
  }
  const keyBytes = Buffer.from(validated.DATA_ENCRYPTION_KEY, 'base64');
  if (keyBytes.length !== 32) {
    throw new Error('Invalid environment configuration:\n  DATA_ENCRYPTION_KEY must be 32 bytes, base64 encoded');
  }
  if (validated.EMAIL_PROVIDER === 'resend' && !validated.RESEND_API_KEY) {
    throw new Error('Invalid environment configuration:\n  RESEND_API_KEY is required when EMAIL_PROVIDER=resend');
  }
  if (validated.SMS_PROVIDER === 'termii' && !validated.TERMII_API_KEY) {
    throw new Error('Invalid environment configuration:\n  TERMII_API_KEY is required when SMS_PROVIDER=termii');
  }
  if (validated.SMS_PROVIDER === 'termii' && !validated.TERMII_BASE_URL) {
    throw new Error('Invalid environment configuration:\n  TERMII_BASE_URL is required when SMS_PROVIDER=termii (copy it from your Termii dashboard)');
  }
  if (validated.NODE_ENV === NodeEnvironment.Production) {
    if (!validated.RATE_LIMIT_ENABLED) {
      throw new Error('Invalid environment configuration:\n  RATE_LIMIT_ENABLED=false is not allowed in production');
    }
    if (validated.QUEUE_DRIVER === 'inline') {
      throw new Error('Invalid environment configuration:\n  QUEUE_DRIVER=inline is not durable and is not allowed in production');
    }
    if (validated.EMAIL_PROVIDER === 'log') {
      throw new Error('Invalid environment configuration:\n  EMAIL_PROVIDER=log is not allowed in production');
    }
    if (validated.PAYSTACK_SECRET_KEY.startsWith('sk_test_') && process.env.ALLOW_PAYSTACK_TEST_IN_PRODUCTION !== 'true') {
      throw new Error(
        'Invalid environment configuration:\n  a Paystack test key is configured in production (set ALLOW_PAYSTACK_TEST_IN_PRODUCTION=true for a staging pilot)',
      );
    }
  }
  return validated;
}
