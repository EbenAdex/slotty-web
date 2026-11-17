import { existsSync } from 'fs';
import { resolve } from 'path';

/**
 * Loads a local .env file (development convenience) before configuration is
 * validated. Real environment variables always win; in containers and
 * production, variables come from the platform, not from a file.
 */
const envPath = resolve(process.cwd(), '.env');
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  const before = { ...process.env };
  process.loadEnvFile(envPath);
  for (const [key, value] of Object.entries(before)) process.env[key] = value;
}
