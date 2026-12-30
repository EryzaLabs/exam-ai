export interface DeviceTokenRecord {
    token: string;
    uid: string;
    platform: string;
    prefs?: Record<string, any>;
    updatedAt: string;
}
export interface NotificationCampaign {
    id: string;
    idempotencyKey?: string;
    titleEn: string;
    titleHi: string;
    bodyEn: string;
    bodyHi: string;
    category: string;
    route: string;
    imageUrl?: string;
    audience: {
        examId?: string;
        language?: string;
        subscription?: string;
    };
    timezone: string;
    scheduledAt?: string | null;
    status: 'draft' | 'scheduled' | 'sent' | 'cancelled' | 'dry_run';
    sentCount: number;
    createdBy?: string;
    createdAt: string;
}
export interface NotificationsStore {
    tokens: Record<string, DeviceTokenRecord>;
    campaigns: NotificationCampaign[];
}
export declare function isAllowedNotificationRoute(route?: string): boolean;
export declare function loadNotificationsStore(): NotificationsStore;
export declare function saveNotificationsStore(store: NotificationsStore): void;
//# sourceMappingURL=notifications-store.d.ts.map