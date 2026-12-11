import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import app from '../src/index';
import {
  loadBookStore,
  saveBookStore,
  setBookStoreFileForTesting,
} from '../src/services/book-preorder-store';
import {
  BookPaymentGateway,
  setBookGatewayForTesting,
} from '../src/services/book-gateway';

process.env.NODE_ENV = 'test';
process.env.ADMIN_API_SECRET = 'test-book-admin-secret';
process.env.BOOK_ORDER_TOKEN_SECRET = 'test-book-token-secret';

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-books-test-'));
const STORE_FILE = path.join(TMP_DIR, 'book_preorders.json');
setBookStoreFileForTesting(STORE_FILE);

const WEBHOOK_SECRET = 'whsec_test_books_secret';
const KEY_SECRET = 'rzp_test_secret_123';

function createMockGateway() {
  const orders = new Map<string, any>();
  const payments = new Map<string, any>();
  const refunds = new Map<string, any>();
  let seq = 1;
  let failNextRefund = false;
  let refundMode: 'processed' | 'failed' = 'processed';

  const gw: BookPaymentGateway & {
    simulateCapture: (orderId: string, amountPaise?: number) => { paymentId: string; signature: string };
    setFailNextRefund: (v: boolean) => void;
    setRefundMode: (m: 'processed' | 'failed') => void;
    getRefundCountForPayment: (paymentId: string) => number;
  } = {
    isTestMode: true,
    publicKeyId: 'rzp_test_mock_key',

    async createOrder({ amountPaise, currency, receipt, notes }) {
      const id = `order_test_${seq++}`;
      const rec = { id, amount: amountPaise, currency, receipt, status: 'created', notes };
      orders.set(id, rec);
      return rec;
    },
    async fetchOrder(orderId) {
      const o = orders.get(orderId);
      if (!o) throw new Error('Order not found');
      return o;
    },
    async fetchPayment(paymentId) {
      const p = payments.get(paymentId);
      if (!p) throw new Error('Payment not found');
      return p;
    },
    async fetchOrderPayments(orderId) {
      return Array.from(payments.values()).filter((p) => p.order_id === orderId);
    },
    async createRefund({ paymentId, amountPaise }) {
      if (failNextRefund) {
        failNextRefund = false;
        throw new Error('Simulated gateway timeout on refund');
      }
      const id = `rfnd_test_${seq++}`;
      const rf = {
        id,
        payment_id: paymentId,
        amount: amountPaise,
        currency: 'INR',
        status: refundMode,
      };
      refunds.set(id, rf);
      return rf;
    },
    async fetchRefund(_paymentId, refundId) {
      const rf = refunds.get(refundId);
      if (!rf) throw new Error('Refund not found');
      return rf;
    },
    verifyCheckoutSignature({ orderId, paymentId, signature }) {
      const expected = crypto.createHmac('sha256', KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
      return signature === expected;
    },
    verifyWebhookSignature(rawBody, signature) {
      const expected = crypto.createHmac('sha256', WEBHOOK_SECRET).update(rawBody).digest('hex');
      return signature === expected;
    },
    simulateCapture(orderId, overrideAmount) {
      const ord = orders.get(orderId);
      const paymentId = `pay_test_${seq++}`;
      const pay = {
        id: paymentId,
        order_id: orderId,
        amount: overrideAmount ?? ord.amount,
        currency: 'INR',
        status: 'captured',
      };
      payments.set(paymentId, pay);
      ord.status = 'paid';
      const signature = crypto.createHmac('sha256', KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
      return { paymentId, signature };
    },
    setFailNextRefund(v) {
      failNextRefund = v;
    },
    setRefundMode(m) {
      refundMode = m;
    },
    getRefundCountForPayment(paymentId) {
      return Array.from(refunds.values()).filter((r) => r.payment_id === paymentId).length;
    },
  };
  return gw;
}

let server: http.Server;
let baseUrl = '';

test.before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  setBookGatewayForTesting(null);
  setBookStoreFileForTesting(null);
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
});

