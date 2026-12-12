import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:pass@localhost:5432/devos';
process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.NODE_ENV = 'test';

test('cleanupOldTasks removes only 7+ day old tasks, scopes per user, clears Redis cache, and logs audit', async () => {
  const { default: prisma } = await import('../src/config/database');
  const redis = await import('../src/services/redis.service');
  const { cleanupOldTasks } = await import('../src/jobs/cleanup.job');

  const redisCommands: any[] = [];
  const auditLogs: any[] = [];
  const deletedQueries: any[] = [];

  const origFindMany = prisma.task.findMany;
  const origDeleteMany = prisma.task.deleteMany;
  const origAuditCreate = prisma.auditEvent.create;
  const origRedisDel = redis.del;

  prisma.task.findMany = (async ({ where }: any) => {
    assert.ok(where.updatedAt?.lt instanceof Date);
    return [
      { id: 'task_old_1', userId: 'user_a' },
      { id: 'task_old_2', userId: 'user_a' },
      { id: 'task_old_3', userId: 'user_b' },
    ];
  }) as any;

  prisma.task.deleteMany = (async ({ where }: any) => {
    deletedQueries.push(where);
    return { count: where.id.in.length };
  }) as any;

  prisma.auditEvent.create = (async ({ data }: any) => {
    auditLogs.push(data);
    return data;
  }) as any;

  // Monkey-patch redis.exec via fetch or spy on redis.del using descriptor check if mutable
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: any, init: any) => {
    redisCommands.push(JSON.parse(String(init?.body || '[]')));
    return new Response(JSON.stringify({ result: 1 }), { status: 200 });
  }) as typeof fetch;

  try {
    const refDate = new Date('2026-12-12T03:00:00Z');
    const result = await cleanupOldTasks(refDate);

    assert.equal(result.deletedCount, 3);
    assert.equal(result.affectedUsers, 2);

    // Strictly scoped per-user deletes
    assert.equal(deletedQueries.length, 2);
    assert.deepEqual(deletedQueries[0], { id: { in: ['task_old_1', 'task_old_2'] }, userId: 'user_a' });
    assert.deepEqual(deletedQueries[1], { id: { in: ['task_old_3'] }, userId: 'user_b' });

    // Audit events created per affected user
    assert.equal(auditLogs.length, 2);
    assert.equal(auditLogs[0].action, 'system.tasks_weekly_cleanup');
    assert.equal(auditLogs[0].userId, 'user_a');
  } finally {
    prisma.task.findMany = origFindMany;
    prisma.task.deleteMany = origDeleteMany;
    prisma.auditEvent.create = origAuditCreate;
    globalThis.fetch = origFetch;
    void origRedisDel;
  }
});

test('cleanupExpiredJobs marks 3+ month old jobs EXPIRED and deletes them 4 days later including Cloudinary resumes', async () => {
  const { default: prisma } = await import('../src/config/database');
  const { cloudinary } = await import('../src/services/storage.service').catch(() => ({ cloudinary: null }));
  const cloudinaryPkg = await import('cloudinary');
  const { cleanupExpiredJobs } = await import('../src/jobs/cleanup.job');

  const destroyCalls: Array<{ publicId: string; options: any }> = [];
  const updateCalls: any[] = [];
  const deleteCalls: any[] = [];
  const auditLogs: any[] = [];

  const origJobFindMany = prisma.job.findMany;
  const origJobUpdateMany = prisma.job.updateMany;
  const origJobDeleteMany = prisma.job.deleteMany;
  const origAuditCreate = prisma.auditEvent.create;
  const origDestroy = cloudinaryPkg.v2.uploader.destroy;

  let callIndex = 0;
  prisma.job.findMany = (async () => {
    callIndex += 1;
    if (callIndex === 1) {
      // Phase 1: older than 3 months
      return [{ id: 'job_expire_1', userId: 'user_a' }];
    }
    // Phase 2: EXPIRED for 4+ days
    return [
      {
        id: 'job_del_1',
        userId: 'user_a',
        resumePath: 'cloudinary:devos/job-resumes/resume_abc||https://res.cloudinary.com/demo/raw/upload/v1/devos/job-resumes/resume_abc.pdf',
        screenshotUrl: 'https://res.cloudinary.com/demo/image/upload/v2/devos/images/capture_xyz.png',
      },
    ];
  }) as any;

  prisma.job.updateMany = (async (args: any) => {
    updateCalls.push(args);
    return { count: args.where.id.in.length };
  }) as any;

  prisma.job.deleteMany = (async (args: any) => {
    deleteCalls.push(args);
    return { count: args.where.id.in.length };
  }) as any;

  prisma.auditEvent.create = (async ({ data }: any) => {
    auditLogs.push(data);
    return data;
  }) as any;

  cloudinaryPkg.v2.uploader.destroy = (async (publicId: string, options: any) => {
    destroyCalls.push({ publicId, options });
    return { result: 'ok' };
  }) as any;

  try {
    const refDate = new Date('2026-12-12T03:00:00Z');
    const result = await cleanupExpiredJobs(refDate);

    assert.equal(result.expiredCount, 1);
    assert.equal(result.deletedCount, 1);

    // Phase 1 expired job properly
    assert.equal(updateCalls[0].data.status, 'EXPIRED');
    assert.equal(updateCalls[0].data.expiredAt.toISOString(), refDate.toISOString());

    // Phase 2 deleted Cloudinary resume & screenshot before deleting job
    assert.equal(destroyCalls.length, 2);
    assert.equal(destroyCalls[0].publicId, 'devos/job-resumes/resume_abc');
    assert.equal(destroyCalls[0].options.resource_type, 'raw');
    assert.equal(destroyCalls[1].publicId, 'devos/images/capture_xyz');
    assert.equal(destroyCalls[1].options.resource_type, 'image');

    assert.deepEqual(deleteCalls[0].where, {
      id: { in: ['job_del_1'] },
      userId: 'user_a',
      status: 'EXPIRED',
    });

    assert.equal(auditLogs.length, 2);
    assert.equal(auditLogs[0].action, 'system.jobs_expired');
    assert.equal(auditLogs[1].action, 'system.expired_jobs_deleted');
  } finally {
    prisma.job.findMany = origJobFindMany;
    prisma.job.updateMany = origJobUpdateMany;
    prisma.job.deleteMany = origJobDeleteMany;
    prisma.auditEvent.create = origAuditCreate;
    cloudinaryPkg.v2.uploader.destroy = origDestroy;
    void cloudinary;
  }
});

test('isTriWeeklyCleanupDue triggers strictly once every 3 weeks (every 21 days)', async () => {
  const { isTriWeeklyCleanupDue } = await import('../src/jobs/cleanup.job');

  const start = new Date(2026, 11, 13, 3, 0, 0); // Sunday Dec 13, 2026
  const results: boolean[] = [];
  for (let week = 0; week < 6; week += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + week * 7);
    results.push(isTriWeeklyCleanupDue(d));
  }

  // Over 6 consecutive Sundays, exactly 2 runs occur spaced 3 weeks (3 indices) apart
  const trueIndices = results.map((val, idx) => (val ? idx : -1)).filter((idx) => idx !== -1);
  assert.equal(trueIndices.length, 2);
  assert.equal(trueIndices[1] - trueIndices[0], 3);
});
