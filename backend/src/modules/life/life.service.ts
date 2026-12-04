import { getHealthDbStatus, getHealthPrisma } from '../../config/health-database';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import {
  foodCreateSchema,
  waterCreateSchema,
  activityUpsertSchema,
  workoutCreateSchema,
  screenTimeUpsertSchema,
} from './life.schema';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function dateDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

async function recordAudit(devosUserId: string, action: string, resourceType: string, status = 'SUCCESS') {
  try {
    const db = getHealthPrisma();
    await db.healthAuditEvent.create({
      data: { devosUserId, action, resourceType, status },
    });
  } catch {
    // Non-blocking audit trail; never emit sensitive payload to stdout
  }
}

export async function getStatus() {
  const dbStatus = getHealthDbStatus();
  if (!dbStatus.configured || !dbStatus.isolated) {
    return {
      ...dbStatus,
      reachable: false,
      aiFoodEstimatorAvailable: Boolean(env.GEMINI_API_KEY),
    };
  }

  try {
    const db = getHealthPrisma();
    await db.$queryRaw`SELECT 1`;
    return {
      ...dbStatus,
      reachable: true,
      aiFoodEstimatorAvailable: Boolean(env.GEMINI_API_KEY),
    };
  } catch (err) {
    return {
      configured: true,
      isolated: true,
      reachable: false,
      reason: err instanceof Error ? err.message : 'Unable to reach isolated health database',
      aiFoodEstimatorAvailable: Boolean(env.GEMINI_API_KEY),
    };
  }
}

export async function getOrCreateProfile(devosUserId: string) {
  const db = getHealthPrisma();
  return db.healthProfile.upsert({
    where: { devosUserId },
    create: { devosUserId },
    update: {},
  });
}

export async function updateProfileGoals(devosUserId: string, data: Record<string, unknown>) {
  const db = getHealthPrisma();
  const profile = await db.healthProfile.upsert({
    where: { devosUserId },
    create: { devosUserId, ...data },
    update: data,
  });
  await recordAudit(devosUserId, 'GOALS_UPDATED', 'HealthProfile');
  return profile;
}

