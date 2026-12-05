"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getWhatsAppConnectionStatus = getWhatsAppConnectionStatus;
exports.recordWhatsAppOptIn = recordWhatsAppOptIn;
exports.recordWhatsAppOptOut = recordWhatsAppOptOut;
exports.sendWhatsAppTemplateMessage = sendWhatsAppTemplateMessage;
const content_store_1 = require("./content-store");
function getWhatsAppConnectionStatus() {
    const token = process.env.WHATSAPP_CLOUD_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneNumberId) {
        return {
            connected: false,
            reason: 'Missing WHATSAPP_CLOUD_TOKEN or WHATSAPP_PHONE_NUMBER_ID in server/.env',
        };
    }
    return { connected: true };
}
function normalizeE164(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length === 10)
        return `+91${digits}`;
    if (digits.length >= 11 && digits.length <= 15)
        return `+${digits}`;
    return null;
}
function maskPhone(e164) {
    return e164.slice(0, 4) + '******' + e164.slice(-2);
}
/**
 * Records explicit user opt-in consent with timestamp & source.
 */
function recordWhatsAppOptIn(phone, consentSource) {
    const e164 = normalizeE164(phone);
    if (!e164) {
        return { success: false, error: 'Valid phone number required' };
    }
    const store = (0, content_store_1.loadWhatsAppConsents)();
    store[e164] = {
        phoneE164: e164,
        maskedPhone: maskPhone(e164),
        optedIn: true,
        optedInAt: new Date().toISOString(),
        consentSource,
    };
    (0, content_store_1.saveWhatsAppConsents)(store);
    (0, content_store_1.appendGrowthAudit)('whatsapp_opt_in', { maskedPhone: maskPhone(e164), consentSource });
    return { success: true, maskedPhone: maskPhone(e164) };
}
function recordWhatsAppOptOut(phone) {
    const e164 = normalizeE164(phone);
    if (!e164)
        return { success: false };
    const store = (0, content_store_1.loadWhatsAppConsents)();
    if (store[e164]) {
        store[e164].optedIn = false;
        store[e164].unsubscribedAt = new Date().toISOString();
        (0, content_store_1.saveWhatsAppConsents)(store);
        (0, content_store_1.appendGrowthAudit)('whatsapp_opt_out', { maskedPhone: maskPhone(e164) });
    }
    return { success: true };
}
/**
 * Sends an approved template message ONLY to explicitly opted-in contacts.
 */
async function sendWhatsAppTemplateMessage(params) {
    const conn = getWhatsAppConnectionStatus();
    if (!conn.connected) {
        return { success: false, error: conn.reason };
    }
    const e164 = normalizeE164(params.phone);
    if (!e164)
        return { success: false, error: 'Invalid phone number' };
    const store = (0, content_store_1.loadWhatsAppConsents)();
    const consent = store[e164];
    if (!consent || !consent.optedIn || consent.unsubscribedAt) {
        return {
            success: false,
            error: 'Recipient has not explicitly opted in or has unsubscribed',
        };
    }
    const token = process.env.WHATSAPP_CLOUD_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    try {
        const res = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: e164.replace(/^\+/, ''),
                type: 'template',
                template: {
                    name: params.templateName,
                    language: { code: params.languageCode || 'en' },
                    components: params.bodyParams?.length
                        ? [
                            {
                                type: 'body',
                                parameters: params.bodyParams.map((text) => ({ type: 'text', text })),
                            },
                        ]
                        : undefined,
                },
            }),
        });
        const data = await res.json();
        const messageId = data?.messages?.[0]?.id;
        if (!res.ok || !messageId) {
            throw new Error(data?.error?.message || `WhatsApp Cloud API error (${res.status})`);
        }
        (0, content_store_1.appendGrowthAudit)('whatsapp_template_sent', {
            maskedPhone: consent.maskedPhone,
            templateName: params.templateName,
            messageId,
        });
        return { success: true, messageId };
    }
    catch (err) {
        (0, content_store_1.appendGrowthAudit)('whatsapp_send_failed', {
            maskedPhone: consent.maskedPhone,
            error: err.message,
        });
        return { success: false, error: err.message };
    }
}
//# sourceMappingURL=whatsapp-publisher.js.map