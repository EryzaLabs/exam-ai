import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDocFromServer, onSnapshot } from 'firebase/firestore';
import { auth, db } from '@/services/firebaseConfig';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { getCacheSync, readCache, setCache, clearCache } from '@/lib/screen-cache';

export interface SubscriptionState {
  loading: boolean;
  user: User | null;
  isSubscribed: boolean;
  isHighestTier: boolean;
  subscriptionData?: any;
  refreshEntitlements: () => Promise<void>;
}

function checkIsHighestTier(data: any): boolean {
  if (!data) return false;
  const plan = String(data.planId || data.plan || data.plan_id || '').toLowerCase();
  if (plan.includes('lifetime') || plan.includes('all_access') || plan.includes('unlimited')) {
    return true;
  }
  const hasNotes = data.hasNotesAccess === true || data.entitlements?.notes === true;
  const hasMocks = data.hasMocksAccess === true || data.entitlements?.mocks === true;
  const hasVideo = data.hasVideoAccess === true || data.entitlements?.video === true;
  return Boolean(data.isLifetime === true || (hasNotes && hasMocks && hasVideo && plan.includes('lifetime')));
}

const SubscriptionContext = createContext<SubscriptionState>({
  loading: true,
  user: null,
  isSubscribed: false,
  isHighestTier: false,
  refreshEntitlements: async () => {},
});

/**
 * SubscriptionProvider
 * Fetches subscription ONCE at app root and maintains a realtime Firestore listener.
 * Automatically re-syncs entitlements from the server on launch, login, foreground resume,
 * and manual refresh (so website purchases unlock instantly on Android).
 */
