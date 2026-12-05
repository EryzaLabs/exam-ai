import { Router, Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth';
import { loadGrowthDb, saveGrowthDb, loadWhatsAppConsents } from '../growth/content-store';
import { generate30DayCampaign } from '../growth/campaign-generator';
import { getYouTubeConnectionStatus } from '../growth/youtube-publisher';
import {
  getTelegramConnectionStatus,
  publishTelegramAsset,
} from '../growth/telegram-publisher';
import {
  getWhatsAppConnectionStatus,
  recordWhatsAppOptIn,
  recordWhatsAppOptOut,
} from '../growth/whatsapp-publisher';
import { getVerifiedRevenueSummary } from '../services/payment-ledger';

const router = Router();

// Public Opt-In / Opt-Out for WhatsApp updates (consent-gated)
router.post('/whatsapp/opt-in', (req: Request, res: Response) => {
  const { phone, consentSource = 'web_form' } = req.body || {};
  const result = recordWhatsAppOptIn(phone, String(consentSource).slice(0, 64));
  if (!result.success) return res.status(400).json(result);
  return res.json(result);
});

router.post('/whatsapp/opt-out', (req: Request, res: Response) => {
  const { phone } = req.body || {};
  return res.json(recordWhatsAppOptOut(phone));
});

// Admin-only Growth Operations & Unified Marketing Dashboard
router.get('/dashboard', requireAdmin, (_req: Request, res: Response) => {
  const db = loadGrowthDb();
  const consents = loadWhatsAppConsents();
  const optedInCount = Object.values(consents).filter((c) => c.optedIn && !c.unsubscribedAt).length;
  const rev = getVerifiedRevenueSummary(0);

  const byPlatform: Record<string, Record<string, number>> = {};
  const byExam: Record<string, number> = {};
  for (const a of db.assets) {
    if (!byPlatform[a.platform]) byPlatform[a.platform] = {};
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
      youtube: getYouTubeConnectionStatus(),
      telegram: getTelegramConnectionStatus(),
      whatsapp: getWhatsAppConnectionStatus(),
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

router.post('/campaign/generate', requireAdmin, (_req: Request, res: Response) => {
  const summary = generate30DayCampaign();
  return res.json({ success: true, ...summary });
});

router.post('/publish/telegram/:contentId', requireAdmin, async (req: Request, res: Response) => {
  const db = loadGrowthDb();
  const asset = db.assets.find((a) => a.contentId === req.params.contentId && a.platform === 'telegram');
  if (!asset) return res.status(404).json({ error: 'Telegram asset not found' });

  const publishedHashes = new Set(
    db.assets.filter((a) => a.publicationStatus === 'published').map((a) => a.dedupeHash)
  );
  const result = await publishTelegramAsset(asset, publishedHashes);
  if (result.success) {
    asset.publicationStatus = 'published';
    asset.publishedAt = new Date().toISOString();
    asset.externalId = result.messageId;
    saveGrowthDb(db);
    return res.json({ success: true, messageId: result.messageId });
  }
  asset.retryCount++;
  asset.lastError = result.error;
  saveGrowthDb(db);
  return res.status(400).json({ success: false, error: result.error });
});

export default router;
