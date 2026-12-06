import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { auth } from './firebaseConfig';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://astra-backend.eryzalabs.cloud/api';
const GUEST_TOKEN_KEY = '@astra_guest_session_token_v1';

let cachedToken: string | null = null;
let inFlightGuestInit: Promise<string | null> | null = null;

async function readStoredToken(): Promise<string | null> {
  if (cachedToken) return cachedToken;
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      cachedToken = window.localStorage.getItem(GUEST_TOKEN_KEY);
      return cachedToken;
    }
    cachedToken = await AsyncStorage.getItem(GUEST_TOKEN_KEY);
    return cachedToken;
  } catch {
    return null;
  }
}

async function storeToken(token: string): Promise<void> {
  cachedToken = token;
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GUEST_TOKEN_KEY, token);
    } else {
      await AsyncStorage.setItem(GUEST_TOKEN_KEY, token);
    }
  } catch {}
}

export async function getOrInitGuestSessionToken(): Promise<string | null> {
  const existing = await readStoredToken();
  if (existing) return existing;

  if (inFlightGuestInit) return inFlightGuestInit;

  inFlightGuestInit = (async () => {
    try {
      const res = await fetch(`${API_URL}/guest/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.token) {
          await storeToken(data.token);
          return data.token;
        }
      }
    } catch {}
    return null;
  })().finally(() => {
    inFlightGuestInit = null;
  });

  return inFlightGuestInit;
}

export async function getPaperAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
  } catch {}

  const guestToken = headers.Authorization
    ? await readStoredToken()
    : await getOrInitGuestSessionToken();
  if (guestToken) {
    headers['x-guest-session'] = guestToken;
  }
  return headers;
}

export async function linkGuestSessionIfNeeded(): Promise<void> {
  try {
    const user = auth.currentUser;
    if (!user) return;
    const guestToken = await readStoredToken();
    if (!guestToken) return;
    const idToken = await user.getIdToken().catch(() => null);
    if (!idToken) return;

    await fetch(`${API_URL}/guest/link`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        'x-guest-session': guestToken,
      },
      body: JSON.stringify({ guestToken }),
    });
  } catch {}
}