export async function getOverview(devosUserId: string, targetDate?: string) {
  const db = getHealthPrisma();
  const dateStr = targetDate || todayIso();
  const since7d = dateDaysAgo(6);

  const [profile, foodToday, waterToday, activityToday, workoutsToday, screenToday, integrations, food7d, water7d, activity7d, screen7d] =
    await Promise.all([
      getOrCreateProfile(devosUserId),
      db.foodEntry.findMany({ where: { devosUserId, entryDate: dateStr }, orderBy: { createdAt: 'desc' } }),
      db.waterEntry.findMany({ where: { devosUserId, entryDate: dateStr }, orderBy: { loggedAt: 'desc' } }),
      db.activityLog.findUnique({ where: { devosUserId_entryDate: { devosUserId, entryDate: dateStr } } }),
      db.workoutSession.findMany({ where: { devosUserId, entryDate: dateStr }, orderBy: { createdAt: 'desc' } }),
      db.screenTimeLog.findUnique({ where: { devosUserId_entryDate: { devosUserId, entryDate: dateStr } } }),
      db.healthIntegrationStatus.findMany({ where: { devosUserId } }),
      db.foodEntry.findMany({ where: { devosUserId, entryDate: { gte: since7d, lte: dateStr } }, select: { entryDate: true, calories: true } }),
      db.waterEntry.findMany({ where: { devosUserId, entryDate: { gte: since7d, lte: dateStr } }, select: { entryDate: true, amountMl: true } }),
      db.activityLog.findMany({ where: { devosUserId, entryDate: { gte: since7d, lte: dateStr } }, select: { entryDate: true, steps: true, walkingMinutes: true } }),
      db.screenTimeLog.findMany({ where: { devosUserId, entryDate: { gte: since7d, lte: dateStr } }, select: { entryDate: true, totalMinutes: true } }),
    ]);

  const caloriesConsumed = Math.round(foodToday.reduce((sum, f) => sum + f.calories, 0));
  const proteinG = +foodToday.reduce((sum, f) => sum + f.proteinG, 0).toFixed(1);
  const carbsG = +foodToday.reduce((sum, f) => sum + f.carbsG, 0).toFixed(1);
  const fatG = +foodToday.reduce((sum, f) => sum + f.fatG, 0).toFixed(1);
  const waterTotalMl = waterToday.reduce((sum, w) => sum + w.amountMl, 0);

  const workoutSummary = {
    total: workoutsToday.length,
    completed: workoutsToday.filter((w) => w.status === 'COMPLETED').length,
    skipped: workoutsToday.filter((w) => w.status === 'SKIPPED').length,
    notStarted: workoutsToday.filter((w) => w.status === 'NOT_STARTED').length,
    completedMinutes: workoutsToday
      .filter((w) => w.status === 'COMPLETED')
      .reduce((sum, w) => sum + w.durationMin, 0),
  };

  // Build normalized 7-day trend array
  const trendMap = new Map<string, { date: string; calories: number; waterMl: number; steps: number; screenMinutes: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = dateDaysAgo(i);
    trendMap.set(d, { date: d, calories: 0, waterMl: 0, steps: 0, screenMinutes: 0 });
  }
  food7d.forEach((f) => {
    const row = trendMap.get(f.entryDate);
    if (row) row.calories += Math.round(f.calories);
  });
  water7d.forEach((w) => {
    const row = trendMap.get(w.entryDate);
    if (row) row.waterMl += w.amountMl;
  });
  activity7d.forEach((a) => {
    const row = trendMap.get(a.entryDate);
    if (row) row.steps = a.steps;
  });
  screen7d.forEach((s) => {
    const row = trendMap.get(s.entryDate);
    if (row) row.screenMinutes = s.totalMinutes;
  });

  return {
    date: dateStr,
    profile,
    summary: {
      caloriesConsumed,
      caloriesRemaining: Math.max(profile.calorieGoal - caloriesConsumed, 0),
      macros: { proteinG, carbsG, fatG },
      waterTotalMl,
      steps: activityToday?.steps ?? 0,
      walkingMinutes: activityToday?.walkingMinutes ?? 0,
      activeMinutes: activityToday?.activeMinutes ?? 0,
      workouts: workoutSummary,
      screenTimeMinutes: screenToday?.totalMinutes ?? 0,
      screenTimeLimitMin: profile.screenTimeLimitMin,
    },
    foodEntries: foodToday,
    waterEntries: waterToday,
    activityLog: activityToday,
    workouts: workoutsToday,
    screenTimeLog: screenToday,
    integrations,
    trend7d: Array.from(trendMap.values()),
  };
}

