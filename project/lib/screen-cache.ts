import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'astra_cache:';
const memoryCache = new Map<string, any>();
const cacheTimestamps = new Map<string, number>();

export function isCacheFresh(key: string, maxAgeMs = 60_000): boolean {
  const ts = cacheTimestamps.get(key);
  return typeof ts === 'number' && Date.now() - ts < maxAgeMs;
}

export function getCacheSync<T>(key: string): T | null {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) as T;
  }
  return null;
}

export async function readCache<T>(key: string): Promise<T | null> {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) as T;
  }
  try {
    const raw = await AsyncStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    memoryCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function setCache<T>(key: string, value: T): void {
  memoryCache.set(key, value);
  cacheTimestamps.set(key, Date.now());
  try {
    setTimeout(() => {
      try {
        AsyncStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value)).catch(() => {});
      } catch {}
    }, 0);
  } catch {
    // Non-fatal
  }
}

export function clearCache(key?: string): void {
  if (key) {
    memoryCache.delete(key);
    cacheTimestamps.delete(key);
    AsyncStorage.removeItem(`${PREFIX}${key}`).catch(() => {});
    return;
  }
  const keys = Array.from(memoryCache.keys());
  memoryCache.clear();
  cacheTimestamps.clear();
  if (keys.length > 0) {
    AsyncStorage.multiRemove(keys.map((k) => `${PREFIX}${k}`)).catch(() => {});
  }
}
