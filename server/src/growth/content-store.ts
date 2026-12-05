import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type ExamCategory = 'upsc' | 'uppsc' | 'tgt' | 'pgt';
export type GrowthPlatform = 'youtube' | 'telegram' | 'whatsapp' | 'seo';
export type ContentFormat =
  | 'youtube_short_25s'
  | 'youtube_short_40s'
  | 'youtube_edu_60s'
  | 'telegram_quiz'
  | 'telegram_explanation'
  | 'telegram_revision'
  | 'telegram_challenge'
  | 'whatsapp_template'
  | 'seo_article_brief';

export type FactualStatus = 'verified_from_bank' | 'needs_review' | 'rejected';
export type PublicationStatus =
  | 'draft'
  | 'quality_checked'
  | 'scheduled'
  | 'published'
  | 'failed';

export interface ContentAsset {
  contentId: string;
  exam: ExamCategory;
  topic: string;
  language: 'en' | 'hi' | 'bilingual';
  format: ContentFormat;
  platform: GrowthPlatform;
  title: string;
  body: string;
  script?: {
    hook: string;
    question: string;
    options: string[];
    correctIndex: number;
    answerText: string;
    explanation: string;
    cta: string;
    durationSec: number;
    captionsSrt: string;
  };
  seo?: {
    title: string;
    description: string;
    tags: string[];
    playlist?: string;
    targetKeyword?: string;
  };
  sourceRef: {
    paperFilename: string;
    questionId: string;
    verifiedBy: 'question_bank_audit' | 'manual_review';
  };
  factualVerificationStatus: FactualStatus;
  publicationStatus: PublicationStatus;
  scheduledFor: string;
  publishedAt?: string;
  externalId?: string;
  retryCount: number;
  lastError?: string;
  dedupeHash: string;
  attribution: {
    utm_source: string;
    utm_medium: string;
    utm_campaign: string;
    utm_content: string;
    landingUrl: string;
  };
  performance: {
    views: number;
    impressions: number;
    clicks: number;
    freeTestStarts: number;
    completions: number;
    paidConversions: number;
    revenueInr: number;
  };
}

export interface WhatsAppConsentRecord {
  phoneE164: string;
  maskedPhone: string;
  optedIn: boolean;
  optedInAt: string;
  consentSource: string;
  unsubscribedAt?: string;
}

interface GrowthDatabase {
  assets: ContentAsset[];
  updatedAt: string;
}

const DEFAULT_DB_FILE = path.resolve(process.cwd(), 'data/growth_content_db.json');
const DEFAULT_AUDIT_FILE = path.resolve(process.cwd(), 'data/growth_audit_log.jsonl');
const DEFAULT_CONSENT_FILE = path.resolve(process.cwd(), 'data/whatsapp_consents.json');

let dbFileOverride: string | null = null;
let auditFileOverride: string | null = null;
let consentFileOverride: string | null = null;

export function setGrowthFilesForTesting(paths: {
  dbFile?: string | null;
  auditFile?: string | null;
  consentFile?: string | null;
}) {
  dbFileOverride = paths.dbFile ?? null;
  auditFileOverride = paths.auditFile ?? null;
  consentFileOverride = paths.consentFile ?? null;
}

function ensureDir(filePath: string) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export function computeDedupeHash(platform: GrowthPlatform, paperFilename: string, questionId: string, format: ContentFormat): string {
  return crypto
    .createHash('sha256')
    .update(`${platform}::${paperFilename}::${questionId}::${format}`)
    .digest('hex')
    .slice(0, 20);
}

export function loadGrowthDb(): GrowthDatabase {
  const file = dbFileOverride || DEFAULT_DB_FILE;
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      return {
        assets: Array.isArray(parsed.assets) ? parsed.assets : [],
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch (err) {
    console.error('[GrowthDB] Read error:', err);
  }
  return { assets: [], updatedAt: new Date().toISOString() };
}

export function saveGrowthDb(db: GrowthDatabase): void {
  const file = dbFileOverride || DEFAULT_DB_FILE;
  ensureDir(file);
  db.updatedAt = new Date().toISOString();
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

export function appendGrowthAudit(action: string, details: Record<string, any>): void {
  const file = auditFileOverride || DEFAULT_AUDIT_FILE;
  ensureDir(file);
  const entry = {
    timestamp: new Date().toISOString(),
    action,
    ...details,
  };
  fs.appendFileSync(file, JSON.stringify(entry) + '\n', 'utf8');
}

export function loadWhatsAppConsents(): Record<string, WhatsAppConsentRecord> {
  const file = consentFileOverride || DEFAULT_CONSENT_FILE;
  try {
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch {}
  return {};
}

export function saveWhatsAppConsents(records: Record<string, WhatsAppConsentRecord>): void {
  const file = consentFileOverride || DEFAULT_CONSENT_FILE;
  ensureDir(file);
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(records, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}
