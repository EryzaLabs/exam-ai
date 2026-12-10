import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getLocalSubscriptions, getFirestoreAdmin } from '../firebase-admin';

export const FREE_TEST_LIMIT = 2;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const IP_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface GuestSessionRecord {
  sessionId: string;
  ipHash: string;
  freeTestsUsed: string[];
  linkedUid?: string;
  createdAt: number;
  expiresAt: number;
}

interface UsageStore {
  guestSessions: Record<string, GuestSessionRecord>;
  userUsage: Record<string, { freeTestsUsed: string[]; updatedAt: number }>;
  ipUsage: Record<string, { freeTestsUsed: string[]; resetAt: number }>;
  submittedAttempts: Record<string, { uidOrSession: string; testId: string; submittedAt: number }>;
}

const DEFAULT_USAGE_FILE = path.resolve(process.cwd(), 'data/free_test_usage.json');
let usageFileOverride: string | null = null;

export function setUsageFileForTesting(filePath: string | null) {
  usageFileOverride = filePath;
}

function getUsageFile(): string {
  return usageFileOverride || DEFAULT_USAGE_FILE;
}

function getSessionSecret(): string {
  const configured =
    process.env.GUEST_SESSION_SECRET ||
    process.env.CASHFREE_SECRET_KEY ||
    process.env.CASHFREE_TEST_SECRET_KEY;
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: GUEST_SESSION_SECRET must be configured in production');
  }
  return 'astra_guest_session_dev_secret_change_in_prod';
}

export function hashIp(ip: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(ip || 'unknown')
    .digest('hex')
    .slice(0, 24);
}

function signSessionId(sessionId: string): string {
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(sessionId)
    .digest('hex')
    .slice(0, 32);
  return `${sessionId}.${sig}`;
}

export function verifyGuestToken(token?: string | null): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [sessionId, providedSig] = parts;
  if (!sessionId || !sessionId.startsWith('gs_')) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(sessionId)
    .digest('hex')
    .slice(0, 32);

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return sessionId;
}

function loadStore(): UsageStore {
  const file = getUsageFile();
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      return {
        guestSessions: parsed.guestSessions || {},
        userUsage: parsed.userUsage || {},
        ipUsage: parsed.ipUsage || {},
        submittedAttempts: parsed.submittedAttempts || {},
      };
    }
  } catch (err) {
    console.error('[FreeTestSession] Failed reading usage store:', err);
  }
  return { guestSessions: {}, userUsage: {}, ipUsage: {}, submittedAttempts: {} };
}

function saveStore(store: UsageStore): void {
  const file = getUsageFile();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpFile = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpFile, file);
}

// Per-key mutex to prevent concurrent free-test limit bypass
const usageLocks = new Map<string, Promise<any>>();

async function withUsageLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = usageLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const curr = new Promise<void>((resolve) => {
    release = resolve;
  });
  usageLocks.set(key, prev.then(() => curr));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (usageLocks.get(key) === curr) {
      usageLocks.delete(key);
    }
  }
}

export async function issueOrValidateGuestSession(
  existingToken: string | null | undefined,
  ip: string
): Promise<{
  token: string;
  sessionId: string;
  freeTestsUsed: string[];
  remainingFreeTests: number;
}> {
  const ipHash = hashIp(ip);
  return withUsageLock(`ip:${ipHash}`, async () => {
    const store = loadStore();
    const now = Date.now();
    const verifiedId = verifyGuestToken(existingToken);

    if (verifiedId && store.guestSessions[verifiedId]) {
      const rec = store.guestSessions[verifiedId];
      if (rec.expiresAt > now) {
        const ipRec = store.ipUsage[ipHash];
        const mergedUsed = Array.from(
          new Set([
            ...rec.freeTestsUsed,
            ...(ipRec && ipRec.resetAt > now ? ipRec.freeTestsUsed : []),
          ])
        );
        return {
          token: signSessionId(verifiedId),
          sessionId: verifiedId,
          freeTestsUsed: mergedUsed,
          remainingFreeTests: Math.max(0, FREE_TEST_LIMIT - mergedUsed.length),
        };
      }
    }

    const sessionId = `gs_${crypto.randomBytes(12).toString('hex')}`;
    const ipRec = store.ipUsage[ipHash];
    const inheritedFromIp =
      ipRec && ipRec.resetAt > now ? [...ipRec.freeTestsUsed] : [];

    store.guestSessions[sessionId] = {
      sessionId,
      ipHash,
      freeTestsUsed: inheritedFromIp,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };
    saveStore(store);

    return {
      token: signSessionId(sessionId),
      sessionId,
      freeTestsUsed: inheritedFromIp,
      remainingFreeTests: Math.max(0, FREE_TEST_LIMIT - inheritedFromIp.length),
    };
  });
}

