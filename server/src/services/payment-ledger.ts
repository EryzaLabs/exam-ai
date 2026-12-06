import fs from 'fs';
import path from 'path';
import { FieldValue } from 'firebase-admin/firestore';
import { getFirestoreAdmin } from '../firebase-admin';

export type OrderLifecycleStatus = 'CREATED' | 'PAID' | 'FAILED' | 'REFUNDED';

export interface PaymentOrderRecord {
  orderId: string;
  uid: string;
  planId: string;
  planName: string;
  periodDays: number;
  expectedAmount: number;
  verifiedAmount?: number;
  currency: string;
  subject?: string;
  couponCode?: string;
  status: OrderLifecycleStatus;
  entitlementGranted: boolean;
  createdAt: string;
  paidAt?: string;
  updatedAt: string;
  refundReason?: string;
}

const DEFAULT_ORDERS_FILE = path.resolve(process.cwd(), 'data/payment_orders.json');
let ordersFileOverride: string | null = null;

export function setOrdersFileForTesting(filePath: string | null) {
  ordersFileOverride = filePath;
}

function getOrdersFile(): string {
  return ordersFileOverride || DEFAULT_ORDERS_FILE;
}

function loadOrders(): Record<string, PaymentOrderRecord> {
  const file = getOrdersFile();
  try {
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch (err) {
    console.error('[PaymentLedger] Failed reading orders file:', err);
  }
  return {};
}

function saveOrders(orders: Record<string, PaymentOrderRecord>): void {
  const file = getOrdersFile();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpFile = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmpFile, JSON.stringify(orders, null, 2), 'utf8');
  fs.renameSync(tmpFile, file);
}

// Per-order mutex to serialize concurrent /verify and /webhook calls
const orderLocks = new Map<string, Promise<any>>();

export async function withOrderLock<T>(orderId: string, fn: () => Promise<T>): Promise<T> {
  const prev = orderLocks.get(orderId) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  orderLocks.set(orderId, prev.then(() => current));

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (orderLocks.get(orderId) === current) {
      orderLocks.delete(orderId);
    }
  }
}

function stripUndefined<T extends Record<string, any>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export async function createOrderRecord(record: Omit<PaymentOrderRecord, 'status' | 'entitlementGranted' | 'createdAt' | 'updatedAt'>): Promise<PaymentOrderRecord> {
  return withOrderLock(record.orderId, async () => {
    const now = new Date().toISOString();
    const fullRecord: PaymentOrderRecord = stripUndefined({
      ...record,
      status: 'CREATED',
      entitlementGranted: false,
      createdAt: now,
      updatedAt: now,
    }) as PaymentOrderRecord;

    const orders = loadOrders();
    orders[record.orderId] = fullRecord;
    saveOrders(orders);

    const db = getFirestoreAdmin();
    if (db) {
      await db.doc(`payment_orders/${record.orderId}`).set(stripUndefined(fullRecord), { merge: true }).catch(() => {});
    }

    return fullRecord;
  });
}

export async function getOrderRecord(orderId: string): Promise<PaymentOrderRecord | null> {
  const orders = loadOrders();
  if (orders[orderId]) return orders[orderId];

  const db = getFirestoreAdmin();
  if (db) {
    try {
      const snap = await db.doc(`payment_orders/${orderId}`).get();
      if (snap.exists) {
        return snap.data() as PaymentOrderRecord;
      }
    } catch {}
  }
  return null;
}

export interface ClaimGrantResult {
  claimed: boolean;
  alreadyProcessed: boolean;
  reason?: string;
  order?: PaymentOrderRecord;
}

/**
 * Atomically claims an order for entitlement grant.
 * Guarantees that concurrent or restarted /verify and /webhook calls
 * cannot grant duplicate entitlements for the same orderId.
 */
export async function claimOrderForGrant(params: {
  orderId: string;
  paidAmount: number;
  currency?: string;
  fallbackUid?: string;
  fallbackPlanId?: string;
  fallbackPlanName?: string;
  fallbackPeriodDays?: number;
  fallbackSubject?: string;
}): Promise<ClaimGrantResult> {
  const { orderId, paidAmount, currency = 'INR' } = params;

  return withOrderLock(orderId, async () => {
    if (currency.toUpperCase() !== 'INR') {
      return { claimed: false, alreadyProcessed: false, reason: `Invalid currency: ${currency}` };
    }

    const orders = loadOrders();
    let existing: PaymentOrderRecord | null = orders[orderId] || null;

    // Also check Firestore transactionally if available
    const db = getFirestoreAdmin();
    if (db) {
      const txResult = await db.runTransaction(async (tx) => {
        const ref = db.doc(`payment_orders/${orderId}`);
        const snap = await tx.get(ref);
        const remote = snap.exists ? (snap.data() as PaymentOrderRecord) : existing;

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
        const updated: PaymentOrderRecord = remote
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

        tx.set(
          ref,
          stripUndefined({ ...updated, updatedServerAt: FieldValue.serverTimestamp() }),
          { merge: true }
        );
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
    const updated: PaymentOrderRecord = existing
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

export async function markOrderRefundedOrFailed(
  orderId: string,
  status: 'REFUNDED' | 'FAILED',
  reason?: string
): Promise<PaymentOrderRecord | null> {
  return withOrderLock(orderId, async () => {
    const orders = loadOrders();
    const existing = orders[orderId];
    const now = new Date().toISOString();
    if (existing) {
      existing.status = status;
      existing.updatedAt = now;
      if (reason) existing.refundReason = reason;
      if (status === 'REFUNDED') {
        existing.entitlementGranted = false;
      }
      orders[orderId] = existing;
      saveOrders(orders);
    }

    const db = getFirestoreAdmin();
    if (db) {
      await db
        .doc(`payment_orders/${orderId}`)
        .set(
          {
            status,
            entitlementGranted: status === 'REFUNDED' ? false : existing?.entitlementGranted ?? false,
            refundReason: reason || null,
            updatedAt: now,
          },
          { merge: true }
        )
        .catch(() => {});
    }
    return existing || null;
  });
}

export function getVerifiedRevenueSummary(cutoffMs: number): {
  verifiedPaidOrders: number;
  verifiedRevenueInr: number;
} {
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

export function getCouponUsedCount(couponCode: string): number {
  const cleanCode = couponCode.trim().toUpperCase();
  const orders = loadOrders();
  const uniqueUids = new Set<string>();
  for (const order of Object.values(orders)) {
    if (
      order.status === 'PAID' &&
      order.entitlementGranted &&
      order.couponCode &&
      order.couponCode.trim().toUpperCase() === cleanCode
    ) {
      uniqueUids.add(order.uid);
    }
  }
  return uniqueUids.size;
}

export function isCouponQuotaAvailable(
  couponCode: string,
  maxUsers?: number,
  uid?: string
): boolean {
  if (!maxUsers || maxUsers <= 0) return true;
  const cleanCode = couponCode.trim().toUpperCase();
  const orders = loadOrders();
  const uniqueUids = new Set<string>();
  for (const order of Object.values(orders)) {
    if (
      order.status === 'PAID' &&
      order.entitlementGranted &&
      order.couponCode &&
      order.couponCode.trim().toUpperCase() === cleanCode
    ) {
      uniqueUids.add(order.uid);
    }
  }
  if (uid && uniqueUids.has(uid)) return true;
  return uniqueUids.size < maxUsers;
}
