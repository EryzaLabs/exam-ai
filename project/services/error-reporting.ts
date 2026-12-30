import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { ANDROID_DISTRIBUTION_MODE, NATIVE_VERSION_CODE } from '@/config/checkout-policy';
import {
  logNativeCrashlyticsBreadcrumb,
  recordNativeCrashlyticsError,
  triggerNativeCrashForDev,
} from '@/services/firebase-native';

export interface ErrorContext {
  screen?: string;
  examId?: string;
  action?: string;
  extra?: Record<string, string | number | boolean>;
}

const SENSITIVE_KEY_RE = /token|password|secret|authorization|cookie|email|phone|card|upi|signature|body|answer|message/i;
const SENSITIVE_VALUE_RE = /(Bearer\s+[A-Za-z0-9._-]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\b\d{10}\b)/gi;

export function sanitizeText(input: unknown): string {
  const raw = String(input ?? '');
  return raw.replace(SENSITIVE_VALUE_RE, '[REDACTED]').slice(0, 600);
}

export function sanitizeMeta(meta?: Record<string, any>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!meta) return out;
  for (const [k, v] of Object.entries(meta)) {
    if (SENSITIVE_KEY_RE.test(k)) continue;
    out[k.slice(0, 40)] = sanitizeText(v).slice(0, 100);
  }
  return out;
}

export function getDiagnosticContext(extra?: ErrorContext): Record<string, string> {
  return {
    platform: Platform.OS,
    app_version: String(Constants.expoConfig?.version || '1.0.1'),
    version_code: String(NATIVE_VERSION_CODE || 2),
    runtime_version: String((Constants.expoConfig as any)?.runtimeVersion?.policy || Constants.expoConfig?.version || '1.0.1'),
    distribution_mode: ANDROID_DISTRIBUTION_MODE,
    screen: String(extra?.screen || 'unknown'),
    exam_id: String(extra?.examId || 'unknown'),
    action: String(extra?.action || 'none'),
    ...sanitizeMeta(extra?.extra as any),
  };
}

export function recordNonFatalError(err: unknown, context?: ErrorContext): void {
  const errorObj = err instanceof Error ? err : new Error(sanitizeText(err));
  const safeErr = new Error(sanitizeText(errorObj.message));
  safeErr.name = errorObj.name || 'NonFatalError';
  safeErr.stack = errorObj.stack ? sanitizeText(errorObj.stack) : undefined;
  const diag = getDiagnosticContext(context);

  recordNativeCrashlyticsError(safeErr, diag);
  if (__DEV__) {
    console.warn('[ErrorReporting]', safeErr.message, diag);
  }
}

export function logBreadcrumb(message: string): void {
  logNativeCrashlyticsBreadcrumb(sanitizeText(message));
}

export function triggerDevTestCrash(): void {
  if (!__DEV__) return;
  triggerNativeCrashForDev();
}
