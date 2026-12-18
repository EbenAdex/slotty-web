import { EnvironmentVariables, NodeEnvironment, validateEnvironment } from './env.validation';

/**
 * Typed, grouped view of the validated environment. Services inject
 * `ConfigService<AppConfig, true>` and read e.g. `config.get('paystack', { infer: true })`.
 */
export interface AppConfig {
  env: NodeEnvironment;
  isProduction: boolean;
  port: number;
  apiPrefix: string;
  frontendUrl: string;
  corsOrigins: string[];
  trustProxy: boolean;
  rateLimitEnabled: boolean;
  swaggerEnabled: boolean;
  jobsEnabled: boolean;
  queueDriver: 'bullmq' | 'inline';
  logLevel: EnvironmentVariables['LOG_LEVEL'];
  errorMonitoringDsn?: string;
  mongodb: { uri: string };
  redis: { host: string; port: number; password?: string; tls: boolean };
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessExpiration: string;
    refreshExpiration: string;
    issuer: string;
  };
  security: { qrSigningSecret: string; dataEncryptionKey: Buffer; otpPepper: string };
  otp: { ttlSeconds: number; maxAttempts: number };
  reservations: { ttlSeconds: number };
  paystack: { secretKey: string; publicKey?: string; webhookSecret: string; baseUrl: string };
  google: { clientId?: string; clientSecret?: string };
  email: { provider: 'resend' | 'log'; resendApiKey?: string; from: string };
  sms: { provider: 'termii' | 'log' | 'disabled'; termiiApiKey?: string; termiiSenderId: string; termiiChannel: 'generic' | 'dnd'; termiiBaseUrl: string };
  whatsapp: { enabled: boolean };
  cloudinary: { cloudName?: string; apiKey?: string; apiSecret?: string };
  platformDefaults: {
    feePercentBps: number;
    feeFlatMinor: number;
    unverifiedHostMaxCapacity: number;
    largeRefundThresholdMinor: number;
    requireEventApproval: boolean;
    payoutHoldHours: number;
  };
}

export function buildConfiguration(env: EnvironmentVariables): AppConfig {
  return {
    env: env.NODE_ENV,
    isProduction: env.NODE_ENV === NodeEnvironment.Production,
    port: env.PORT,
    apiPrefix: env.API_PREFIX.replace(/^\/+|\/+$/g, ''),
    frontendUrl: env.FRONTEND_URL.replace(/\/+$/, ''),
    corsOrigins: env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
    trustProxy: env.TRUST_PROXY,
    rateLimitEnabled: env.RATE_LIMIT_ENABLED,
    swaggerEnabled: env.SWAGGER_ENABLED,
    jobsEnabled: env.JOBS_ENABLED,
    queueDriver: env.QUEUE_DRIVER,
    logLevel: env.LOG_LEVEL,
    errorMonitoringDsn: env.ERROR_MONITORING_DSN,
    mongodb: { uri: env.MONGODB_URI },
    redis: { host: env.REDIS_HOST, port: env.REDIS_PORT, password: env.REDIS_PASSWORD, tls: env.REDIS_TLS },
    jwt: {
      accessSecret: env.JWT_ACCESS_SECRET,
      refreshSecret: env.JWT_REFRESH_SECRET,
      accessExpiration: env.JWT_ACCESS_EXPIRATION,
      refreshExpiration: env.JWT_REFRESH_EXPIRATION,
      issuer: env.JWT_ISSUER,
    },
    security: {
      qrSigningSecret: env.QR_SIGNING_SECRET,
      dataEncryptionKey: Buffer.from(env.DATA_ENCRYPTION_KEY, 'base64'),
      otpPepper: env.OTP_PEPPER,
    },
    otp: { ttlSeconds: env.OTP_TTL_SECONDS, maxAttempts: env.OTP_MAX_ATTEMPTS },
    reservations: { ttlSeconds: env.RESERVATION_TTL_SECONDS },
    paystack: {
      secretKey: env.PAYSTACK_SECRET_KEY,
      publicKey: env.PAYSTACK_PUBLIC_KEY,
      webhookSecret: env.PAYSTACK_WEBHOOK_SECRET ?? env.PAYSTACK_SECRET_KEY,
      baseUrl: env.PAYSTACK_BASE_URL.replace(/\/+$/, ''),
    },
    google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
    email: { provider: env.EMAIL_PROVIDER, resendApiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM },
    sms: { provider: env.SMS_PROVIDER, termiiApiKey: env.TERMII_API_KEY, termiiSenderId: env.TERMII_SENDER_ID.trim(), termiiChannel: env.TERMII_CHANNEL, termiiBaseUrl: (env.TERMII_BASE_URL ?? '').replace(/\/+$/, '').replace(/\/api$/, '') },
    whatsapp: { enabled: env.WHATSAPP_ENABLED },
    cloudinary: {
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      apiSecret: env.CLOUDINARY_API_SECRET,
    },
    platformDefaults: {
      feePercentBps: env.DEFAULT_FEE_PERCENT_BPS,
      feeFlatMinor: env.DEFAULT_FEE_FLAT_MINOR,
      unverifiedHostMaxCapacity: env.DEFAULT_UNVERIFIED_HOST_MAX_CAPACITY,
      largeRefundThresholdMinor: env.DEFAULT_LARGE_REFUND_THRESHOLD_MINOR,
      requireEventApproval: env.DEFAULT_REQUIRE_EVENT_APPROVAL,
      payoutHoldHours: env.DEFAULT_PAYOUT_HOLD_HOURS,
    },
  };
}

export function loadConfiguration(): AppConfig {
  return buildConfiguration(validateEnvironment(process.env));
}
