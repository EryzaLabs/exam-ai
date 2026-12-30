"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.accountRouter = void 0;
const express_1 = require("express");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const auth_1 = require("../middleware/auth");
const notifications_store_1 = require("../services/notifications-store");
exports.accountRouter = (0, express_1.Router)();
const DELETION_REQUESTS_FILE = path_1.default.resolve(process.cwd(), 'data/account_deletion_requests.json');
function loadRequests() {
    try {
        if (fs_1.default.existsSync(DELETION_REQUESTS_FILE)) {
            return JSON.parse(fs_1.default.readFileSync(DELETION_REQUESTS_FILE, 'utf8'));
        }
    }
    catch { }
    return [];
}
function saveRequests(list) {
    fs_1.default.mkdirSync(path_1.default.dirname(DELETION_REQUESTS_FILE), { recursive: true });
    const tmp = `${DELETION_REQUESTS_FILE}.tmp.${process.pid}`;
    fs_1.default.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf8');
    fs_1.default.renameSync(tmp, DELETION_REQUESTS_FILE);
}
/**
 * Google Play compliant account deletion request endpoint.
 * Removes device push tokens immediately and queues user-data cleanup while
 * disclosing financial/legal retention requirements for past payment records.
 */
exports.accountRouter.post('/delete-request', auth_1.requireAuth, (req, res) => {
    if (req.body?.confirmed !== true) {
        return res.status(400).json({ error: 'Explicit confirmation required.' });
    }
    const uid = req.authUid;
    // Immediately clear user's FCM device tokens
    const ntfStore = (0, notifications_store_1.loadNotificationsStore)();
    let removedTokens = 0;
    for (const [k, v] of Object.entries(ntfStore.tokens)) {
        if (v.uid === uid) {
            delete ntfStore.tokens[k];
            removedTokens++;
        }
    }
    if (removedTokens > 0)
        (0, notifications_store_1.saveNotificationsStore)(ntfStore);
    const list = loadRequests();
    const existing = list.find((r) => r.uid === uid && r.status !== 'completed');
    if (existing) {
        return res.json({ success: true, ...existing, removedTokens, alreadyPending: true });
    }
    const record = {
        requestId: `del_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        uid,
        email: req.authEmail,
        status: 'pending_verification',
        requestedAt: new Date().toISOString(),
        retentionNotice: 'Profile, preferences, and device tokens are queued for deletion. Completed payment/tax invoices are retained strictly as required by law.',
    };
    list.unshift(record);
    saveRequests(list);
    return res.status(201).json({ success: true, ...record, removedTokens });
});
//# sourceMappingURL=account.js.map