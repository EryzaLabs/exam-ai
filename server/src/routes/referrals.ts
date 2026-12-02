import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';

const router = Router();

const DATA_DIR = path.resolve(__dirname, '../../data');
const REFERRALS_FILE = path.join(DATA_DIR, 'referrals.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

interface ReferralStore {
  codeToUid: Record<string, string>;
  uidToCode: Record<string, string>;
  attributions: Record<
    string,
    {
      referredUid: string;
      referrerUid: string;
      code: string;
      createdAt: string;
      convertedToPaid: boolean;
    }
  >;
}

function loadStore(): ReferralStore {
  try {
    if (fs.existsSync(REFERRALS_FILE)) {
      return JSON.parse(fs.readFileSync(REFERRALS_FILE, 'utf8'));
    }
  } catch {}
  return { codeToUid: {}, uidToCode: {}, attributions: {} };
}

function saveStore(store: ReferralStore): void {
  fs.writeFileSync(REFERRALS_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function getOrCreateCode(uid: string, store: ReferralStore): string {
  if (store.uidToCode[uid]) return store.uidToCode[uid];
  let suffix = '';
  let code = '';
  let attempt = 0;
  do {
    const hash = crypto
      .createHash('sha256')
      .update(`${uid}:${attempt}`)
      .digest('hex')
      .slice(0, 8)
      .toUpperCase();
    code = `ASTRA${hash}${suffix}`;
    attempt++;
  } while (store.codeToUid[code] && store.codeToUid[code] !== uid);

  store.uidToCode[uid] = code;
  store.codeToUid[code] = uid;
  saveStore(store);
  return code;
}

export function markReferralConverted(uid: string): void {
  try {
    const store = loadStore();
    if (store.attributions[uid] && !store.attributions[uid].convertedToPaid) {
      store.attributions[uid].convertedToPaid = true;
      saveStore(store);
    }
  } catch (err) {
    console.error('[Referrals] Failed marking conversion:', err);
  }
}

router.get('/stats/:uid', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { uid } = req.params;
    if (!uid) return res.status(400).json({ error: 'UID required' });
    if (req.authUid !== uid && !req.isAdmin) {
      return res.status(403).json({ error: 'Forbidden: Cannot access another user referral stats' });
    }

    const store = loadStore();
    const code = getOrCreateCode(uid, store);
    const myReferrals = Object.values(store.attributions).filter(
      (a) => a.referrerUid === uid
    );

    return res.json({
      success: true,
      code,
      totalReferrals: myReferrals.length,
      convertedReferrals: myReferrals.filter((r) => r.convertedToPaid).length,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/attribute', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { referredUid, code } = req.body || {};
    const targetUid = String(referredUid || req.authUid || '').trim();
    if (!targetUid || !code) {
      return res.status(400).json({ error: 'referredUid and code are required' });
    }
    if (req.authUid !== targetUid && !req.isAdmin) {
      return res.status(403).json({ error: 'Forbidden: Cannot attribute referral for another user' });
    }

    const cleanCode = String(code).trim().toUpperCase();
    const store = loadStore();
    const referrerUid = store.codeToUid[cleanCode];

    if (!referrerUid) {
      return res.status(404).json({ error: 'Referral code not found' });
    }

    // Prevent self-referral
    if (referrerUid === targetUid) {
      return res.status(400).json({ error: 'Self-referral is not allowed' });
    }

    // Prevent duplicate attribution
    if (store.attributions[targetUid]) {
      return res.json({ success: true, alreadyAttributed: true });
    }

    store.attributions[targetUid] = {
      referredUid: targetUid,
      referrerUid,
      code: cleanCode,
      createdAt: new Date().toISOString(),
      convertedToPaid: false,
    };
    saveStore(store);

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
