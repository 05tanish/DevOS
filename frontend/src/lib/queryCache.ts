import { useCallback, useEffect, useRef, useState } from 'react';

interface CacheEntry<T = unknown> {
  data: T;
  updatedAt: number;
}

const cacheStore = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<() => void>>();

function notifyListeners(matchPrefixes: string[]) {
  for (const [key, subs] of listeners.entries()) {
    if (matchPrefixes.some((prefix) => key === prefix || key.startsWith(prefix))) {
      subs.forEach((cb) => cb());
    }
  }
}

export function getCachedQuery<T>(key: string): T | undefined {
  return cacheStore.get(key)?.data as T | undefined;
}

export function setCachedQuery<T>(key: string, data: T): void {
  cacheStore.set(key, { data, updatedAt: Date.now() });
}

export function invalidateQueryCache(prefixes: string | string[]): void {
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  if (list.length === 0) return;

  for (const key of Array.from(cacheStore.keys())) {
    if (list.some((prefix) => key === prefix || key.startsWith(prefix))) {
      cacheStore.delete(key);
    }
  }
  notifyListeners(list);
}

export function clearQueryCache(): void {
  cacheStore.clear();
  inFlightRequests.clear();
}

export async function fetchWithQueryCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  staleTimeMs = 30_000,
): Promise<T> {
  const existing = cacheStore.get(key);
  if (existing && Date.now() - existing.updatedAt < staleTimeMs) {
    return existing.data as T;
  }

  const inflight = inFlightRequests.get(key);
  if (inflight) {
    return inflight as Promise<T>;
  }

  const promise = fetcher()
    .then((data) => {
      cacheStore.set(key, { data, updatedAt: Date.now() });
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}

export function useCachedQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: { staleTimeMs?: number; enabled?: boolean } = {},
) {
  const { staleTimeMs = 30_000, enabled = true } = options;
  const cachedInitial = cacheStore.get(key)?.data as T | undefined;

  const [data, setData] = useState<T | undefined>(cachedInitial);
  const [loading, setLoading] = useState<boolean>(enabled && cachedInitial === undefined);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<unknown>(null);

  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const runFetch = useCallback(
    async (force = false) => {
      if (!enabled) return undefined;
      const entry = cacheStore.get(key);
      if (entry && !force && Date.now() - entry.updatedAt < staleTimeMs) {
        return entry.data as T;
      }

      try {
        if (force) cacheStore.delete(key);
        const next = await fetchWithQueryCache<T>(key, () => fetcherRef.current(), staleTimeMs);
        setData(next);
        setError(null);
        return next;
      } catch (err) {
        setError(err);
        throw err;
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [key, staleTimeMs, enabled],
  );

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const entry = cacheStore.get(key);
    const isFresh = Boolean(entry && Date.now() - entry.updatedAt < staleTimeMs);

    if (!isFresh) {
      void runFetch(false).catch(() => {
        if (active) setLoading(false);
      });
    }

    const subs = listeners.get(key) || new Set<() => void>();
    const onInvalidate = () => {
      if (active) {
        setRefreshing(true);
        void runFetch(true).catch(() => {});
      }
    };
    subs.add(onInvalidate);
    listeners.set(key, subs);

    return () => {
      active = false;
      subs.delete(onInvalidate);
      if (subs.size === 0) listeners.delete(key);
    };
  }, [key, enabled, staleTimeMs, runFetch]);

  const mutate = useCallback(
    (updater: T | ((prev: T | undefined) => T)) => {
      setData((prev) => {
        const next = typeof updater === 'function' ? (updater as (p: T | undefined) => T)(prev) : updater;
        cacheStore.set(key, { data: next, updatedAt: Date.now() });
        return next;
      });
    },
    [key],
  );

  const refetch = useCallback(() => runFetch(true), [runFetch]);

  return { data, loading, refreshing, error, mutate, refetch };
}
