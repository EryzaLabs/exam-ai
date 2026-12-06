"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setOrdersFileForTesting = setOrdersFileForTesting;
exports.withOrderLock = withOrderLock;
exports.createOrderRecord = createOrderRecord;
exports.getOrderRecord = getOrderRecord;
exports.claimOrderForGrant = claimOrderForGrant;
exports.markOrderRefundedOrFailed = markOrderRefundedOrFailed;
exports.getVerifiedRevenueSummary = getVerifiedRevenueSummary;
exports.getCouponUsedCount = getCouponUsedCount;
exports.isCouponQuotaAvailable = isCouponQuotaAvailable;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const firestore_1 = require("firebase-admin/firestore");
const firebase_admin_1 = require("../firebase-admin");
const DEFAULT_ORDERS_FILE = path_1.default.resolve(process.cwd(), 'data/payment_orders.json');
let ordersFileOverride = null;
function setOrdersFileForTesting(filePath) {
    ordersFileOverride = filePath;
}
function getOrdersFile() {
    return ordersFileOverride || DEFAULT_ORDERS_FILE;
}
function loadOrders() {
    const file = getOrdersFile();
    try {
        if (fs_1.default.existsSync(file)) {
            return JSON.parse(fs_1.default.readFileSync(file, 'utf8'));
        }
    }
    catch (err) {
        console.error('[PaymentLedger] Failed reading orders file:', err);
    }
    return {};
}
function saveOrders(orders) {
    const file = getOrdersFile();
    const dir = path_1.default.dirname(file);
    if (!fs_1.default.existsSync(dir))
        fs_1.default.mkdirSync(dir, { recursive: true });
    const tmpFile = `${file}.tmp.${process.pid}`;
    fs_1.default.writeFileSync(tmpFile, JSON.stringify(orders, null, 2), 'utf8');
    fs_1.default.renameSync(tmpFile, file);
}
// Per-order mutex to serialize concurrent /verify and /webhook calls
const orderLocks = new Map();
async function withOrderLock(orderId, fn) {
    const prev = orderLocks.get(orderId) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => {
        release = resolve;
    });
    orderLocks.set(orderId, prev.then(() => current));
    await prev;
    try {
        return await fn();
    }
    finally {
        release();
        if (orderLocks.get(orderId) === current) {
            orderLocks.delete(orderId);
        }
    }
}
function stripUndefined(obj) {
    return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}
async function createOrderRecord(record) {
    return withOrderLock(record.orderId, async () => {
        const now = new Date().toISOString();
        const fullRecord = stripUndefined({
            ...record,
            status: 'CREATED',
            entitlementGranted: false,
            createdAt: now,
            updatedAt: now,
        });
        const orders = loadOrders();
        orders[record.orderId] = fullRecord;
        saveOrders(orders);
        const db = (0, firebase_admin_1.getFirestoreAdmin)();
        if (db) {
            await db.doc(`payment_orders/${record.orderId}`).set(stripUndefined(fullRecord), { merge: true }).catch(() => { });
        }
        return fullRecord;
    });
}
async function getOrderRecord(orderId) {
    const orders = loadOrders();
    if (orders[orderId])
        return orders[orderId];
    const db = (0, firebase_admin_1.getFirestoreAdmin)();
    if (db) {
        try {
            const snap = await db.doc(`payment_orders/${orderId}`).get();
            if (snap.exists) {
                return snap.data();
            }
        }
        catch { }
    }
    return null;
}
/**
 * Atomically claims an order for entitlement grant.
 * Guarantees that concurrent or restarted /verify and /webhook calls
 * cannot grant duplicate entitlements for the same orderId.
 */
