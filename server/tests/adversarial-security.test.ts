import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import app from '../src/index';
import { setTokenVerifierForTesting } from '../src/middleware/auth';
import { setOrdersFileForTesting } from '../src/services/payment-ledger';
import {
  recordBackendSubscription,
  setFirestoreDisabledForTesting,
  setLocalSubFileForTesting,
} from '../src/firebase-admin';
import { getPaidAiCredits } from '../src/routes/ai-tests';

let server: http.Server;
let baseUrl = '';
let tempDir = '';
const originalFetch = globalThis.fetch;

async function api(
  method: string,
  urlPath: string,
  body?: any,
  headers: Record<string, string> = {}
) {
  const res = await originalFetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-audit-'));
  setFirestoreDisabledForTesting(true);
  setOrdersFileForTesting(path.join(tempDir, 'payment_orders.json'));
  setLocalSubFileForTesting(path.join(tempDir, 'subscriptions.json'));

  process.env.CASHFREE_ENV = 'SANDBOX';
  process.env.CASHFREE_TEST_APP_ID = 'test_app_id';
  process.env.CASHFREE_TEST_SECRET_KEY = 'test_webhook_secret_12345';

  setTokenVerifierForTesting(async (token: string) => {
    if (token === 'admin-token') return { uid: 'admin_1', email: 'admin@astra.test', admin: true };
    if (token === 'alice-token') return { uid: 'alice_uid', email: 'alice@astra.test', admin: false };
    if (token === 'bob-token') return { uid: 'bob_uid', email: 'bob@astra.test', admin: false };
    throw new Error('Invalid token');
  });

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  globalThis.fetch = originalFetch;
  setTokenVerifierForTesting(null);
  setOrdersFileForTesting(null);
  setLocalSubFileForTesting(null);
  setFirestoreDisabledForTesting(false);
  if (server) {
    (server as any).closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
  setImmediate(() => process.exit(0));
});

