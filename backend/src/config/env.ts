import { z } from 'zod';

const envSchema = z.object({
  // Database — Supabase / Neon PostgreSQL (Productivity)
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DIRECT_URL:   z.string().optional(),

  // Separate Health Database (DEVOS LIFE — strictly isolated from DATABASE_URL)
  HEALTH_DATABASE_URL: z.string().optional(),
  HEALTH_DIRECT_URL:   z.string().optional(),

  // Auth
  JWT_SECRET:     z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRY:     z.string().default('7d'),
  ALLOWED_EMAILS: z.string().default(''),
  AUTOFILL_ENCRYPTION_KEY: z.string().optional(),
  AUTOFILL_KEY_ID: z.string().optional().default('k2'),
  AUTOFILL_PREVIOUS_ENCRYPTION_KEYS: z.string().optional(),
  ALLOW_LOCAL_PRIVATE_STORAGE: z.string().optional(),

  // App
  PORT:         z.string().default('8080').transform(Number),
  NODE_ENV:     z.enum(['development', 'production', 'test']).default('development'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  BACKEND_URL:  z.string().optional(), // Full backend URL for file URLs in production

  // Email — Resend
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM:     z.string().optional().default('DevOS <onboarding@resend.dev>'),

  // Telegram (optional)
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID:   z.string().optional(),

  // Cloudinary (file storage)
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY:    z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),

  // Supabase Storage (optional — LEGACY, being replaced by Cloudinary)
  SUPABASE_URL:            z.string().optional(),
  SUPABASE_SERVICE_KEY:    z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().optional().default('devos-files'),

  // Upstash Redis (optional — used for rate limiting)
  UPSTASH_REDIS_REST_URL:   z.string().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),

  // OpenAI (optional — used for AI research & assistant features)
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL:   z.string().optional().default('gpt-4o-mini'),

  // Gemini (optional — used for Vision AI capture & assistant)
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL:   z.string().optional().default('gemini-2.5-flash'),

  // Private Storage & Capture Limits
  PRIVATE_STORAGE_DIR:        z.string().optional().default('private_uploads'),
  PRIVATE_SUPABASE_BUCKET:    z.string().optional(),
  MAX_CAPTURE_BYTES:          z.string().optional().default('10485760').transform(Number),
  MAX_USER_CAPTURE_QUOTA_BYTES: z.string().optional().default('262144000').transform(Number),

  // AI & Security Controls
  CORS_ORIGINS:       z.string().optional().default(''),
  AI_RATE_LIMIT_MAX:  z.string().optional().default('30').transform(Number),

  // Web Push (VAPID)
  VAPID_PUBLIC_KEY:  z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT:     z.string().optional().default('mailto:admin@devos.local'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production') {
  const afKey = parsed.data.AUTOFILL_ENCRYPTION_KEY?.trim() || '';
  if (afKey.length < 32) {
    console.error('❌ AUTOFILL_ENCRYPTION_KEY must be set to at least 32 characters in production.');
    process.exit(1);
  }
}

export const env = parsed.data;

export const getAllowedEmails = (): string[] => {
  if (!env.ALLOWED_EMAILS) return [];
  return env.ALLOWED_EMAILS.split(',').map((e) => e.trim().toLowerCase());
};
