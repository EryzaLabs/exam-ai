import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getFirestoreAdmin } from '../firebase-admin';

// ============================================================================
// URL & Input Validation Helpers
// ============================================================================

export function isSafeAssetUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeAppRouteOrUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  // Allow whitelisted internal app paths (never arbitrary schemes or path traversal)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('..')) {
    return /^\/[a-zA-Z0-9_\-/?=&.%#]+$/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function computeETag(payload: unknown): string {
  const hash = crypto
    .createHash('sha1')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 16);
  return `"${hash}"`;
}

// ============================================================================
// Types
// ============================================================================

export type CmsResource =
  | 'config'
  | 'books'
  | 'exams'
  | 'notes'
  | 'tests'
  | 'homepage'
  | 'banners'
  | 'offers';

export interface HomepageSectionConfig {
  id: string;
  type:
    | 'announcement_strip'
    | 'hero_banner'
    | 'continue_learning'
    | 'book_carousel'
    | 'recommended_tests'
    | 'important_quizzes'
    | 'daily_notes'
    | 'upcoming_exams'
    | 'exam_countdown'
    | 'free_sample_tests'
    | 'offer_card'
    | 'performance_summary'
    | 'promo_card'
    | 'quick_actions';
  enabled: boolean;
  order: number;
  titleEn?: string;
  titleHi?: string;
  subtitleEn?: string;
  subtitleHi?: string;
  source?: string;
  limit?: number;
  ctaLabelEn?: string;
  ctaLabelHi?: string;
  ctaRoute?: string;
  imageUrl?: string;
  badgeEn?: string;
  badgeHi?: string;
  targeting?: {
    examIds?: string[];
    languages?: Array<'en' | 'hi'>;
    platforms?: Array<'android' | 'ios' | 'web'>;
    subscriptionStatus?: 'all' | 'free' | 'subscribed' | 'non_highest';
    minAppBuild?: number;
    maxAppBuild?: number;
    startAt?: string;
    endAt?: string;
  };
}

export interface DynamicExamConfig {
  id: string;
  shortName: string;
  shortNameHi?: string;
  fullName: string;
  fullNameHi?: string;
  tagline: string;
  taglineHi?: string;
  badge: string;
  pillLabel: string;
  iconUrl?: string;
  examDate?: string | null;
  durationMinutes?: number;
  totalQuestions?: number;
  positiveMarks?: number;
  negativeMarks?: number;
  isIndividualPurchasable?: boolean;
  pricePaise?: number;
  mrpPaise?: number;
  subjects?: string[];
  languages?: Array<'en' | 'hi'>;
  enabled: boolean;
  sortOrder: number;
  isVirtualAll?: boolean;
}

export interface BannerAnnouncement {
  id: string;
  titleEn: string;
  titleHi?: string;
  messageEn: string;
  messageHi?: string;
  severity: 'info' | 'promo' | 'warning';
  ctaLabelEn?: string;
  ctaLabelHi?: string;
  ctaRoute?: string;
  enabled: boolean;
  startAt?: string | null;
  endAt?: string | null;
  examIds?: string[];
  platforms?: Array<'android' | 'ios' | 'web'>;
}

export interface AppUpdatePolicy {
  minimumSupportedBuild: number;
  latestBuild: number;
  optionalUpdateMessageEn: string;
  optionalUpdateMessageHi: string;
  criticalUpdateMessageEn: string;
  criticalUpdateMessageHi: string;
  playStoreUrl: string;
  enforceAfter?: string | null;
}

export interface MaintenanceConfig {
  enabled: boolean;
  messageEn: string;
  messageHi: string;
}

export interface CmsAuditLogEntry {
  id: string;
  timestamp: string;
  actorUid: string | null;
  actorEmail: string | null;
  action: string;
  resource: CmsResource;
  revision: number;
  summary: string;
}

export interface CmsRevisionSnapshot {
  revision: number;
  timestamp: string;
  actorEmail: string | null;
  data: any;
}

