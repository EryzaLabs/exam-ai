import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import Constants from 'expo-constants';
import { API_BASE_URL } from '@/config/api';
import { fetchWithSync, readCachedResource } from '@/services/content-sync';

export interface AppUpdatePolicy {
  minimumSupportedBuild: number;
  latestBuild: number;
  optionalUpdateMessageEn: string;
  optionalUpdateMessageHi: string;
  criticalUpdateMessageEn: string;
  criticalUpdateMessageHi: string;
  playStoreUrl: string;
  enforceAfter?: string | null;
}

export interface MaintenanceConfig {
  enabled: boolean;
  messageEn: string;
  messageHi: string;
}

export interface BootstrapManifest {
  schemaVersion: number;
  configVersion: number;
  booksVersion: number;
  examsVersion: number;
  notesVersion: number;
  testsVersion: number;
  homepageVersion: number;
  bannersVersion: number;
  offersVersion: number;
  minimumSupportedBuild: number;
  latestBuild: number;
  updatePolicy?: AppUpdatePolicy;
  maintenance?: MaintenanceConfig;
  featureFlags?: Record<string, boolean>;
  updatedAt?: string;
}

export interface HomepageSectionConfig {
  id: string;
  type: string;
  enabled: boolean;
  order: number;
  titleEn?: string;
  titleHi?: string;
  subtitleEn?: string;
  subtitleHi?: string;
  source?: string;
  limit?: number;
  ctaLabelEn?: string;
  ctaLabelHi?: string;
  ctaRoute?: string;
  imageUrl?: string;
  badgeEn?: string;
  badgeHi?: string;
}

export interface RemoteBanner {
  id: string;
  titleEn: string;
  titleHi?: string;
  messageEn: string;
  messageHi?: string;
  severity: 'info' | 'promo' | 'warning';
  ctaLabelEn?: string;
  ctaLabelHi?: string;
  ctaRoute?: string;
}

export type UpdateStatus = 'none' | 'optional' | 'mandatory';

interface AppConfigContextValue {
  bootstrap: BootstrapManifest | null;
  featureFlags: Record<string, boolean>;
  banners: RemoteBanner[];
  maintenance: MaintenanceConfig | null;
  updatePolicy: AppUpdatePolicy | null;
  installedBuild: number;
  updateStatus: UpdateStatus;
  homepageSections: HomepageSectionConfig[];
  isFeatureEnabled: (flag: string, defaultValue?: boolean) => boolean;
  refreshAll: (force?: boolean) => Promise<void>;
}

const DEFAULT_FLAGS: Record<string, boolean> = {
  digitalBooksEnabled: true,
  dailyNotesEnabled: true,
  vidyaAiEnabled: true,
  inAppPdfViewerEnabled: true,
  swipeNavigationEnabled: true,
  playStoreUpdatePromptEnabled: true,
  otaUpdatesEnabled: true,
  androidInAppCheckoutEnabled: true,
};

