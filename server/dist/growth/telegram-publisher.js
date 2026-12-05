"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTelegramConnectionStatus = getTelegramConnectionStatus;
exports.verifyTelegramPermissions = verifyTelegramPermissions;
exports.publishTelegramAsset = publishTelegramAsset;
const content_store_1 = require("./content-store");
const quality_control_1 = require("./quality-control");
function getTelegramConnectionStatus() {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const channelId = process.env.TELEGRAM_CHANNEL_ID;
    if (!token || !channelId) {
        return {
            connected: false,
            reason: 'Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHANNEL_ID in server/.env',
        };
    }
    return { connected: true };
}
async function verifyTelegramPermissions() {
    const conn = getTelegramConnectionStatus();
    if (!conn.connected)
        return { ok: false, error: conn.reason };
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const channelId = process.env.TELEGRAM_CHANNEL_ID;
    const meRes = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const meData = await meRes.json();
    if (!meData?.ok) {
        return { ok: false, error: meData?.description || 'Telegram getMe failed' };
    }
    const chatRes = await fetch(`https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(channelId)}`);
    const chatData = await chatRes.json();
    if (!chatData?.ok) {
        return { ok: false, error: chatData?.description || 'Telegram getChat failed' };
    }
    return { ok: true, botUsername: meData.result?.username };
}
async function publishTelegramAsset(asset, publishedHashes) {
    const conn = getTelegramConnectionStatus();
    if (!conn.connected) {
        (0, content_store_1.appendGrowthAudit)('telegram_publish_skipped', {
            contentId: asset.contentId,
            reason: conn.reason,
        });
        return { success: false, error: conn.reason };
    }
    if (publishedHashes.has(asset.dedupeHash)) {
        return { success: false, error: 'Duplicate Telegram post prevented' };
    }
    const qc = (0, quality_control_1.validateContentAsset)(asset);
    if (!qc.passed) {
        return { success: false, error: `QC failed: ${qc.reasons.join('; ')}` };
    }
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const channelId = process.env.TELEGRAM_CHANNEL_ID;
    try {
        let endpoint = 'sendMessage';
        let payload = {
            chat_id: channelId,
            text: `${asset.title}\n\n${asset.body}\n\nAttempt 2 Full Tests Free: ${asset.attribution.landingUrl}`,
            disable_web_page_preview: false,
        };
        if (asset.format === 'telegram_quiz' && asset.script && asset.script.options.length >= 2) {
            endpoint = 'sendPoll';
            payload = {
                chat_id: channelId,
                question: asset.script.question.slice(0, 300),
                options: asset.script.options.slice(0, 4).map((o) => o.slice(0, 100)),
                type: 'quiz',
                correct_option_id: asset.script.correctIndex,
                explanation: asset.script.explanation.slice(0, 200),
                is_anonymous: true,
            };
        }
        const res = await fetch(`https://api.telegram.org/bot${token}/${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!data?.ok) {
            throw new Error(data?.description || `Telegram API error (${res.status})`);
        }
        const msgId = String(data.result?.message_id || '');
        (0, content_store_1.appendGrowthAudit)('telegram_published', {
            contentId: asset.contentId,
            messageId: msgId,
            endpoint,
        });
        return { success: true, messageId: msgId };
    }
    catch (err) {
        (0, content_store_1.appendGrowthAudit)('telegram_publish_failed', {
            contentId: asset.contentId,
            error: err.message,
        });
        return { success: false, error: err.message };
    }
}
//# sourceMappingURL=telegram-publisher.js.map