export interface CmsState {
  schemaVersion: number;
  versions: Record<CmsResource, number>;
  updatedAt: string;
  featureFlags: Record<string, boolean>;
  maintenance: MaintenanceConfig;
  updatePolicy: AppUpdatePolicy;
  homepage: {
    sections: HomepageSectionConfig[];
  };
  banners: BannerAnnouncement[];
  offers: Array<{
    id: string;
    titleEn: string;
    titleHi?: string;
    subtitleEn?: string;
    subtitleHi?: string;
    pricePaise?: number;
    mrpPaise?: number;
    ctaLabelEn?: string;
    ctaLabelHi?: string;
    ctaRoute?: string;
    enabled: boolean;
    examIds?: string[];
    startAt?: string | null;
    endAt?: string | null;
  }>;
  exams: DynamicExamConfig[];
  history: Partial<Record<CmsResource, CmsRevisionSnapshot[]>>;
  auditLogs: CmsAuditLogEntry[];
}

export const SUPPORTED_SECTION_TYPES = new Set<string>([
  'announcement_strip',
  'hero_banner',
  'continue_learning',
  'book_carousel',
  'recommended_tests',
  'important_quizzes',
  'daily_notes',
  'upcoming_exams',
  'exam_countdown',
  'free_sample_tests',
  'offer_card',
  'performance_summary',
  'promo_card',
  'quick_actions',
]);

const CMS_FILE = path.resolve(process.cwd(), 'data/cms_state.json');
const MAX_HISTORY_PER_RESOURCE = 15;
const MAX_AUDIT_LOGS = 200;

export function getDefaultExams(): DynamicExamConfig[] {
  return [
    {
      id: 'all',
      shortName: 'All Teaching Exams',
      shortNameHi: 'सभी शिक्षक परीक्षाएं',
      fullName: 'UPSC Principal, UPESSC Exam, TGT & PGT 2026',
      fullNameHi: 'UPSC प्रधानाचार्य, UPESSC, TGT एवं PGT 2026',
      tagline: 'Comprehensive CBT Mocks, Solved PYQs & Topic Tests across All Vacancies',
      taglineHi: 'सभी रिक्तियों के लिए CBT मॉक टेस्ट, हल PYQ एवं टॉपिक टेस्ट',
      badge: 'ALL-ACCESS PASS 2026',
      pillLabel: 'All Exams',
      enabled: true,
      sortOrder: 0,
      isVirtualAll: true,
      languages: ['en', 'hi'],
    },
    {
      id: 'upsc',
      shortName: 'UPSC Principal',
      shortNameHi: 'UPSC प्रधानाचार्य',
      fullName: 'UPSC Principal & Vice-Principal 2026',
      fullNameHi: 'UPSC प्रधानाचार्य एवं उप-प्रधानाचार्य 2026',
      tagline: 'Delhi GNCTD, KVS & NVS Principal Cadre',
      taglineHi: 'दिल्ली GNCTD, KVS एवं NVS प्रधानाचार्य संवर्ग',
      badge: 'UPSC PRINCIPAL 2026',
      pillLabel: 'UPSC Principal',
      durationMinutes: 120,
      totalQuestions: 120,
      positiveMarks: 2.5,
      negativeMarks: 0.83,
      languages: ['en', 'hi'],
      enabled: true,
      sortOrder: 1,
    },
    {
      id: 'uppsc',
      shortName: 'UPESSC Exam',
      shortNameHi: 'UPESSC परीक्षा',
      fullName: 'UPESSC Exam 2026 (Principal, Headmaster, Vice Principal, TGT & PGT)',
      fullNameHi: 'UPESSC परीक्षा 2026 (प्रधानाचार्य, प्रधानाध्यापक, उप-प्रधानाचार्य, TGT एवं PGT)',
      tagline: 'UPESSC Principal, Headmaster, Vice Principal, TGT & PGT Recruitment 2026',
      taglineHi: 'UPESSC प्रधानाचार्य एवं शिक्षक भर्ती 2026',
      badge: 'UPESSC EXAM 2026',
      pillLabel: 'UPESSC Exam',
      durationMinutes: 120,
      totalQuestions: 120,
      positiveMarks: 3,
      negativeMarks: 0,
      languages: ['en', 'hi'],
      enabled: true,
      sortOrder: 2,
    },
    {
      id: 'tgt',
      shortName: 'TGT Official Papers',
      shortNameHi: 'TGT आधिकारिक पेपर',
      fullName: 'TGT (Trained Graduate Teacher) Official Previous Year Papers',
      fullNameHi: 'TGT (प्रशिक्षित स्नातक शिक्षक) पिछले वर्षों के हल पेपर',
      tagline: 'Official Exam Papers: Hindi, Mathematics, Science, Social Science, English, PE, Drawing',
      taglineHi: 'हिंदी, गणित, विज्ञान, सामाजिक विज्ञान, अंग्रेज़ी आधिकारिक पेपर',
      badge: 'TGT 2026',
      pillLabel: 'TGT Series',
      isIndividualPurchasable: true,
      pricePaise: 19900,
      mrpPaise: 99900,
      subjects: ['Hindi', 'Mathematics', 'Science', 'Social Science', 'English', 'Sanskrit'],
      languages: ['en', 'hi'],
      enabled: true,
      sortOrder: 3,
    },
    {
      id: 'pgt',
      shortName: 'PGT Official Papers',
      shortNameHi: 'PGT आधिकारिक पेपर',
      fullName: 'PGT (Post Graduate Teacher) Official Previous Year Papers',
      fullNameHi: 'PGT (स्नातकोत्तर शिक्षक) पिछले वर्षों के हल पेपर',
      tagline: 'Official Exam Papers: Commerce, Physics, Chemistry, Biology, History, Geography, Economics, English',
      taglineHi: 'वाणिज्य, भौतिकी, रसायन, जीव विज्ञान, इतिहास, भूगोल, अर्थशास्त्र',
      badge: 'PGT 2026',
      pillLabel: 'PGT Series',
      isIndividualPurchasable: true,
      pricePaise: 19900,
      mrpPaise: 99900,
      subjects: [
        'Hindi',
        'Mathematics',
        'Physics',
        'Chemistry',
        'Biology',
        'History',
        'Geography',
        'Commerce',
        'Economics',
        'English',
      ],
      languages: ['en', 'hi'],
      enabled: true,
      sortOrder: 4,
    },
  ];
}

