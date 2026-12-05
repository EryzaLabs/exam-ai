"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.markReferralConverted = markReferralConverted;
const express_1 = require("express");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
const DATA_DIR = path_1.default.resolve(__dirname, '../../data');
const REFERRALS_FILE = path_1.default.join(DATA_DIR, 'referrals.json');
if (!fs_1.default.existsSync(DATA_DIR)) {
    fs_1.default.mkdirSync(DATA_DIR, { recursive: true });
}
function loadStore() {
    try {
        if (fs_1.default.existsSync(REFERRALS_FILE)) {
            return JSON.parse(fs_1.default.readFileSync(REFERRALS_FILE, 'utf8'));
        }
    }
    catch { }
    return { codeToUid: {}, uidToCode: {}, attributions: {} };
}
function saveStore(store) {
    fs_1.default.writeFileSync(REFERRALS_FILE, JSON.stringify(store, null, 2), 'utf8');
}
function getOrCreateCode(uid, store) {
    if (store.uidToCode[uid])
        return store.uidToCode[uid];
    let suffix = '';
    let code = '';
    let attempt = 0;
    do {
        const hash = crypto_1.default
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
function markReferralConverted(uid) {
    try {
        const store = loadStore();
        if (store.attributions[uid] && !store.attributions[uid].convertedToPaid) {
            store.attributions[uid].convertedToPaid = true;
            saveStore(store);
        }
    }
    catch (err) {
        console.error('[Referrals] Failed marking conversion:', err);
    }
}
router.get('/stats/:uid', auth_1.requireAuth, (req, res) => {
    try {
        const { uid } = req.params;
        if (!uid)
            return res.status(400).json({ error: 'UID required' });
        if (req.authUid !== uid && !req.isAdmin) {
            return res.status(403).json({ error: 'Forbidden: Cannot access another user referral stats' });
        }
        const store = loadStore();
        const code = getOrCreateCode(uid, store);
        const myReferrals = Object.values(store.attributions).filter((a) => a.referrerUid === uid);
        return res.json({
            success: true,
            code,
            totalReferrals: myReferrals.length,
            convertedReferrals: myReferrals.filter((r) => r.convertedToPaid).length,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
router.post('/attribute', auth_1.requireAuth, (req, res) => {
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.default = router;
//# sourceMappingURL=referrals.js.map