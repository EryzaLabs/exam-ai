"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const content_store_1 = require("../growth/content-store");
const campaign_generator_1 = require("../growth/campaign-generator");
const youtube_publisher_1 = require("../growth/youtube-publisher");
const telegram_publisher_1 = require("../growth/telegram-publisher");
const whatsapp_publisher_1 = require("../growth/whatsapp-publisher");
const payment_ledger_1 = require("../services/payment-ledger");
const router = (0, express_1.Router)();
// Public Opt-In / Opt-Out for WhatsApp updates (consent-gated)
router.post('/whatsapp/opt-in', (req, res) => {
    const { phone, consentSource = 'web_form' } = req.body || {};
    const result = (0, whatsapp_publisher_1.recordWhatsAppOptIn)(phone, String(consentSource).slice(0, 64));
    if (!result.success)
        return res.status(400).json(result);
    return res.json(result);
});
router.post('/whatsapp/opt-out', (req, res) => {
    const { phone } = req.body || {};
    return res.json((0, whatsapp_publisher_1.recordWhatsAppOptOut)(phone));
});
// Admin-only Growth Operations & Unified Marketing Dashboard
router.get('/dashboard', auth_1.requireAdmin, (_req, res) => {
    const db = (0, content_store_1.loadGrowthDb)();
    const consents = (0, content_store_1.loadWhatsAppConsents)();
    const optedInCount = Object.values(consents).filter((c) => c.optedIn && !c.unsubscribedAt).length;
    const rev = (0, payment_ledger_1.getVerifiedRevenueSummary)(0);
    const byPlatform = {};
    const byExam = {};
    for (const a of db.assets) {
        if (!byPlatform[a.platform])
            byPlatform[a.platform] = {};
        byPlatform[a.platform][a.publicationStatus] =
            (byPlatform[a.platform][a.publicationStatus] || 0) + 1;
        byExam[a.exam] = (byExam[a.exam] || 0) + 1;
    }
    return res.json({
        success: true,
        totalAssets: db.assets.length,
        byPlatform,
        byExam,
        whatsappOptedInCount: optedInCount,
        verifiedPaidOrders: rev.verifiedPaidOrders,
        verifiedRevenueInr: rev.verifiedRevenueInr,
        integrations: {
            youtube: (0, youtube_publisher_1.getYouTubeConnectionStatus)(),
            telegram: (0, telegram_publisher_1.getTelegramConnectionStatus)(),
            whatsapp: (0, whatsapp_publisher_1.getWhatsAppConnectionStatus)(),
        },
        upcomingAssets: db.assets
            .filter((a) => a.publicationStatus === 'scheduled')
            .slice(0, 20)
            .map((a) => ({
            contentId: a.contentId,
            platform: a.platform,
            exam: a.exam,
            format: a.format,
            title: a.title,
            scheduledFor: a.scheduledFor,
            publicationStatus: a.publicationStatus,
            factualVerificationStatus: a.factualVerificationStatus,
        })),
    });
});
router.post('/campaign/generate', auth_1.requireAdmin, (_req, res) => {
    const summary = (0, campaign_generator_1.generate30DayCampaign)();
    return res.json({ success: true, ...summary });
});
router.post('/publish/telegram/:contentId', auth_1.requireAdmin, async (req, res) => {
    const db = (0, content_store_1.loadGrowthDb)();
    const asset = db.assets.find((a) => a.contentId === req.params.contentId && a.platform === 'telegram');
    if (!asset)
        return res.status(404).json({ error: 'Telegram asset not found' });
    const publishedHashes = new Set(db.assets.filter((a) => a.publicationStatus === 'published').map((a) => a.dedupeHash));
    const result = await (0, telegram_publisher_1.publishTelegramAsset)(asset, publishedHashes);
    if (result.success) {
        asset.publicationStatus = 'published';
        asset.publishedAt = new Date().toISOString();
        asset.externalId = result.messageId;
        (0, content_store_1.saveGrowthDb)(db);
        return res.json({ success: true, messageId: result.messageId });
    }
    asset.retryCount++;
    asset.lastError = result.error;
    (0, content_store_1.saveGrowthDb)(db);
    return res.status(400).json({ success: false, error: result.error });
});
exports.default = router;
//# sourceMappingURL=growth.js.map