import { Router, Response } from 'express';
import { getMessaging } from 'firebase-admin/messaging';
import { requireAuth, requireAdmin, AuthenticatedRequest } from '../middleware/auth';
import {
  isAllowedNotificationRoute,
  loadNotificationsStore,
  NotificationCampaign,
  saveNotificationsStore,
} from '../services/notifications-store';

export const notificationsRouter = Router();
export const adminNotificationsRouter = Router();

// User device token registration / rotation
notificationsRouter.post('/register-token', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const token = String(req.body?.token || '').trim();
  if (!token || token.length < 10) {
    return res.status(400).json({ error: 'Valid device token required.' });
  }
  const store = loadNotificationsStore();
  store.tokens[token] = {
    token,
    uid: req.authUid!,
    platform: String(req.body?.platform || 'android'),
    prefs: req.body?.prefs && typeof req.body.prefs === 'object' ? req.body.prefs : undefined,
    updatedAt: new Date().toISOString(),
  };
  saveNotificationsStore(store);
  return res.json({ success: true });
});

notificationsRouter.post('/unregister-token', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const token = String(req.body?.token || '').trim();
  if (!token) return res.json({ success: true });
  const store = loadNotificationsStore();
  if (store.tokens[token]?.uid === req.authUid!) {
    delete store.tokens[token];
    saveNotificationsStore(store);
  }
  return res.json({ success: true });
});

// Admin Notifications CMS
adminNotificationsRouter.use(requireAdmin);

adminNotificationsRouter.get('/campaigns', (_req: AuthenticatedRequest, res: Response) => {
  const store = loadNotificationsStore();
  return res.json({
    success: true,
    registeredDevices: Object.keys(store.tokens).length,
    campaigns: store.campaigns.slice(0, 100),
  });
});

adminNotificationsRouter.post('/campaigns', (req: AuthenticatedRequest, res: Response) => {
  const {
    idempotencyKey,
    titleEn,
    titleHi,
    bodyEn,
    bodyHi,
    category = 'announcements',
    route = '/',
    imageUrl,
    audience = {},
    scheduledAt = null,
    dryRun = true,
  } = req.body || {};

  if (!titleEn || !bodyEn) {
    return res.status(400).json({ error: 'titleEn and bodyEn are required.' });
  }
  if (!isAllowedNotificationRoute(route)) {
    return res.status(400).json({ error: 'Destination route is not in the security allowlist.' });
  }

  const store = loadNotificationsStore();
  if (idempotencyKey) {
    const existing = store.campaigns.find((c) => c.idempotencyKey === String(idempotencyKey));
    if (existing) return res.json({ success: true, campaign: existing, deduplicated: true });
  }

  const campaign: NotificationCampaign = {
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
  saveNotificationsStore(store);

  // Real Firebase Admin SDK FCM delivery when dryRun is explicitly false
  if (!dryRun && !scheduledAt) {
    const tokens = Object.values(store.tokens).map((t) => t.token);
    if (tokens.length > 0) {
      getMessaging()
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
          const s = loadNotificationsStore();
          const c = s.campaigns.find((x) => x.id === campaign.id);
          if (c) {
            c.sentCount = resp.successCount;
            c.status = 'sent';
            saveNotificationsStore(s);
          }
        })
        .catch(() => {});
    }
  }

  return res.status(201).json({ success: true, campaign });
});

adminNotificationsRouter.post('/campaigns/:id/cancel', (req: AuthenticatedRequest, res: Response) => {
  const store = loadNotificationsStore();
  const target = store.campaigns.find((c) => c.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'Campaign not found.' });
  target.status = 'cancelled';
  saveNotificationsStore(store);
  return res.json({ success: true, campaign: target });
});