export async function getHistory(devosUserId: string, days = 30) {
  const db = getHealthPrisma();
  const clampedDays = Math.min(Math.max(days, 7), 90);
  const since = dateDaysAgo(clampedDays - 1);
  const until = todayIso();

  const [food, water, activity, workouts, screen] = await Promise.all([
    db.foodEntry.findMany({ where: { devosUserId, entryDate: { gte: since, lte: until } }, orderBy: { entryDate: 'desc' } }),
    db.waterEntry.findMany({ where: { devosUserId, entryDate: { gte: since, lte: until } }, orderBy: { entryDate: 'desc' } }),
    db.activityLog.findMany({ where: { devosUserId, entryDate: { gte: since, lte: until } }, orderBy: { entryDate: 'desc' } }),
    db.workoutSession.findMany({ where: { devosUserId, entryDate: { gte: since, lte: until } }, orderBy: { entryDate: 'desc' } }),
    db.screenTimeLog.findMany({ where: { devosUserId, entryDate: { gte: since, lte: until } }, orderBy: { entryDate: 'desc' } }),
  ]);

  const byDay = new Map<string, {
    date: string;
    calories: number;
    waterMl: number;
    steps: number;
    walkingMinutes: number;
    workoutsCompleted: number;
    workoutsSkipped: number;
    screenMinutes: number;
  }>();

  for (let i = 0; i < clampedDays; i++) {
    const d = dateDaysAgo(i);
    byDay.set(d, {
      date: d,
      calories: 0,
      waterMl: 0,
      steps: 0,
      walkingMinutes: 0,
      workoutsCompleted: 0,
      workoutsSkipped: 0,
      screenMinutes: 0,
    });
  }

  food.forEach((f) => {
    const day = byDay.get(f.entryDate);
    if (day) day.calories += Math.round(f.calories);
  });
  water.forEach((w) => {
    const day = byDay.get(w.entryDate);
    if (day) day.waterMl += w.amountMl;
  });
  activity.forEach((a) => {
    const day = byDay.get(a.entryDate);
    if (day) {
      day.steps = a.steps;
      day.walkingMinutes = a.walkingMinutes;
    }
  });
  workouts.forEach((wo) => {
    const day = byDay.get(wo.entryDate);
    if (day) {
      if (wo.status === 'COMPLETED') day.workoutsCompleted += 1;
      if (wo.status === 'SKIPPED') day.workoutsSkipped += 1;
    }
  });
  screen.forEach((s) => {
    const day = byDay.get(s.entryDate);
    if (day) day.screenMinutes = s.totalMinutes;
  });

  return Array.from(byDay.values()).filter(
    (d) =>
      d.calories > 0 ||
      d.waterMl > 0 ||
      d.steps > 0 ||
      d.workoutsCompleted > 0 ||
      d.workoutsSkipped > 0 ||
      d.screenMinutes > 0
  );
}

/* ─── Nutrition CRUD & Consent-Gated AI Estimator ─── */
export async function listFood(devosUserId: string, entryDate?: string) {
  const db = getHealthPrisma();
  return db.foodEntry.findMany({
    where: { devosUserId, ...(entryDate ? { entryDate } : {}) },
    orderBy: { createdAt: 'desc' },
    take: 150,
  });
}

export async function createFood(devosUserId: string, input: ReturnType<typeof foodCreateSchema.parse>) {
  const db = getHealthPrisma();
  const entryDate = input.entryDate || todayIso();

  if (input.clientId) {
    const existing = await db.foodEntry.findUnique({
      where: { devosUserId_clientId: { devosUserId, clientId: input.clientId } },
    });
    if (existing) return existing;
  }

  const created = await db.foodEntry.create({
    data: {
      devosUserId,
      entryDate,
      mealType: input.mealType,
      name: input.name,
      portionLabel: input.portionLabel ?? null,
      servings: input.servings,
      calories: input.calories,
      proteinG: input.proteinG,
      carbsG: input.carbsG,
      fatG: input.fatG,
      fiberG: input.fiberG,
      notes: input.notes ?? null,
      isEstimate: input.isEstimate,
      source: input.source,
      clientId: input.clientId ?? null,
    },
  });
  await recordAudit(devosUserId, 'FOOD_LOGGED', 'FoodEntry');
  return created;
}

export async function updateFood(devosUserId: string, id: string, data: Record<string, unknown>) {
  const db = getHealthPrisma();
  const existing = await db.foodEntry.findFirst({ where: { id, devosUserId } });
  if (!existing) throw new AppError('Food entry not found', 404);
  const updated = await db.foodEntry.update({ where: { id }, data });
  await recordAudit(devosUserId, 'FOOD_UPDATED', 'FoodEntry');
  return updated;
}

export async function deleteFood(devosUserId: string, id: string) {
  const db = getHealthPrisma();
  const existing = await db.foodEntry.findFirst({ where: { id, devosUserId } });
  if (!existing) throw new AppError('Food entry not found', 404);
  await db.foodEntry.delete({ where: { id } });
  await recordAudit(devosUserId, 'FOOD_DELETED', 'FoodEntry');
}

