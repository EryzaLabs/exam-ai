export declare function isSafeAssetUrl(raw: unknown): boolean;
export declare function isSafeAppRouteOrUrl(raw: unknown): boolean;
export declare function computeETag(payload: unknown): string;
export type CmsResource = 'config' | 'books' | 'exams' | 'notes' | 'tests' | 'homepage' | 'banners' | 'offers';
export interface HomepageSectionConfig {
    id: string;
    type: 'announcement_strip' | 'hero_banner' | 'continue_learning' | 'book_carousel' | 'recommended_tests' | 'important_quizzes' | 'daily_notes' | 'upcoming_exams' | 'exam_countdown' | 'free_sample_tests' | 'offer_card' | 'performance_summary' | 'promo_card' | 'quick_actions';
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
export declare const SUPPORTED_SECTION_TYPES: Set<string>;
export declare function getDefaultExams(): DynamicExamConfig[];
export declare function getDefaultHomepageSections(): HomepageSectionConfig[];
export declare function createDefaultCmsState(): CmsState;
export declare function loadCmsState(): CmsState;
export declare function saveCmsState(state: CmsState): void;
export declare function recordCmsRevision(state: CmsState, resource: CmsResource, snapshotData: any, actor: {
    uid?: string | null;
    email?: string | null;
}, action: string, summary: string): number;
export declare function bumpCmsVersion(resource: CmsResource, summary?: string, actor?: {
    uid?: string | null;
    email?: string | null;
}): number;
export declare function filterActiveBySchedule<T extends {
    enabled?: boolean;
    startAt?: string | null;
    endAt?: string | null;
}>(items: T[], nowMs?: number): T[];
export declare function filterSectionsForClient(sections: HomepageSectionConfig[], ctx: {
    examId?: string;
    lang?: string;
    platform?: string;
    appBuild?: number;
    isSubscribed?: boolean;
    isHighestTier?: boolean;
}): HomepageSectionConfig[];
//# sourceMappingURL=cms-store.d.ts.map