import { ContentAsset } from './content-store';
export interface TelegramConnectionStatus {
    connected: boolean;
    reason?: string;
}
export declare function getTelegramConnectionStatus(): TelegramConnectionStatus;
export declare function verifyTelegramPermissions(): Promise<{
    ok: boolean;
    botUsername?: string;
    error?: string;
}>;
export declare function publishTelegramAsset(asset: ContentAsset, publishedHashes: Set<string>): Promise<{
    success: boolean;
    messageId?: string;
    error?: string;
}>;
//# sourceMappingURL=telegram-publisher.d.ts.map