export async function estimateNutrition(devosUserId: string, query: string) {
  const profile = await getOrCreateProfile(devosUserId);
  if (!profile.aiFoodEstimationConsent) {
    throw new AppError(
      'AI nutrition estimation is opt-in. Enable AI food estimation consent in DEVOS LIFE Settings first.',
      403
    );
  }

  if (!env.GEMINI_API_KEY) {
    throw new AppError(
      'AI food estimator is not configured on this server. Please enter estimated nutrition manually.',
      503
    );
  }

  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const prompt = `Estimate calories and macronutrients for this meal description: "${query}".
Respond ONLY with strict valid JSON (no markdown) with numeric estimates for:
{"name": string, "portionLabel": string, "calories": number, "proteinG": number, "carbsG": number, "fatG": number, "fiberG": number, "confidenceNote": string}`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
      }),
    }
  );

  if (!response.ok) {
    await recordAudit(devosUserId, 'AI_FOOD_ESTIMATE', 'FoodEntry', 'FAILED');
    throw new AppError('Unable to reach AI estimator right now. Enter nutrition manually.', 502);
  }

  const json = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '';

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new AppError('AI response could not be parsed cleanly. Enter nutrition manually.', 502);
  }

  await recordAudit(devosUserId, 'AI_FOOD_ESTIMATE', 'FoodEntry');

  return {
    name: String(parsed.name || query),
    portionLabel: String(parsed.portionLabel || '1 serving (est.)'),
    calories: Math.max(0, Math.round(Number(parsed.calories) || 0)),
    proteinG: Math.max(0, Number((Number(parsed.proteinG) || 0).toFixed(1))),
    carbsG: Math.max(0, Number((Number(parsed.carbsG) || 0).toFixed(1))),
    fatG: Math.max(0, Number((Number(parsed.fatG) || 0).toFixed(1))),
    fiberG: Math.max(0, Number((Number(parsed.fiberG) || 0).toFixed(1))),
    confidenceNote: String(parsed.confidenceNote || 'AI approximation — review before saving.'),
    isEstimate: true,
    source: 'AI_ESTIMATED' as const,
  };
}

/* ─── Water CRUD ─── */
export async function listWater(devosUserId: string, entryDate?: string) {
  const db = getHealthPrisma();
  return db.waterEntry.findMany({
    where: { devosUserId, ...(entryDate ? { entryDate } : {}) },
    orderBy: { loggedAt: 'desc' },
    take: 150,
  });
}

export async function createWater(devosUserId: string, input: ReturnType<typeof waterCreateSchema.parse>) {
  const db = getHealthPrisma();
  const entryDate = input.entryDate || todayIso();

  if (input.clientId) {
    const existing = await db.waterEntry.findUnique({
      where: { devosUserId_clientId: { devosUserId, clientId: input.clientId } },
    });
    if (existing) return existing;
  }

  const created = await db.waterEntry.create({
    data: {
      devosUserId,
      entryDate,
      amountMl: input.amountMl,
      notes: input.notes ?? null,
      source: input.source,
      clientId: input.clientId ?? null,
    },
  });
  await recordAudit(devosUserId, 'WATER_LOGGED', 'WaterEntry');
  return created;
}

export async function updateWater(devosUserId: string, id: string, data: Record<string, unknown>) {
  const db = getHealthPrisma();
  const existing = await db.waterEntry.findFirst({ where: { id, devosUserId } });
  if (!existing) throw new AppError('Water entry not found', 404);
  const updated = await db.waterEntry.update({ where: { id }, data });
  await recordAudit(devosUserId, 'WATER_UPDATED', 'WaterEntry');
  return updated;
}

