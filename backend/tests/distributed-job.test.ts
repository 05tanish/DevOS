import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:pass@localhost:5432/devos';
process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef';

test('distributed job lease allows only the instance that claimed the row to run', async () => {
  const { default: prisma } = await import('../src/config/database');
  const { runDistributedJob } = await import('../src/jobs/distributedJob');
  const originalQueryRaw = prisma.$queryRaw;
  const originalExecuteRaw = prisma.$executeRaw;
  let queryCount = 0;
  let finishFirst!: () => void;
  const firstWork = new Promise<void>((resolve) => { finishFirst = resolve; });
  let workCount = 0;

  prisma.$queryRaw = (async () => {
    queryCount += 1;
    return queryCount === 1 ? [{ owner: 'first' }] : [];
  }) as typeof prisma.$queryRaw;
  prisma.$executeRaw = (async () => 1) as typeof prisma.$executeRaw;

  try {
    const first = runDistributedJob('test-job', async () => {
      workCount += 1;
      await firstWork;
    });
    await new Promise((resolve) => setImmediate(resolve));
    await runDistributedJob('test-job', async () => { workCount += 1; });
    assert.equal(workCount, 1);
    finishFirst();
    await first;
    assert.equal(queryCount, 2);
  } finally {
    prisma.$queryRaw = originalQueryRaw;
    prisma.$executeRaw = originalExecuteRaw;
  }
});
