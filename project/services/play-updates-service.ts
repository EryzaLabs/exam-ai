import { DeviceEventEmitter, Linking, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isCriticalFlowActive } from '@/services/ota-update-service';
import { isPlayConsumptionOnlyBuild } from '@/config/checkout-policy';

const PLAY_STORE_LISTING_URL =
  'https://play.google.com/store/apps/details?id=com.alaotach.astra';
const UPDATE_COOLDOWN_KEY = '@astra_update_prompt_dismissed_at';
const COOLDOWN_MS = 24 * 60 * 60 * 1000;

export interface PlayUpdateInfo {
  availability: number;
  updateAvailable: boolean;
  developerTriggeredInProgress: boolean;
  flexibleAllowed: boolean;
  immediateAllowed: boolean;
  availableVersionCode: number;
  installStatus: number;
  downloaded: boolean;
}

export interface PlayInstallProgress {
  installStatus: number;
  bytesDownloaded: number;
  totalBytesToDownload: number;
  downloaded: boolean;
}

const nativePlayUpdates =
  Platform.OS === 'android' ? NativeModules?.PlayUpdates : null;

export function isOfficialPlayUpdatesSupported(): boolean {
  return Boolean(Platform.OS === 'android' && nativePlayUpdates && isPlayConsumptionOnlyBuild());
}

export async function checkPlayUpdateAvailability(): Promise<PlayUpdateInfo | null> {
  if (!nativePlayUpdates) return null;
  try {
    return (await nativePlayUpdates.checkUpdateAvailability()) as PlayUpdateInfo;
  } catch {
    return null;
  }
}

export async function startFlexiblePlayUpdate(): Promise<boolean> {
  if (!nativePlayUpdates || isCriticalFlowActive()) return false;
  try {
    return Boolean(await nativePlayUpdates.startFlexibleUpdate());
  } catch {
    return false;
  }
}

export async function startImmediatePlayUpdate(): Promise<boolean> {
  if (!nativePlayUpdates || isCriticalFlowActive()) return false;
  try {
    return Boolean(await nativePlayUpdates.startImmediateUpdate());
  } catch {
    return false;
  }
}

export async function completeFlexiblePlayUpdate(): Promise<boolean> {
  if (!nativePlayUpdates || isCriticalFlowActive()) return false;
  try {
    return Boolean(await nativePlayUpdates.completeFlexibleUpdate());
  } catch {
    return false;
  }
}

export function subscribePlayUpdateInstallState(
  listener: (state: PlayInstallProgress) => void
): () => void {
  if (Platform.OS !== 'android') return () => {};
  const sub = DeviceEventEmitter.addListener('PlayUpdateInstallState', listener);
  return () => sub.remove();
}

export async function shouldShowOptionalUpdatePrompt(): Promise<boolean> {
  if (isCriticalFlowActive()) return false;
  try {
    const raw = await AsyncStorage.getItem(UPDATE_COOLDOWN_KEY);
    if (!raw) return true;
    return Date.now() - Number(raw) > COOLDOWN_MS;
  } catch {
    return true;
  }
}

export async function markOptionalUpdateDismissed(): Promise<void> {
  try {
    await AsyncStorage.setItem(UPDATE_COOLDOWN_KEY, String(Date.now()));
  } catch {}
}

export async function launchPlayStoreUpdate(url?: string): Promise<boolean> {
  if (Platform.OS !== 'android' || isCriticalFlowActive()) return false;
  // Prefer official native Play In-App Updates flow when available
  const info = await checkPlayUpdateAvailability();
  if (info?.updateAvailable && info.flexibleAllowed) {
    return startFlexiblePlayUpdate();
  }
  try {
    const target = url && url.startsWith('https://play.google.com/') ? url : PLAY_STORE_LISTING_URL;
    await Linking.openURL(target);
    return true;
  } catch {
    return false;
  }
}
