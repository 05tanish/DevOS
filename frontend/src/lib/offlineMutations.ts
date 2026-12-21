import { api } from './api';
import { enqueueMutation, listMutations, removeMutation, removeOfflineRecord, saveOfflineMutation, saveOfflineRecord, type OfflineMutation, type OfflineRecord } from './offlineStore';

export function offlineId(): string {
  return `offline_${crypto.randomUUID()}`;
}

export function createOfflineMutation(
  userId: string,
  entity: OfflineMutation['entity'],
  operation: OfflineMutation['operation'],
  recordId: string,
  payload?: Record<string, unknown>,
  baseUpdatedAt?: string,
): OfflineMutation {
  return {
    id: crypto.randomUUID(), userId, entity, operation, recordId, payload,
    idempotencyKey: crypto.randomUUID(), createdAt: Date.now(), status: 'pending',
    ...(baseUpdatedAt ? { baseUpdatedAt } : {}),
  };
}

export async function queueOfflineWrite(mutation: OfflineMutation, data: OfflineRecord['data']) {
  await saveOfflineMutation(
    { userId: mutation.userId, entity: mutation.entity, id: mutation.recordId, data, updatedAt: Date.now() },
    mutation,
  );
}

export async function syncOfflineWrites(userId: string) {
  if ('locks' in navigator && navigator.locks) {
    return navigator.locks.request(`devos-offline-sync:${userId}`, { mode: 'exclusive' }, () => performOfflineSync(userId));
  }
  return performOfflineSync(userId);
}

async function performOfflineSync(userId: string) {
  if (!navigator.onLine) return { synced: 0, conflicts: 0 };
  let synced = 0;
  let conflicts = 0;
  for (const mutation of await listMutations(userId)) {
    if (mutation.status === 'conflict') { conflicts += 1; continue; }
    try {
      const path = mutation.entity === 'task' ? `/planner${mutation.operation === 'create' ? '' : `/${mutation.recordId}`}` : `/notes${mutation.operation === 'create' ? '' : `/${mutation.recordId}`}`;
      let serverData: unknown;
      if (mutation.operation === 'create') {
        const response = await api.post(path, { ...mutation.payload, id: mutation.recordId }, { headers: { 'Idempotency-Key': mutation.idempotencyKey } });
        serverData = response.data?.data;
      } else if (mutation.operation === 'update') {
        const response = await api.patch(path, { ...mutation.payload, ...(mutation.baseUpdatedAt ? { expectedUpdatedAt: mutation.baseUpdatedAt } : {}) }, { headers: { 'Idempotency-Key': mutation.idempotencyKey } });
        serverData = response.data?.data;
      } else {
        await api.delete(path, { headers: { 'Idempotency-Key': mutation.idempotencyKey } });
      }
      if (mutation.operation === 'delete') await removeOfflineRecord(userId, mutation.entity, mutation.recordId);
      else if (typeof serverData === 'object' && serverData !== null && 'id' in serverData) {
        await saveOfflineRecord({ userId, entity: mutation.entity, id: mutation.recordId, data: serverData as OfflineRecord['data'], updatedAt: Date.now() });
        const canonicalUpdatedAt = 'updatedAt' in serverData && typeof serverData.updatedAt === 'string' ? serverData.updatedAt : undefined;
        if (canonicalUpdatedAt) {
          const remaining = await listMutations(userId);
          for (const next of remaining) {
            if (next.id !== mutation.id && next.entity === mutation.entity && next.recordId === mutation.recordId && next.operation === 'update' && next.status === 'pending') {
              next.baseUpdatedAt = canonicalUpdatedAt;
              await enqueueMutation(next);
            }
          }
        }
      }
      await removeMutation(mutation.id);
      synced += 1;
    } catch (error: unknown) {
      const response = typeof error === 'object' && error !== null && 'response' in error
        ? (error as { response?: { status?: number } }).response : undefined;
      if (!response || (response.status ?? 500) >= 500) break;
      mutation.status = 'conflict';
      mutation.error = response.status === 409 ? 'Changed on another device' : `Sync rejected (${response.status ?? 'request'})`;
      await enqueueMutation(mutation);
      conflicts += 1;
    }
  }
  return { synced, conflicts };
}

export async function resolveOfflineConflict(userId: string, mutationId: string, choice: 'local' | 'server') {
  const mutation = (await listMutations(userId)).find((item) => item.id === mutationId);
  if (!mutation || mutation.status !== 'conflict') return;
  if (choice === 'server') {
    await removeMutation(mutation.id);
    await removeOfflineRecord(userId, mutation.entity, mutation.recordId);
    return;
  }
  mutation.status = 'pending';
  delete mutation.baseUpdatedAt;
  delete mutation.error;
  await enqueueMutation(mutation);
}

export async function confirmOfflineLogout(userId?: string): Promise<boolean> {
  if (!userId) return true;
  const pending = await listMutations(userId);
  if (pending.length === 0) return true;
  return window.confirm(`You have ${pending.length} unsynced task or note change${pending.length === 1 ? '' : 's'}. Signing out clears this device’s offline data. Sign out and discard these changes?`);
}
