import { startNativePerfTrace } from '@/services/firebase-native';

/**
 * Wraps an async operation in a real native Firebase Performance trace on Android/iOS.
 */
export async function withPerfTrace<T>(
  traceName: string,
  fn: () => Promise<T>,
  attributes?: Record<string, string>
): Promise<T> {
  let stopTrace: (() => Promise<void>) | null = null;
  try {
    stopTrace = await startNativePerfTrace(traceName, attributes);
  } catch {
    stopTrace = null;
  }

  try {
    return await fn();
  } finally {
    if (stopTrace) {
      await stopTrace().catch(() => {});
    }
  }
}