function getInstalledAndroidBuild(): number {
  if (Platform.OS !== 'android') return 0;
  try {
    const native = (Constants as any)?.nativeBuildVersion;
    const n = Number(native || (Constants.expoConfig as any)?.android?.versionCode || 0);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function isValidManifest(d: any): d is BootstrapManifest {
  return (
    d &&
    typeof d === 'object' &&
    typeof d.schemaVersion === 'number' &&
    typeof d.configVersion === 'number' &&
    typeof d.booksVersion === 'number'
  );
}

const AppConfigContext = createContext<AppConfigContextValue>({
  bootstrap: null,
  featureFlags: DEFAULT_FLAGS,
  banners: [],
  maintenance: null,
  updatePolicy: null,
  installedBuild: 0,
  updateStatus: 'none',
  homepageSections: [],
  isFeatureEnabled: (_flag, def = true) => def,
  refreshAll: async () => {},
});

export const useAppConfig = () => useContext(AppConfigContext);

const ACTIVE_SYNC_INTERVAL_MS = 60_000; // <= 60s target while app is open & online

export function AppConfigProvider({ children }: { children: React.ReactNode }) {
  const [bootstrap, setBootstrap] = useState<BootstrapManifest | null>(null);
  const [banners, setBanners] = useState<RemoteBanner[]>([]);
  const [homepageSections, setHomepageSections] = useState<HomepageSectionConfig[]>([]);
  const lastVersionsRef = useRef<Partial<BootstrapManifest>>({});
  const installedBuild = useMemo(() => getInstalledAndroidBuild(), []);

  const fetchConfigAndHomepage = useCallback(async (force = false) => {
    const [cfgRes, homeRes] = await Promise.all([
      fetchWithSync<any>({
        cacheKey: 'app:config',
        url: `${API_BASE_URL}/app/config?platform=${Platform.OS}`,
        ttlMs: 25_000,
        forceRefresh: force,
        validate: (d): d is any => Boolean(d && typeof d === 'object' && typeof d.configVersion === 'number'),
      }),
      fetchWithSync<any>({
        cacheKey: `app:homepage:${Platform.OS}`,
        url: `${API_BASE_URL}/app/homepage?platform=${Platform.OS}&appBuild=${installedBuild}`,
        ttlMs: 25_000,
        forceRefresh: force,
        validate: (d): d is any => Boolean(d && typeof d === 'object' && Array.isArray(d.sections)),
      }),
    ]);

    if (cfgRes.data && Array.isArray(cfgRes.data.banners)) {
      setBanners(cfgRes.data.banners);
    }
    if (homeRes.data && Array.isArray(homeRes.data.sections)) {
      setHomepageSections(homeRes.data.sections);
    }
  }, [installedBuild]);

  const refreshAll = useCallback(
    async (force = false) => {
      const res = await fetchWithSync<BootstrapManifest>({
        cacheKey: 'app:bootstrap',
        url: `${API_BASE_URL}/app/bootstrap`,
        ttlMs: 15_000,
        forceRefresh: force,
        validate: isValidManifest,
      });

      if (res.data) {
        const prev = lastVersionsRef.current;
        const next = res.data;
        setBootstrap(next);

        const configOrHomeChanged =
          force ||
          prev.configVersion !== next.configVersion ||
          prev.homepageVersion !== next.homepageVersion ||
          prev.bannersVersion !== next.bannersVersion ||
          prev.offersVersion !== next.offersVersion;

        lastVersionsRef.current = next;

        if (configOrHomeChanged) {
          await fetchConfigAndHomepage(force);
        }
      }
    },
    [fetchConfigAndHomepage]
  );

  // Instant offline hydration on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [b, c, h] = await Promise.all([
        readCachedResource<BootstrapManifest>('app:bootstrap'),
        readCachedResource<any>('app:config'),
        readCachedResource<any>(`app:homepage:${Platform.OS}`),
      ]);
      if (!mounted) return;
      if (b?.data) {
        setBootstrap(b.data);
        lastVersionsRef.current = b.data;
      }
      if (c?.data && Array.isArray(c.data.banners)) {
        setBanners(c.data.banners);
      }
      if (h?.data && Array.isArray(h.data.sections)) {
        setHomepageSections(h.data.sections);
      }
      refreshAll(false);
    })();

    const interval = setInterval(() => {
      if (AppState.currentState === 'active') {
        refreshAll(false);
      }
    }, ACTIVE_SYNC_INTERVAL_MS);

    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        refreshAll(false);
      }
    });

    return () => {
      mounted = false;
      clearInterval(interval);
      sub.remove();
    };
  }, [refreshAll]);

  const featureFlags = useMemo(
    () => ({ ...DEFAULT_FLAGS, ...(bootstrap?.featureFlags || {}) }),
    [bootstrap?.featureFlags]
  );

  const isFeatureEnabled = useCallback(
    (flag: string, defaultValue = true) => {
      if (Object.prototype.hasOwnProperty.call(featureFlags, flag)) {
        return Boolean(featureFlags[flag]);
      }
      return defaultValue;
    },
    [featureFlags]
  );

  const updatePolicy = bootstrap?.updatePolicy || null;

  const updateStatus: UpdateStatus = useMemo(() => {
    if (Platform.OS !== 'android' || !installedBuild || !updatePolicy) return 'none';
    if (!featureFlags.playStoreUpdatePromptEnabled) return 'none';
    const minB = Number(updatePolicy.minimumSupportedBuild || 0);
    const latB = Number(updatePolicy.latestBuild || 0);
    // Safety guard against misconfigured remote values locking everyone out
    if (minB > 0 && latB > 0 && minB > latB) return 'none';
    if (minB > 0 && installedBuild < minB) {
      if (updatePolicy.enforceAfter) {
        const ts = new Date(updatePolicy.enforceAfter).getTime();
        if (!isNaN(ts) && Date.now() < ts) return 'optional';
      }
      return 'mandatory';
    }
    if (latB > 0 && installedBuild < latB) return 'optional';
    return 'none';
  }, [installedBuild, updatePolicy, featureFlags.playStoreUpdatePromptEnabled]);

  return (
    <AppConfigContext.Provider
      value={{
        bootstrap,
        featureFlags,
        banners,
        maintenance: bootstrap?.maintenance || null,
        updatePolicy,
        installedBuild,
        updateStatus,
        homepageSections,
        isFeatureEnabled,
        refreshAll,
      }}
    >
      {children}
    </AppConfigContext.Provider>
  );
}