export function getDefaultHomepageSections(): HomepageSectionConfig[] {
  return [
    {
      id: 'announcements',
      type: 'announcement_strip',
      enabled: true,
      order: 1,
    },
    {
      id: 'continue-learning',
      type: 'continue_learning',
      enabled: true,
      order: 2,
      titleEn: 'Continue Learning',
      titleHi: 'पढ़ाई जारी रखें',
      targeting: { subscriptionStatus: 'all' },
    },
    {
      id: 'featured-books',
      type: 'book_carousel',
      enabled: true,
      order: 3,
      titleEn: 'Digital Revision Books (PDF)',
      titleHi: 'डिजिटल रिवीजन पुस्तकें (PDF)',
      subtitleEn: 'Instant PDF download & in-app reading on phone and PC.',
      subtitleHi: 'मोबाइल और कंप्यूटर पर तुरंत PDF डाउनलोड और पढ़ें।',
      source: 'featured_books',
      limit: 6,
    },
    {
      id: 'important-quizzes',
      type: 'important_quizzes',
      enabled: true,
      order: 4,
      titleEn: 'Important Quizzes (Free)',
      titleHi: 'महत्वपूर्ण क्विज़ (निःशुल्क)',
      source: 'important_tests',
      limit: 6,
    },
    {
      id: 'recommended-tests',
      type: 'recommended_tests',
      enabled: true,
      order: 5,
      titleEn: 'Suggested Mock Papers',
      titleHi: 'सुझाए गए मॉक पेपर',
      source: 'recommended_tests',
      limit: 4,
    },
    {
      id: 'daily-notes-card',
      type: 'daily_notes',
      enabled: true,
      order: 6,
      titleEn: 'Daily Study Notes & PDFs',
      titleHi: 'दैनिक अध्ययन नोट्स व PDF',
      limit: 3,
    },
    {
      id: 'upgrade-offer',
      type: 'offer_card',
      enabled: true,
      order: 7,
      targeting: { subscriptionStatus: 'non_highest' },
    },
  ];
}