async function api(method: string, urlPath: string, body?: any, headers: Record<string, string> = {}) {
  const autoAuthHeaders: Record<string, string> =
    method === 'POST' && urlPath === '/api/books/reservations' && body?.email && !headers['x-no-auth']
      ? { 'x-test-uid': `uid_${body.email}`, 'x-test-email': body.email }
      : {};
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...autoAuthHeaders, ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = text;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, data: json };
}

const ADMIN_HDR = { 'x-admin-secret': 'test-book-admin-secret' };

function resetStore() {
  if (fs.existsSync(STORE_FILE)) fs.unlinkSync(STORE_FILE);
}

async function openSandboxCampaign(overrides: Record<string, any> = {}) {
  const futureRes = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const futureBal = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const futureCancel = new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString();
  return api(
    'PATCH',
    '/api/books/admin/campaign',
    {
      previewMode: false,
      sandboxMode: true,
      thresholdScope: 'per_edition',
      scopeApproved: true,
      termsApproved: true,
      reservationTarget: 2,
      fullyPaidTarget: 2,
      reservationDeadlineIst: futureRes,
      balanceDeadlineIst: futureBal,
      cancellationCutoffIst: futureCancel,
      shippingCoverage: 'All India PIN codes',
      shippingMode: 'pin_based',
      shippingFlatPaise: 5000,
      shippingPinRules: [{ prefix: '110', label: 'Delhi NCR', shippingPaise: 0 }],
      refundInitiationWindow: 'Within 24 hours',
      contactEmail: 'eryzalabs@gmail.com',
      contactPhone: '+917607117079',
      editions: {
        'ASTRA-PRINCIPAL-EN': { status: 'open_for_reservations' },
        'ASTRA-PRINCIPAL-HI': { status: 'open_for_reservations' },
      },
      ...overrides,
    },
    ADMIN_HDR
  );
}

const VALID_BUYER = (email: string, pinCode = '110001') => ({
  sku: 'ASTRA-PRINCIPAL-EN',
  quantity: 1,
  email,
  emailVerified: true,
  buyerName: 'Test Candidate',
  phone: '9876543210',
  shippingAddress: {
    line1: '123 Civil Lines',
    city: 'New Delhi',
    state: 'Delhi',
    pinCode,
  },
  termsAccepted: true,
});

test('1. Preview mode blocks checkout, exposes both editions & PIN shipping quote, and ₹1 coupon works', async () => {
  resetStore();
  const gw = createMockGateway();
  setBookGatewayForTesting(gw);

  await api('PATCH', '/api/books/admin/campaign', { previewMode: true }, ADMIN_HDR);
  const cat = await api('GET', '/api/books/catalog');
  assert.equal(cat.status, 200);
  assert.equal(cat.data.editions.length, 2);
  assert.equal(cat.data.campaign.previewMode, true);
  assert.equal(cat.data.checkoutAllowed, false);

  const blocked = await api('POST', '/api/books/reservations', VALID_BUYER('a@example.com'));
  assert.equal(blocked.status, 403);

  await openSandboxCampaign();
  const qDelhi = await api('GET', '/api/books/shipping-quote?pinCode=110001');
  const qOther = await api('GET', '/api/books/shipping-quote?pinCode=226001');
  assert.equal(qDelhi.data.shippingPaise, 0);
  assert.equal(qOther.data.shippingPaise, 5000);

  // ₹1 live test coupon validation & order creation
  const valCpn = await api('POST', '/api/books/validate-coupon', { couponCode: 'BOOK1' });
  assert.equal(valCpn.status, 200);
  assert.equal(valCpn.data.finalAmountPaise, 100);
  const res1 = await api('POST', '/api/books/reservations', { ...VALID_BUYER('one@example.com'), couponCode: 'BOOK1' });
  assert.equal(res1.status, 200);
  assert.equal(res1.data.amountPaise, 100);

  // 100% free coupon skips Razorpay and confirms immediately
  const freeVal = await api('POST', '/api/books/validate-coupon', { couponCode: 'BOOKFREE' });
  assert.equal(freeVal.status, 200);
  assert.equal(freeVal.data.finalAmountPaise, 0);
  assert.equal(freeVal.data.isFree, true);
  const freeRes = await api('POST', '/api/books/reservations', { ...VALID_BUYER('free@example.com'), couponCode: 'BOOKFREE' });
  assert.equal(freeRes.status, 200);
  assert.equal(freeRes.data.isFree, true);
  assert.equal(freeRes.data.reservation.status, 'reservation_confirmed');

  // Multi-book cart: 2 English + 1 Hindi = 3 * 14900 = 44700 paise deposit, 3 * 59900 = 179700 paise book price
  const cartRes = await api('POST', '/api/books/reservations', {
    ...VALID_BUYER('cart@example.com'),
    items: [
      { sku: 'ASTRA-PRINCIPAL-EN', quantity: 2 },
      { sku: 'ASTRA-PRINCIPAL-HI', quantity: 1 },
    ],
  });
  assert.equal(cartRes.status, 200);
  assert.equal(cartRes.data.amountPaise, 44700);
  assert.equal(cartRes.data.reservation.bookPricePaise, 179700);
  assert.equal(cartRes.data.reservation.quantity, 3);
});