export async function linkGuestSessionToUser(
  guestToken: string | null | undefined,
  uid: string
): Promise<{ freeTestsUsed: string[]; remainingFreeTests: number }> {
  const sessionId = verifyGuestToken(guestToken);
  return withUsageLock(`user:${uid}`, async () => {
    const store = loadStore();
    const now = Date.now();
    const existingUserUsed = store.userUsage[uid]?.freeTestsUsed || [];
    let guestUsed: string[] = [];

    if (sessionId && store.guestSessions[sessionId]) {
      const rec = store.guestSessions[sessionId];
      rec.linkedUid = uid;
      guestUsed = rec.freeTestsUsed || [];
      const ipRec = store.ipUsage[rec.ipHash];
      if (ipRec && ipRec.resetAt > now) {
        guestUsed = Array.from(new Set([...guestUsed, ...ipRec.freeTestsUsed]));
      }
    }

    const merged = Array.from(new Set([...existingUserUsed, ...guestUsed]));
    store.userUsage[uid] = { freeTestsUsed: merged, updatedAt: now };
    saveStore(store);

    return {
      freeTestsUsed: merged,
      remainingFreeTests: Math.max(0, FREE_TEST_LIMIT - merged.length),
    };
  });
}

export interface SubscriptionAccessInfo {
  active: boolean;
  planId?: string;
  isLegacySubscriber?: boolean;
  hasNotesAccess: boolean;
  hasFullMocks: boolean;
  hasVideoLectures: boolean;
}

// Timestamp when Daily PDFs, Chapterwise Mocks & Video Lectures plans were introduced
const NOTES_VIDEO_LAUNCH_MS = Date.parse('2026-12-07T06:00:00Z');

function extractSubTimestampMs(sub: any): number {
  const raw = sub?.updatedAt || sub?.activatedAt || sub?.purchasedAt || sub?.createdAt || sub?.startDate;
  if (!raw) return 0;
  if (typeof raw === 'number') return raw;
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  const parsed = Date.parse(String(raw));
  return Number.isNaN(parsed) ? 0 : parsed;
}

export async function getSubscriptionAccess(uid?: string): Promise<SubscriptionAccessInfo> {
  if (!uid) {
    return { active: false, hasNotesAccess: false, hasFullMocks: false, hasVideoLectures: false };
  }

  const isPeriodActive = (sub: any): boolean => {
    if (!sub) return false;
    const isFlagActive = sub.isSubscribed === true || sub.status === 'active';
    if (!isFlagActive) return false;
    const rawEnd = sub.currentPeriodEnd?.toMillis
      ? sub.currentPeriodEnd.toMillis()
      : sub.currentPeriodEnd;
    if (rawEnd !== undefined && rawEnd !== null) {
      return Number(rawEnd) > Date.now();
    }
    if (sub.expiresAt) {
      const parsed = Date.parse(sub.expiresAt);
      if (!Number.isNaN(parsed)) return parsed > Date.now();
    }
    return false;
  };

  let activeSub: any = null;
  const localSubs = getLocalSubscriptions();
  let checkedFirestore = false;
  try {
    const db = getFirestoreAdmin();
    if (db) {
      checkedFirestore = true;
      const snap = await db.doc(`subscriptions/${uid}`).get();
      if (snap.exists) {
        const d = snap.data();
        if (isPeriodActive(d)) {
          activeSub = d;
        }
      }
    }
  } catch {
    checkedFirestore = false;
  }

  if (!activeSub && (!checkedFirestore || isPeriodActive(localSubs[uid]))) {
    if (isPeriodActive(localSubs[uid])) {
      activeSub = localSubs[uid];
    }
  }

  if (!activeSub) {
    return { active: false, hasNotesAccess: false, hasFullMocks: false, hasVideoLectures: false };
  }

  const planId = String(activeSub.planId || activeSub.plan || 'lifetime').toLowerCase();
  const isNotesOnly = planId === 'notes_monthly';
  const isMocksOnly = planId === 'mocks_monthly';
  const subTs = extractSubTimestampMs(activeSub);
  const isLegacySubscriber =
    subTs > 0
      ? subTs < NOTES_VIDEO_LAUNCH_MS
      : !['notes_monthly', 'combo_monthly'].includes(planId);

  const hasNotesAccess =
    isNotesOnly ||
    (!isLegacySubscriber && !isMocksOnly && ['combo_monthly', 'monthly', 'lifetime'].includes(planId));
  const hasVideoLectures =
    !isLegacySubscriber && ['monthly', 'lifetime'].includes(planId);

  return {
    active: true,
    planId,
    isLegacySubscriber,
    hasNotesAccess,
    hasFullMocks: !isNotesOnly, // Earlier subscribers keep 100% of their mock test access intact
    hasVideoLectures,
  };
}