export function createDefaultCmsState(): CmsState {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    versions: {
      config: 1,
      books: 1,
      exams: 1,
      notes: 1,
      tests: 1,
      homepage: 1,
      banners: 1,
      offers: 1,
    },
    updatedAt: now,
    featureFlags: {
      digitalBooksEnabled: true,
      dailyNotesEnabled: true,
      vidyaAiEnabled: true,
      inAppPdfViewerEnabled: true,
      swipeNavigationEnabled: true,
      playStoreUpdatePromptEnabled: true,
      otaUpdatesEnabled: true,
    },
    maintenance: {
      enabled: false,
      messageEn: 'We are performing brief maintenance. Please check back in a few minutes.',
      messageHi: 'हम संक्षिप्त रखरखाव कर रहे हैं। कृपया कुछ मिनट बाद पुनः प्रयास करें।',
    },
    updatePolicy: {
      minimumSupportedBuild: 1,
      latestBuild: 2,
      optionalUpdateMessageEn: 'A newer version of Astra Exam Prep is available on Google Play with improvements and fixes.',
      optionalUpdateMessageHi: 'सुधारों और नए फ़ीचर्स के साथ Astra Exam Prep का नया संस्करण Google Play पर उपलब्ध है।',
      criticalUpdateMessageEn: 'Please update Astra Exam Prep from Google Play to continue using the app safely.',
      criticalUpdateMessageHi: 'ऐप का सुरक्षित उपयोग जारी रखने के लिए कृपया Google Play से अपडेट करें।',
      playStoreUrl: 'https://play.google.com/store/apps/details?id=com.alaotach.astra',
      enforceAfter: null,
    },
    homepage: {
      sections: getDefaultHomepageSections(),
    },
    banners: [],
    offers: [],
    exams: getDefaultExams(),
    history: {},
    auditLogs: [],
  };
}

let cachedState: CmsState | null = null;
let cachedMtimeMs = 0;

export function loadCmsState(): CmsState {
  try {
    if (fs.existsSync(CMS_FILE)) {
      const stat = fs.statSync(CMS_FILE);
      if (cachedState && stat.mtimeMs === cachedMtimeMs) {
        return cachedState;
      }
      const parsed = JSON.parse(fs.readFileSync(CMS_FILE, 'utf-8'));
      const def = createDefaultCmsState();
      const merged: CmsState = {
        ...def,
        ...parsed,
        versions: { ...def.versions, ...(parsed?.versions || {}) },
        featureFlags: { ...def.featureFlags, ...(parsed?.featureFlags || {}) },
        maintenance: { ...def.maintenance, ...(parsed?.maintenance || {}) },
        updatePolicy: { ...def.updatePolicy, ...(parsed?.updatePolicy || {}) },
        homepage: {
          sections: Array.isArray(parsed?.homepage?.sections)
            ? parsed.homepage.sections
            : def.homepage.sections,
        },
        banners: Array.isArray(parsed?.banners) ? parsed.banners : [],
        offers: Array.isArray(parsed?.offers) ? parsed.offers : [],
        exams: Array.isArray(parsed?.exams) && parsed.exams.length > 0 ? parsed.exams : def.exams,
        history: parsed?.history && typeof parsed.history === 'object' ? parsed.history : {},
        auditLogs: Array.isArray(parsed?.auditLogs) ? parsed.auditLogs : [],
      };
      cachedState = merged;
      cachedMtimeMs = stat.mtimeMs;
      return merged;
    }
  } catch (err) {
    console.warn('[CMS] Failed to read cms_state.json, using defaults:', (err as any)?.message);
  }
  const initial = createDefaultCmsState();
  saveCmsState(initial);
  return initial;
}

