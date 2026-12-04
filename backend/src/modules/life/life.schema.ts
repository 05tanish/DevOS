import { z } from 'zod';

const dateStrSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const mealTypeEnum = z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK', 'CUSTOM']);
export const workoutStatusEnum = z.enum(['NOT_STARTED', 'COMPLETED', 'SKIPPED']);
export const dataSourceEnum = z.enum([
  'MANUAL',
  'ESTIMATED',
  'AI_ESTIMATED',
  'ANDROID_HEALTH_CONNECT',
  'ANDROID_USAGE_STATS',
  'APPLE_HEALTHKIT',
  'APPLE_SCREEN_TIME',
]);

export const goalsUpdateSchema = z.object({
  calorieGoal: z.number().int().min(500).max(10000).optional(),
  waterGoalMl: z.number().int().min(250).max(15000).optional(),
  stepsGoal: z.number().int().min(500).max(100000).optional(),
  workoutGoalMin: z.number().int().min(5).max(600).optional(),
  screenTimeLimitMin: z.number().int().min(15).max(1440).optional(),
  aiFoodEstimationConsent: z.boolean().optional(),
  timezone: z.string().min(1).max(80).optional(),
});

export const foodCreateSchema = z.object({
  entryDate: dateStrSchema.optional(),
  mealType: mealTypeEnum.default('CUSTOM'),
  name: z.string().trim().min(1, 'Food name is required').max(140),
  portionLabel: z.string().trim().max(80).optional().nullable(),
  servings: z.number().min(0.1).max(100).default(1),
  calories: z.number().min(0).max(20000),
  proteinG: z.number().min(0).max(2000).default(0),
  carbsG: z.number().min(0).max(2000).default(0),
  fatG: z.number().min(0).max(2000).default(0),
  fiberG: z.number().min(0).max(500).default(0),
  notes: z.string().trim().max(500).optional().nullable(),
  isEstimate: z.boolean().default(true),
  source: dataSourceEnum.default('MANUAL'),
  clientId: z.string().trim().max(120).optional().nullable(),
});

export const foodUpdateSchema = foodCreateSchema.partial();

export const foodAiEstimateSchema = z.object({
  query: z.string().trim().min(2, 'Enter a meal description to estimate').max(220),
});

export const waterCreateSchema = z.object({
  entryDate: dateStrSchema.optional(),
  amountMl: z.number().int().min(1).max(5000),
  notes: z.string().trim().max(300).optional().nullable(),
  source: dataSourceEnum.default('MANUAL'),
  clientId: z.string().trim().max(120).optional().nullable(),
});

export const waterUpdateSchema = waterCreateSchema.partial();

export const activityUpsertSchema = z.object({
  entryDate: dateStrSchema.optional(),
  steps: z.number().int().min(0).max(250000).default(0),
  walkingMinutes: z.number().int().min(0).max(1440).default(0),
  activeMinutes: z.number().int().min(0).max(1440).default(0),
  distanceKm: z.number().min(0).max(500).default(0),
  caloriesBurned: z.number().int().min(0).max(20000).default(0),
  source: dataSourceEnum.default('MANUAL'),
  isEstimate: z.boolean().default(false),
  notes: z.string().trim().max(500).optional().nullable(),
  clientId: z.string().trim().max(120).optional().nullable(),
});

export const workoutCreateSchema = z.object({
  entryDate: dateStrSchema.optional(),
  title: z.string().trim().min(1, 'Workout title is required').max(140),
  workoutType: z.string().trim().max(60).default('GENERAL'),
  status: workoutStatusEnum.default('NOT_STARTED'),
  durationMin: z.number().int().min(1).max(600).default(30),
  caloriesBurned: z.number().int().min(0).max(10000).optional().nullable(),
  skippedReason: z.string().trim().max(240).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  source: dataSourceEnum.default('MANUAL'),
  clientId: z.string().trim().max(120).optional().nullable(),
});

export const workoutUpdateSchema = workoutCreateSchema.partial();

export const screenTimeUpsertSchema = z.object({
  entryDate: dateStrSchema.optional(),
  totalMinutes: z.number().int().min(0).max(1440),
  productiveMinutes: z.number().int().min(0).max(1440).default(0),
  distractionMinutes: z.number().int().min(0).max(1440).default(0),
  pickupCount: z.number().int().min(0).max(5000).optional().nullable(),
  topAppCategory: z.string().trim().max(80).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  source: dataSourceEnum.default('MANUAL'),
  isEstimate: z.boolean().default(true),
  clientId: z.string().trim().max(120).optional().nullable(),
});

export const integrationStatusSchema = z.object({
  provider: z.enum(['ANDROID_HEALTH_CONNECT', 'ANDROID_USAGE_STATS', 'APPLE_HEALTHKIT', 'APPLE_SCREEN_TIME']),
  platform: z.enum(['ANDROID', 'IOS', 'WEB_PWA']),
  permissionStatus: z.enum(['NOT_REQUESTED', 'GRANTED', 'DENIED', 'UNAVAILABLE_IN_PWA']),
  lastSyncSummary: z.string().trim().max(240).optional().nullable(),
  metadataJson: z.string().max(1000).optional().nullable(),
});

export const offlineSyncBatchSchema = z.object({
  items: z
    .array(
      z.object({
        clientId: z.string().trim().min(1).max(120),
        kind: z.enum(['food', 'water', 'activity', 'workout', 'screenTime']),
        payload: z.record(z.unknown()),
      })
    )
    .max(100),
});