export async function hasActiveSubscription(uid?: string): Promise<boolean> {
  const access = await getSubscriptionAccess(uid);
  return access.active;
}

export async function getPrincipalQuotaStatus(params: {
  uid?: string;
  guestToken?: string | null;
  ip: string;
}): Promise<{
  isSubscribed: boolean;
  freeTestsUsed: string[];
  remainingFreeTests: number;
  limit: number;
}> {
  const { uid, guestToken, ip } = params;
  const subscribed = await hasActiveSubscription(uid);
  if (subscribed) {
    return {
      isSubscribed: true,
      freeTestsUsed: [],
      remainingFreeTests: Infinity,
      limit: FREE_TEST_LIMIT,
    };
  }

  const store = loadStore();
  const now = Date.now();
  const ipHash = hashIp(ip);
  const ipRec = store.ipUsage[ipHash];
  const ipUsed = ipRec && ipRec.resetAt > now ? ipRec.freeTestsUsed : [];
  const sessionId = verifyGuestToken(guestToken);
  const sessionRec = sessionId ? store.guestSessions[sessionId] : undefined;
  const sessionUsed = sessionRec && sessionRec.expiresAt > now ? sessionRec.freeTestsUsed : [];
  const userUsed = uid ? store.userUsage[uid]?.freeTestsUsed || [] : [];

  const combined = Array.from(new Set([...userUsed, ...sessionUsed, ...ipUsed]));
  return {
    isSubscribed: false,
    freeTestsUsed: combined,
    remainingFreeTests: Math.max(0, FREE_TEST_LIMIT - combined.length),
    limit: FREE_TEST_LIMIT,
  };
}

export interface PaperAccessCheckResult {
  allowed: boolean;
  statusCode: number;
  code?: 'SUBSCRIPTION_REQUIRED' | 'FREE_LIMIT_REACHED' | 'GUEST_SESSION_REQUIRED' | 'EXPIRED_SESSION';
  message?: string;
  isSubscribed: boolean;
  freeTestsUsed?: string[];
  remainingFreeTests?: number;
}

/**
 * Atomically checks and consumes a free-test slot (if not already started)
 * for non-subscribed users/guests.
 */
