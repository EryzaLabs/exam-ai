"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const free_test_session_1 = require("../services/free-test-session");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
function getClientIp(req) {
    return (req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
        req.ip ||
        'unknown');
}
router.post('/session', async (req, res) => {
    try {
        const existing = req.headers['x-guest-session'] ||
            req.body?.token ||
            null;
        const session = await (0, free_test_session_1.issueOrValidateGuestSession)(existing, getClientIp(req));
        return res.json({
            success: true,
            token: session.token,
            freeTestsUsed: session.freeTestsUsed,
            remainingFreeTests: session.remainingFreeTests,
            limit: 2,
        });
    }
    catch (err) {
        console.error('[GuestSession] Issue error:', err);
        return res.status(500).json({ error: 'Failed to create guest session' });
    }
});
router.get('/status', auth_1.optionalAuth, async (req, res) => {
    try {
        const guestToken = req.headers['x-guest-session'] || null;
        const status = await (0, free_test_session_1.getPrincipalQuotaStatus)({
            uid: req.authUid,
            guestToken,
            ip: getClientIp(req),
        });
        return res.json({ success: true, ...status });
    }
    catch (err) {
        return res.status(500).json({ error: 'Failed to fetch quota status' });
    }
});
router.post('/link', auth_1.requireAuth, async (req, res) => {
    try {
        const guestToken = req.headers['x-guest-session'] ||
            req.body?.guestToken ||
            null;
        if (!req.authUid) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        const result = await (0, free_test_session_1.linkGuestSessionToUser)(guestToken, req.authUid);
        return res.json({ success: true, ...result });
    }
    catch (err) {
        return res.status(500).json({ error: 'Failed to link guest session' });
    }
});
exports.default = router;
//# sourceMappingURL=guest-session.js.map