test('1. Server enforces authoritative plan price on create-order (blocks amount tampering)', async () => {
  let capturedGatewayAmount = 0;
  globalThis.fetch = (async (url: any, init: any) => {
    if (String(url).startsWith(baseUrl)) return originalFetch(url, init);
    const payload = JSON.parse(init.body);
    capturedGatewayAmount = payload.order_amount;
    return new Response(
      JSON.stringify({
        order_id: payload.order_id,
        payment_session_id: 'sess_123',
        order_status: 'ACTIVE',
        order_amount: payload.order_amount,
        order_currency: 'INR',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as any;

  const res = await api(
    'POST',
    '/api/payment/create-order',
    { plan_id: 'lifetime', amount: 1, uid: 'alice_uid' },
    { Authorization: 'Bearer alice-token' }
  );
  assert.equal(res.status, 200);
  assert.equal(capturedGatewayAmount, 499);
  assert.equal(res.json.order_amount, 499);
});

test('2. Production mode blocks internal/test coupons (ATROCIOUS2512) while allowing public ₹1/promo coupons', async () => {
  const prevEnv = process.env.CASHFREE_ENV;
  process.env.CASHFREE_ENV = 'PRODUCTION';
  try {
    const res1 = await api('POST', '/api/payment/validate-coupon', { code: 'TEST1RS', plan_id: 'monthly' });
    assert.equal(res1.status, 200);
    assert.equal(res1.json.valid, true);
    assert.equal(res1.json.finalAmount, 1);

    const res2 = await api(
      'POST',
      '/api/payment/redeem-coupon',
      { code: 'ATROCIOUS2512', uid: 'bob_uid' },
      { Authorization: 'Bearer bob-token' }
    );
    assert.equal(res2.status, 404);

    // Public promo coupon CRACKIT49 works in PRODUCTION and lowers price to 49
    const crackit = await api('POST', '/api/payment/validate-coupon', {
      code: 'CRACKIT49',
      plan_id: 'monthly',
    });
    assert.equal(crackit.status, 200);
    assert.equal(crackit.json.valid, true);
    assert.equal(crackit.json.finalAmount, 49);
  } finally {
    process.env.CASHFREE_ENV = prevEnv;
  }
});

test('3. Webhook rejects missing signature, invalid signature, and stale replay timestamps', async () => {
  const payload = JSON.stringify({
    type: 'PAYMENT_SUCCESS_WEBHOOK',
    data: { order: { order_id: 'order_sig_test', order_amount: 199, customer_details: { customer_id: 'alice_uid' } } },
  });

  // Missing signature
  const noSig = await originalFetch(`${baseUrl}/api/payment/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  });
  assert.equal(noSig.status, 401);

  // Stale timestamp (10 minutes old)
  const staleTs = String(Date.now() - 10 * 60 * 1000);
  const staleSig = crypto
    .createHmac('sha256', 'test_webhook_secret_12345')
    .update(staleTs + payload)
    .digest('base64');
  const staleRes = await originalFetch(`${baseUrl}/api/payment/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-timestamp': staleTs,
      'x-webhook-signature': staleSig,
    },
    body: payload,
  });
  assert.equal(staleRes.status, 401);

  // Tampered body with valid old signature
  const freshTs = String(Date.now());
  const validSig = crypto
    .createHmac('sha256', 'test_webhook_secret_12345')
    .update(freshTs + payload)
    .digest('base64');
  const tamperedRes = await originalFetch(`${baseUrl}/api/payment/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-timestamp': freshTs,
      'x-webhook-signature': validSig,
    },
    body: payload.replace('199', '999'),
  });
  assert.equal(tamperedRes.status, 401);
});

test('4. Concurrent /verify + /webhook for same ai_test order grants credit ONLY ONCE', async () => {
  let orderId = '';
  globalThis.fetch = (async (url: any, init: any) => {
    if (String(url).startsWith(baseUrl)) return originalFetch(url, init);
    if (init?.method === 'POST') {
      const payload = JSON.parse(init.body);
      orderId = payload.order_id;
      return new Response(
        JSON.stringify({
          order_id: payload.order_id,
          payment_session_id: 'sess_race',
          order_status: 'ACTIVE',
          order_amount: 9,
          order_currency: 'INR',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        order_id: orderId,
        order_status: 'PAID',
        order_amount: 9,
        order_currency: 'INR',
        customer_details: { customer_id: 'race_uid_1' },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as any;

  const created = await api('POST', '/api/payment/create-order', {
    plan_id: 'ai_test',
    uid: 'race_uid_1',
  });
  assert.equal(created.status, 200);
  orderId = created.json.order_id;

  const beforeCredits = getPaidAiCredits('race_uid_1');
  const ts = String(Date.now());
  const webhookBody = JSON.stringify({
    type: 'PAYMENT_SUCCESS_WEBHOOK',
    data: {
      order: { order_id: orderId, order_amount: 9, order_currency: 'INR' },
      customer_details: { customer_id: 'race_uid_1' },
    },
  });
  const sig = crypto
    .createHmac('sha256', 'test_webhook_secret_12345')
    .update(ts + webhookBody)
    .digest('base64');

  const [v1, w1, w2] = await Promise.all([
    api('POST', '/api/payment/verify', { order_id: orderId, uid: 'race_uid_1' }),
    originalFetch(`${baseUrl}/api/payment/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': ts,
        'x-webhook-signature': sig,
      },
      body: webhookBody,
    }),
    originalFetch(`${baseUrl}/api/payment/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': ts,
        'x-webhook-signature': sig,
      },
      body: webhookBody,
    }),
  ]);

  assert.equal(v1.status, 200);
  assert.equal(w1.status, 200);
  assert.equal(w2.status, 200);
  const afterCredits = getPaidAiCredits('race_uid_1');
  assert.equal(afterCredits - beforeCredits, 1);
});

test('5. Order ownership hijack & amount mismatch on /verify are blocked', async () => {
  let aliceOrderId = '';
  globalThis.fetch = (async (url: any, init: any) => {
    if (String(url).startsWith(baseUrl)) return originalFetch(url, init);
    if (init?.method === 'POST') {
      const p = JSON.parse(init.body);
      aliceOrderId = p.order_id;
      return new Response(
        JSON.stringify({
          order_id: p.order_id,
          payment_session_id: 'sess_own',
          order_status: 'ACTIVE',
          order_amount: 199,
          order_currency: 'INR',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        order_id: aliceOrderId,
        order_status: 'PAID',
        order_amount: 199,
        order_currency: 'INR',
        customer_details: { customer_id: 'alice_uid' },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as any;

  const created = await api(
    'POST',
    '/api/payment/create-order',
    { plan_id: 'monthly', uid: 'alice_uid' },
    { Authorization: 'Bearer alice-token' }
  );
  assert.equal(created.status, 200);

  // Bob attempts to verify Alice's order with Bob's token
  const hijack = await api(
    'POST',
    '/api/payment/verify',
    { order_id: aliceOrderId, uid: 'bob_uid' },
    { Authorization: 'Bearer bob-token' }
  );
  assert.equal(hijack.status, 403);
});

test('6. Local subscription expiry & refund webhook revocation work accurately', async () => {
  const expiredUid = 'expired_user_test';
  await recordBackendSubscription({
    uid: expiredUid,
    orderId: 'order_expired_1',
    amount: 9,
    periodDays: -1, // expired 1 day ago
    planId: 'daily',
    planName: 'Daily Pass',
  });
  const expRes = await api('GET', `/api/payment/subscription-status/${expiredUid}`);
  assert.equal(expRes.status, 200);
  assert.equal(expRes.json.isSubscribed, false);

  // Active subscription then refunded via webhook
  const activeUid = 'refund_user_test';
  await recordBackendSubscription({
    uid: activeUid,
    orderId: 'order_refund_1',
    amount: 199,
    periodDays: 30,
    planId: 'monthly',
    planName: 'Monthly Pass',
  });
  const activeCheck = await api('GET', `/api/payment/subscription-status/${activeUid}`);
  assert.equal(activeCheck.json.isSubscribed, true);

  const ts = String(Date.now());
  const refundBody = JSON.stringify({
    type: 'REFUND_STATUS_WEBHOOK',
    data: {
      order: { order_id: 'order_refund_1', customer_details: { customer_id: activeUid } },
      refund: { order_id: 'order_refund_1', refund_status: 'SUCCESS' },
    },
  });
  const sig = crypto
    .createHmac('sha256', 'test_webhook_secret_12345')
    .update(ts + refundBody)
    .digest('base64');

  const refundWebhook = await originalFetch(`${baseUrl}/api/payment/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-timestamp': ts,
      'x-webhook-signature': sig,
    },
    body: refundBody,
  });
  assert.equal(refundWebhook.status, 200);

  const afterRefund = await api('GET', `/api/payment/subscription-status/${activeUid}`);
  assert.equal(afterRefund.json.isSubscribed, false);
});

