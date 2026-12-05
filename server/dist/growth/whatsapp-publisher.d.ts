export interface WhatsAppConnectionStatus {
    connected: boolean;
    reason?: string;
}
export declare function getWhatsAppConnectionStatus(): WhatsAppConnectionStatus;
/**
 * Records explicit user opt-in consent with timestamp & source.
 */
export declare function recordWhatsAppOptIn(phone: string, consentSource: string): {
    success: boolean;
    maskedPhone?: string;
    error?: string;
};
export declare function recordWhatsAppOptOut(phone: string): {
    success: boolean;
};
/**
 * Sends an approved template message ONLY to explicitly opted-in contacts.
 */
export declare function sendWhatsAppTemplateMessage(params: {
    phone: string;
    templateName: string;
    languageCode?: string;
    bodyParams?: string[];
}): Promise<{
    success: boolean;
    messageId?: string;
    error?: string;
}>;
//# sourceMappingURL=whatsapp-publisher.d.ts.map