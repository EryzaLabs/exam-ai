import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import app from '../src/index';
import { setTokenVerifierForTesting } from '../src/middleware/auth';
import {
  recordBackendSubscription,
  setFirestoreDisabledForTesting,
  setLocalSubFileForTesting,
} from '../src/firebase-admin';
import { setUsageFileForTesting } from '../src/services/free-test-session';
import { validateProductionConfig } from '../src/config/validate-env';

let server: http.Server;
let baseUrl = '';
let tempDir = '';
let freeSample1 = '';
let paidPaper = '';
let sample1FirstQId = '';

async function reqJson(
  method: string,
  urlPath: string,
  body?: any,
  headers: Record<string, string> = {}
) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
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
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-staging-'));
  setFirestoreDisabledForTesting(true);
  setLocalSubFileForTesting(path.join(tempDir, 'subscriptions.json'));
  setUsageFileForTesting(path.join(tempDir, 'free_test_usage.json'));

  setTokenVerifierForTesting(async (token: string) => {
    if (token === 'admin-token') return { uid: 'admin_1', email: 'admin@astra.test', admin: true };
    if (token === 'free-token') return { uid: 'free_u1', email: 'free@astra.test', admin: false };
    if (token === 'paid-token') return { uid: 'paid_u1', email: 'paid@astra.test', admin: false };
    throw new Error('Invalid token');
  });

  await recordBackendSubscription({
    uid: 'paid_u1',
    orderId: 'ord_stg_paid_1',
    amount: 199,
    periodDays: 30,
    planId: 'monthly',
    planName: 'Monthly Pass',
  });

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  const cat = await reqJson('GET', '/api/papers');
  const items = cat.json as any[];
  freeSample1 = items.find((p) => p.isFreeSample === true).filename;
  paidPaper = items.find((p) => !p.isFreeSample).filename;

  const pRes = await reqJson('GET', `/api/papers/${freeSample1}`, undefined, {
    Authorization: 'Bearer paid-token',
  });
  const qs = Array.isArray(pRes.json.questions)
    ? pRes.json.questions
    : pRes.json.sections.flatMap((s: any) => s.questions || []);
  sample1FirstQId = qs[0]._id || qs[0].question_id || qs[0].id || 'q_sec_1_1';
});

