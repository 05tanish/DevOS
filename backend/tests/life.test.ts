import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:pass@localhost:5432/devos_main';
process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';
delete process.env.HEALTH_DATABASE_URL;

let server: http.Server;
let baseUrl = '';

const USER_A = { id: 'life_user_a', email: 'life-a@example.com', role: 'USER' };
const USER_B = { id: 'life_user_b', email: 'life-b@example.com', role: 'USER' };
const activeSessions = new Map<string, { userId: string; email: string; role: string; expiresAt: Date }>();

// In-memory store for isolated health Prisma stub
const store = {
  profiles: new Map<string, any>(),
  food: new Map<string, any>(),
  water: new Map<string, any>(),
  activity: new Map<string, any>(),
  workouts: new Map<string, any>(),
  screen: new Map<string, any>(),
  integrations: new Map<string, any>(),
  audit: [] as any[],
};

function resetStore() {
  store.profiles.clear();
  store.food.clear();
  store.water.clear();
  store.activity.clear();
  store.workouts.clear();
  store.screen.clear();
  store.integrations.clear();
  store.audit.length = 0;
}

function createHealthPrismaStub() {
  return {
    $queryRaw: async () => [{ '?column?': 1 }],
    $transaction: async (ops: any[]) => Promise.all(ops),
    healthProfile: {
      findUnique: async ({ where }: any) => store.profiles.get(where.devosUserId) || null,
      upsert: async ({ where, create, update }: any) => {
        const existing = store.profiles.get(where.devosUserId);
        if (existing) {
          const next = { ...existing, ...update };
          store.profiles.set(where.devosUserId, next);
          return next;
        }
        const created = {
          id: `hp_${where.devosUserId}`,
          calorieGoal: 2000,
          waterGoalMl: 2500,
          stepsGoal: 8000,
          workoutGoalMin: 30,
          screenTimeLimitMin: 240,
          aiFoodEstimationConsent: false,
          timezone: 'UTC',
          ...create,
        };
        store.profiles.set(where.devosUserId, created);
        return created;
      },
      deleteMany: async ({ where }: any) => {
        store.profiles.delete(where.devosUserId);
        return { count: 1 };
      },
    },
    foodEntry: {
      findMany: async ({ where }: any) =>
        Array.from(store.food.values()).filter(
          (f) => f.devosUserId === where.devosUserId && (!where.entryDate || f.entryDate === where.entryDate)
        ),
      findUnique: async ({ where }: any) => {
        const key = where.devosUserId_clientId;
        if (!key) return null;
        return (
          Array.from(store.food.values()).find(
            (f) => f.devosUserId === key.devosUserId && f.clientId === key.clientId
          ) || null
        );
      },
      findFirst: async ({ where }: any) => {
        const row = store.food.get(where.id);
        return row && row.devosUserId === where.devosUserId ? row : null;
      },
      create: async ({ data }: any) => {
        const row = { id: `food_${crypto.randomUUID().slice(0, 8)}`, createdAt: new Date().toISOString(), ...data };
        store.food.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const next = { ...store.food.get(where.id), ...data };
        store.food.set(where.id, next);
        return next;
      },
      delete: async ({ where }: any) => {
        store.food.delete(where.id);
      },
      deleteMany: async ({ where }: any) => {
        for (const [k, v] of store.food.entries()) {
          if (v.devosUserId === where.devosUserId) store.food.delete(k);
        }
        return { count: 1 };
      },
    },
    waterEntry: {
      findMany: async ({ where }: any) =>
        Array.from(store.water.values()).filter((w) => w.devosUserId === where.devosUserId),
      findUnique: async ({ where }: any) => {
        const key = where.devosUserId_clientId;
        if (!key) return null;
        return (
          Array.from(store.water.values()).find(
            (w) => w.devosUserId === key.devosUserId && w.clientId === key.clientId
          ) || null
        );
      },
      create: async ({ data }: any) => {
        const row = { id: `water_${crypto.randomUUID().slice(0, 8)}`, loggedAt: new Date().toISOString(), ...data };
        store.water.set(row.id, row);
        return row;
      },
      deleteMany: async ({ where }: any) => {
        for (const [k, v] of store.water.entries()) {
          if (v.devosUserId === where.devosUserId) store.water.delete(k);
        }
        return { count: 1 };
      },
    },
    activityLog: {
      findUnique: async ({ where }: any) =>
        store.activity.get(`${where.devosUserId_entryDate.devosUserId}:${where.devosUserId_entryDate.entryDate}`) || null,
      findMany: async () => [],
      upsert: async ({ where, create, update }: any) => {
        const k = `${where.devosUserId_entryDate.devosUserId}:${where.devosUserId_entryDate.entryDate}`;
        const existing = store.activity.get(k);
        const next = existing ? { ...existing, ...update } : { id: `act_${crypto.randomUUID().slice(0, 6)}`, ...create };
        store.activity.set(k, next);
        return next;
      },
      deleteMany: async ({ where }: any) => {
        for (const [k, v] of store.activity.entries()) {
          if (v.devosUserId === where.devosUserId) store.activity.delete(k);
        }
        return { count: 1 };
      },
    },
    workoutSession: {
      findMany: async ({ where }: any) =>
        Array.from(store.workouts.values()).filter((w) => w.devosUserId === where.devosUserId),
      findUnique: async () => null,
      findFirst: async ({ where }: any) => {
        const row = store.workouts.get(where.id);
        return row && row.devosUserId === where.devosUserId ? row : null;
      },
      create: async ({ data }: any) => {
        const row = { id: `wo_${crypto.randomUUID().slice(0, 8)}`, createdAt: new Date().toISOString(), ...data };
        store.workouts.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const next = { ...store.workouts.get(where.id), ...data };
        store.workouts.set(where.id, next);
        return next;
      },
      deleteMany: async ({ where }: any) => {
        for (const [k, v] of store.workouts.entries()) {
          if (v.devosUserId === where.devosUserId) store.workouts.delete(k);
        }
        return { count: 1 };
      },
    },
    screenTimeLog: {
      findUnique: async () => null,
      findMany: async () => [],
      upsert: async ({ create }: any) => ({ id: 'st_1', ...create }),
      deleteMany: async () => ({ count: 0 }),
    },
    healthIntegrationStatus: {
      findMany: async () => [],
      deleteMany: async () => ({ count: 0 }),
    },
    healthAuditEvent: {
      create: async ({ data }: any) => {
        const row = { id: `ha_${store.audit.length + 1}`, createdAt: new Date().toISOString(), ...data };
        store.audit.push(row);
        return row;
      },
      deleteMany: async ({ where }: any) => {
        for (let i = store.audit.length - 1; i >= 0; i--) {
          if (store.audit[i].devosUserId === where.devosUserId) store.audit.splice(i, 1);
        }
        return { count: 1 };
      },
    },
  };
}