async function claimOrderForGrant(params) {
    const { orderId, paidAmount, currency = 'INR' } = params;
    return withOrderLock(orderId, async () => {
        if (currency.toUpperCase() !== 'INR') {
            return { claimed: false, alreadyProcessed: false, reason: `Invalid currency: ${currency}` };
        }
        const orders = loadOrders();
        let existing = orders[orderId] || null;
        // Also check Firestore transactionally if available
        const db = (0, firebase_admin_1.getFirestoreAdmin)();
        if (db) {
            const txResult = await db.runTransaction(async (tx) => {
                const ref = db.doc(`payment_orders/${orderId}`);
                const snap = await tx.get(ref);
                const remote = snap.exists ? snap.data() : existing;
                if (remote?.entitlementGranted || remote?.status === 'PAID') {
                    return { alreadyProcessed: true, order: remote };
                }
                if (remote?.status === 'REFUNDED') {
                    return { alreadyProcessed: false, reason: 'Order already refunded', order: remote };
                }
                if (remote && Number(paidAmount) + 0.01 < Number(remote.expectedAmount)) {
                    return {
                        alreadyProcessed: false,
                        reason: `Amount mismatch: paid ${paidAmount} < expected ${remote.expectedAmount}`,
                        order: remote,
                    };
                }
                const now = new Date().toISOString();
                const updated = remote
                    ? {
                        ...remote,
                        status: 'PAID',
                        entitlementGranted: true,
                        verifiedAmount: paidAmount,
                        paidAt: now,
                        updatedAt: now,
                    }
                    : {
                        orderId,
                        uid: params.fallbackUid || '',
                        planId: params.fallbackPlanId || 'monthly',
                        planName: params.fallbackPlanName || 'Monthly Pass',
                        periodDays: params.fallbackPeriodDays || 30,
                        expectedAmount: paidAmount,
                        verifiedAmount: paidAmount,
                        currency: 'INR',
                        subject: params.fallbackSubject,
                        status: 'PAID',
                        entitlementGranted: true,
                        createdAt: now,
                        paidAt: now,
                        updatedAt: now,
                    };
                if (!updated.uid) {
                    return { alreadyProcessed: false, reason: 'Missing order owner UID' };
                }
                tx.set(ref, stripUndefined({ ...updated, updatedServerAt: firestore_1.FieldValue.serverTimestamp() }), { merge: true });
                return { claimed: true, alreadyProcessed: false, order: updated };
            });
            if (txResult.alreadyProcessed) {
                if (txResult.order) {
                    orders[orderId] = txResult.order;
                    saveOrders(orders);
                }
                return { claimed: false, alreadyProcessed: true, order: txResult.order };
            }
            if (!txResult.claimed || !txResult.order) {
                return { claimed: false, alreadyProcessed: false, reason: txResult.reason };
            }
            orders[orderId] = txResult.order;
            saveOrders(orders);
            return { claimed: true, alreadyProcessed: false, order: txResult.order };
        }
        // Local persistent atomic ledger path
        if (existing?.entitlementGranted || existing?.status === 'PAID') {
            return { claimed: false, alreadyProcessed: true, order: existing };
        }
        if (existing?.status === 'REFUNDED') {
            return { claimed: false, alreadyProcessed: false, reason: 'Order already refunded', order: existing };
        }
        if (existing && Number(paidAmount) + 0.01 < Number(existing.expectedAmount)) {
            return {
                claimed: false,
                alreadyProcessed: false,
                reason: `Amount mismatch: paid ${paidAmount} < expected ${existing.expectedAmount}`,
                order: existing,
            };
        }
        const now = new Date().toISOString();
        const updated = existing
            ? {
                ...existing,
                status: 'PAID',
                entitlementGranted: true,
                verifiedAmount: paidAmount,
                paidAt: now,
                updatedAt: now,
            }
            : {
                orderId,
                uid: params.fallbackUid || '',
                planId: params.fallbackPlanId || 'monthly',
                planName: params.fallbackPlanName || 'Monthly Pass',
                periodDays: params.fallbackPeriodDays || 30,
                expectedAmount: paidAmount,
                verifiedAmount: paidAmount,
                currency: 'INR',
                subject: params.fallbackSubject,
                status: 'PAID',
                entitlementGranted: true,
                createdAt: now,
                paidAt: now,
                updatedAt: now,
            };
        if (!updated.uid) {
            return { claimed: false, alreadyProcessed: false, reason: 'Missing order owner UID' };
        }
        orders[orderId] = updated;
        saveOrders(orders);
        return { claimed: true, alreadyProcessed: false, order: updated };
    });
}
async function markOrderRefundedOrFailed(orderId, status, reason) {
    return withOrderLock(orderId, async () => {
        const orders = loadOrders();
        const existing = orders[orderId];
        const now = new Date().toISOString();
        if (existing) {
            existing.status = status;
            existing.updatedAt = now;
            if (reason)
                existing.refundReason = reason;
            if (status === 'REFUNDED') {
                existing.entitlementGranted = false;
            }
            orders[orderId] = existing;
            saveOrders(orders);
        }
        const db = (0, firebase_admin_1.getFirestoreAdmin)();
        if (db) {
            await db
                .doc(`payment_orders/${orderId}`)
                .set({
                status,
                entitlementGranted: status === 'REFUNDED' ? false : existing?.entitlementGranted ?? false,
                refundReason: reason || null,
                updatedAt: now,
            }, { merge: true })
                .catch(() => { });
        }
        return existing || null;
    });
}
function getVerifiedRevenueSummary(cutoffMs) {
    const orders = loadOrders();
    let verifiedPaidOrders = 0;
    let verifiedRevenueInr = 0;
    for (const order of Object.values(orders)) {
        if (order.status === 'PAID' && order.entitlementGranted) {
            const ts = new Date(order.paidAt || order.updatedAt || order.createdAt).getTime();
            if (!Number.isNaN(ts) && ts >= cutoffMs) {
                verifiedPaidOrders++;
                verifiedRevenueInr += Number(order.verifiedAmount ?? order.expectedAmount ?? 0);
            }
        }
    }
    return { verifiedPaidOrders, verifiedRevenueInr };
}
function getCouponUsedCount(couponCode) {
    const cleanCode = couponCode.trim().toUpperCase();
    const orders = loadOrders();
    const uniqueUids = new Set();
    for (const order of Object.values(orders)) {
        if (order.status === 'PAID' &&
            order.entitlementGranted &&
            order.couponCode &&
            order.couponCode.trim().toUpperCase() === cleanCode) {
            uniqueUids.add(order.uid);
        }
    }
    return uniqueUids.size;
}
function isCouponQuotaAvailable(couponCode, maxUsers, uid) {
    if (!maxUsers || maxUsers <= 0)
        return true;
    const cleanCode = couponCode.trim().toUpperCase();
    const orders = loadOrders();
    const uniqueUids = new Set();
    for (const order of Object.values(orders)) {
        if (order.status === 'PAID' &&
            order.entitlementGranted &&
            order.couponCode &&
            order.couponCode.trim().toUpperCase() === cleanCode) {
            uniqueUids.add(order.uid);
        }
    }
    if (uid && uniqueUids.has(uid))
        return true;
    return uniqueUids.size < maxUsers;
}
//# sourceMappingURL=payment-ledger.js.map