import { BookCampaignConfig, BookEdition, BookEmailOutboxItem, BookReservation, BookStoreState } from './book-preorder-store';
export type BookEmailEventType = 'reservation_confirmed' | 'balance_due' | 'fully_paid_awaiting_print' | 'printing_confirmed' | 'dispatched' | 'refund_initiated' | 'refunded';
export declare function queueBookEmail(state: BookStoreState, params: {
    eventType: BookEmailEventType;
    reservation: BookReservation;
    edition: BookEdition;
    campaign: BookCampaignConfig;
    dedupeSuffix?: string;
    extra?: {
        refundAmountPaise?: number;
        refundId?: string;
        statusLink?: string;
    };
}): Promise<BookEmailOutboxItem | null>;
//# sourceMappingURL=book-mailer.d.ts.map