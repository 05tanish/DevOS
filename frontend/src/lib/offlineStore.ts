import type { Note, Task } from '../types';

type Entity = 'task' | 'note';
type Operation = 'create' | 'update' | 'delete';
export interface OfflineMutation {
  id: string;
  userId: string;
  entity: Entity;
  operation: Operation;
  recordId: string;
  payload?: Record<string, unknown>;
  idempotencyKey: string;
  baseUpdatedAt?: string;
  createdAt: number;
  status: 'pending' | 'conflict';
  error?: string;
}
export type OfflineRecord = { userId: string; entity: Entity; id: string; data: Task | Note; updatedAt: number };

const DB_NAME = 'devos-offline';
const DB_VERSION = 1;
const RECORDS = 'records';
const MUTATIONS = 'mutations';

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const records = db.createObjectStore(RECORDS, { keyPath: ['userId', 'entity', 'id'] });
      records.createIndex('by-account', ['userId', 'entity']);
      const mutations = db.createObjectStore(MUTATIONS, { keyPath: 'id' });
      mutations.createIndex('by-account', ['userId', 'createdAt']);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(storeNames: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    const request = work(tx);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => db.close();
  });
}

export async function saveOfflineRecord(record: OfflineRecord) {
  await transact([RECORDS], 'readwrite', (tx) => tx.objectStore(RECORDS).put(record));
}
export async function listOfflineRecords<T extends Task | Note>(userId: string, entity: Entity): Promise<T[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RECORDS, 'readonly');
    const request = tx.objectStore(RECORDS).index('by-account').getAll([userId, entity]);
    request.onsuccess = () => { db.close(); resolve((request.result as OfflineRecord[]).map((item) => item.data as T)); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}
export async function enqueueMutation(mutation: OfflineMutation) {
  await transact([MUTATIONS], 'readwrite', (tx) => tx.objectStore(MUTATIONS).put(mutation));
}
export async function saveOfflineMutation(record: OfflineRecord, mutation: OfflineMutation) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([RECORDS, MUTATIONS], 'readwrite');
    tx.objectStore(RECORDS).put(record);
    tx.objectStore(MUTATIONS).put(mutation);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}
export async function removeOfflineRecord(userId: string, entity: Entity, id: string) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([RECORDS], 'readwrite');
    tx.objectStore(RECORDS).delete([userId, entity, id]);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}
export async function queueOfflineDelete(userId: string, entity: Entity, id: string, mutation: OfflineMutation) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([RECORDS, MUTATIONS], 'readwrite');
    tx.objectStore(RECORDS).delete([userId, entity, id]);
    tx.objectStore(MUTATIONS).put(mutation);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}
export async function listMutations(userId: string) {
  const db = await database();
  return new Promise<OfflineMutation[]>((resolve, reject) => {
    const tx = db.transaction(MUTATIONS, 'readonly');
    const request = tx.objectStore(MUTATIONS).index('by-account').getAll(IDBKeyRange.bound([userId, 0], [userId, Number.MAX_SAFE_INTEGER]));
    request.onsuccess = () => { db.close(); resolve(request.result); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}
export async function removeMutation(id: string) {
  await transact([MUTATIONS], 'readwrite', (tx) => tx.objectStore(MUTATIONS).delete(id));
}
export async function clearOfflineAccount(userId: string) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([RECORDS, MUTATIONS], 'readwrite');
    for (const storeName of [RECORDS, MUTATIONS]) {
      const store = tx.objectStore(storeName);
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (cursor.value.userId === userId) cursor.delete();
        cursor.continue();
      };
    }
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => reject(tx.error);
  });
}
