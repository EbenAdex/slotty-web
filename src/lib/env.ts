import { z } from "zod";

const isProd = process.env.NODE_ENV === "production";

const envSchema = z.object({
  NEXT_PUBLIC_APP_URL: isProd
    ? z.string().url()
    : z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_API_URL: z
    .union([z.string().url(), z.literal("")])
    .optional()
    .default(""),
  NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY: isProd
    ? z.string().min(1).optional()
    : z.string().min(1).optional().default("pk_test_mock_key"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

const _env = envSchema.safeParse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY: process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY,
  NODE_ENV: process.env.NODE_ENV,
});

if (!_env.success) {
  console.error("Invalid environment variables:", _env.error.format());
  throw new Error("Invalid environment variables provided.");
}

export const env = _env.data;