test('2. Deposit checkout, wrong signature/amount rejection, abandoned deposit, and signed guest token', async () => {
  resetStore();
  const gw = createMockGateway();
  setBookGatewayForTesting(gw);
  await openSandboxCampaign();

  // Unauthenticated reservation rejected with 401
  const loggedOut = await api('POST', '/api/books/reservations', VALID_BUYER('noauth@example.com'), { 'x-no-auth': '1' });
  assert.equal(loggedOut.status, 401);

  // Abandoned reservation (never paid)
  const ab = await api('POST', '/api/books/reservations', VALID_BUYER('abandoned@example.com'));
  assert.equal(ab.status, 200);

  // Valid reservation
  const resv = await api('POST', '/api/books/reservations', VALID_BUYER('buyer1@example.com'));
  assert.equal(resv.status, 200);
  assert.equal(resv.data.amountPaise, 14900);

  // Unauthenticated / tampered token rejected for private order status
  const noAuth = await api('GET', `/api/books/orders/${resv.data.reservation.id}`);
  assert.equal(noAuth.status, 401);
  const badTok = await api('GET', `/api/books/orders/${resv.data.reservation.id}?token=bad.tok`);
  assert.equal(badTok.status, 401);
  const goodTok = await api('GET', `/api/books/orders/${resv.data.reservation.id}?token=${encodeURIComponent(resv.data.guestAccessToken)}`);
  assert.equal(goodTok.status, 200);

  // Wrong signature rejected
  const cap = gw.simulateCapture(resv.data.orderId);
  const badSig = await api('POST', '/api/books/payments/verify', {
    razorpay_order_id: resv.data.orderId,
    razorpay_payment_id: cap.paymentId,
    razorpay_signature: 'invalid_sig',
  });
  assert.equal(badSig.status, 400);

  // Valid verify succeeds
  const okVer = await api('POST', '/api/books/payments/verify', {
    razorpay_order_id: resv.data.orderId,
    razorpay_payment_id: cap.paymentId,
    razorpay_signature: cap.signature,
  });
  assert.equal(okVer.status, 200);
  assert.equal(okVer.data.reservation.status, 'reservation_confirmed');

  // Abandoned deposit was NOT counted
  const cat = await api('GET', '/api/books/catalog');
  const en = cat.data.editions.find((e: any) => e.sku === 'ASTRA-PRINCIPAL-EN');
  assert.equal(en.counts.paidReservations, 1);

  // Money-affecting terms are locked now that paid reservation exists
  const lockCheck = await api('PATCH', '/api/books/admin/campaign', { depositPaise: 19900 }, ADMIN_HDR);
  assert.equal(lockCheck.status, 409);
});

