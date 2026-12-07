export type OrderLifecycleStatus = 'CREATED' | 'PAID' | 'FAILED' | 'REFUNDED';
export interface PaymentOrderRecord {
    orderId: string;
    uid: string;
    planId: string;
    planName: string;
    periodDays: number;
    expectedAmount: number;
    verifiedAmount?: number;
    currency: string;
    subject?: string;
    couponCode?: string;
    status: OrderLifecycleStatus;
    entitlementGranted: boolean;
    createdAt: string;
    paidAt?: string;
    updatedAt: string;
    refundReason?: string;
}
export declare function setOrdersFileForTesting(filePath: string | null): void;
export declare function withOrderLock<T>(orderId: string, fn: () => Promise<T>): Promise<T>;
export declare function createOrderRecord(record: Omit<PaymentOrderRecord, 'status' | 'entitlementGranted' | 'createdAt' | 'updatedAt'>): Promise<PaymentOrderRecord>;
export declare function getOrderRecord(orderId: string): Promise<PaymentOrderRecord | null>;
export interface ClaimGrantResult {
    claimed: boolean;
    alreadyProcessed: boolean;
    reason?: string;
    order?: PaymentOrderRecord;
}
/**
 * Atomically claims an order for entitlement grant.
 * Guarantees that concurrent or restarted /verify and /webhook calls
 * cannot grant duplicate entitlements for the same orderId.
 */
export declare function claimOrderForGrant(params: {
    orderId: string;
    paidAmount: number;
    currency?: string;
    fallbackUid?: string;
    fallbackPlanId?: string;
    fallbackPlanName?: string;
    fallbackPeriodDays?: number;
    fallbackSubject?: string;
}): Promise<ClaimGrantResult>;
export declare function markOrderRefundedOrFailed(orderId: string, status: 'REFUNDED' | 'FAILED', reason?: string): Promise<PaymentOrderRecord | null>;
export declare function getVerifiedRevenueSummary(cutoffMs: number): {
    verifiedPaidOrders: number;
    verifiedRevenueInr: number;
};
export declare function getCouponUsedCount(couponCode: string): number;
export declare function isCouponQuotaAvailable(couponCode: string, maxUsers?: number, uid?: string): boolean;
//# sourceMappingURL=payment-ledger.d.ts.map