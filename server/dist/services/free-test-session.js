"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FREE_TEST_LIMIT = void 0;
exports.setUsageFileForTesting = setUsageFileForTesting;
exports.hashIp = hashIp;
exports.verifyGuestToken = verifyGuestToken;
exports.issueOrValidateGuestSession = issueOrValidateGuestSession;
exports.linkGuestSessionToUser = linkGuestSessionToUser;
exports.getSubscriptionAccess = getSubscriptionAccess;
exports.hasActiveSubscription = hasActiveSubscription;
exports.getPrincipalQuotaStatus = getPrincipalQuotaStatus;
exports.authorizeAndConsumePaperAccess = authorizeAndConsumePaperAccess;
exports.recordSubmittedAttempt = recordSubmittedAttempt;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const firebase_admin_1 = require("../firebase-admin");
exports.FREE_TEST_LIMIT = 2;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const IP_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const DEFAULT_USAGE_FILE = path_1.default.resolve(process.cwd(), 'data/free_test_usage.json');
let usageFileOverride = null;
function setUsageFileForTesting(filePath) {
    usageFileOverride = filePath;
}
function getUsageFile() {
    return usageFileOverride || DEFAULT_USAGE_FILE;
}
function getSessionSecret() {
    const configured = process.env.GUEST_SESSION_SECRET ||
        process.env.CASHFREE_SECRET_KEY ||
        process.env.CASHFREE_TEST_SECRET_KEY;
    if (configured)
        return configured;
    if (process.env.NODE_ENV === 'production') {
        throw new Error('FATAL: GUEST_SESSION_SECRET must be configured in production');
    }
    return 'astra_guest_session_dev_secret_change_in_prod';
}
function hashIp(ip) {
    return crypto_1.default
        .createHmac('sha256', getSessionSecret())
        .update(ip || 'unknown')
        .digest('hex')
        .slice(0, 24);
}
function signSessionId(sessionId) {
    const sig = crypto_1.default
        .createHmac('sha256', getSessionSecret())
        .update(sessionId)
        .digest('hex')
        .slice(0, 32);
    return `${sessionId}.${sig}`;
}
function verifyGuestToken(token) {
    if (!token || typeof token !== 'string')
        return null;
    const parts = token.trim().split('.');
    if (parts.length !== 2)
        return null;
    const [sessionId, providedSig] = parts;
    if (!sessionId || !sessionId.startsWith('gs_'))
        return null;
    const expectedSig = crypto_1.default
        .createHmac('sha256', getSessionSecret())
        .update(sessionId)
        .digest('hex')
        .slice(0, 32);
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto_1.default.timingSafeEqual(a, b)) {
        return null;
    }
    return sessionId;
}
function loadStore() {
    const file = getUsageFile();
    try {
        if (fs_1.default.existsSync(file)) {
            const parsed = JSON.parse(fs_1.default.readFileSync(file, 'utf8'));
            return {
                guestSessions: parsed.guestSessions || {},
                userUsage: parsed.userUsage || {},
                ipUsage: parsed.ipUsage || {},
                submittedAttempts: parsed.submittedAttempts || {},
            };
        }
    }
    catch (err) {
        console.error('[FreeTestSession] Failed reading usage store:', err);
    }
    return { guestSessions: {}, userUsage: {}, ipUsage: {}, submittedAttempts: {} };
}
function saveStore(store) {
    const file = getUsageFile();
    const dir = path_1.default.dirname(file);
    if (!fs_1.default.existsSync(dir))
        fs_1.default.mkdirSync(dir, { recursive: true });
    const tmpFile = `${file}.tmp.${process.pid}`;
    fs_1.default.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
    fs_1.default.renameSync(tmpFile, file);
}
// Per-key mutex to prevent concurrent free-test limit bypass
const usageLocks = new Map();
async function withUsageLock(key, fn) {
    const prev = usageLocks.get(key) || Promise.resolve();
    let release;
    const curr = new Promise((resolve) => {
        release = resolve;
    });
    usageLocks.set(key, prev.then(() => curr));
    await prev;
    try {
        return await fn();
    }
    finally {
        release();
        if (usageLocks.get(key) === curr) {
            usageLocks.delete(key);
        }
    }
}
async function issueOrValidateGuestSession(existingToken, ip) {
    const ipHash = hashIp(ip);
    return withUsageLock(`ip:${ipHash}`, async () => {
        const store = loadStore();
        const now = Date.now();
        const verifiedId = verifyGuestToken(existingToken);
        if (verifiedId && store.guestSessions[verifiedId]) {
            const rec = store.guestSessions[verifiedId];
            if (rec.expiresAt > now) {
                const ipRec = store.ipUsage[ipHash];
                const mergedUsed = Array.from(new Set([
                    ...rec.freeTestsUsed,
                    ...(ipRec && ipRec.resetAt > now ? ipRec.freeTestsUsed : []),
                ]));
                return {
                    token: signSessionId(verifiedId),
                    sessionId: verifiedId,
                    freeTestsUsed: mergedUsed,
                    remainingFreeTests: Math.max(0, exports.FREE_TEST_LIMIT - mergedUsed.length),
                };
            }
        }
        const sessionId = `gs_${crypto_1.default.randomBytes(12).toString('hex')}`;
        const ipRec = store.ipUsage[ipHash];
        const inheritedFromIp = ipRec && ipRec.resetAt > now ? [...ipRec.freeTestsUsed] : [];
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
            remainingFreeTests: Math.max(0, exports.FREE_TEST_LIMIT - inheritedFromIp.length),
        };
    });
}
async function linkGuestSessionToUser(guestToken, uid) {
    const sessionId = verifyGuestToken(guestToken);
    return withUsageLock(`user:${uid}`, async () => {
        const store = loadStore();
        const now = Date.now();
        const existingUserUsed = store.userUsage[uid]?.freeTestsUsed || [];
        let guestUsed = [];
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
            remainingFreeTests: Math.max(0, exports.FREE_TEST_LIMIT - merged.length),
        };
    });
}
// Timestamp when Daily PDFs, Chapterwise Mocks & Video Lectures plans were introduced
const NOTES_VIDEO_LAUNCH_MS = Date.parse('2026-12-07T06:00:00Z');
function extractSubTimestampMs(sub) {
    const raw = sub?.updatedAt || sub?.activatedAt || sub?.purchasedAt || sub?.createdAt || sub?.startDate;
    if (!raw)
        return 0;
    if (typeof raw === 'number')
        return raw;
    if (typeof raw?.toMillis === 'function')
        return raw.toMillis();
    const parsed = Date.parse(String(raw));
    return Number.isNaN(parsed) ? 0 : parsed;
}
async function getSubscriptionAccess(uid) {
    if (!uid) {
        return { active: false, hasNotesAccess: false, hasFullMocks: false, hasVideoLectures: false };
    }
    const isPeriodActive = (sub) => {
        if (!sub)
            return false;
        const isFlagActive = sub.isSubscribed === true || sub.status === 'active';
        if (!isFlagActive)
            return false;
        const rawEnd = sub.currentPeriodEnd?.toMillis
            ? sub.currentPeriodEnd.toMillis()
            : sub.currentPeriodEnd;
        if (rawEnd !== undefined && rawEnd !== null) {
            return Number(rawEnd) > Date.now();
        }
        if (sub.expiresAt) {
            const parsed = Date.parse(sub.expiresAt);
            if (!Number.isNaN(parsed))
                return parsed > Date.now();
        }
        return false;
    };
    let activeSub = null;
    const localSubs = (0, firebase_admin_1.getLocalSubscriptions)();
    let checkedFirestore = false;
    try {
        const db = (0, firebase_admin_1.getFirestoreAdmin)();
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
    }
    catch {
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
    const isLegacySubscriber = subTs > 0
        ? subTs < NOTES_VIDEO_LAUNCH_MS
        : !['notes_monthly', 'combo_monthly'].includes(planId);
    const hasNotesAccess = isNotesOnly ||
        (!isLegacySubscriber && !isMocksOnly && ['combo_monthly', 'monthly', 'lifetime'].includes(planId));
    const hasVideoLectures = !isLegacySubscriber && ['monthly', 'lifetime'].includes(planId);
    return {
        active: true,
        planId,
        isLegacySubscriber,
        hasNotesAccess,
        hasFullMocks: !isNotesOnly, // Earlier subscribers keep 100% of their mock test access intact
        hasVideoLectures,
    };
}
async function hasActiveSubscription(uid) {
    const access = await getSubscriptionAccess(uid);
    return access.active;
}
async function getPrincipalQuotaStatus(params) {
    const { uid, guestToken, ip } = params;
    const subscribed = await hasActiveSubscription(uid);
    if (subscribed) {
        return {
            isSubscribed: true,
            freeTestsUsed: [],
            remainingFreeTests: Infinity,
            limit: exports.FREE_TEST_LIMIT,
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
        remainingFreeTests: Math.max(0, exports.FREE_TEST_LIMIT - combined.length),
        limit: exports.FREE_TEST_LIMIT,
    };
}
/**
 * Atomically checks and consumes a free-test slot (if not already started)
 * for non-subscribed users/guests.
 */
async function authorizeAndConsumePaperAccess(params) {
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
    if (paperKey.startsWith('uppsc/') ||
        paperKey === 'notes_mocks/day1_rte_act_2009_mock.json' ||
        paperKey.startsWith('custom_mocks/hourly_')) {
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
                remainingFreeTests: Math.max(0, exports.FREE_TEST_LIMIT - combined.length),
            };
        }
        if (combined.length >= exports.FREE_TEST_LIMIT) {
            return {
                allowed: false,
                statusCode: 403,
                code: 'FREE_LIMIT_REACHED',
                message: `Free test limit reached (${exports.FREE_TEST_LIMIT}/${exports.FREE_TEST_LIMIT} used). Upgrade to unlock all tests.`,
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
                remainingFreeTests: Math.max(0, exports.FREE_TEST_LIMIT - nextUsed.length),
            };
        }
        return {
            allowed: true,
            statusCode: 200,
            isSubscribed: false,
            freeTestsUsed: combined,
            remainingFreeTests: Math.max(0, exports.FREE_TEST_LIMIT - combined.length),
        };
    });
}
async function recordSubmittedAttempt(attemptId, uidOrSession, testId) {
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
//# sourceMappingURL=free-test-session.js.map