let tokenA = '';
let tokenB = '';

test.before(async () => {
  const { default: prisma } = await import('../src/config/database');
  prisma.session.findUnique = (async ({ where }: any) => {
    const s = activeSessions.get(where.token);
    return s ? { id: 'sess', token: where.token, ...s } : null;
  }) as any;
  prisma.user.findUnique = (async ({ where }: any) => {
    if (where.id === USER_A.id) return USER_A;
    if (where.id === USER_B.id) return USER_B;
    return null;
  }) as any;

  const { signToken, hashToken } = await import('../src/utils/jwt');
  tokenA = signToken({ userId: USER_A.id, email: USER_A.email, role: USER_A.role });
  tokenB = signToken({ userId: USER_B.id, email: USER_B.email, role: USER_B.role });
  activeSessions.set(hashToken(tokenA), { userId: USER_A.id, email: USER_A.email, role: USER_A.role, expiresAt: new Date(Date.now() + 86400_000) });
  activeSessions.set(hashToken(tokenB), { userId: USER_B.id, email: USER_B.email, role: USER_B.role, expiresAt: new Date(Date.now() + 86400_000) });

  const { default: app } = await import('../src/app');
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('DEVOS LIFE requires authentication on /api/life/status', async () => {
  const res = await fetch(`${baseUrl}/api/life/status`);
  assert.equal(res.status, 401);
});

test('DEVOS LIFE refuses fallback to productivity DB when HEALTH_DATABASE_URL is unconfigured', async () => {
  const { env } = await import('../src/config/env');
  env.HEALTH_DATABASE_URL = undefined;
  delete (globalThis as any).__healthPrisma;

  const statusRes = await fetch(`${baseUrl}/api/life/status`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(statusRes.status, 200);
  const statusJson = (await statusRes.json()) as any;
  assert.equal(statusJson.data.configured, false);
  assert.equal(statusJson.data.isolated, true);

  const ovRes = await fetch(`${baseUrl}/api/life/overview`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(ovRes.status, 503);
});

test('DEVOS LIFE rejects same-DB configuration pointing to main DATABASE_URL', async () => {
  const { env } = await import('../src/config/env');
  const { getHealthDbStatus } = await import('../src/config/health-database');
  env.HEALTH_DATABASE_URL = env.DATABASE_URL;
  const status = getHealthDbStatus();
  assert.equal(status.configured, false);
  assert.equal(status.isolated, false);
  env.HEALTH_DATABASE_URL = undefined;
});

test('DEVOS LIFE enforces per-user tenant isolation, AI consent gate, workout statuses, idempotent sync & privacy audit', async () => {
  resetStore();
  const { env } = await import('../src/config/env');
  env.HEALTH_DATABASE_URL = 'postgresql://health_user:secret@localhost:5433/devos_health';
  (globalThis as any).__healthPrisma = createHealthPrismaStub();

  // 1. User A logs food; User B cannot delete it
  const foodRes = await fetch(`${baseUrl}/api/life/nutrition`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({
      entryDate: '2026-12-04',
      mealType: 'LUNCH',
      name: 'Grilled Paneer Bowl',
      calories: 540,
      proteinG: 32,
      isEstimate: true,
    }),
  });
  assert.equal(foodRes.status, 201);
  const foodItem = ((await foodRes.json()) as any).data;

  const crossDelete = await fetch(`${baseUrl}/api/life/nutrition/${foodItem.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.equal(crossDelete.status, 404);

  // 2. AI estimator requires explicit consent
  const noConsent = await fetch(`${baseUrl}/api/life/nutrition/estimate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ query: '2 boiled eggs' }),
  });
  assert.equal(noConsent.status, 403);

  // 3. Workouts support independent NOT_STARTED -> COMPLETED -> SKIPPED transitions
  const woCreate = await fetch(`${baseUrl}/api/life/workouts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ entryDate: '2026-12-04', title: 'Morning Run', status: 'NOT_STARTED', durationMin: 35 }),
  });
  assert.equal(woCreate.status, 201);
  const wo = ((await woCreate.json()) as any).data;
  assert.equal(wo.status, 'NOT_STARTED');

  const woComplete = await fetch(`${baseUrl}/api/life/workouts/${wo.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ status: 'COMPLETED' }),
  });
  const woCompletedData = ((await woComplete.json()) as any).data;
  assert.equal(woCompletedData.status, 'COMPLETED');
  assert.ok(woCompletedData.completedAt);

  const woSkip = await fetch(`${baseUrl}/api/life/workouts/${wo.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ status: 'SKIPPED', skippedReason: 'Rest day' }),
  });
  const woSkippedData = ((await woSkip.json()) as any).data;
  assert.equal(woSkippedData.status, 'SKIPPED');
  assert.equal(woSkippedData.completedAt, null);

  // 4. Offline sync is idempotent by clientId and handles partial failure cleanly
  const syncRes = await fetch(`${baseUrl}/api/life/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({
      items: [
        { clientId: 'water_sync_1', kind: 'water', payload: { entryDate: '2026-12-04', amountMl: 300 } },
        { clientId: 'water_sync_1', kind: 'water', payload: { entryDate: '2026-12-04', amountMl: 300 } },
        { clientId: 'bad_water_1', kind: 'water', payload: { entryDate: '2026-12-04', amountMl: 999999 } },
      ],
    }),
  });
  assert.equal(syncRes.status, 200);
  const syncData = ((await syncRes.json()) as any).data;
  assert.equal(syncData.synced, 2);
  assert.equal(syncData.failed, 1);
  assert.equal(Array.from(store.water.values()).filter((w) => w.clientId === 'water_sync_1').length, 1);

  // 5. Privacy-minimized audit log contains zero sensitive strings ("Paneer", "540")
  const auditBlob = JSON.stringify(store.audit);
  assert.equal(auditBlob.includes('Paneer'), false);
  assert.equal(auditBlob.includes('540'), false);

  // 6. Export and complete deletion wipe health data cleanly
  const expRes = await fetch(`${baseUrl}/api/life/export`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(expRes.status, 200);
  const expData = ((await expRes.json()) as any).data;
  assert.equal(expData.isolatedDatabase, true);
  assert.equal(expData.foodEntries.length, 1);

  const delRes = await fetch(`${baseUrl}/api/life/data`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(delRes.status, 200);
  assert.equal(store.food.size, 0);
  assert.equal(store.workouts.size, 0);
  assert.equal(store.water.size, 0);
});
