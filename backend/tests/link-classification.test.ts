import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:pass@localhost:5432/devos';
process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

let server: http.Server;
let baseUrl = '';
const extTokenStore = new Map<string, any>();
const resourceStore = new Map<string, any>();
const taskStore = new Map<string, any>();

test.before(async () => {
  const [{ default: prisma }, { default: app }, { hashToken }] = await Promise.all([
    import('../src/config/database'),
    import('../src/app'),
    import('../src/utils/jwt'),
  ]);

  const rawToken = 'ext_link_test_token_12345';
  const hashed = hashToken(rawToken);
  extTokenStore.set(hashed, {
    id: 'tok_link_1',
    userId: 'user_ext_1',
    token: hashed,
    expiresAt: new Date(Date.now() + 3600_000),
    user: { id: 'user_ext_1', email: 'ext@example.com', role: 'USER' },
  });

  (prisma as any).user.findUnique = async ({ where }: any) =>
    where?.id === 'user_ext_1' ? { id: 'user_ext_1', email: 'ext@example.com', role: 'USER' } : null;
  (prisma as any).profile.findUnique = async () => null;

  (prisma as any).extensionToken.findFirst = async ({ where }: any) => {
    for (const cond of where?.OR || []) {
      if (cond.token && extTokenStore.has(cond.token)) return extTokenStore.get(cond.token);
    }
    return null;
  };
  (prisma as any).extensionToken.update = async () => ({});

  (prisma as any).resource.create = async ({ data }: any) => {
    const rec = { id: `res_${resourceStore.size + 1}`, ...data, createdAt: new Date() };
    resourceStore.set(rec.id, rec);
    return rec;
  };
  (prisma as any).resource.findMany = async ({ where }: any) =>
    Array.from(resourceStore.values()).filter((r) => r.userId === where.userId);

  (prisma as any).task.create = async ({ data }: any) => {
    const rec = { id: `task_${taskStore.size + 1}`, ...data, createdAt: new Date() };
    taskStore.set(rec.id, rec);
    return rec;
  };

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

test('POST /api/ai/classify-link rejects unauthenticated requests and validates schema', async () => {
  const unauth = await fetch(`${baseUrl}/api/ai/classify-link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://github.com/vercel/next.js', title: 'Next.js' }),
  });
  assert.equal(unauth.status, 401);

  const badBody = await fetch(`${baseUrl}/api/ai/classify-link`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Extension-Token': 'ext_link_test_token_12345',
    },
    body: JSON.stringify({ url: 'not-a-valid-url' }),
  });
  assert.equal(badBody.status, 400);
});

test('/api/resources and /api/planner accept valid X-Extension-Token requests', async () => {
  const createRes = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Extension-Token': 'ext_link_test_token_12345',
    },
    body: JSON.stringify({
      title: 'FastAPI Docs',
      type: 'DOCUMENTATION',
      url: 'https://fastapi.tiangolo.com/',
      tags: ['python', 'api'],
    }),
  });
  assert.equal(createRes.status, 201);
  const createdJson: any = await createRes.json();
  assert.equal(createdJson.data.title, 'FastAPI Docs');

  const taskRes = await fetch(`${baseUrl}/api/planner`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Extension-Token': 'ext_link_test_token_12345',
    },
    body: JSON.stringify({
      title: 'Apply: Backend Engineer @ Vercel',
      category: 'Placement',
      priority: 'HIGH',
      dueDate: new Date(Date.now() + 86400_000).toISOString(),
      tags: ['job-reminder', 'job:j1'],
    }),
  });
  assert.equal(taskRes.status, 201);
});