after(async () => {
  setTokenVerifierForTesting(null);
  setLocalSubFileForTesting(null);
  setUsageFileForTesting(null);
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

test('1. Legacy content & AI unlock endpoints are locked down', async () => {
  const tsAnon = await reqJson('GET', '/api/testseries/test/abc123');
  assert.equal(tsAnon.status, 401);

  const tsFree = await reqJson('GET', '/api/testseries/test/abc123', undefined, {
    Authorization: 'Bearer free-token',
  });
  assert.equal(tsFree.status, 403);

  const ansFree = await reqJson('GET', '/api/answers/some_paper.json', undefined, {
    Authorization: 'Bearer paid-token',
  });
  assert.equal(ansFree.status, 403);

  const qFree = await reqJson('GET', '/api/questions', undefined, {
    Authorization: 'Bearer free-token',
  });
  assert.equal(qFree.status, 403);

  const testsGenFree = await reqJson(
    'POST',
    '/api/tests/generate',
    { count: 10 },
    { Authorization: 'Bearer free-token' }
  );
  assert.equal(testsGenFree.status, 403);

  const aiUnlock = await reqJson(
    'POST',
    '/api/ai-tests/unlock-paid',
    { orderId: 'fake_unpaid_order' },
    { Authorization: 'Bearer free-token' }
  );
  assert.equal(aiUnlock.status, 403);
});

test('2. Server-side grading rejects forged/duplicate questionIds, invalid option types, and concurrent replays', async () => {
  // Forged questionId
  const forgedQ = await reqJson(
    'POST',
    '/api/papers/submit',
    {
      filename: freeSample1,
      attemptId: `att_forged_${Date.now()}`,
      answers: [{ questionId: 'forged_q_999', selectedOption: 0 }],
    },
    { Authorization: 'Bearer paid-token' }
  );
  assert.equal(forgedQ.status, 400);
  assert.equal(forgedQ.json.code, 'INVALID_SUBMISSION');

  // Duplicate questionId
  const dupQ = await reqJson(
    'POST',
    '/api/papers/submit',
    {
      filename: freeSample1,
      attemptId: `att_dupq_${Date.now()}`,
      answers: [
        { questionId: sample1FirstQId, selectedOption: 0 },
        { questionId: sample1FirstQId, selectedOption: 1 },
      ],
    },
    { Authorization: 'Bearer paid-token' }
  );
  assert.equal(dupQ.status, 400);

  // Invalid selectedOption types ("", true, -1, 99, 1.5)
  for (const badVal of ['', true, -1, 99, 1.5]) {
    const badOpt = await reqJson(
      'POST',
      '/api/papers/submit',
      {
        filename: freeSample1,
        attemptId: `att_badopt_${Date.now()}_${String(badVal)}`,
        answers: [{ questionId: sample1FirstQId, selectedOption: badVal }],
      },
      { Authorization: 'Bearer paid-token' }
    );
    assert.equal(badOpt.status, 400, `Expected 400 for selectedOption=${JSON.stringify(badVal)}`);
  }

  // Free user attempting to submit against a paid paper
  const paidSubAttempt = await reqJson(
    'POST',
    '/api/papers/submit',
    {
      filename: paidPaper,
      attemptId: `att_paid_bypass_${Date.now()}`,
      answers: [],
    },
    { Authorization: 'Bearer free-token' }
  );
  assert.equal(paidSubAttempt.status, 403);

  // Concurrent duplicate submission with same attemptId
  const sameAttemptId = `att_concurrent_${Date.now()}`;
  const [s1, s2] = await Promise.all([
    reqJson(
      'POST',
      '/api/papers/submit',
      {
        filename: freeSample1,
        attemptId: sameAttemptId,
        answers: [{ questionId: sample1FirstQId, selectedOption: 0 }],
        totalMarks: 99999, // ignored
      },
      { Authorization: 'Bearer paid-token' }
    ),
    reqJson(
      'POST',
      '/api/papers/submit',
      {
        filename: freeSample1,
        attemptId: sameAttemptId,
        answers: [{ questionId: sample1FirstQId, selectedOption: 0 }],
      },
      { Authorization: 'Bearer paid-token' }
    ),
  ]);
  assert.deepEqual([s1.status, s2.status].sort(), [200, 409]);
  const okRes = s1.status === 200 ? s1 : s2;
  assert.notEqual(okRes.json.totalMarks, 99999);
});

test('3. Forged guest session tokens are rejected and concurrent guest-link is idempotent', async () => {
  const forged = await reqJson('GET', `/api/papers/${freeSample1}`, undefined, {
    'x-guest-session': 'gs_forged123.deadbeefdeadbeefdeadbeefdeadbeef',
    'x-forwarded-for': '198.51.100.77',
  });
  assert.equal(forged.status, 401);
  assert.equal(forged.json.code, 'GUEST_SESSION_REQUIRED');

  const sess = await reqJson('POST', '/api/guest/session', {}, { 'x-forwarded-for': '198.51.100.78' });
  const token = sess.json.token;
  await reqJson('GET', `/api/papers/${freeSample1}`, undefined, {
    'x-guest-session': token,
    'x-forwarded-for': '198.51.100.78',
  });

  const [l1, l2] = await Promise.all([
    reqJson('POST', '/api/guest/link', { guestToken: token }, { Authorization: 'Bearer free-token' }),
    reqJson('POST', '/api/guest/link', { guestToken: token }, { Authorization: 'Bearer free-token' }),
  ]);
  assert.equal(l1.status, 200);
  assert.equal(l2.status, 200);
  assert.equal(l1.json.remainingFreeTests, 1);
  assert.equal(l2.json.remainingFreeTests, 1);
});

test('4. Production config validation fails closed when required secrets are missing', () => {
  const badProd = validateProductionConfig({
    NODE_ENV: 'production',
    CASHFREE_ENV: 'PRODUCTION',
  } as any);
  assert.equal(badProd.valid, false);
  assert.ok(badProd.errors.some((e) => e.includes('GUEST_SESSION_SECRET')));
  assert.ok(badProd.errors.some((e) => e.includes('CASHFREE_PROD_APP_ID')));
  assert.ok(badProd.errors.some((e) => e.includes('ADMIN_EMAILS')));

  const devEnv = validateProductionConfig({
    NODE_ENV: 'development',
    CASHFREE_ENV: 'SANDBOX',
  } as any);
  assert.equal(devEnv.valid, true);
});