test('3. Duplicate & out-of-order webhooks and late capture auto-refund without counting', async () => {
  resetStore();
  const gw = createMockGateway();
  setBookGatewayForTesting(gw);
  await openSandboxCampaign();

  const resv = await api('POST', '/api/books/reservations', VALID_BUYER('wh@example.com'));
  const cap = gw.simulateCapture(resv.data.orderId);

  const payload = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: cap.paymentId, order_id: resv.data.orderId, amount: 14900, currency: 'INR' } } },
  });
  const whSig = crypto.createHmac('sha256', WEBHOOK_SECRET).update(payload).digest('hex');

  const wh1 = await fetch(`${baseUrl}/api/books/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': whSig, 'x-razorpay-event-id': 'evt_1' },
    body: payload,
  });
  assert.equal(wh1.status, 200);

  // Duplicate webhook with same event ID
  const wh2 = await fetch(`${baseUrl}/api/books/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': whSig, 'x-razorpay-event-id': 'evt_1' },
    body: payload,
  });
  const wh2Json: any = await wh2.json();
  assert.equal(wh2Json.duplicateEvent, true);

  // Late capture after reservation deadline passed -> auto-refunded and NOT counted
  const lateOrder = await api('POST', '/api/books/reservations', VALID_BUYER('late@example.com'));
  const s = loadBookStore();
  s.campaign.reservationDeadlineIst = new Date(Date.now() - 1000).toISOString();
  saveBookStore(s);

  const lateCap = gw.simulateCapture(lateOrder.data.orderId);
  const lateVer = await api('POST', '/api/books/payments/verify', {
    razorpay_order_id: lateOrder.data.orderId,
    razorpay_payment_id: lateCap.paymentId,
    razorpay_signature: lateCap.signature,
  });
  assert.equal(lateVer.status, 200);
  assert.equal(lateVer.data.refundedIneligible, true);
  assert.equal(gw.getRefundCountForPayment(lateCap.paymentId), 1);

  const cat = await api('GET', '/api/books/catalog');
  const en = cat.data.editions.find((e: any) => e.sku === 'ASTRA-PRINCIPAL-EN');
  assert.equal(en.counts.paidReservations, 1); // Only wh@example.com counted
});

test('4. Per-edition scope: one successful, one unsuccessful + missed target refunds deposit & balance', async () => {
  resetStore();
  const gw = createMockGateway();
  setBookGatewayForTesting(gw);
  await openSandboxCampaign({ reservationTarget: 1, fullyPaidTarget: 1, thresholdScope: 'per_edition' });

  // EN meets reservation & balance targets -> printing confirmed -> dispatched
  const enRes = await api('POST', '/api/books/reservations', { ...VALID_BUYER('en@example.com', '226001'), sku: 'ASTRA-PRINCIPAL-EN' });
  const enDep = gw.simulateCapture(enRes.data.orderId);
  await api('POST', '/api/books/payments/verify', {
    razorpay_order_id: enRes.data.orderId,
    razorpay_payment_id: enDep.paymentId,
    razorpay_signature: enDep.signature,
  });

  // HI gets 1 deposit (meets reservationTarget=1, enters balance_collection_open) but misses fullyPaidTarget by deadline
  const hiRes = await api('POST', '/api/books/reservations', { ...VALID_BUYER('hi@example.com', '110001'), sku: 'ASTRA-PRINCIPAL-HI' });
  const hiDep = gw.simulateCapture(hiRes.data.orderId);
  await api('POST', '/api/books/payments/verify', {
    razorpay_order_id: hiRes.data.orderId,
    razorpay_payment_id: hiDep.paymentId,
    razorpay_signature: hiDep.signature,
  });

  // EN pays balance + shipping (45000 + 5000 = 50000 paise)
  const balOrd = await api('POST', `/api/books/reservations/${enRes.data.reservation.id}/balance-order`, { token: enRes.data.guestAccessToken });
  assert.equal(balOrd.status, 200);
  assert.equal(balOrd.data.amountPaise, 50000);
  const enBal = gw.simulateCapture(balOrd.data.orderId);
  const balVer = await api('POST', '/api/books/payments/verify', {
    razorpay_order_id: balOrd.data.orderId,
    razorpay_payment_id: enBal.paymentId,
    razorpay_signature: enBal.signature,
  });
  assert.equal(balVer.data.reservation.status, 'fully_paid_awaiting_print');

  // Admin confirms EN printing & dispatches
  const conf = await api('POST', '/api/books/admin/editions/ASTRA-PRINCIPAL-EN/confirm-printing', { confirmReconciled: true }, ADMIN_HDR);
  assert.equal(conf.status, 200);
  const disp = await api('POST', `/api/books/admin/reservations/${enRes.data.reservation.id}/dispatch`, { courierName: 'BlueDart', trackingNumber: 'BD123' }, ADMIN_HDR);
  assert.equal(disp.data.reservation.status, 'dispatched');

  // Expire balance deadline -> HI failed fullyPaidTarget and is refunded; EN remains dispatched!
  const st = loadBookStore();
  st.campaign.balanceDeadlineIst = new Date(Date.now() - 1000).toISOString();
  saveBookStore(st);
  await api('POST', '/api/books/admin/reconcile', {}, ADMIN_HDR);

  const hiOrd = await api('GET', `/api/books/orders/${hiRes.data.reservation.id}?token=${encodeURIComponent(hiRes.data.guestAccessToken)}`);
  const enOrd = await api('GET', `/api/books/orders/${enRes.data.reservation.id}?token=${encodeURIComponent(enRes.data.guestAccessToken)}`);
  assert.equal(hiOrd.data.order.status, 'refunded');
  assert.equal(enOrd.data.order.status, 'dispatched');

  // Fulfillment CSV includes EN only
  const csvRes = await fetch(`${baseUrl}/api/books/admin/fulfillment-export`, { headers: ADMIN_HDR });
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('ASTRA-PRINCIPAL-EN'));
  assert.ok(!csvText.includes('ASTRA-PRINCIPAL-HI'));
});

