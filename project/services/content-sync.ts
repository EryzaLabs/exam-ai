import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_PREFIX = 'astra_sync_v1:';
const ETAG_PREFIX = 'astra_etag_v1:';

interface CacheEnvelope<T> {
  data: T;
  savedAt: number;
  version?: number;
  etag?: string;
}

const memoryCache = new Map<string, CacheEnvelope<any>>();
const inflightRequests = new Map<string, Promise<any>>();

export async function readCachedResource<T>(key: string): Promise<CacheEnvelope<T> | null> {
  const mem = memoryCache.get(key);
  if (mem) return mem as CacheEnvelope<T>;
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (parsed && typeof parsed === 'object' && 'data' in parsed) {
      memoryCache.set(key, parsed);
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function getCachedResourceSync<T>(key: string): T | null {
  return memoryCache.get(key)?.data ?? null;
}

export function writeCachedResource<T>(key: string, data: T, version?: number, etag?: string): void {
  const env: CacheEnvelope<T> = {
    data,
    savedAt: Date.now(),
    version,
    etag,
  };
  memoryCache.set(key, env);
  setTimeout(() => {
    AsyncStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(env)).catch(() => {});
    if (etag) {
      AsyncStorage.setItem(`${ETAG_PREFIX}${key}`, etag).catch(() => {});
    }
  }, 0);
}

export async function clearUserScopedCaches(uid?: string): Promise<void> {
  const matchPrefix = uid ? `user:${uid}:` : 'user:';
  const keysToRemove: string[] = [];
  for (const k of Array.from(memoryCache.keys())) {
    if (k.startsWith(matchPrefix)) {
      memoryCache.delete(k);
      keysToRemove.push(`${CACHE_PREFIX}${k}`, `${ETAG_PREFIX}${k}`);
    }
  }
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    for (const ak of allKeys) {
      if (ak.startsWith(`${CACHE_PREFIX}${matchPrefix}`) || ak.startsWith(`${ETAG_PREFIX}${matchPrefix}`) || ak.startsWith('astra_cache:home:') || ak.startsWith('astra_cache:progress:') || ak.startsWith('astra_cache:profile:') || ak.startsWith('astra_cache:bookmarks:') || ak.startsWith('astra_cache:subscription:')) {
        if (!uid || ak.includes(uid)) {
          keysToRemove.push(ak);
        }
      }
    }
    if (keysToRemove.length > 0) {
      await AsyncStorage.multiRemove(Array.from(new Set(keysToRemove)));
    }
  } catch {
    // Non-fatal
  }
}

export interface FetchJsonOptions<T> {
  cacheKey: string;
  url: string;
  ttlMs?: number;
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  validate?: (data: any) => data is T;
  forceRefresh?: boolean;
}

/**
 * Resilient fetch with:
 * - In-flight request deduplication
 * - ETag / If-None-Match (304 Not Modified)
 * - Timeout & exponential backoff retry
 * - Runtime schema validation
 * - Last-known-good fallback on error or malformed response
 */
export async function fetchWithSync<T>(opts: FetchJsonOptions<T>): Promise<{
  data: T | null;
  fromCache: boolean;
  notModified: boolean;
}> {
  const {
    cacheKey,
    url,
    ttlMs = 30_000,
    timeoutMs = 10_000,
    retries = 2,
    headers = {},
    validate,
    forceRefresh = false,
  } = opts;

  const existing = await readCachedResource<T>(cacheKey);
  if (!forceRefresh && existing && Date.now() - existing.savedAt < ttlMs) {
    return { data: existing.data, fromCache: true, notModified: true };
  }

  const inflightKey = `${cacheKey}:${url}`;
  if (inflightRequests.has(inflightKey)) {
    return inflightRequests.get(inflightKey)!;
  }

  const run = async () => {
    let lastError: any = null;
    const reqHeaders: Record<string, string> = { Accept: 'application/json', ...headers };
    const storedEtag = existing?.etag || (await AsyncStorage.getItem(`${ETAG_PREFIX}${cacheKey}`).catch(() => null));
    if (storedEtag && existing?.data && !forceRefresh) {
      reqHeaders['If-None-Match'] = storedEtag;
    }

    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: reqHeaders,
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.status === 304 && existing?.data) {
          writeCachedResource(cacheKey, existing.data, existing.version, storedEtag || existing.etag);
          return { data: existing.data, fromCache: true, notModified: true };
        }

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const json = await res.json();
        if (validate && !validate(json)) {
          console.warn(`[ContentSync] Invalid schema for ${cacheKey}; keeping last-known-good cache.`);
          return { data: existing?.data ?? null, fromCache: true, notModified: false };
        }

        const newEtag = res.headers.get('etag') || res.headers.get('ETag') || undefined;
        const version =
          typeof json?.revision === 'number'
            ? json.revision
            : typeof json?.configVersion === 'number'
            ? json.configVersion
            : typeof json?.booksVersion === 'number'
            ? json.booksVersion
            : undefined;
        writeCachedResource(cacheKey, json as T, version, newEtag);
        return { data: json as T, fromCache: false, notModified: false };
      } catch (err: any) {
        clearTimeout(timer);
        lastError = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
        }
      }
    }

    if (lastError) {
      console.warn(`[ContentSync] Refresh failed for ${cacheKey}: ${lastError?.message || lastError}`);
    }
    return { data: existing?.data ?? null, fromCache: true, notModified: false };
  };

  const promise = run().finally(() => {
    inflightRequests.delete(inflightKey);
  });
  inflightRequests.set(inflightKey, promise);
  return promise;
}