export function saveCmsState(state: CmsState): void {
  state.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(CMS_FILE), { recursive: true });
  const tmp = `${CMS_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmp, CMS_FILE);
  try {
    cachedState = state;
    cachedMtimeMs = fs.statSync(CMS_FILE).mtimeMs;
  } catch {
    cachedState = state;
  }
}

export function recordCmsRevision(
  state: CmsState,
  resource: CmsResource,
  snapshotData: any,
  actor: { uid?: string | null; email?: string | null },
  action: string,
  summary: string
): number {
  const prevRev = state.versions[resource] || 1;
  const nextRev = prevRev + 1;
  state.versions[resource] = nextRev;

  const list = state.history[resource] || [];
  list.unshift({
    revision: nextRev,
    timestamp: new Date().toISOString(),
    actorEmail: actor.email || null,
    data: snapshotData,
  });
  state.history[resource] = list.slice(0, MAX_HISTORY_PER_RESOURCE);

  state.auditLogs.unshift({
    id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actorUid: actor.uid || null,
    actorEmail: actor.email || null,
    action,
    resource,
    revision: nextRev,
    summary,
  });
  state.auditLogs = state.auditLogs.slice(0, MAX_AUDIT_LOGS);

  saveCmsState(state);

  // Best-effort async mirror to Firestore (never blocks response)
  syncCmsManifestToFirestore(state).catch(() => {});

  return nextRev;
}

export function bumpCmsVersion(resource: CmsResource, summary?: string, actor?: { uid?: string | null; email?: string | null }): number {
  const state = loadCmsState();
  const nextRev = (state.versions[resource] || 1) + 1;
  state.versions[resource] = nextRev;
  if (summary) {
    state.auditLogs.unshift({
      id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      actorUid: actor?.uid || null,
      actorEmail: actor?.email || null,
      action: 'BUMP_VERSION',
      resource,
      revision: nextRev,
      summary,
    });
    state.auditLogs = state.auditLogs.slice(0, MAX_AUDIT_LOGS);
  }
  saveCmsState(state);
  syncCmsManifestToFirestore(state).catch(() => {});
  return nextRev;
}

async function syncCmsManifestToFirestore(state: CmsState): Promise<void> {
  try {
    const db = getFirestoreAdmin();
    if (!db) return;
    await db.collection('app_meta').doc('manifest').set(
      {
        schemaVersion: state.schemaVersion,
        versions: state.versions,
        updatedAt: state.updatedAt,
        maintenance: state.maintenance,
        updatePolicy: state.updatePolicy,
      },
      { merge: true }
    );
  } catch {
    // Non-fatal
  }
}

export function filterActiveBySchedule<T extends { enabled?: boolean; startAt?: string | null; endAt?: string | null }>(
  items: T[],
  nowMs = Date.now()
): T[] {
  return items.filter((it) => {
    if (it.enabled === false) return false;
    if (it.startAt) {
      const s = new Date(it.startAt).getTime();
      if (!isNaN(s) && nowMs < s) return false;
    }
    if (it.endAt) {
      const e = new Date(it.endAt).getTime();
      if (!isNaN(e) && nowMs > e) return false;
    }
    return true;
  });
}

export function filterSectionsForClient(
  sections: HomepageSectionConfig[],
  ctx: {
    examId?: string;
    lang?: string;
    platform?: string;
    appBuild?: number;
    isSubscribed?: boolean;
    isHighestTier?: boolean;
  }
): HomepageSectionConfig[] {
  const nowMs = Date.now();
  return sections
    .filter((s) => s.enabled && SUPPORTED_SECTION_TYPES.has(s.type))
    .filter((s) => {
      const tg = s.targeting;
      if (!tg) return true;
      if (tg.startAt && nowMs < new Date(tg.startAt).getTime()) return false;
      if (tg.endAt && nowMs > new Date(tg.endAt).getTime()) return false;
      if (tg.examIds?.length && ctx.examId && ctx.examId !== 'all' && !tg.examIds.includes(ctx.examId)) {
        return false;
      }
      if (tg.languages?.length && ctx.lang && !tg.languages.includes(ctx.lang as any)) {
        return false;
      }
      if (tg.platforms?.length && ctx.platform && !tg.platforms.includes(ctx.platform as any)) {
        return false;
      }
      if (tg.minAppBuild && ctx.appBuild && ctx.appBuild < tg.minAppBuild) {
        return false;
      }
      if (tg.maxAppBuild && ctx.appBuild && ctx.appBuild > tg.maxAppBuild) {
        return false;
      }
      if (tg.subscriptionStatus === 'free' && ctx.isSubscribed) return false;
      if (tg.subscriptionStatus === 'subscribed' && !ctx.isSubscribed) return false;
      if (tg.subscriptionStatus === 'non_highest' && ctx.isHighestTier) return false;
      return true;
    })
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}