test('5. Combined threshold behavior & failed refund retry without duplication', async () => {
  resetStore();
  const gw = createMockGateway();
  setBookGatewayForTesting(gw);
  await openSandboxCampaign({ reservationTarget: 2, fullyPaidTarget: 2, thresholdScope: 'combined' });

  const r1 = await api('POST', '/api/books/reservations', { ...VALID_BUYER('c1@example.com'), sku: 'ASTRA-PRINCIPAL-EN' });
  const c1 = gw.simulateCapture(r1.data.orderId);
  await api('POST', '/api/books/payments/verify', { razorpay_order_id: r1.data.orderId, razorpay_payment_id: c1.paymentId, razorpay_signature: c1.signature });

  const r2 = await api('POST', '/api/books/reservations', { ...VALID_BUYER('c2@example.com'), sku: 'ASTRA-PRINCIPAL-HI' });
  const c2 = gw.simulateCapture(r2.data.orderId);
  await api('POST', '/api/books/payments/verify', { razorpay_order_id: r2.data.orderId, razorpay_payment_id: c2.paymentId, razorpay_signature: c2.signature });

  // Both editions should now be balance_collection_open under combined scope!
  const cat = await api('GET', '/api/books/catalog');
  assert.equal(cat.data.editions[0].status, 'balance_collection_open');
  assert.equal(cat.data.editions[1].status, 'balance_collection_open');

  // Simulate refund failure on cancel, then retry without duplication
  gw.setFailNextRefund(true);
  await api('POST', '/api/books/admin/cancel-run', { scope: 'ALL', reason: 'test_cancel' }, ADMIN_HDR);

  const dash1 = await api('GET', '/api/books/admin/dashboard', undefined, ADMIN_HDR);
  const needsReview = dash1.data.refunds.find((rf: any) => rf.status === 'needs_review');
  assert.ok(needsReview, 'Expected one refund in needs_review after simulated timeout');

  const retryRes = await api('POST', `/api/books/admin/refunds/${needsReview.id}/retry`, {}, ADMIN_HDR);
  assert.equal(retryRes.status, 200);
  assert.equal(retryRes.data.refund.status, 'processed');

  // Retrying an already-processed refund does not create a duplicate gateway refund
  const retryAgain = await api('POST', `/api/books/admin/refunds/${needsReview.id}/retry`, {}, ADMIN_HDR);
  assert.equal(retryAgain.data.alreadyProcessed, true);
  assert.equal(gw.getRefundCountForPayment(needsReview.gatewayPaymentId), 1);
});
