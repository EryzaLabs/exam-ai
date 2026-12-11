import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getFirestoreAdmin } from '../firebase-admin';

export type ThresholdScope = 'per_edition' | 'combined';

export type CampaignStatus =
  | 'draft_preview'
  | 'open_for_reservations'
  | 'balance_collection_open'
  | 'awaiting_print_decision'
  | 'printing_confirmed'
  | 'dispatched'
  | 'cancelled_refunding'
  | 'closed_unsuccessful';

export type ReservationStatus =
  | 'awaiting_payment'
  | 'reservation_confirmed'
  | 'balance_due'
  | 'fully_paid_awaiting_print'
  | 'printing_confirmed'
  | 'dispatched'
  | 'cancelled_by_customer'
  | 'expired_unpaid_balance'
  | 'refund_initiated'
  | 'refunded'
  | 'refund_needs_review';

export const CUSTOMER_STATUS_LABELS: Record<ReservationStatus, { en: string; hi: string }> = {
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

export interface ShippingPinRule {
  prefix: string;
  label: string;
  shippingPaise: number;
}

export interface BookCampaignConfig {
  id: string;
  version: number;
  status: CampaignStatus;
  previewMode: boolean;
  sandboxMode: boolean;
  livePaymentsEnabled: boolean;
  thresholdScope: ThresholdScope;
  scopeApproved: boolean;
  termsApproved: boolean;
  bookPricePaise: number;
  depositPaise: number;
  balancePaise: number;
  reservationTarget: number;
  fullyPaidTarget: number;
  reservationDeadlineIst: string | null;
  balanceDeadlineIst: string | null;
  cancellationCutoffIst: string | null;
  shippingCoverage: string | null;
  shippingMode: 'flat' | 'pin_based';
  shippingFlatPaise: number;
  shippingPinRules: ShippingPinRule[];
  refundInitiationWindow: string | null;
  processorArrivalGuidance: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookEdition {
  sku: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';
  campaignId: string;
  slug: 'english' | 'hindi';
  editionCode: 'EN' | 'HI';
  titleEn: string;
  titleHi: string;
  subtitleEn: string;
  subtitleHi: string;
  editionLabelEn: string;
  editionLabelHi: string;
  status: CampaignStatus;
  coverImagePath: string;
  samplePdfUrl: string | null;
  pageCount: number | null;
  deliveryEstimate: string | null;
  printingConfirmedAt: string | null;
  printingConfirmedBy: string | null;
  updatedAt: string;
}

export interface ShippingAddress {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pinCode: string;
}

export interface BookOrderItem {
  sku: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';
  quantity: number;
  bookPricePaise: number;
  depositPaise: number;
  balancePaise: number;
}

export interface BookReservation {
  id: string;
  campaignId: string;
  sku: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';
  quantity: number;
  items?: BookOrderItem[];
  uid: string | null;
  email: string;
  emailVerified: boolean;
  buyerName: string;
  phone: string;
  shippingAddress: ShippingAddress;
  pinCode: string;
  shippingPaise: number;
  bookPricePaise: number;
  depositPaise: number;
  balancePaise: number;
  totalPaidPaise: number;
  depositPaidPaise: number;
  balancePaidPaise: number;
  status: ReservationStatus;
  termsSnapshot: {
    version: number;
    acceptedAt: string;
    thresholdScope: ThresholdScope;
    bookPricePaise: number;
    depositPaise: number;
    balancePaise: number;
    shippingPaise: number;
    reservationTarget: number;
    fullyPaidTarget: number;
    reservationDeadlineIst: string | null;
    balanceDeadlineIst: string | null;
    cancellationCutoffIst: string | null;
    refundInitiationWindow: string | null;
  };
  trackingNumber: string | null;
  courierName: string | null;
  dispatchedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookPaymentRecord {
  id: string;
  reservationId: string;
  sku: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';
  stage: 'deposit' | 'balance';
  gateway: 'razorpay';
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  amountPaise: number;
  currency: 'INR';
  status: 'created' | 'captured' | 'failed' | 'refund_pending' | 'refunded';
  ineligibleReason: string | null;
  capturedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookRefundRecord {
  id: string;
  reservationId: string;
  paymentId: string;
  gatewayPaymentId: string;
  gatewayRefundId: string | null;
  amountPaise: number;
  reason: string;
  status: 'initiated' | 'processed' | 'failed' | 'needs_review';
  attempts: number;
  lastError: string | null;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookAuditLog {
  id: string;
  actorUid: string;
  actorEmail: string | null;
  action: string;
  targetId: string;
  details: Record<string, any>;
  createdAt: string;
}

export interface BookEmailOutboxItem {
  dedupeKey: string;
  reservationId: string;
  eventType: string;
  toEmail: string;
  subject: string;
  bodyText: string;
  status: 'queued_sandbox' | 'sent' | 'failed';
  createdAt: string;
}

export interface BookStoreState {
  campaign: BookCampaignConfig;
  editions: Record<string, BookEdition>;
  reservations: Record<string, BookReservation>;
  payments: Record<string, BookPaymentRecord>;
  refunds: Record<string, BookRefundRecord>;
  webhookEvents: Record<string, { eventId: string; eventType: string; receivedAt: string }>;
  auditLogs: BookAuditLog[];
  emailOutbox: Record<string, BookEmailOutboxItem>;
}

const DEFAULT_BOOK_STORE_FILE = path.resolve(process.cwd(), 'data/book_preorders.json');
let bookStoreFileOverride: string | null = null;

export function setBookStoreFileForTesting(filePath: string | null) {
  bookStoreFileOverride = filePath;
}

function getBookStoreFile(): string {
  return bookStoreFileOverride || DEFAULT_BOOK_STORE_FILE;
}

export function createInitialBookStore(): BookStoreState {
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

export function loadBookStore(): BookStoreState {
  const file = getBookStoreFile();
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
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
  } catch (err) {
    console.error('[BookStore] Failed reading store:', err);
  }
  return createInitialBookStore();
}

export function saveBookStore(state: BookStoreState): void {
  const file = getBookStoreFile();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpFile = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, file);
}

const bookLocks = new Map<string, Promise<any>>();

export async function withBookLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = bookLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  bookLocks.set(key, prev.then(() => current));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (bookLocks.get(key) === current) {
      bookLocks.delete(key);
    }
  }
}

export async function syncBookEntityToFirestore(collectionName: string, docId: string, data: any): Promise<void> {
  if (bookStoreFileOverride) return; // Keep isolated during file-override unit tests
  try {
    const db = getFirestoreAdmin();
    if (db) {
      await db.collection(collectionName).doc(docId).set(data, { merge: true });
    }
  } catch (err: any) {
    console.warn(`[BookStore] Firestore sync skipped (${collectionName}/${docId}):`, err?.message || err);
  }
}

export function calculateShippingPaise(campaign: BookCampaignConfig, pinCode?: string): number {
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

export function isCheckoutAllowedForCampaign(campaign: BookCampaignConfig): {
  allowed: boolean;
  reason?: string;
  unconfirmedTerms: string[];
} {
  const unconfirmed: string[] = [];
  if (!campaign.reservationDeadlineIst) unconfirmed.push('reservationDeadlineIst');
  if (!campaign.balanceDeadlineIst) unconfirmed.push('balanceDeadlineIst');
  if (!campaign.cancellationCutoffIst) unconfirmed.push('cancellationCutoffIst');
  if (!campaign.shippingCoverage) unconfirmed.push('shippingCoverage');
  if (!campaign.refundInitiationWindow) unconfirmed.push('refundInitiationWindow');
  if (!campaign.contactEmail) unconfirmed.push('contactEmail');
  if (!campaign.contactPhone) unconfirmed.push('contactPhone');
  if (!campaign.scopeApproved) unconfirmed.push('scopeApproved');
  if (!campaign.termsApproved) unconfirmed.push('termsApproved');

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

export function computeEditionCounts(state: BookStoreState, sku: string) {
  const paidReservationStatuses = new Set<ReservationStatus>([
    'reservation_confirmed',
    'balance_due',
    'fully_paid_awaiting_print',
    'printing_confirmed',
    'dispatched',
  ]);
  const fullyPaidStatuses = new Set<ReservationStatus>([
    'fully_paid_awaiting_print',
    'printing_confirmed',
    'dispatched',
  ]);

  let paidReservations = 0;
  let fullyPaidCopies = 0;

  for (const r of Object.values(state.reservations)) {
    const qtyForSku =
      Array.isArray(r.items) && r.items.length > 0
        ? r.items.filter((it) => it.sku === sku).reduce((s, it) => s + (it.quantity || 0), 0)
        : r.sku === sku
        ? r.quantity || 1
        : 0;
    if (qtyForSku <= 0) continue;
    if (paidReservationStatuses.has(r.status)) paidReservations += qtyForSku;
    if (fullyPaidStatuses.has(r.status)) fullyPaidCopies += qtyForSku;
  }

  return { paidReservations, fullyPaidCopies };
}

export function computeCampaignCounts(state: BookStoreState) {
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

export function hasAnyPaidReservations(state: BookStoreState): boolean {
  return Object.values(state.payments).some((p) => p.status === 'captured');
}

const EPHEMERAL_BOOK_TOKEN_SECRET = crypto.randomBytes(32).toString('hex');

function getOrderTokenSecret(): string {
  return (
    process.env.BOOK_ORDER_TOKEN_SECRET ||
    process.env.GUEST_SESSION_SECRET ||
    EPHEMERAL_BOOK_TOKEN_SECRET
  );
}

export function signGuestOrderToken(
  reservationId: string,
  email: string,
  ttlSeconds = 7 * 24 * 60 * 60
): string {
  const payload = Buffer.from(
    JSON.stringify({
      rid: reservationId,
      email: email.trim().toLowerCase(),
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getOrderTokenSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyGuestOrderToken(
  token: string
): { valid: true; reservationId: string; email: string } | { valid: false; reason: string } {
  try {
    const [payload, sig] = String(token || '').split('.');
    if (!payload || !sig) return { valid: false, reason: 'Malformed token' };
    const expected = crypto
      .createHmac('sha256', getOrderTokenSecret())
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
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
  } catch {
    return { valid: false, reason: 'Invalid token' };
  }
}

export function appendBookAuditLog(
  state: BookStoreState,
  actorUid: string,
  actorEmail: string | null,
  action: string,
  targetId: string,
  details: Record<string, any>
): BookAuditLog {
  const entry: BookAuditLog = {
    id: `baud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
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
