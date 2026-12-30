/**
 * Direct static native imports for Firebase on Android/iOS.
 * Metro bundles this file ONLY on native targets via `.native.ts` resolution.
 */
import analytics from '@react-native-firebase/analytics';
import crashlytics from '@react-native-firebase/crashlytics';
import messaging from '@react-native-firebase/messaging';
import perf from '@react-native-firebase/perf';

export function logNativeAnalyticsEvent(name: string, params?: Record<string, any>): void {
  const safeName = name.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 40);
  analytics().logEvent(safeName, params || {}).catch(() => {});
}

export function recordNativeCrashlyticsError(err: Error, attributes?: Record<string, string>): void {
  const c = crashlytics();
  if (attributes) {
    Object.entries(attributes).forEach(([k, v]) => {
      c.setAttribute(k, v);
    });
  }
  c.recordError(err);
}

export function logNativeCrashlyticsBreadcrumb(msg: string): void {
  crashlytics().log(msg);
}

export function triggerNativeCrashForDev(): void {
  if (__DEV__) {
    crashlytics().crash();
  }
}

export async function requestNativeFcmPermissionAndToken(): Promise<string | null> {
  const m = messaging();
  const status = await m.requestPermission();
  const granted =
    status === messaging.AuthorizationStatus.AUTHORIZED ||
    status === messaging.AuthorizationStatus.PROVISIONAL;
  if (!granted) return null;
  const token = await m.getToken();
  return token || null;
}

export async function startNativePerfTrace(
  name: string,
  attrs?: Record<string, string>
): Promise<(() => Promise<void>) | null> {
  const safe = name.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 90);
  const trace = await perf().newTrace(safe);
  if (attrs) {
    Object.entries(attrs).forEach(([k, v]) => trace.putAttribute(k.slice(0, 40), String(v).slice(0, 100)));
  }
  await trace.start();
  return async () => {
    await trace.stop();
  };
}