export async function deleteWater(devosUserId: string, id: string) {
  const db = getHealthPrisma();
  const existing = await db.waterEntry.findFirst({ where: { id, devosUserId } });
  if (!existing) throw new AppError('Water entry not found', 404);
  await db.waterEntry.delete({ where: { id } });
  await recordAudit(devosUserId, 'WATER_DELETED', 'WaterEntry');
}

/* ─── Steps & Activity Upsert ─── */
export async function listActivity(devosUserId: string, days = 30) {
  const db = getHealthPrisma();
  return db.activityLog.findMany({
    where: { devosUserId, entryDate: { gte: dateDaysAgo(days - 1) } },
    orderBy: { entryDate: 'desc' },
  });
}

export async function upsertActivity(devosUserId: string, input: ReturnType<typeof activityUpsertSchema.parse>) {
  const db = getHealthPrisma();
  const entryDate = input.entryDate || todayIso();

  const saved = await db.activityLog.upsert({
    where: { devosUserId_entryDate: { devosUserId, entryDate } },
    create: {
      devosUserId,
      entryDate,
      steps: input.steps,
      walkingMinutes: input.walkingMinutes,
      activeMinutes: input.activeMinutes,
      distanceKm: input.distanceKm,
      caloriesBurned: input.caloriesBurned,
      source: input.source,
      isEstimate: input.isEstimate,
      notes: input.notes ?? null,
      clientId: input.clientId ?? null,
    },
    update: {
      steps: input.steps,
      walkingMinutes: input.walkingMinutes,
      activeMinutes: input.activeMinutes,
      distanceKm: input.distanceKm,
      caloriesBurned: input.caloriesBurned,
      source: input.source,
      isEstimate: input.isEstimate,
      notes: input.notes ?? null,
      clientId: input.clientId ?? null,
    },
  });
  await recordAudit(devosUserId, 'ACTIVITY_UPSERTED', 'ActivityLog');
  return saved;
}

/* ─── Workout Sessions (Strictly separate from Productivity Task status) ─── */
export async function listWorkouts(devosUserId: string, entryDate?: string) {
  const db = getHealthPrisma();
  return db.workoutSession.findMany({
    where: { devosUserId, ...(entryDate ? { entryDate } : {}) },
    orderBy: { createdAt: 'desc' },
    take: 150,
  });
}

export async function createWorkout(devosUserId: string, input: ReturnType<typeof workoutCreateSchema.parse>) {
  const db = getHealthPrisma();
  const entryDate = input.entryDate || todayIso();

  if (input.clientId) {
    const existing = await db.workoutSession.findUnique({
      where: { devosUserId_clientId: { devosUserId, clientId: input.clientId } },
    });
    if (existing) return existing;
  }

  const created = await db.workoutSession.create({
    data: {
      devosUserId,
      entryDate,
      title: input.title,
      workoutType: input.workoutType,
      status: input.status,
      durationMin: input.durationMin,
      caloriesBurned: input.caloriesBurned ?? null,
      completedAt: input.status === 'COMPLETED' ? new Date() : null,
      skippedReason: input.status === 'SKIPPED' ? (input.skippedReason ?? null) : null,
      notes: input.notes ?? null,
      source: input.source,
      clientId: input.clientId ?? null,
    },
  });
  await recordAudit(devosUserId, 'WORKOUT_CREATED', 'WorkoutSession');
  return created;
}

export async function updateWorkout(devosUserId: string, id: string, data: Record<string, unknown>) {
  const db = getHealthPrisma();
  const existing = await db.workoutSession.findFirst({ where: { id, devosUserId } });
  if (!existing) throw new AppError('Workout session not found', 404);

  const nextStatus = data.status as 'NOT_STARTED' | 'COMPLETED' | 'SKIPPED' | undefined;
  const patch: Record<string, unknown> = { ...data };
  if (nextStatus === 'COMPLETED') {
    patch.completedAt = existing.completedAt ?? new Date();
    patch.skippedReason = null;
  } else if (nextStatus === 'SKIPPED') {
    patch.completedAt = null;
  } else if (nextStatus === 'NOT_STARTED') {
    patch.completedAt = null;
    patch.skippedReason = null;
  }

  const updated = await db.workoutSession.update({ where: { id }, data: patch });
  await recordAudit(devosUserId, 'WORKOUT_UPDATED', 'WorkoutSession');
  return updated;
}

