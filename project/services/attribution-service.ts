import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules, Platform } from 'react-native';

export const INSTALL_ATTRIBUTION_KEY = '@astra_install_attribution_v1';

export interface InstallAttribution {
  source: string;
  medium?: string;
  campaign?: string;
  content?: string;
  referrerCode?: string;
  capturedAt: string;
  platform: string;
}

const nativeReferrer =
  Platform.OS === 'android' ? NativeModules?.InstallReferrer : null;

function sanitizeTag(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 60);
  return cleaned || undefined;
}

export async function parseAndStoreInstallReferrer(rawReferrer: string): Promise<InstallAttribution | null> {
  try {
    const existing = await getInstallAttribution();
    if (existing) return existing;

    const params = new URLSearchParams(rawReferrer || '');
    const record: InstallAttribution = {
      source: sanitizeTag(params.get('utm_source')) || 'organic_play',
      medium: sanitizeTag(params.get('utm_medium')),
      campaign: sanitizeTag(params.get('utm_campaign')),
      content: sanitizeTag(params.get('utm_content')),
      referrerCode: params.get('ref')?.trim().toUpperCase().slice(0, 24) || undefined,
      capturedAt: new Date().toISOString(),
      platform: Platform.OS,
    };
    await AsyncStorage.setItem(INSTALL_ATTRIBUTION_KEY, JSON.stringify(record));
    return record;
  } catch {
    return null;
  }
}

/**
 * Fetches install attribution directly from the native Google Play Install Referrer API.
 */
export async function captureNativeInstallReferrer(): Promise<InstallAttribution | null> {
  const existing = await getInstallAttribution();
  if (existing) return existing;
  if (Platform.OS !== 'android' || !nativeReferrer) return null;
  try {
    const details = await nativeReferrer.getReferrerDetails();
    return parseAndStoreInstallReferrer(String(details?.installReferrer || ''));
  } catch {
    return null;
  }
}

export async function getInstallAttribution(): Promise<InstallAttribution | null> {
  try {
    const raw = await AsyncStorage.getItem(INSTALL_ATTRIBUTION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
