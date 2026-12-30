// Web stub — web continues using Firebase JS SDK & backend analytics.
export function logNativeAnalyticsEvent(_name: string, _params?: Record<string, any>): void {}
export function recordNativeCrashlyticsError(_err: Error, _attributes?: Record<string, string>): void {}
export function logNativeCrashlyticsBreadcrumb(_msg: string): void {}
export function triggerNativeCrashForDev(): void {
  throw new Error('[DEV] Simulated crash');
}
export async function requestNativeFcmPermissionAndToken(): Promise<string | null> {
  return null;
}
export async function startNativePerfTrace(_name: string, _attrs?: Record<string, string>): Promise<(() => Promise<void>) | null> {
  return null;
}
