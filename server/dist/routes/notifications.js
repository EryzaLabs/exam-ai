"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminNotificationsRouter = exports.notificationsRouter = void 0;
const express_1 = require("express");
const messaging_1 = require("firebase-admin/messaging");
const auth_1 = require("../middleware/auth");
const notifications_store_1 = require("../services/notifications-store");
exports.notificationsRouter = (0, express_1.Router)();
exports.adminNotificationsRouter = (0, express_1.Router)();
// User device token registration / rotation
exports.notificationsRouter.post('/register-token', auth_1.requireAuth, (req, res) => {
    const token = String(req.body?.token || '').trim();
    if (!token || token.length < 10) {
        return res.status(400).json({ error: 'Valid device token required.' });
    }
    const store = (0, notifications_store_1.loadNotificationsStore)();
    store.tokens[token] = {
        token,
        uid: req.authUid,
        platform: String(req.body?.platform || 'android'),
        prefs: req.body?.prefs && typeof req.body.prefs === 'object' ? req.body.prefs : undefined,
        updatedAt: new Date().toISOString(),
    };
    (0, notifications_store_1.saveNotificationsStore)(store);
    return res.json({ success: true });
});
exports.notificationsRouter.post('/unregister-token', auth_1.requireAuth, (req, res) => {
    const token = String(req.body?.token || '').trim();
    if (!token)
        return res.json({ success: true });
    const store = (0, notifications_store_1.loadNotificationsStore)();
    if (store.tokens[token]?.uid === req.authUid) {
        delete store.tokens[token];
        (0, notifications_store_1.saveNotificationsStore)(store);
    }
    return res.json({ success: true });
});
// Admin Notifications CMS
exports.adminNotificationsRouter.use(auth_1.requireAdmin);
exports.adminNotificationsRouter.get('/campaigns', (_req, res) => {
    const store = (0, notifications_store_1.loadNotificationsStore)();
    return res.json({
        success: true,
        registeredDevices: Object.keys(store.tokens).length,
        campaigns: store.campaigns.slice(0, 100),
    });
});
exports.adminNotificationsRouter.post('/campaigns', (req, res) => {
    const { idempotencyKey, titleEn, titleHi, bodyEn, bodyHi, category = 'announcements', route = '/', imageUrl, audience = {}, scheduledAt = null, dryRun = true, } = req.body || {};
    if (!titleEn || !bodyEn) {
        return res.status(400).json({ error: 'titleEn and bodyEn are required.' });
    }
    if (!(0, notifications_store_1.isAllowedNotificationRoute)(route)) {
        return res.status(400).json({ error: 'Destination route is not in the security allowlist.' });
    }
    const store = (0, notifications_store_1.loadNotificationsStore)();
    if (idempotencyKey) {
        const existing = store.campaigns.find((c) => c.idempotencyKey === String(idempotencyKey));
        if (existing)
            return res.json({ success: true, campaign: existing, deduplicated: true });
    }
    const campaign = {
        id: `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        idempotencyKey: idempotencyKey ? String(idempotencyKey) : undefined,
        titleEn: String(titleEn).slice(0, 120),
        titleHi: String(titleHi || titleEn).slice(0, 120),
        bodyEn: String(bodyEn).slice(0, 320),
        bodyHi: String(bodyHi || bodyEn).slice(0, 320),
        category: String(category),
        route: String(route),
        imageUrl: imageUrl ? String(imageUrl) : undefined,
        audience,
        timezone: 'Asia/Kolkata',
        scheduledAt: scheduledAt ? String(scheduledAt) : null,
        status: scheduledAt ? 'scheduled' : dryRun ? 'dry_run' : 'draft',
        sentCount: 0,
        createdBy: req.authEmail || req.authUid,
        createdAt: new Date().toISOString(),
    };
    store.campaigns.unshift(campaign);
    (0, notifications_store_1.saveNotificationsStore)(store);
    // Real Firebase Admin SDK FCM delivery when dryRun is explicitly false
    if (!dryRun && !scheduledAt) {
        const tokens = Object.values(store.tokens).map((t) => t.token);
        if (tokens.length > 0) {
            (0, messaging_1.getMessaging)()
                .sendEachForMulticast({
                tokens: tokens.slice(0, 500),
                notification: {
                    title: campaign.titleEn,
                    body: campaign.bodyEn,
                    ...(campaign.imageUrl ? { imageUrl: campaign.imageUrl } : {}),
                },
                data: {
                    route: campaign.route,
                    category: campaign.category,
                    campaignId: campaign.id,
                },
            })
                .then((resp) => {
                const s = (0, notifications_store_1.loadNotificationsStore)();
                const c = s.campaigns.find((x) => x.id === campaign.id);
                if (c) {
                    c.sentCount = resp.successCount;
                    c.status = 'sent';
                    (0, notifications_store_1.saveNotificationsStore)(s);
                }
            })
                .catch(() => { });
        }
    }
    return res.status(201).json({ success: true, campaign });
});
exports.adminNotificationsRouter.post('/campaigns/:id/cancel', (req, res) => {
    const store = (0, notifications_store_1.loadNotificationsStore)();
    const target = store.campaigns.find((c) => c.id === req.params.id);
    if (!target)
        return res.status(404).json({ error: 'Campaign not found.' });
    target.status = 'cancelled';
    (0, notifications_store_1.saveNotificationsStore)(store);
    return res.json({ success: true, campaign: target });
});
//# sourceMappingURL=notifications.js.map