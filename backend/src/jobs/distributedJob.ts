import prisma from '../config/database';
import crypto from 'crypto';

/**
 * Holds a PostgreSQL transaction-scoped advisory lock for the duration of a
 * scheduled task. Every API replica can register the same cron schedule, but
 * only one replica can run a given task at a time. Connection loss releases
 * the lock automatically.
 */
export async function runDistributedJob(name: string, work: () => Promise<void>): Promise<void> {
  const owner = crypto.randomUUID();
  let heartbeat: NodeJS.Timeout | undefined;
  try {
    const claimed = await prisma.$queryRaw<Array<{ owner: string }>>`
      INSERT INTO "ScheduledJobLease" ("name", "owner", "lockedUntil", "updatedAt")
      VALUES (${name}, ${owner}, NOW() + INTERVAL '5 minutes', NOW())
      ON CONFLICT ("name") DO UPDATE
      SET "owner" = EXCLUDED."owner",
          "lockedUntil" = NOW() + INTERVAL '5 minutes',
          "updatedAt" = NOW()
      WHERE "ScheduledJobLease"."lockedUntil" < NOW()
      RETURNING "owner"
    `;
    if (claimed.length === 0) return;

    heartbeat = setInterval(() => {
      void prisma.$executeRaw`
        UPDATE "ScheduledJobLease"
        SET "lockedUntil" = NOW() + INTERVAL '5 minutes', "updatedAt" = NOW()
        WHERE "name" = ${name} AND "owner" = ${owner}
      `.catch((error) => console.error(`Could not renew scheduled job lease (${name})`, error));
    }, 30_000);
    heartbeat.unref();

    await work();
  } catch (error) {
    console.error(`Scheduled job failed (${name})`, error);
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    await prisma.$executeRaw`
      DELETE FROM "ScheduledJobLease" WHERE "name" = ${name} AND "owner" = ${owner}
    `.catch((error) => console.error(`Could not release scheduled job lease (${name})`, error));
  }
}
