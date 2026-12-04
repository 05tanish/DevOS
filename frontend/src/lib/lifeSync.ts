import { api } from './api';

export type OfflineMutationKind = 'food' | 'water' | 'activity' | 'workout' | 'screenTime';

export interface OfflineLifeMutation {
  clientId: string;
  kind: OfflineMutationKind;
  payload: Record<string, unknown>;
  createdAt: string;
}

function storageKey(userId: string): string {
  return `devos_life_sync_queue:${userId}`;
}

export function createClientId(kind: OfflineMutationKind): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${kind}_${Date.now()}_${rand}`;
}

export function getOfflineQueue(userId?: string): OfflineLifeMutation[] {
  if (!userId || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineMutation(
  userId: string,
  kind: OfflineMutationKind,
  payload: Record<string, unknown>,
  clientId = createClientId(kind)
): OfflineLifeMutation[] {
  const current = getOfflineQueue(userId);
  const next: OfflineLifeMutation[] = [
    ...current.filter((m) => m.clientId !== clientId),
    { clientId, kind, payload, createdAt: new Date().toISOString() },
  ];
  localStorage.setItem(storageKey(userId), JSON.stringify(next));
  return next;
}

export function clearOfflineQueue(userId?: string): void {
  if (!userId || typeof localStorage === 'undefined') return;
  localStorage.removeItem(storageKey(userId));
}

export async function flushOfflineQueue(userId?: string): Promise<{
  synced: number;
  failed: number;
  remaining: number;
}> {
  if (!userId) return { synced: 0, failed: 0, remaining: 0 };
  const queue = getOfflineQueue(userId);
  if (queue.length === 0) return { synced: 0, failed: 0, remaining: 0 };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, failed: 0, remaining: queue.length };
  }

  const res = await api.post('/life/sync', {
    items: queue.map((m) => ({
      clientId: m.clientId,
      kind: m.kind,
      payload: m.payload,
    })),
  });

  const data = res.data?.data as {
    synced: number;
    failed: number;
    results: { clientId: string; status: 'SYNCED' | 'FAILED' }[];
  };

  const syncedIds = new Set(
    (data?.results || []).filter((r) => r.status === 'SYNCED').map((r) => r.clientId)
  );
  const remaining = queue.filter((m) => !syncedIds.has(m.clientId));
  localStorage.setItem(storageKey(userId), JSON.stringify(remaining));

  return {
    synced: data?.synced || 0,
    failed: data?.failed || 0,
    remaining: remaining.length,
  };
}