export async function deleteWorkout(devosUserId: string, id: string) {
  const db = getHealthPrisma();
  const existing = await db.workoutSession.findFirst({ where: { id, devosUserId } });
  if (!existing) throw new AppError('Workout session not found', 404);
  await db.workoutSession.delete({ where: { id } });
  await recordAudit(devosUserId, 'WORKOUT_DELETED', 'WorkoutSession');
}

/* ─── Digital Wellbeing / Screen Time ─── */
export async function listScreenTime(devosUserId: string, days = 30) {
  const db = getHealthPrisma();
  return db.screenTimeLog.findMany({
    where: { devosUserId, entryDate: { gte: dateDaysAgo(days - 1) } },
    orderBy: { entryDate: 'desc' },
  });
}

export async function upsertScreenTime(devosUserId: string, input: ReturnType<typeof screenTimeUpsertSchema.parse>) {
  const db = getHealthPrisma();
  const entryDate = input.entryDate || todayIso();

  const saved = await db.screenTimeLog.upsert({
    where: { devosUserId_entryDate: { devosUserId, entryDate } },
    create: {
      devosUserId,
      entryDate,
      totalMinutes: input.totalMinutes,
      productiveMinutes: input.productiveMinutes,
      distractionMinutes: input.distractionMinutes,
      pickupCount: input.pickupCount ?? null,
      topAppCategory: input.topAppCategory ?? null,
      notes: input.notes ?? null,
      source: input.source,
      isEstimate: input.isEstimate,
      clientId: input.clientId ?? null,
    },
    update: {
      totalMinutes: input.totalMinutes,
      productiveMinutes: input.productiveMinutes,
      distractionMinutes: input.distractionMinutes,
      pickupCount: input.pickupCount ?? null,
      topAppCategory: input.topAppCategory ?? null,
      notes: input.notes ?? null,
      source: input.source,
      isEstimate: input.isEstimate,
      clientId: input.clientId ?? null,
    },
  });
  await recordAudit(devosUserId, 'SCREEN_TIME_UPSERTED', 'ScreenTimeLog');
  return saved;
}

/* ─── Device Health & Usage Platform Bridge Status ─── */
export async function listIntegrations(devosUserId: string) {
  const db = getHealthPrisma();
  return db.healthIntegrationStatus.findMany({ where: { devosUserId }, orderBy: { provider: 'asc' } });
}

export async function updateIntegrationStatus(
  devosUserId: string,
  input: {
    provider: string;
    platform: string;
    permissionStatus: string;
    lastSyncSummary?: string | null;
    metadataJson?: string | null;
  }
) {
  const db = getHealthPrisma();
  const saved = await db.healthIntegrationStatus.upsert({
    where: { devosUserId_provider: { devosUserId, provider: input.provider } },
    create: {
      devosUserId,
      provider: input.provider,
      platform: input.platform,
      permissionStatus: input.permissionStatus,
      lastSyncedAt: input.permissionStatus === 'GRANTED' ? new Date() : null,
      lastSyncSummary: input.lastSyncSummary ?? null,
      metadataJson: input.metadataJson ?? null,
    },
    update: {
      platform: input.platform,
      permissionStatus: input.permissionStatus,
      lastSyncedAt: input.permissionStatus === 'GRANTED' ? new Date() : undefined,
      lastSyncSummary: input.lastSyncSummary ?? null,
      metadataJson: input.metadataJson ?? null,
    },
  });
  await recordAudit(devosUserId, 'INTEGRATION_STATUS_UPDATED', 'HealthIntegrationStatus');
  return saved;
}

