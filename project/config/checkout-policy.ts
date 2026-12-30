import { NativeModules, Platform } from 'react-native';

/**
 * Centralized Platform-Specific Checkout Policy backed by NATIVE BuildConfig.
 *
 * On Android, `NativeModules.DistributionConfig` exposes immutable Gradle
 * productFlavor BuildConfig values compiled into the APK/AAB:
 *  - `play` flavor:   distributionMode = 'play_consumption_only', allowInAppCheckout = false
 *  - `direct` flavor: distributionMode = 'direct', allowInAppCheckout = true
 *
 * JS, OTA updates, AsyncStorage, or remote feature flags CANNOT override a
 * native `play_consumption_only` build. If the native module is absent on Android,
 * it fails closed (consumption-only).
 *
 * Web checkout is ALWAYS enabled and untouched.
 */
export type AndroidDistributionMode = 'play_consumption_only' | 'direct';

interface NativeDistributionConstants {
  distributionMode?: string;
  allowInAppCheckout?: boolean;
  otaChannel?: string;
  versionCode?: number;
  versionName?: string;
}

const nativeConfig: NativeDistributionConstants | null =
  Platform.OS === 'android' && NativeModules?.DistributionConfig
    ? (NativeModules.DistributionConfig as NativeDistributionConstants)
    : null;

export const ANDROID_DISTRIBUTION_MODE: AndroidDistributionMode =
  Platform.OS !== 'android'
    ? 'direct'
    : nativeConfig?.distributionMode === 'direct' &&
      nativeConfig?.allowInAppCheckout === true
    ? 'direct'
    : 'play_consumption_only';

export const NATIVE_OTA_CHANNEL: string =
  nativeConfig?.otaChannel ||
  (ANDROID_DISTRIBUTION_MODE === 'direct' ? 'direct-preview' : 'play-production');

export const NATIVE_VERSION_CODE: number =
  typeof nativeConfig?.versionCode === 'number' ? nativeConfig.versionCode : 0;

export function isPlayConsumptionOnlyBuild(): boolean {
  return (
    Platform.OS === 'android' &&
    ANDROID_DISTRIBUTION_MODE === 'play_consumption_only'
  );
}

/**
 * Returns true if the current build is permitted to initiate an in-app checkout.
 * On native Play consumption-only builds this ALWAYS returns false, ignoring remote flags.
 */
export function canInitiateCheckout(remoteFlagEnabled = true): boolean {
  if (Platform.OS === 'web') return true;
  if (isPlayConsumptionOnlyBuild()) return false;
  return remoteFlagEnabled !== false;
}

/**
 * Routes that open purchase/checkout screens — guarded on consumption-only builds.
 */
export function isCheckoutRoute(route?: string): boolean {
  if (!route) return false;
  const r = route.toLowerCase();
  return r === '/premium' || r.startsWith('/premium?') || r.includes('/checkout');
}