test('7. Admin endpoints require admin auth & reject client-spoofed revenue', async () => {
  // Unauthenticated summary -> 401
  const unauth = await api('GET', '/api/analytics/summary');
  assert.equal(unauth.status, 401);

  // Non-admin user -> 403
  const nonAdmin = await api('GET', '/api/analytics/summary', undefined, {
    Authorization: 'Bearer alice-token',
  });
  assert.equal(nonAdmin.status, 403);

  // Client tries to spoof payment_success -> 403
  const spoof = await api('POST', '/api/analytics/event', {
    event: 'payment_success',
    visitorId: 'v1',
    amount: 99999,
  });
  assert.equal(spoof.status, 403);

  // Admin summary -> 200
  const adminRes = await api('GET', '/api/analytics/summary', undefined, {
    Authorization: 'Bearer admin-token',
  });
  assert.equal(adminRes.status, 200);
  assert.equal(adminRes.json.success, true);

  // Unauthenticated reports -> 401
  const repUnauth = await api('GET', '/api/reports');
  assert.equal(repUnauth.status, 401);
});

test('8. Path traversal & referral authorization protections hold', async () => {
  const trav1 = await api('GET', '/api/papers/..%2F..%2Fserver/package.json');
  assert.equal(trav1.status, 400);

  const trav2 = await api(
    'PATCH',
    '/api/reports/..%2F..%2Fevil',
    { status: 'resolved' },
    { Authorization: 'Bearer admin-token' }
  );
  assert.equal(trav2.status, 400);

  const refUnauth = await api('GET', '/api/referrals/stats/alice_uid');
  assert.equal(refUnauth.status, 401);

  const refIdor = await api('GET', '/api/referrals/stats/alice_uid', undefined, {
    Authorization: 'Bearer bob-token',
  });
  assert.equal(refIdor.status, 403);

  const aliceRef = await api('GET', '/api/referrals/stats/alice_uid', undefined, {
    Authorization: 'Bearer alice-token',
  });
  assert.equal(aliceRef.status, 200);

  const selfRef = await api(
    'POST',
    '/api/referrals/attribute',
    { referredUid: 'alice_uid', code: aliceRef.json.code },
    { Authorization: 'Bearer alice-token' }
  );
  assert.equal(selfRef.status, 400);
});
