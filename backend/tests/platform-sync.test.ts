import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:pass@localhost:5432/devos';
process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.NODE_ENV = 'test';

test('fetchLeetcodeDailySolved counts only unique problems accepted on target date', async () => {
  const { fetchLeetcodeDailySolved } = await import('../src/modules/dsa/dsa.service');

  const today = new Date();
  const todayUnix = Math.floor(today.getTime() / 1000);
  const yesterdayUnix = todayUnix - 48 * 3600;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        data: {
          recentAcSubmissionList: [
            { titleSlug: 'two-sum', timestamp: String(todayUnix) },
            { titleSlug: 'two-sum', timestamp: String(todayUnix - 60) },
            { titleSlug: 'valid-parentheses', timestamp: String(todayUnix - 120) },
            { titleSlug: 'merge-intervals', timestamp: String(yesterdayUnix) },
          ],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch;

  try {
    const solvedToday = await fetchLeetcodeDailySolved('mockuser', today, false);
    assert.equal(solvedToday, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runPlatformSyncJob stores daily solved delta instead of cumulative 361 total', async () => {
  const { default: prisma } = await import('../src/config/database');
  const { runPlatformSyncJob } = await import('../src/jobs/platformSync.job');

  const snapshots = new Map<string, any>();
  const now = new Date();
  const todayUnix = Math.floor(now.getTime() / 1000);
  const expectedDateKey = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .slice(0, 10);

  const origProfileFindMany = prisma.profile.findMany;
  const origDsaCount = prisma.dsaProblem.count;
  const origRevCount = prisma.dsaRevision.count;
  const origGhFindFirst = prisma.githubActivity.findFirst;
  const origTaskCount = prisma.task.count;
  const origJobCount = prisma.job.count;
  const origSnapUpsert = prisma.analyticsSnapshot.upsert;
  const origFetch = globalThis.fetch;

  prisma.profile.findMany = (async () => [
    { userId: 'user_1', leetcodeUsername: 'mock_lc', gfgUsername: null },
  ]) as any;
  prisma.dsaProblem.count = (async () => 0) as any;
  prisma.dsaRevision.count = (async () => 0) as any;
  prisma.githubActivity.findFirst = (async () => ({ commits: 2 })) as any;
  prisma.task.count = (async () => 3) as any;
  prisma.job.count = (async () => 1) as any;
  prisma.analyticsSnapshot.upsert = (async ({ where, create, update }: any) => {
    const key = `${where.userId_date.userId}:${where.userId_date.date.toISOString().slice(0, 10)}`;
    const existing = snapshots.get(key);
    const next = existing ? { ...existing, ...update } : { ...create };
    snapshots.set(key, next);
    return next;
  }) as any;

  globalThis.fetch = (async (_url: any, init: any) => {
    const bodyStr = String(init?.body || '');
    if (bodyStr.includes('getRecentAcSubmissions')) {
      return new Response(
        JSON.stringify({
          data: {
            recentAcSubmissionList: [
              { titleSlug: 'binary-search', timestamp: String(todayUnix) },
              { titleSlug: 'binary-search', timestamp: String(todayUnix - 30) },
              { titleSlug: 'old-problem', timestamp: String(todayUnix - 72 * 3600) },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        data: {
          matchedUser: {
            username: 'mock_lc',
            submitStats: { acSubmissionNum: [{ difficulty: 'All', count: 361 }] },
            profile: { ranking: 120000 },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    await runPlatformSyncJob();
    const todaySnap = snapshots.get(`user_1:${expectedDateKey}`);
    assert.ok(todaySnap, 'Expected today snapshot to be created');
    assert.equal(todaySnap.dsaSolved, 1, 'Expected daily delta (1), never cumulative 361');
    assert.equal(todaySnap.tasksCompleted, 3);
    assert.equal(todaySnap.githubCommits, 2);
  } finally {
    prisma.profile.findMany = origProfileFindMany;
    prisma.dsaProblem.count = origDsaCount;
    prisma.dsaRevision.count = origRevCount;
    prisma.githubActivity.findFirst = origGhFindFirst;
    prisma.task.count = origTaskCount;
    prisma.job.count = origJobCount;
    prisma.analyticsSnapshot.upsert = origSnapUpsert;
    globalThis.fetch = origFetch;
  }
});
