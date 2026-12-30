import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { API_BASE_URL } from '@/config/api';
import { auth } from '@/services/firebaseConfig';
import { isCheckoutRoute, canInitiateCheckout } from '@/config/checkout-policy';
import { requestNativeFcmPermissionAndToken } from '@/services/firebase-native';

export const NOTIFICATION_PREFS_KEY = '@astra_notification_prefs_v1';
export const FCM_TOKEN_KEY = '@astra_fcm_token_v1';

export const ANDROID_NOTIFICATION_CHANNELS = [
  { id: 'announcements', name: 'Important Announcements', importance: 'high' },
  { id: 'study_reminders', name: 'Study Reminders', importance: 'default' },
  { id: 'mock_tests', name: 'New Mock Tests', importance: 'high' },
  { id: 'study_materials', name: 'Study Materials & Books', importance: 'default' },
  { id: 'exam_reminders', name: 'Exam Countdown Reminders', importance: 'high' },
  { id: 'account', name: 'Account Notifications', importance: 'high' },
  { id: 'app_updates', name: 'App Updates', importance: 'low' },
] as const;

export interface NotificationPrefs {
  enabled: boolean;
  announcements: boolean;
  studyReminders: boolean;
  mockTests: boolean;
  studyMaterials: boolean;
  examReminders: boolean;
  reminderHour: number;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: true,
  announcements: true,
  studyReminders: true,
  mockTests: true,
  studyMaterials: true,
  examReminders: true,
  reminderHour: 19,
};

const ALLOWED_DESTINATIONS = [
  '/',
  '/practice',
  '/test-list',
  '/daily-notes',
  '/books',
  '/books/order',
  '/progress',
  '/profile',
  '/settings',
];

export function isAllowedNotificationRoute(route?: string): boolean {
  if (!route || typeof route !== 'string') return false;
  const r = route.trim();
  if (!r.startsWith('/') || r.startsWith('//') || r.includes('..') || r.includes(':')) return false;
  if (isCheckoutRoute(r) && !canInitiateCheckout()) return false;
  if (ALLOWED_DESTINATIONS.includes(r)) return true;
  if (r.startsWith('/books/') || r.startsWith('/exam/') || r.startsWith('/mock-test')) return true;
  return false;
}

export function handleNotificationTap(data?: Record<string, any>): void {
  const route = data?.route || data?.destination;
  if (isAllowedNotificationRoute(route)) {
    router.push(route as any);
  }
}

export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  try {
    const raw = await AsyncStorage.getItem(NOTIFICATION_PREFS_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    return { ...DEFAULT_NOTIFICATION_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export async function saveNotificationPrefs(prefs: NotificationPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

export async function registerDeviceTokenWithBackend(token: string): Promise<void> {
  if (!token || !auth.currentUser) return;
  try {
    const idToken = await auth.currentUser.getIdToken();
    const prefs = await getNotificationPrefs();
    await fetch(`${API_BASE_URL}/notifications/register-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        token,
        platform: Platform.OS,
        prefs,
      }),
    });
    await AsyncStorage.setItem(FCM_TOKEN_KEY, token);
  } catch {
    // Non-blocking
  }
}

export async function unregisterDeviceTokenOnLogout(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(FCM_TOKEN_KEY);
    if (!token) return;
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken().catch(() => null);
      if (idToken) {
        await fetch(`${API_BASE_URL}/notifications/unregister-token`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ token }),
        }).catch(() => {});
      }
    }
    await AsyncStorage.removeItem(FCM_TOKEN_KEY);
  } catch {}
}

export async function requestContextualPushPermission(): Promise<boolean> {
  try {
    const token = await requestNativeFcmPermissionAndToken();
    if (!token) return false;
    await registerDeviceTokenWithBackend(token);
    return true;
  } catch {
    return false;
  }
}
