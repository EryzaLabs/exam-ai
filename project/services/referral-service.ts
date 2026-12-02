import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { REFERRAL_ATTRIBUTION_KEY } from './analytics-service';
import { auth } from './firebaseConfig';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api';

async function getAuthHeaders(includeJson = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  const idToken = await auth.currentUser?.getIdToken().catch(() => null);
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  return headers;
}

export interface ReferralStats {
  code: string;
  totalReferrals: number;
  convertedReferrals: number;
}

export async function getReferralStats(uid: string): Promise<ReferralStats> {
  const headers = await getAuthHeaders(false);
  const res = await fetch(`${API_BASE_URL}/referrals/stats/${encodeURIComponent(uid)}`, { headers });
  if (!res.ok) {
    throw new Error('Failed to load referral stats');
  }
  const data = await res.json();
  return {
    code: data.code,
    totalReferrals: data.totalReferrals || 0,
    convertedReferrals: data.convertedReferrals || 0,
  };
}

export async function attributePendingReferral(referredUid: string): Promise<void> {
  try {
    let code: string | null = null;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      code = window.localStorage.getItem(REFERRAL_ATTRIBUTION_KEY);
    } else {
      code = await AsyncStorage.getItem(REFERRAL_ATTRIBUTION_KEY);
    }
    if (!code) return;

    const headers = await getAuthHeaders(true);
    await fetch(`${API_BASE_URL}/referrals/attribute`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ referredUid, code }),
    });

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(REFERRAL_ATTRIBUTION_KEY);
    } else {
      await AsyncStorage.removeItem(REFERRAL_ATTRIBUTION_KEY);
    }
  } catch {
    // Non-blocking
  }
}
