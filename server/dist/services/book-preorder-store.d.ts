export type ThresholdScope = 'per_edition' | 'combined';
export type CampaignStatus = 'draft_preview' | 'open_for_reservations' | 'balance_collection_open' | 'awaiting_print_decision' | 'printing_confirmed' | 'dispatched' | 'cancelled_refunding' | 'closed_unsuccessful';
export type ReservationStatus = 'awaiting_payment' | 'reservation_confirmed' | 'balance_due' | 'fully_paid_awaiting_print' | 'printing_confirmed' | 'dispatched' | 'cancelled_by_customer' | 'expired_unpaid_balance' | 'refund_initiated' | 'refunded' | 'refund_needs_review';
export declare const CUSTOMER_STATUS_LABELS: Record<ReservationStatus, {
    en: string;
    hi: string;
}>;
export interface ShippingPinRule {
    prefix: string;
    label: string;
    shippingPaise: number;
}
export interface BookCampaignConfig {
    id: string;
    version: number;
    status: CampaignStatus;
    previewMode: boolean;
    sandboxMode: boolean;
    livePaymentsEnabled: boolean;
    thresholdScope: ThresholdScope;
    scopeApproved: boolean;
    termsApproved: boolean;
    bookPricePaise: number;
    depositPaise: number;
    balancePaise: number;
    reservationTarget: number;
    fullyPaidTarget: number;
    reservationDeadlineIst: string | null;
    balanceDeadlineIst: string | null;
    cancellationCutoffIst: string | null;
    shippingCoverage: string | null;
    shippingMode: 'flat' | 'pin_based';
    shippingFlatPaise: number;
    shippingPinRules: ShippingPinRule[];
    refundInitiationWindow: string | null;
    processorArrivalGuidance: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    createdAt: string;
    updatedAt: string;
}
export interface BookEdition {
    sku: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';
    campaignId: string;
    slug: 'english' | 'hindi';
    editionCode: 'EN' | 'HI';
    titleEn: string;
    titleHi: string;
    subtitleEn: string;
    subtitleHi: string;
    editionLabelEn: string;
    editionLabelHi: string;
    status: CampaignStatus;
    coverImagePath: string;
    samplePdfUrl: string | null;
    pageCount: number | null;
    deliveryEstimate: string | null;
    printingConfirmedAt: string | null;
    printingConfirmedBy: string | null;
    updatedAt: string;
}
export interface ShippingAddress {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pinCode: string;
}
export interface BookOrderItem {
    sku: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';
    quantity: number;
    bookPricePaise: number;
    depositPaise: number;
    balancePaise: number;
}
export interface BookReservation {
    id: string;
    campaignId: string;
    sku: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';
    quantity: number;
    items?: BookOrderItem[];
    uid: string | null;
    email: string;
    emailVerified: boolean;
    buyerName: string;
    phone: string;
    shippingAddress: ShippingAddress;
    pinCode: string;
    shippingPaise: number;
    bookPricePaise: number;
    depositPaise: number;
    balancePaise: number;
    totalPaidPaise: number;
    depositPaidPaise: number;
    balancePaidPaise: number;
    status: ReservationStatus;
    termsSnapshot: {
        version: number;
        acceptedAt: string;
        thresholdScope: ThresholdScope;
        bookPricePaise: number;
        depositPaise: number;
        balancePaise: number;
        shippingPaise: number;
        reservationTarget: number;
        fullyPaidTarget: number;
        reservationDeadlineIst: string | null;
        balanceDeadlineIst: string | null;
        cancellationCutoffIst: string | null;
        refundInitiationWindow: string | null;
    };
    trackingNumber: string | null;
    courierName: string | null;
    dispatchedAt: string | null;
    createdAt: string;
    updatedAt: string;
}
export interface BookPaymentRecord {
    id: string;
    reservationId: string;
    sku: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';
    stage: 'deposit' | 'balance';
    gateway: 'razorpay';
    gatewayOrderId: string;
    gatewayPaymentId: string | null;
    amountPaise: number;
    currency: 'INR';
    status: 'created' | 'captured' | 'failed' | 'refund_pending' | 'refunded';
    ineligibleReason: string | null;
    capturedAt: string | null;
    createdAt: string;
    updatedAt: string;
}
export interface BookRefundRecord {
    id: string;
    reservationId: string;
    paymentId: string;
    gatewayPaymentId: string;
    gatewayRefundId: string | null;
    amountPaise: number;
    reason: string;
    status: 'initiated' | 'processed' | 'failed' | 'needs_review';
    attempts: number;
    lastError: string | null;
    processedAt: string | null;
    createdAt: string;
    updatedAt: string;
}
export interface BookAuditLog {
    id: string;
    actorUid: string;
    actorEmail: string | null;
    action: string;
    targetId: string;
    details: Record<string, any>;
    createdAt: string;
}
export interface BookEmailOutboxItem {
    dedupeKey: string;
    reservationId: string;
    eventType: string;
    toEmail: string;
    subject: string;
    bodyText: string;
    status: 'queued_sandbox' | 'sent' | 'failed';
    createdAt: string;
}
export interface BookStoreState {
    campaign: BookCampaignConfig;
    editions: Record<string, BookEdition>;
    reservations: Record<string, BookReservation>;
    payments: Record<string, BookPaymentRecord>;
    refunds: Record<string, BookRefundRecord>;
    webhookEvents: Record<string, {
        eventId: string;
        eventType: string;
        receivedAt: string;
    }>;
    auditLogs: BookAuditLog[];
    emailOutbox: Record<string, BookEmailOutboxItem>;
}
export declare function setBookStoreFileForTesting(filePath: string | null): void;
export declare function createInitialBookStore(): BookStoreState;
export declare function loadBookStore(): BookStoreState;
export declare function saveBookStore(state: BookStoreState): void;
export declare function withBookLock<T>(key: string, fn: () => Promise<T>): Promise<T>;
export declare function syncBookEntityToFirestore(collectionName: string, docId: string, data: any): Promise<void>;
export declare function calculateShippingPaise(campaign: BookCampaignConfig, pinCode?: string): number;
export declare function isCheckoutAllowedForCampaign(campaign: BookCampaignConfig): {
    allowed: boolean;
    reason?: string;
    unconfirmedTerms: string[];
};
export declare function computeEditionCounts(state: BookStoreState, sku: string): {
    paidReservations: number;
    fullyPaidCopies: number;
};
export declare function computeCampaignCounts(state: BookStoreState): {
    'ASTRA-PRINCIPAL-EN': {
        paidReservations: number;
        fullyPaidCopies: number;
    };
    'ASTRA-PRINCIPAL-HI': {
        paidReservations: number;
        fullyPaidCopies: number;
    };
    combined: {
        paidReservations: number;
        fullyPaidCopies: number;
    };
};
export declare function hasAnyPaidReservations(state: BookStoreState): boolean;
export declare function signGuestOrderToken(reservationId: string, email: string, ttlSeconds?: number): string;
export declare function verifyGuestOrderToken(token: string): {
    valid: true;
    reservationId: string;
    email: string;
} | {
    valid: false;
    reason: string;
};
export declare function appendBookAuditLog(state: BookStoreState, actorUid: string, actorEmail: string | null, action: string, targetId: string, details: Record<string, any>): BookAuditLog;
//# sourceMappingURL=book-preorder-store.d.ts.map