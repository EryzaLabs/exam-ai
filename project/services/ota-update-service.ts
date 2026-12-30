import { Platform } from 'react-native';

export interface OtaUpdateState {
  checked: boolean;
  isAvailable: boolean;
  downloaded: boolean;
  runtimeVersion?: string;
  error?: string;
}

// Guard flag so we NEVER force-reload while the user is taking a mock test,
// paying, reading a PDF, or filling out an important form.
let criticalFlowActive = false;

export function setCriticalFlowActive(active: boolean): void {
  criticalFlowActive = active;
}

export function isCriticalFlowActive(): boolean {
  return criticalFlowActive;
}

/**
 * Checks for a compatible Expo EAS Update in the background and downloads it
 * silently so it applies cleanly on the NEXT safe cold launch.
 * Safely no-ops on web, dev builds, or when expo-updates is not yet linked.
 */
export async function checkAndDownloadOtaUpdate(): Promise<OtaUpdateState> {
  if (Platform.OS === 'web' || __DEV__) {
    return { checked: false, isAvailable: false, downloaded: false };
  }

  try {
    const Updates = require('expo-updates');
    if (!Updates || !Updates.isEnabled) {
      return {
        checked: false,
        isAvailable: false,
        downloaded: false,
        runtimeVersion: Updates?.runtimeVersion || undefined,
      };
    }

    const result = await Updates.checkForUpdateAsync();
    if (!result?.isAvailable) {
      return {
        checked: true,
        isAvailable: false,
        downloaded: false,
        runtimeVersion: Updates.runtimeVersion,
      };
    }

    const fetched = await Updates.fetchUpdateAsync();
    // Apply on next safe cold launch; NEVER call reloadAsync() during active critical flows.
    return {
      checked: true,
      isAvailable: true,
      downloaded: Boolean(fetched?.isNew),
      runtimeVersion: Updates.runtimeVersion,
    };
  } catch (err: any) {
    return {
      checked: true,
      isAvailable: false,
      downloaded: false,
      error: err?.message || 'OTA check failed',
    };
  }
}
