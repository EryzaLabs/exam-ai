declare const router: import("express-serve-static-core").Router;
export interface AnalyticsEventRecord {
    event: string;
    visitorId: string;
    uid?: string;
    exam_category?: string;
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_content?: string;
    landing_page?: string;
    testId?: string;
    planId?: string;
    amount?: number;
    timestamp: string;
}
export declare function recordServerAnalyticsEvent(event: Omit<AnalyticsEventRecord, 'timestamp'>): void;
export default router;
//# sourceMappingURL=analytics.d.ts.map