export declare const FREE_TEST_LIMIT = 2;
export declare function setUsageFileForTesting(filePath: string | null): void;
export declare function hashIp(ip: string): string;
export declare function verifyGuestToken(token?: string | null): string | null;
export declare function issueOrValidateGuestSession(existingToken: string | null | undefined, ip: string): Promise<{
    token: string;
    sessionId: string;
    freeTestsUsed: string[];
    remainingFreeTests: number;
}>;
export declare function linkGuestSessionToUser(guestToken: string | null | undefined, uid: string): Promise<{
    freeTestsUsed: string[];
    remainingFreeTests: number;
}>;
export interface SubscriptionAccessInfo {
    active: boolean;
    planId?: string;
    isLegacySubscriber?: boolean;
    hasNotesAccess: boolean;
    hasFullMocks: boolean;
    hasVideoLectures: boolean;
}
export declare function getSubscriptionAccess(uid?: string): Promise<SubscriptionAccessInfo>;
export declare function hasActiveSubscription(uid?: string): Promise<boolean>;
export declare function getPrincipalQuotaStatus(params: {
    uid?: string;
    guestToken?: string | null;
    ip: string;
}): Promise<{
    isSubscribed: boolean;
    freeTestsUsed: string[];
    remainingFreeTests: number;
    limit: number;
}>;
export interface PaperAccessCheckResult {
    allowed: boolean;
    statusCode: number;
    code?: 'SUBSCRIPTION_REQUIRED' | 'FREE_LIMIT_REACHED' | 'GUEST_SESSION_REQUIRED' | 'EXPIRED_SESSION';
    message?: string;
    isSubscribed: boolean;
    freeTestsUsed?: string[];
    remainingFreeTests?: number;
}
/**
 * Atomically checks and consumes a free-test slot (if not already started)
 * for non-subscribed users/guests.
 */
export declare function authorizeAndConsumePaperAccess(params: {
    paperKey: string;
    isFreeSample: boolean;
    uid?: string;
    guestToken?: string | null;
    ip: string;
    consumeQuota?: boolean;
}): Promise<PaperAccessCheckResult>;
export declare function recordSubmittedAttempt(attemptId: string, uidOrSession: string, testId: string): Promise<{
    duplicate: boolean;
}>;
//# sourceMappingURL=free-test-session.d.ts.map