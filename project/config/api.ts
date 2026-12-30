import { Platform } from 'react-native';

export const PRODUCTION_API_URL = 'https://astra-backend.eryzalabs.cloud/api';
export const PRODUCTION_SITE_ORIGIN = 'https://astra.eryzalabs.cloud';

function resolveApiBaseUrl(): string {
  const fromEnv = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  if (fromEnv) {
    // Safety guard: never allow a stray localhost URL inside a production native build
    if (Platform.OS !== 'web' && !__DEV__ && /^https?:\/\/(localhost|127\.0\.0\.1)\b/i.test(fromEnv)) {
      return PRODUCTION_API_URL;
    }
    return fromEnv;
  }
  return PRODUCTION_API_URL;
}

export const API_BASE_URL = resolveApiBaseUrl();
export const SITE_ORIGIN = PRODUCTION_SITE_ORIGIN;

/**
 * Resolves a relative asset path (e.g. "/images/books/cover.webp") to an
 * absolute HTTPS URL on native Android/iOS while preserving relative paths on web.
 */
export function resolveAssetUrl(assetPath: string | null | undefined): string {
  if (!assetPath) return '';
  const trimmed = String(assetPath).trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (Platform.OS === 'web') return trimmed;
  return `${SITE_ORIGIN}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}