/* ─── Idempotent Offline Queue Sync ─── */
export async function syncOfflineBatch(
  devosUserId: string,
  items: { clientId: string; kind: 'food' | 'water' | 'activity' | 'workout' | 'screenTime'; payload: Record<string, unknown> }[]
) {
  const results: { clientId: string; kind: string; status: 'SYNCED' | 'FAILED'; error?: string }[] = [];

  for (const item of items) {
    try {
      if (item.kind === 'food') {
        const parsed = foodCreateSchema.parse({ ...item.payload, clientId: item.clientId });
        await createFood(devosUserId, parsed);
      } else if (item.kind === 'water') {
        const parsed = waterCreateSchema.parse({ ...item.payload, clientId: item.clientId });
        await createWater(devosUserId, parsed);
      } else if (item.kind === 'activity') {
        const parsed = activityUpsertSchema.parse({ ...item.payload, clientId: item.clientId });
        await upsertActivity(devosUserId, parsed);
      } else if (item.kind === 'workout') {
        const parsed = workoutCreateSchema.parse({ ...item.payload, clientId: item.clientId });
        await createWorkout(devosUserId, parsed);
      } else if (item.kind === 'screenTime') {
        const parsed = screenTimeUpsertSchema.parse({ ...item.payload, clientId: item.clientId });
        await upsertScreenTime(devosUserId, parsed);
      }
      results.push({ clientId: item.clientId, kind: item.kind, status: 'SYNCED' });
    } catch (err) {
      results.push({
        clientId: item.clientId,
        kind: item.kind,
        status: 'FAILED',
        error: err instanceof Error ? err.message : 'Validation failed',
      });
    }
  }

  return {
    total: items.length,
    synced: results.filter((r) => r.status === 'SYNCED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}

/* ─── User Health Data Export & Complete Purge ─── */
export async function exportUserData(devosUserId: string) {
  const db = getHealthPrisma();
  const [profile, foodEntries, waterEntries, activityLogs, workoutSessions, screenTimeLogs, integrations] =
    await Promise.all([
      db.healthProfile.findUnique({ where: { devosUserId } }),
      db.foodEntry.findMany({ where: { devosUserId }, orderBy: { entryDate: 'desc' } }),
      db.waterEntry.findMany({ where: { devosUserId }, orderBy: { loggedAt: 'desc' } }),
      db.activityLog.findMany({ where: { devosUserId }, orderBy: { entryDate: 'desc' } }),
      db.workoutSession.findMany({ where: { devosUserId }, orderBy: { entryDate: 'desc' } }),
      db.screenTimeLog.findMany({ where: { devosUserId }, orderBy: { entryDate: 'desc' } }),
      db.healthIntegrationStatus.findMany({ where: { devosUserId } }),
    ]);

  await recordAudit(devosUserId, 'HEALTH_DATA_EXPORTED', 'UserBundle');

  return {
    module: 'DEVOS LIFE (Vital)',
    exportedAt: new Date().toISOString(),
    isolatedDatabase: true,
    profile,
    foodEntries,
    waterEntries,
    activityLogs,
    workoutSessions,
    screenTimeLogs,
    integrations,
  };
}

export async function deleteAllUserData(devosUserId: string) {
  const db = getHealthPrisma();
  await db.$transaction([
    db.foodEntry.deleteMany({ where: { devosUserId } }),
    db.waterEntry.deleteMany({ where: { devosUserId } }),
    db.activityLog.deleteMany({ where: { devosUserId } }),
    db.workoutSession.deleteMany({ where: { devosUserId } }),
    db.screenTimeLog.deleteMany({ where: { devosUserId } }),
    db.healthIntegrationStatus.deleteMany({ where: { devosUserId } }),
    db.healthAuditEvent.deleteMany({ where: { devosUserId } }),
    db.healthProfile.deleteMany({ where: { devosUserId } }),
  ]);

  return { deleted: true };
}
