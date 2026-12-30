import fs from 'fs';
import path from 'path';

export interface DeviceTokenRecord {
  token: string;
  uid: string;
  platform: string;
  prefs?: Record<string, any>;
  updatedAt: string;
}

export interface NotificationCampaign {
  id: string;
  idempotencyKey?: string;
  titleEn: string;
  titleHi: string;
  bodyEn: string;
  bodyHi: string;
  category: string;
  route: string;
  imageUrl?: string;
  audience: {
    examId?: string;
    language?: string;
    subscription?: string;
  };
  timezone: string;
  scheduledAt?: string | null;
  status: 'draft' | 'scheduled' | 'sent' | 'cancelled' | 'dry_run';
  sentCount: number;
  createdBy?: string;
  createdAt: string;
}

export interface NotificationsStore {
  tokens: Record<string, DeviceTokenRecord>;
  campaigns: NotificationCampaign[];
}

const FILE = path.resolve(process.cwd(), 'data/notifications_store.json');

export function isAllowedNotificationRoute(route?: string): boolean {
  if (!route || typeof route !== 'string') return false;
  const r = route.trim();
  if (!r.startsWith('/') || r.startsWith('//') || r.includes('..') || r.includes(':')) return false;
  const allowPrefixes = ['/', '/practice', '/test-list', '/daily-notes', '/books', '/progress', '/profile', '/settings', '/exam/', '/mock-test'];
  return allowPrefixes.some((p) => (p === '/' ? r === '/' : r === p || r.startsWith(p)));
}

export function loadNotificationsStore(): NotificationsStore {
  try {
    if (fs.existsSync(FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'));
      return {
        tokens: parsed?.tokens && typeof parsed.tokens === 'object' ? parsed.tokens : {},
        campaigns: Array.isArray(parsed?.campaigns) ? parsed.campaigns : [],
      };
    }
  } catch {}
  return { tokens: {}, campaigns: [] };
}

export function saveNotificationsStore(store: NotificationsStore): void {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, FILE);
}
