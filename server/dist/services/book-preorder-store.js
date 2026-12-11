"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CUSTOMER_STATUS_LABELS = void 0;
exports.setBookStoreFileForTesting = setBookStoreFileForTesting;
exports.createInitialBookStore = createInitialBookStore;
exports.loadBookStore = loadBookStore;
exports.saveBookStore = saveBookStore;
exports.withBookLock = withBookLock;
exports.syncBookEntityToFirestore = syncBookEntityToFirestore;
exports.calculateShippingPaise = calculateShippingPaise;
exports.isCheckoutAllowedForCampaign = isCheckoutAllowedForCampaign;
exports.computeEditionCounts = computeEditionCounts;
exports.computeCampaignCounts = computeCampaignCounts;
exports.hasAnyPaidReservations = hasAnyPaidReservations;
exports.signGuestOrderToken = signGuestOrderToken;
exports.verifyGuestOrderToken = verifyGuestOrderToken;
exports.appendBookAuditLog = appendBookAuditLog;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const firebase_admin_1 = require("../firebase-admin");
exports.CUSTOMER_STATUS_LABELS = {
    awaiting_payment: { en: 'Awaiting payment', hi: 'भुगतान प्रतीक्षारत' },
    reservation_confirmed: { en: 'Reservation confirmed', hi: 'आरक्षण की पुष्टि हो गई' },
    balance_due: { en: 'Balance due', hi: 'शेष राशि देय है' },
    fully_paid_awaiting_print: {
        en: 'Fully paid / awaiting print decision',
        hi: 'पूर्ण भुगतान हो गया / छपाई निर्णय प्रतीक्षारत',
    },
    printing_confirmed: { en: 'Printing confirmed', hi: 'छपाई की पुष्टि हो गई' },
    dispatched: { en: 'Dispatched', hi: 'भेज दिया गया (डिस्पैच)' },
    cancelled_by_customer: { en: 'Cancelled by customer', hi: 'ग्राहक द्वारा रद्द' },
    expired_unpaid_balance: { en: 'Expired (unpaid balance)', hi: 'समय-सीमा समाप्त (शेष अप्राप्त)' },
    refund_initiated: { en: 'Refund initiated', hi: 'रिफंड शुरू किया गया' },
    refunded: { en: 'Refunded', hi: 'रिफंड पूर्ण' },
    refund_needs_review: { en: 'Refund needs review', hi: 'रिफंड समीक्षाधीन' },
};
const DEFAULT_BOOK_STORE_FILE = path_1.default.resolve(process.cwd(), 'data/book_preorders.json');
let bookStoreFileOverride = null;
function setBookStoreFileForTesting(filePath) {
    bookStoreFileOverride = filePath;
}
function getBookStoreFile() {
    return bookStoreFileOverride || DEFAULT_BOOK_STORE_FILE;
}
function createInitialBookStore() {
    const now = new Date().toISOString();
    const campaignId = 'astra-principal-2026';
    return {
        campaign: {
            id: campaignId,
            version: 1,
            status: 'open_for_reservations',
            previewMode: false,
            sandboxMode: false,
            livePaymentsEnabled: true,
            thresholdScope: 'per_edition',
            scopeApproved: true,
            termsApproved: true,
            bookPricePaise: 59900,
            depositPaise: 14900,
            balancePaise: 45000,
            reservationTarget: 40,
            fullyPaidTarget: 40,
            reservationDeadlineIst: '2026-12-15T23:59:59+05:30',
            balanceDeadlineIst: '2026-12-17T23:59:59+05:30',
            cancellationCutoffIst: '2026-12-15T23:59:59+05:30',
            shippingCoverage: 'All India PIN codes',
            shippingMode: 'flat',
            shippingFlatPaise: 0,
            shippingPinRules: [],
            refundInitiationWindow: 'Within 24 hours',
            processorArrivalGuidance: '5-7 business days to original payment method',
            contactEmail: 'eryzalabs@gmail.com',
            contactPhone: '+917607117079',
            createdAt: now,
            updatedAt: now,
        },
        editions: {
            'ASTRA-PRINCIPAL-EN': {
                sku: 'ASTRA-PRINCIPAL-EN',
                campaignId,
                slug: 'english',
                editionCode: 'EN',
                titleEn: 'UPSC Principal & Vice Principal: Study Notes & Mock Tests',
                titleHi: 'यूपीएससी प्रधानाचार्य और उप-प्रधानाचार्य: अध्ययन नोट्स और मॉक टेस्ट (अंग्रेज़ी संस्करण)',
                subtitleEn: 'Physical Printed Edition • Comprehensive Exam Guide',
                subtitleHi: 'मुद्रित भौतिक पुस्तक (अंग्रेज़ी संस्करण) • संपूर्ण परीक्षा मार्गदर्शिका',
                editionLabelEn: 'English Edition',
                editionLabelHi: 'अंग्रेज़ी संस्करण',
                status: 'open_for_reservations',
                coverImagePath: '/images/books/astra-principal-english.webp',
                samplePdfUrl: '/samples/books/astra-principal-english-sample.pdf',
                pageCount: null,
                deliveryEstimate: null,
                printingConfirmedAt: null,
                printingConfirmedBy: null,
                updatedAt: now,
            },
            'ASTRA-PRINCIPAL-HI': {
                sku: 'ASTRA-PRINCIPAL-HI',
                campaignId,
                slug: 'hindi',
                editionCode: 'HI',
                titleEn: 'UPSC Principal & Vice Principal: Study Notes & Mock Tests (Hindi Edition)',
                titleHi: 'यूपीएससी प्रधानाचार्य और उप-प्रधानाचार्य: अध्ययन नोट्स और मॉक टेस्ट।',
                subtitleEn: 'Physical Printed Edition • Hindi Medium',
                subtitleHi: 'मुद्रित भौतिक पुस्तक (हिंदी संस्करण) • संपूर्ण परीक्षा मार्गदर्शिका',
                editionLabelEn: 'Hindi Edition',
                editionLabelHi: 'हिंदी संस्करण',
                status: 'open_for_reservations',
                coverImagePath: '/images/books/astra-principal-hindi.webp',
                samplePdfUrl: '/samples/books/astra-principal-hindi-sample.pdf',
                pageCount: null,
                deliveryEstimate: null,
                printingConfirmedAt: null,
                printingConfirmedBy: null,
                updatedAt: now,
            },
        },
        reservations: {},
        payments: {},
        refunds: {},
        webhookEvents: {},
        auditLogs: [],
        emailOutbox: {},
    };
}
function loadBookStore() {
    const file = getBookStoreFile();
    try {
        if (fs_1.default.existsSync(file)) {
            const parsed = JSON.parse(fs_1.default.readFileSync(file, 'utf8'));
            const base = createInitialBookStore();
            return {
                ...base,
                ...parsed,
                campaign: { ...base.campaign, ...(parsed.campaign || {}) },
                editions: { ...base.editions, ...(parsed.editions || {}) },
                reservations: parsed.reservations || {},
                payments: parsed.payments || {},
                refunds: parsed.refunds || {},
                webhookEvents: parsed.webhookEvents || {},
                auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
                emailOutbox: parsed.emailOutbox || {},
            };
        }
    }
    catch (err) {
        console.error('[BookStore] Failed reading store:', err);
    }
    return createInitialBookStore();
}
function saveBookStore(state) {
    const file = getBookStoreFile();
    const dir = path_1.default.dirname(file);
    if (!fs_1.default.existsSync(dir))
        fs_1.default.mkdirSync(dir, { recursive: true });
    const tmpFile = `${file}.tmp.${process.pid}`;
    fs_1.default.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
    fs_1.default.renameSync(tmpFile, file);
}
const bookLocks = new Map();
async function withBookLock(key, fn) {
    const prev = bookLocks.get(key) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => {
        release = resolve;
    });
    bookLocks.set(key, prev.then(() => current));
    await prev;
    try {
        return await fn();
    }
    finally {
        release();
        if (bookLocks.get(key) === current) {
            bookLocks.delete(key);
        }
    }
}
async function syncBookEntityToFirestore(collectionName, docId, data) {
    if (bookStoreFileOverride)
        return; // Keep isolated during file-override unit tests
    try {
        const db = (0, firebase_admin_1.getFirestoreAdmin)();
        if (db) {
            await db.collection(collectionName).doc(docId).set(data, { merge: true });
        }
    }
    catch (err) {
        console.warn(`[BookStore] Firestore sync skipped (${collectionName}/${docId}):`, err?.message || err);
    }
}
function calculateShippingPaise(campaign, pinCode) {
    if (campaign.shippingMode === 'pin_based' && pinCode && Array.isArray(campaign.shippingPinRules)) {
        const clean = pinCode.trim();
        const sorted = [...campaign.shippingPinRules].sort((a, b) => b.prefix.length - a.prefix.length);
        for (const rule of sorted) {
            if (rule.prefix && clean.startsWith(rule.prefix)) {
                return Math.max(0, Math.trunc(rule.shippingPaise));
            }
        }
    }
    return Math.max(0, Math.trunc(campaign.shippingFlatPaise || 0));
}
function isCheckoutAllowedForCampaign(campaign) {
    const unconfirmed = [];
    if (!campaign.reservationDeadlineIst)
        unconfirmed.push('reservationDeadlineIst');
    if (!campaign.balanceDeadlineIst)
        unconfirmed.push('balanceDeadlineIst');
    if (!campaign.cancellationCutoffIst)
        unconfirmed.push('cancellationCutoffIst');
    if (!campaign.shippingCoverage)
        unconfirmed.push('shippingCoverage');
    if (!campaign.refundInitiationWindow)
        unconfirmed.push('refundInitiationWindow');
    if (!campaign.contactEmail)
        unconfirmed.push('contactEmail');
    if (!campaign.contactPhone)
        unconfirmed.push('contactPhone');
    if (!campaign.scopeApproved)
        unconfirmed.push('scopeApproved');
    if (!campaign.termsApproved)
        unconfirmed.push('termsApproved');
    if (campaign.previewMode) {
        return {
            allowed: false,
            reason: 'Preview mode is active. Payment is disabled until terms are finalized.',
            unconfirmedTerms: unconfirmed,
        };
    }
    if (unconfirmed.length > 0 && !campaign.sandboxMode) {
        return {
            allowed: false,
            reason: `Checkout blocked until required terms are configured and approved: ${unconfirmed.join(', ')}`,
            unconfirmedTerms: unconfirmed,
        };
    }
    if (campaign.sandboxMode) {
        const missingDates = !campaign.reservationDeadlineIst || !campaign.balanceDeadlineIst;
        if (missingDates) {
            return {
                allowed: false,
                reason: 'Sandbox checkout requires reservationDeadlineIst and balanceDeadlineIst to be set.',
                unconfirmedTerms: unconfirmed,
            };
        }
    }
    return { allowed: true, unconfirmedTerms: unconfirmed };
}
function computeEditionCounts(state, sku) {
    const paidReservationStatuses = new Set([
        'reservation_confirmed',
        'balance_due',
        'fully_paid_awaiting_print',
        'printing_confirmed',
        'dispatched',
    ]);
    const fullyPaidStatuses = new Set([
        'fully_paid_awaiting_print',
        'printing_confirmed',
        'dispatched',
    ]);
    let paidReservations = 0;
    let fullyPaidCopies = 0;
    for (const r of Object.values(state.reservations)) {
        const qtyForSku = Array.isArray(r.items) && r.items.length > 0
            ? r.items.filter((it) => it.sku === sku).reduce((s, it) => s + (it.quantity || 0), 0)
            : r.sku === sku
                ? r.quantity || 1
                : 0;
        if (qtyForSku <= 0)
            continue;
        if (paidReservationStatuses.has(r.status))
            paidReservations += qtyForSku;
        if (fullyPaidStatuses.has(r.status))
            fullyPaidCopies += qtyForSku;
    }
    return { paidReservations, fullyPaidCopies };
}
function computeCampaignCounts(state) {
    const en = computeEditionCounts(state, 'ASTRA-PRINCIPAL-EN');
    const hi = computeEditionCounts(state, 'ASTRA-PRINCIPAL-HI');
    return {
        'ASTRA-PRINCIPAL-EN': en,
        'ASTRA-PRINCIPAL-HI': hi,
        combined: {
            paidReservations: en.paidReservations + hi.paidReservations,
            fullyPaidCopies: en.fullyPaidCopies + hi.fullyPaidCopies,
        },
    };
}
function hasAnyPaidReservations(state) {
    return Object.values(state.payments).some((p) => p.status === 'captured');
}
const EPHEMERAL_BOOK_TOKEN_SECRET = crypto_1.default.randomBytes(32).toString('hex');
function getOrderTokenSecret() {
    return (process.env.BOOK_ORDER_TOKEN_SECRET ||
        process.env.GUEST_SESSION_SECRET ||
        EPHEMERAL_BOOK_TOKEN_SECRET);
}
function signGuestOrderToken(reservationId, email, ttlSeconds = 7 * 24 * 60 * 60) {
    const payload = Buffer.from(JSON.stringify({
        rid: reservationId,
        email: email.trim().toLowerCase(),
        exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    })).toString('base64url');
    const sig = crypto_1.default
        .createHmac('sha256', getOrderTokenSecret())
        .update(payload)
        .digest('base64url');
    return `${payload}.${sig}`;
}
function verifyGuestOrderToken(token) {
    try {
        const [payload, sig] = String(token || '').split('.');
        if (!payload || !sig)
            return { valid: false, reason: 'Malformed token' };
        const expected = crypto_1.default
            .createHmac('sha256', getOrderTokenSecret())
            .update(payload)
            .digest('base64url');
        const a = Buffer.from(sig, 'utf8');
        const b = Buffer.from(expected, 'utf8');
        if (a.length !== b.length || !crypto_1.default.timingSafeEqual(a, b)) {
            return { valid: false, reason: 'Invalid signature' };
        }
        const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (!decoded?.rid || !decoded?.email || !decoded?.exp) {
            return { valid: false, reason: 'Incomplete token payload' };
        }
        if (Math.floor(Date.now() / 1000) > Number(decoded.exp)) {
            return { valid: false, reason: 'Token expired' };
        }
        return {
            valid: true,
            reservationId: String(decoded.rid),
            email: String(decoded.email).toLowerCase(),
        };
    }
    catch {
        return { valid: false, reason: 'Invalid token' };
    }
}
function appendBookAuditLog(state, actorUid, actorEmail, action, targetId, details) {
    const entry = {
        id: `baud_${Date.now()}_${crypto_1.default.randomBytes(3).toString('hex')}`,
        actorUid,
        actorEmail,
        action,
        targetId,
        details,
        createdAt: new Date().toISOString(),
    };
    state.auditLogs.unshift(entry);
    if (state.auditLogs.length > 500) {
        state.auditLogs = state.auditLogs.slice(0, 500);
    }
    return entry;
}
//# sourceMappingURL=book-preorder-store.js.map