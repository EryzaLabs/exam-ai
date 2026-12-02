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

let server: http.Server;
let baseUrl = '';
let tempDir = '';
let freeSample1 = '';
let freeSample2 = '';
let freeSample3 = '';
let paidPaper = '';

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
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-sec06-07-'));
  setFirestoreDisabledForTesting(true);
  setLocalSubFileForTesting(path.join(tempDir, 'subscriptions.json'));
  setUsageFileForTesting(path.join(tempDir, 'free_test_usage.json'));

  setTokenVerifierForTesting(async (token: string) => {
    if (token === 'admin-token') return { uid: 'admin_1', email: 'admin@astra.test', admin: true };
    if (token === 'free-user-token') return { uid: 'free_user_1', email: 'free@astra.test', admin: false };
    if (token === 'expired-user-token') return { uid: 'expired_sub_1', email: 'exp@astra.test', admin: false };
    if (token === 'paid-user-token') return { uid: 'paid_sub_1', email: 'paid@astra.test', admin: false };
    if (token === 'linked-user-token') return { uid: 'linked_user_1', email: 'linked@astra.test', admin: false };
    throw new Error('Invalid token');
  });

  await recordBackendSubscription({
    uid: 'expired_sub_1',
    orderId: 'ord_exp_sec',
    amount: 9,
    periodDays: -2,
    planId: 'daily',
    planName: 'Daily Pass',
  });

  await recordBackendSubscription({
    uid: 'paid_sub_1',
    orderId: 'ord_paid_sec',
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

  const catalogRes = await reqJson('GET', '/api/papers');
  assert.equal(catalogRes.status, 200);
  const catalog = catalogRes.json as any[];
  const freeItems = catalog.filter((p) => p.isFreeSample === true);
  const paidItems = catalog.filter((p) => !p.isFreeSample);
  assert.ok(freeItems.length >= 3, 'Expected at least 3 designated free sample papers across tracks');
  assert.ok(paidItems.length >= 1, 'Expected paid papers in catalog');

  freeSample1 = freeItems[0].filename;
  freeSample2 = freeItems[1].filename;
  freeSample3 = freeItems[2].filename;
  paidPaper = paidItems[0].filename;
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

test('1. Anonymous, authenticated free, and expired subscriber are blocked from paid papers', async () => {
  const anon = await reqJson('GET', `/api/papers/${paidPaper}`);
  assert.equal(anon.status, 403);
  assert.equal(anon.json.code, 'SUBSCRIPTION_REQUIRED');

  const freeUser = await reqJson('GET', `/api/papers/${paidPaper}`, undefined, {
    Authorization: 'Bearer free-user-token',
  });
  assert.equal(freeUser.status, 403);
  assert.equal(freeUser.json.code, 'SUBSCRIPTION_REQUIRED');

  const expiredUser = await reqJson('GET', `/api/papers/${paidPaper}`, undefined, {
    Authorization: 'Bearer expired-user-token',
  });
  assert.equal(expiredUser.status, 403);
  assert.equal(expiredUser.json.code, 'SUBSCRIPTION_REQUIRED');
});

test('2. Active subscriber accesses paid paper with answer keys strictly stripped before submission', async () => {
  const res = await reqJson('GET', `/api/papers/${paidPaper}`, undefined, {
    Authorization: 'Bearer paid-user-token',
  });
  assert.equal(res.status, 200);
  const qs = Array.isArray(res.json.questions)
    ? res.json.questions
    : res.json.sections.flatMap((s: any) => s.questions || []);
  assert.ok(qs.length > 0);
  for (const q of qs.slice(0, 10)) {
    assert.equal(q.ai_generated, undefined);
    assert.equal(q.correct_answer, undefined);
    assert.equal(q.explanation, undefined);
    assert.equal(q.explanation_english, undefined);
    assert.equal(q.explanation_hindi, undefined);
  }
});

test('3. Direct /answers endpoint is blocked for non-admins', async () => {
  const unauth = await reqJson('GET', `/api/papers/${paidPaper}/answers`);
  assert.equal(unauth.status, 401);

  const paidNonAdmin = await reqJson('GET', `/api/papers/${paidPaper}/answers`, undefined, {
    Authorization: 'Bearer paid-user-token',
  });
  assert.equal(paidNonAdmin.status, 403);
});

test('4. Guest 2-free-test limit, session-reset resistance, and signup account linking hold', async () => {
  const sess1 = await reqJson('POST', '/api/guest/session', {}, { 'x-forwarded-for': '203.0.113.10' });
  assert.equal(sess1.status, 200);
  const token1 = sess1.json.token;

  // 1st free test -> allowed, stripped
  const r1 = await reqJson('GET', `/api/papers/${freeSample1}`, undefined, {
    'x-guest-session': token1,
    'x-forwarded-for': '203.0.113.10',
  });
  assert.equal(r1.status, 200);

  // Concurrent attempt for 2nd and 3rd free tests -> only 1 succeeds, 1 gets 403 FREE_LIMIT_REACHED
  const [r2, r3] = await Promise.all([
    reqJson('GET', `/api/papers/${freeSample2}`, undefined, {
      'x-guest-session': token1,
      'x-forwarded-for': '203.0.113.10',
    }),
    reqJson('GET', `/api/papers/${freeSample3}`, undefined, {
      'x-guest-session': token1,
      'x-forwarded-for': '203.0.113.10',
    }),
  ]);
  const statuses = [r2.status, r3.status].sort();
  assert.deepEqual(statuses, [200, 403]);

  // Simulate clearing localStorage & requesting a brand-new guest session from same IP
  const sessReset = await reqJson('POST', '/api/guest/session', {}, { 'x-forwarded-for': '203.0.113.10' });
  assert.equal(sessReset.status, 200);
  assert.equal(sessReset.json.remainingFreeTests, 0);

  // 3rd test still blocked even with new token
  const blocked3 = await reqJson('GET', `/api/papers/${freeSample3}`, undefined, {
    'x-guest-session': sessReset.json.token,
    'x-forwarded-for': '203.0.113.10',
  });
  assert.equal(blocked3.status, 403);
  assert.equal(blocked3.json.code, 'FREE_LIMIT_REACHED');

  // Linking guest session on signup transfers used count to authenticated user
  const linkRes = await reqJson(
    'POST',
    '/api/guest/link',
    { guestToken: token1 },
    { Authorization: 'Bearer linked-user-token', 'x-forwarded-for': '203.0.113.10' }
  );
  assert.equal(linkRes.status, 200);
  assert.equal(linkRes.json.remainingFreeTests, 0);
});

test('5. Authoritative server-side scoring grades answers, returns explanations, and blocks duplicate submit', async () => {
  const paperRes = await reqJson('GET', `/api/papers/${freeSample1}`, undefined, {
    Authorization: 'Bearer paid-user-token',
  });
  assert.equal(paperRes.status, 200);
  const qs = Array.isArray(paperRes.json.questions)
    ? paperRes.json.questions
    : paperRes.json.sections.flatMap((s: any) => s.questions || []);
  const firstQId = qs[0]._id || qs[0].question_id || qs[0].id || 'q_sec_1_1';

  const attemptId = `att_${Date.now()}`;
  const submit1 = await reqJson(
    'POST',
    '/api/papers/submit',
    {
      filename: freeSample1,
      attemptId,
      answers: [{ questionId: firstQId, selectedOption: 0, timeTaken: 12 }],
      timeTakenSeconds: 45,
    },
    { Authorization: 'Bearer paid-user-token' }
  );
  assert.equal(submit1.status, 200);
  assert.equal(submit1.json.success, true);
  assert.ok(Array.isArray(submit1.json.gradedAnswers));
  assert.ok(submit1.json.gradedAnswers[0].explanation);

  const dupSubmit = await reqJson(
    'POST',
    '/api/papers/submit',
    {
      filename: freeSample1,
      attemptId,
      answers: [{ questionId: firstQId, selectedOption: 0 }],
    },
    { Authorization: 'Bearer paid-user-token' }
  );
  assert.equal(dupSubmit.status, 409);
  assert.equal(dupSubmit.json.code, 'DUPLICATE_SUBMISSION');
});

test('6. Quarantined empty-stem questions are filtered, duplicate IDs disambiguated, and bilingual explanations returned', async () => {
  const qPaperRes = await reqJson(
    'GET',
    '/api/papers/tgt_pgt/dsssb_pgt_agriculture_UNIQUE3PGTAGRI31JULS2_31_July_2021_Paper.json',
    undefined,
    { Authorization: 'Bearer paid-user-token' }
  );
  assert.equal(qPaperRes.status, 200);
  const qList = Array.isArray(qPaperRes.json.questions)
    ? qPaperRes.json.questions
    : qPaperRes.json.sections.flatMap((s: any) => s.questions || []);
  assert.equal(
    qList.some((q: any) => (q._id || q.id) === 'dsssb_pgt_agriculture_q55'),
    false
  );

  const dupPaperRes = await reqJson(
    'GET',
    '/api/papers/full_mocks/mock_test_127.json',
    undefined,
    { Authorization: 'Bearer paid-user-token' }
  );
  assert.equal(dupPaperRes.status, 200);
  const dList = Array.isArray(dupPaperRes.json.questions)
    ? dupPaperRes.json.questions
    : dupPaperRes.json.sections.flatMap((s: any) => s.questions || []);
  const ids = dList.map((q: any) => String(q._id || q.id));
  assert.equal(new Set(ids).size, ids.length, 'All served question IDs must be unique');

  const subRes = await reqJson(
    'POST',
    '/api/papers/submit',
    {
      filename: 'full_mocks/mock_test_127.json',
      attemptId: `att_bilingual_${Date.now()}`,
      answers: [{ questionId: ids[0], selectedOption: 0 }],
    },
    { Authorization: 'Bearer paid-user-token' }
  );
  assert.equal(subRes.status, 200);
  assert.ok(subRes.json.gradedAnswers[0].explanation.english.length > 0);
  assert.ok(typeof subRes.json.gradedAnswers[0].explanation.hindi === 'string');
});