export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Omit<SubscriptionState, 'refreshEntitlements'>>({
    loading: true,
    user: null,
    isSubscribed: false,
    isHighestTier: false,
  });

  const refreshEntitlements = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) return;
    const subCacheKey = `subscription:${u.uid}`;
    try {
      const snap = await getDocFromServer(doc(db, 'subscriptions', u.uid));
      const d = snap.data();
      const periodEnd = d?.currentPeriodEnd?.toMillis
        ? d.currentPeriodEnd.toMillis()
        : d?.currentPeriodEnd;
      const isPeriodValid = !periodEnd || periodEnd > Date.now();
      const active =
        snap.exists() && (d?.status === 'active' || d?.isSubscribed === true) && isPeriodValid;
      if (active) {
        const nextHighest = checkIsHighestTier(d);
        setCache(subCacheKey, { isSubscribed: true, isHighestTier: nextHighest, subscriptionData: d });
        setState({ loading: false, user: u, isSubscribed: true, isHighestTier: nextHighest, subscriptionData: d });
        return;
      }
      const userSnap = await getDocFromServer(doc(db, 'users', u.uid));
      const uData = userSnap.data();
      const isUserSubscribed = uData?.isSubscribed === true;
      if (isUserSubscribed) {
        const nextHighest = checkIsHighestTier(uData);
        setCache(subCacheKey, { isSubscribed: true, isHighestTier: nextHighest, subscriptionData: uData });
        setState({ loading: false, user: u, isSubscribed: true, isHighestTier: nextHighest, subscriptionData: uData });
      }
    } catch {
      // Offline or transient error — keep existing cached/listener state
    }
  }, []);

  useEffect(() => {
    let unsubSub = () => {};
    let unsubUser = () => {};

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      unsubSub();
      unsubUser();

      if (!user) {
        clearCache('subscription:last');
        return setState({ loading: false, user: null, isSubscribed: false, isHighestTier: false });
      }

      const subCacheKey = `subscription:${user.uid}`;
      const syncCached = getCacheSync<{
        isSubscribed: boolean;
        isHighestTier: boolean;
        subscriptionData?: any;
      }>(subCacheKey);
      if (syncCached) {
        setState({
          loading: false,
          user,
          isSubscribed: Boolean(syncCached.isSubscribed),
          isHighestTier: Boolean(syncCached.isHighestTier),
          subscriptionData: syncCached.subscriptionData,
        });
      } else {
        readCache<{
          isSubscribed: boolean;
          isHighestTier: boolean;
          subscriptionData?: any;
        }>(subCacheKey).then((cached) => {
          if (cached) {
            setState((prev) => ({
              loading: false,
              user,
              isSubscribed: prev.isSubscribed || Boolean(cached.isSubscribed),
              isHighestTier: prev.isHighestTier || Boolean(cached.isHighestTier),
              subscriptionData: prev.subscriptionData || cached.subscriptionData,
            }));
          }
        });
      }

      // Realtime listener on subscriptions/{uid}:
      // Updates instantly when backend webhook or verify writes status.
      // Route changes NEVER trigger a read!
      unsubSub = onSnapshot(
        doc(db, 'subscriptions', user.uid),
        (snap) => {
          const d = snap.data();
          const periodEnd = d?.currentPeriodEnd?.toMillis
            ? d.currentPeriodEnd.toMillis()
            : d?.currentPeriodEnd;
          const isPeriodValid = !periodEnd || periodEnd > Date.now();
          const active =
            (d?.status === 'active' || d?.isSubscribed === true) && isPeriodValid;

          if (snap.exists() && active) {
            const nextHighest = checkIsHighestTier(d);
            setCache(subCacheKey, {
              isSubscribed: true,
              isHighestTier: nextHighest,
              subscriptionData: d,
            });
            setState({
              loading: false,
              user,
              isSubscribed: true,
              isHighestTier: nextHighest,
              subscriptionData: d,
            });
          } else {
            // Also listen to users/{uid} for backward compatibility
            unsubUser = onSnapshot(
              doc(db, 'users', user.uid),
              (userSnap) => {
                const uData = userSnap.data();
                const isUserSubscribed = uData?.isSubscribed === true;
                setState((prev) => {
                  const nextData = prev.subscriptionData || uData;
                  const nextSubscribed = prev.isSubscribed || isUserSubscribed;
                  const nextHighest = prev.isHighestTier || checkIsHighestTier(nextData);
                  setCache(subCacheKey, {
                    isSubscribed: nextSubscribed,
                    isHighestTier: nextHighest,
                    subscriptionData: nextData,
                  });
                  return {
                    loading: false,
                    user,
                    isSubscribed: nextSubscribed,
                    isHighestTier: nextHighest,
                    subscriptionData: nextData,
                  };
                });
              },
              (err) => {
                console.error('[SubscriptionProvider] users listener error:', err);
                setState((prev) => ({ ...prev, loading: false }));
              }
            );
          }
        },
        (err) => {
          console.error('[SubscriptionProvider] subscriptions listener error:', err);
          setState((prev) => ({ ...prev, loading: false }));
        }
      );
    });

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        refreshEntitlements();
      }
    });

    return () => {
      unsubAuth();
      unsubSub();
      unsubUser();
      appStateSub.remove();
    };
  }, [refreshEntitlements]);

  return (
    <SubscriptionContext.Provider value={{ ...state, refreshEntitlements }}>
      {children}
    </SubscriptionContext.Provider>
  );
}

export const useSub = () => useContext(SubscriptionContext);

/**
 * SubscribedRoute
 * Protected route wrapper that gates premium content based on subscription state.
 */
export function SubscribedRoute({ children }: { children: React.ReactNode }) {
  const { loading, user, isSubscribed } = useSub();

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563EB" />
        <Text style={styles.text}>Verifying access pass...</Text>
      </View>
    );
  }

  if (!user) {
    router.replace('/login');
    return null;
  }

  if (!isSubscribed) {
    router.replace('/premium');
    return null;
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 24,
  },
  text: {
    marginTop: 12,
    fontSize: 15,
    color: '#64748B',
    fontWeight: '500',
  },
});