export async function authorizeAndConsumePaperAccess(params: {
  paperKey: string;
  isFreeSample: boolean;
  uid?: string;
  guestToken?: string | null;
  ip: string;
  consumeQuota?: boolean;
}): Promise<PaperAccessCheckResult> {
  const { paperKey, isFreeSample, uid, guestToken, ip, consumeQuota = true } = params;

  const subAccess = await getSubscriptionAccess(uid);
  if (subAccess.active) {
    if (paperKey.startsWith('notes_mocks/') && subAccess.hasNotesAccess) {
      return { allowed: true, statusCode: 200, isSubscribed: true };
    }
    if (!paperKey.startsWith('notes_mocks/') && subAccess.hasFullMocks) {
      return { allowed: true, statusCode: 200, isSubscribed: true };
    }
  }

  // Official free papers (e.g. UPPCS Prelims 2026 GS-I, Day 1 RTE Free Sample, & hourly automation sample mocks) are always free for all users without consuming quota
  if (
    paperKey.startsWith('uppsc/') ||
    paperKey === 'notes_mocks/day1_rte_act_2009_mock.json' ||
    paperKey.startsWith('custom_mocks/hourly_')
  ) {
    return { allowed: true, statusCode: 200, isSubscribed: false };
  }

  if (!isFreeSample) {
    return {
      allowed: false,
      statusCode: 403,
      code: 'SUBSCRIPTION_REQUIRED',
      message: 'Active pass required to access this test paper.',
      isSubscribed: false,
    };
  }

  const ipHash = hashIp(ip);
  const sessionId = verifyGuestToken(guestToken);
  const lockKey = uid ? `user:${uid}` : `ip:${ipHash}`;

  return withUsageLock(lockKey, async () => {
    const store = loadStore();
    const now = Date.now();

    if (guestToken && !sessionId && !uid) {
      return {
        allowed: false,
        statusCode: 401,
        code: 'GUEST_SESSION_REQUIRED',
        message: 'Invalid guest session token.',
        isSubscribed: false,
      };
    }

    if (sessionId && store.guestSessions[sessionId] && store.guestSessions[sessionId].expiresAt <= now && !uid) {
      return {
        allowed: false,
        statusCode: 401,
        code: 'EXPIRED_SESSION',
        message: 'Guest session expired. Please refresh session.',
        isSubscribed: false,
      };
    }

    const ipRec = store.ipUsage[ipHash];
    const validIpUsed = ipRec && ipRec.resetAt > now ? ipRec.freeTestsUsed : [];
    const sessionUsed = sessionId && store.guestSessions[sessionId]?.expiresAt > now
      ? store.guestSessions[sessionId].freeTestsUsed
      : [];
    const userUsed = uid ? store.userUsage[uid]?.freeTestsUsed || [] : [];

    const combined = Array.from(new Set([...userUsed, ...sessionUsed, ...validIpUsed]));

    // Allow re-fetching / resuming an already-started free test idempotently
    if (combined.includes(paperKey)) {
      return {
        allowed: true,
        statusCode: 200,
        isSubscribed: false,
        freeTestsUsed: combined,
        remainingFreeTests: Math.max(0, FREE_TEST_LIMIT - combined.length),
      };
    }

    if (combined.length >= FREE_TEST_LIMIT) {
      return {
        allowed: false,
        statusCode: 403,
        code: 'FREE_LIMIT_REACHED',
        message: `Free test limit reached (${FREE_TEST_LIMIT}/${FREE_TEST_LIMIT} used). Upgrade to unlock all tests.`,
        isSubscribed: false,
        freeTestsUsed: combined,
        remainingFreeTests: 0,
      };
    }

    if (consumeQuota) {
      const nextUsed = [...combined, paperKey];
      if (uid) {
        store.userUsage[uid] = { freeTestsUsed: nextUsed, updatedAt: now };
      }
      if (sessionId && store.guestSessions[sessionId]) {
        store.guestSessions[sessionId].freeTestsUsed = nextUsed;
      }
      store.ipUsage[ipHash] = {
        freeTestsUsed: nextUsed,
        resetAt: ipRec && ipRec.resetAt > now ? ipRec.resetAt : now + IP_WINDOW_MS,
      };
      saveStore(store);

      return {
        allowed: true,
        statusCode: 200,
        isSubscribed: false,
        freeTestsUsed: nextUsed,
        remainingFreeTests: Math.max(0, FREE_TEST_LIMIT - nextUsed.length),
      };
    }

    return {
      allowed: true,
      statusCode: 200,
      isSubscribed: false,
      freeTestsUsed: combined,
      remainingFreeTests: Math.max(0, FREE_TEST_LIMIT - combined.length),
    };
  });
}

export async function recordSubmittedAttempt(
  attemptId: string,
  uidOrSession: string,
  testId: string
): Promise<{ duplicate: boolean }> {
  return withUsageLock(`attempt:${attemptId}`, async () => {
    const store = loadStore();
    if (store.submittedAttempts[attemptId]) {
      return { duplicate: true };
    }
    store.submittedAttempts[attemptId] = {
      uidOrSession,
      testId,
      submittedAt: Date.now(),
    };
    saveStore(store);
    return { duplicate: false };
  });
}
