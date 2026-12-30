import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from './firebaseConfig';

import { API_BASE_URL } from '@/config/api';
import { logNativeAnalyticsEvent } from '@/services/firebase-native';
const VISITOR_ID_KEY = '@astra_visitor_id_v1';
const ATTRIBUTION_KEY = '@astra_attribution_v1';
export const REFERRAL_ATTRIBUTION_KEY = '@astra_referral_by_v1';

export type FunnelEventName =
  | 'landing_page_view'
  | 'exam_page_view'
  | 'free_test_view'
  | 'free_test_started'
  | 'free_test_completed'
  | 'signup_started'
  | 'signup_completed'
  | 'checkout_started'
  | 'payment_success'
  | 'payment_failed'
  | 'pass_activated'
  | 'whatsapp_share_clicked';

export interface AttributionParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  landing_page?: string;
}

let cachedVisitorId: string | null = null;
let cachedAttribution: AttributionParams | null = null;

async function getOrCreateVisitorId(): Promise<string> {
  if (cachedVisitorId) return cachedVisitorId;

  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      const existing = window.localStorage.getItem(VISITOR_ID_KEY);
      if (existing) {
        cachedVisitorId = existing;
        return existing;
      }
      const created = `v_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      window.localStorage.setItem(VISITOR_ID_KEY, created);
      cachedVisitorId = created;
      return created;
    }

    const existing = await AsyncStorage.getItem(VISITOR_ID_KEY);
    if (existing) {
      cachedVisitorId = existing;
      return existing;
    }
    const created = `v_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    await AsyncStorage.setItem(VISITOR_ID_KEY, created);
    cachedVisitorId = created;
    return created;
  } catch {
    return `v_${Date.now()}_anon`;
  }
}

export function captureUrlAttribution(): AttributionParams {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return cachedAttribution || {};
  }

  try {
    const params = new URLSearchParams(window.location.search || '');
    const utm_source = params.get('utm_source') || undefined;
    const utm_medium = params.get('utm_medium') || undefined;
    const utm_campaign = params.get('utm_campaign') || undefined;
    const utm_content = params.get('utm_content') || undefined;
    const ref = params.get('ref') || undefined;

    if (ref && ref.trim()) {
      window.localStorage?.setItem(REFERRAL_ATTRIBUTION_KEY, ref.trim().toUpperCase());
    }

    if (utm_source || utm_medium || utm_campaign || utm_content) {
      const next: AttributionParams = {
        utm_source,
        utm_medium,
        utm_campaign,
        utm_content,
        landing_page: window.location.pathname || '/',
      };
      cachedAttribution = next;
      window.sessionStorage?.setItem(ATTRIBUTION_KEY, JSON.stringify(next));
      return next;
    }

    if (!cachedAttribution) {
      const stored = window.sessionStorage?.getItem(ATTRIBUTION_KEY);
      if (stored) {
        cachedAttribution = JSON.parse(stored);
      } else {
        cachedAttribution = {
          landing_page: window.location.pathname || '/',
        };
      }
    }
  } catch {
    // Ignore attribution parse errors
  }

  return cachedAttribution || {};
}

export async function trackFunnelEvent(
  event: FunnelEventName,
  props?: {
    exam_category?: string;
    testId?: string;
    planId?: string;
    amount?: number;
  }
): Promise<void> {
  // Server-only verified events are emitted directly by the payment backend
  if (event === 'payment_success' || event === 'pass_activated') {
    return;
  }
  try {
    const consent = await AsyncStorage.getItem('@astra_analytics_consent_v1');
    if (consent === 'false') return;

    const visitorId = await getOrCreateVisitorId();
    const attribution = captureUrlAttribution();
    const uid = auth.currentUser?.uid;

    // Forward sanitized event to real native Firebase Analytics SDK (Android)
    logNativeAnalyticsEvent(event, {
      ...(props?.exam_category ? { exam_id: String(props.exam_category).slice(0, 40) } : {}),
      ...(props?.testId ? { test_id: String(props.testId).slice(0, 40) } : {}),
      ...(props?.planId ? { plan_id: String(props.planId).slice(0, 40) } : {}),
      ...(typeof props?.amount === 'number' ? { value: props.amount } : {}),
    });

    await fetch(`${API_BASE_URL}/analytics/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event,
        visitorId,
        uid,
        ...attribution,
        ...props,
      }),
    });
  } catch {
    // Analytics must never interrupt user flow
  }
}

export async function fetchAnalyticsSummary(days = 30): Promise<any> {
  const headers: Record<string, string> = {};
  await auth.authStateReady?.().catch(() => {});
  const idToken = await auth.currentUser?.getIdToken().catch(() => null);
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  const res = await fetch(`${API_BASE_URL}/analytics/summary?days=${days}`, { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to load analytics summary');
  }
  return res.json();
}
