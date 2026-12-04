import { PrismaClient as HealthPrismaClient } from '@prisma/health-client';
import { env } from './env';
import { AppError } from '../middleware/error.middleware';

export interface HealthDbStatus {
  configured: boolean;
  isolated: boolean;
  reason?: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __healthPrisma: HealthPrismaClient | undefined;
}

function normalizeDbIdentity(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const port = parsed.port || '5432';
    return `${parsed.hostname.toLowerCase()}:${port}${parsed.pathname}`;
  } catch {
    return null;
  }
}

/**
 * Inspects whether a strictly separate health database is configured.
 * Refuses to treat the main productivity DATABASE_URL as a valid health database.
 */
export function getHealthDbStatus(): HealthDbStatus {
  const healthUrl = env.HEALTH_DATABASE_URL?.trim();
  if (!healthUrl) {
    return {
      configured: false,
      isolated: true,
      reason: 'HEALTH_DATABASE_URL is not configured. DEVOS LIFE never writes health data into the productivity database.',
    };
  }

  const healthId = normalizeDbIdentity(healthUrl);
  const mainId = normalizeDbIdentity(env.DATABASE_URL);
  if (!healthId) {
    return {
      configured: false,
      isolated: false,
      reason: 'HEALTH_DATABASE_URL is not a valid PostgreSQL connection URL.',
    };
  }

  if (mainId && healthId === mainId) {
    return {
      configured: false,
      isolated: false,
      reason: 'Isolation violation: HEALTH_DATABASE_URL must point to a separate database from DATABASE_URL.',
    };
  }

  return {
    configured: true,
    isolated: true,
  };
}

/**
 * Returns the isolated Health PrismaClient bound strictly to HEALTH_DATABASE_URL.
 * Throws 503 AppError if unconfigured or sharing the main productivity DB.
 */
export function getHealthPrisma(): HealthPrismaClient {
  const status = getHealthDbStatus();
  if (!status.configured || !status.isolated) {
    throw new AppError(
      status.reason || 'Isolated health database is unavailable.',
      503
    );
  }

  if (!global.__healthPrisma) {
    global.__healthPrisma = new HealthPrismaClient({
      datasources: {
        db: { url: env.HEALTH_DATABASE_URL },
      },
      log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  return global.__healthPrisma;
}

export async function disconnectHealthPrisma(): Promise<void> {
  if (global.__healthPrisma) {
    await global.__healthPrisma.$disconnect();
    global.__healthPrisma = undefined;
  }
}
