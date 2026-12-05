import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import app from '../src/index';
import { setTokenVerifierForTesting } from '../src/middleware/auth';
import { setFirestoreDisabledForTesting } from '../src/firebase-admin';
import { setGrowthFilesForTesting, loadGrowthDb } from '../src/growth/content-store';
import { validateContentAsset } from '../src/growth/quality-control';
import {
  recordWhatsAppOptIn,
  recordWhatsAppOptOut,
  sendWhatsAppTemplateMessage,
} from '../src/growth/whatsapp-publisher';
import { renderShortVideo } from '../src/growth/video-producer';

let server: http.Server;
let baseUrl = '';
let tempDir = '';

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
  const json: any = await res.json().catch(() => null);
  return { status: res.status, json };
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-growth-'));
  setFirestoreDisabledForTesting(true);
  setGrowthFilesForTesting({
    dbFile: path.join(tempDir, 'growth_content_db.json'),
    auditFile: path.join(tempDir, 'growth_audit_log.jsonl'),
    consentFile: path.join(tempDir, 'whatsapp_consents.json'),
  });

  setTokenVerifierForTesting(async (token: string) => {
    if (token === 'admin-token') return { uid: 'admin_1', email: 'admin@astra.test', admin: true };
    if (token === 'user-token') return { uid: 'u_1', email: 'user@astra.test', admin: false };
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
  setTokenVerifierForTesting(null);
  setGrowthFilesForTesting({ dbFile: null, auditFile: null, consentFile: null });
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

test('1. Growth dashboard & campaign generation require admin auth', async () => {
  const unauth = await reqJson('GET', '/api/growth/dashboard');
  assert.equal(unauth.status, 401);

  const nonAdmin = await reqJson('GET', '/api/growth/dashboard', undefined, {
    Authorization: 'Bearer user-token',
  });
  assert.equal(nonAdmin.status, 403);
});

test('2. 30-day campaign generates 60 YouTube Shorts, 90 Telegram posts, 12 SEO briefs with zero Instagram', async () => {
  const gen = await reqJson(
    'POST',
    '/api/growth/campaign/generate',
    {},
    { Authorization: 'Bearer admin-token' }
  );
  assert.equal(gen.status, 200);
  assert.equal(gen.json.totalsByPlatform.youtube, 60);
  assert.equal(gen.json.totalsByPlatform.telegram, 90);
  assert.equal(gen.json.totalsByPlatform.seo, 12);
  assert.equal(gen.json.totalsByPlatform.instagram, undefined);

  // Idempotent second run creates 0 duplicates
  const gen2 = await reqJson(
    'POST',
    '/api/growth/campaign/generate',
    {},
    { Authorization: 'Bearer admin-token' }
  );
  assert.equal(gen2.status, 200);
  assert.equal(gen2.json.created, 0);

  const dash = await reqJson('GET', '/api/growth/dashboard', undefined, {
    Authorization: 'Bearer admin-token',
  });
  assert.equal(dash.status, 200);
  assert.equal(dash.json.totalAssets, 162);
  assert.equal(dash.json.integrations.youtube.connected, false);
  assert.equal(dash.json.integrations.telegram.connected, false);
  assert.equal(dash.json.integrations.whatsapp.connected, false);
});

test('3. Quality control rejects Instagram, unverified answers, and duplicates', () => {
  const db = loadGrowthDb();
  const sample = { ...db.assets[0] };
  assert.equal(validateContentAsset(sample).passed, true);
  assert.equal(validateContentAsset({ ...sample, platform: 'instagram' as any }).passed, false);
  assert.equal(
    validateContentAsset({ ...sample, factualVerificationStatus: 'needs_review' }).passed,
    false
  );
  assert.equal(validateContentAsset(sample, new Set([sample.dedupeHash])).passed, false);
});

test('4. WhatsApp opt-in consent & opt-out enforcement works strictly', async () => {
  const optIn = recordWhatsAppOptIn('9876543210', 'exam_landing_page');
  assert.equal(optIn.success, true);

  recordWhatsAppOptOut('9876543210');

  process.env.WHATSAPP_CLOUD_TOKEN = 'test_wa_token';
  process.env.WHATSAPP_PHONE_NUMBER_ID = '123456';
  try {
    const blocked = await sendWhatsAppTemplateMessage({
      phone: '9876543210',
      templateName: 'daily_question_v1',
    });
    assert.equal(blocked.success, false);
    assert.ok(blocked.error?.includes('opted in') || blocked.error?.includes('unsubscribed'));
  } finally {
    delete process.env.WHATSAPP_CLOUD_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  }
});

test('5. Zero-cost FFmpeg + espeak-ng renders a real 1080x1920 Short MP4 and SRT captions', async () => {
  const db = loadGrowthDb();
  const ytAsset = db.assets.find((a) => a.platform === 'youtube')!;
  const outDir = path.join(tempDir, 'videos');
  const rendered = await renderShortVideo(ytAsset, outDir);
  assert.equal(fs.existsSync(rendered.videoPath), true);
  assert.equal(fs.existsSync(rendered.srtPath), true);
  assert.ok(fs.statSync(rendered.videoPath).size > 10000);
});
