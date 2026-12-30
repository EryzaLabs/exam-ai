import { Linking, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isCriticalFlowActive } from '@/services/ota-update-service';

const REVIEW_STATE_KEY = '@astra_in_app_review_state_v1';
const COOLDOWN_MS = 90 * 24 * 60 * 60 * 1000;
const PLAY_LISTING_URL = 'https://play.google.com/store/apps/details?id=com.alaotach.astra';

const nativePlayReview =
  Platform.OS === 'android' ? NativeModules?.PlayReview : null;

interface ReviewState {
  completedTests: number;
  activeDays: string[];
  lastRequestedAt?: number;
}

async function readState(): Promise<ReviewState> {
  try {
    const raw = await AsyncStorage.getItem(REVIEW_STATE_KEY);
    if (!raw) return { completedTests: 0, activeDays: [] };
    return JSON.parse(raw);
  } catch {
    return { completedTests: 0, activeDays: [] };
  }
}

async function writeState(s: ReviewState): Promise<void> {
  try {
    await AsyncStorage.setItem(REVIEW_STATE_KEY, JSON.stringify(s));
  } catch {}
}

export async function recordCompletedTestForReviewEligibility(): Promise<ReviewState> {
  const s = await readState();
  const today = new Date().toISOString().slice(0, 10);
  s.completedTests += 1;
  if (!s.activeDays.includes(today)) {
    s.activeDays = [...s.activeDays.slice(-14), today];
  }
  await writeState(s);
  return s;
}

export async function isEligibleForInAppReview(): Promise<boolean> {
  if (Platform.OS !== 'android' || !nativePlayReview || isCriticalFlowActive()) return false;
  const s = await readState();
  if (s.completedTests < 3 || s.activeDays.length < 2) return false;
  if (s.lastRequestedAt && Date.now() - s.lastRequestedAt < COOLDOWN_MS) return false;
  return true;
}

/**
 * Invokes the official native Google Play In-App Review flow via ReviewManagerFactory.
 */
export async function maybeRequestInAppReview(): Promise<boolean> {
  const eligible = await isEligibleForInAppReview();
  if (!eligible || !nativePlayReview) return false;
  try {
    await nativePlayReview.requestInAppReview();
    const s = await readState();
    s.lastRequestedAt = Date.now();
    await writeState(s);
    return true;
  } catch {
    return false;
  }
}

export async function openPlayStoreListingForReview(): Promise<void> {
  await Linking.openURL(PLAY_LISTING_URL).catch(() => {});
}
