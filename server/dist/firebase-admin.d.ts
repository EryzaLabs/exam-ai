import { App } from 'firebase-admin/app';
import { Firestore } from 'firebase-admin/firestore';
export declare function getFirebaseAdmin(): App | null;
export declare function setFirestoreDisabledForTesting(disabled: boolean): void;
export declare function setLocalSubFileForTesting(filePath: string | null): void;
export declare function getFirestoreAdmin(): Firestore | null;
export declare function getLocalSubscriptions(): Record<string, any>;
export declare function saveLocalSubscription(uid: string, data: any): void;
/**
 * Backend function to write subscription status using Firebase Admin SDK.
 * Bypasses Firestore Security Rules completely.
 */
export declare function recordBackendSubscription({ uid, orderId, amount, currency, customerEmail, customerPhone, periodDays, planId, planName, subject, }: {
    uid: string;
    orderId: string;
    amount: number;
    currency?: string;
    customerEmail?: string;
    customerPhone?: string;
    periodDays?: number;
    planId?: string;
    planName?: string;
    subject?: string;
}): Promise<boolean>;
/**
 * Revokes an active subscription when an order is refunded or charged back,
 * only if the stored subscription belongs to the refunded orderId.
 */
export declare function revokeBackendSubscription(uid: string, orderId: string, reason?: string): Promise<boolean>;
//# sourceMappingURL=firebase-admin.d.ts.map