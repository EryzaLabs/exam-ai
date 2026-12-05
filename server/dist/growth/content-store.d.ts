export type ExamCategory = 'upsc' | 'uppsc' | 'tgt' | 'pgt';
export type GrowthPlatform = 'youtube' | 'telegram' | 'whatsapp' | 'seo';
export type ContentFormat = 'youtube_short_25s' | 'youtube_short_40s' | 'youtube_edu_60s' | 'telegram_quiz' | 'telegram_explanation' | 'telegram_revision' | 'telegram_challenge' | 'whatsapp_template' | 'seo_article_brief';
export type FactualStatus = 'verified_from_bank' | 'needs_review' | 'rejected';
export type PublicationStatus = 'draft' | 'quality_checked' | 'scheduled' | 'published' | 'failed';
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
export declare function setGrowthFilesForTesting(paths: {
    dbFile?: string | null;
    auditFile?: string | null;
    consentFile?: string | null;
}): void;
export declare function computeDedupeHash(platform: GrowthPlatform, paperFilename: string, questionId: string, format: ContentFormat): string;
export declare function loadGrowthDb(): GrowthDatabase;
export declare function saveGrowthDb(db: GrowthDatabase): void;
export declare function appendGrowthAudit(action: string, details: Record<string, any>): void;
export declare function loadWhatsAppConsents(): Record<string, WhatsAppConsentRecord>;
export declare function saveWhatsAppConsents(records: Record<string, WhatsAppConsentRecord>): void;
export {};
//# sourceMappingURL=content-store.d.ts.map