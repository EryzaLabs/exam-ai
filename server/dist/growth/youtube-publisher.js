"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getYouTubeConnectionStatus = getYouTubeConnectionStatus;
exports.publishYouTubeShort = publishYouTubeShort;
const fs_1 = __importDefault(require("fs"));
const content_store_1 = require("./content-store");
const quality_control_1 = require("./quality-control");
function getYouTubeConnectionStatus() {
    const clientId = process.env.YOUTUBE_CLIENT_ID;
    const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
    const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;
    if (!clientId || !clientSecret || !refreshToken) {
        return {
            connected: false,
            reason: 'Missing YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, or YOUTUBE_REFRESH_TOKEN in server/.env',
        };
    }
    return { connected: true };
}
async function fetchYouTubeAccessToken() {
    const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: process.env.YOUTUBE_CLIENT_ID || '',
            client_secret: process.env.YOUTUBE_CLIENT_SECRET || '',
            refresh_token: process.env.YOUTUBE_REFRESH_TOKEN || '',
            grant_type: 'refresh_token',
        }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
        throw new Error(data.error_description || 'Failed to obtain YouTube OAuth2 access token');
    }
    return data.access_token;
}
async function publishYouTubeShort(asset, videoFilePath) {
    const conn = getYouTubeConnectionStatus();
    if (!conn.connected) {
        (0, content_store_1.appendGrowthAudit)('youtube_publish_skipped', {
            contentId: asset.contentId,
            reason: conn.reason,
        });
        return { success: false, error: conn.reason };
    }
    const qc = (0, quality_control_1.validateContentAsset)(asset);
    if (!qc.passed) {
        return { success: false, error: `QC failed: ${qc.reasons.join('; ')}` };
    }
    if (!fs_1.default.existsSync(videoFilePath)) {
        return { success: false, error: `Video file not found: ${videoFilePath}` };
    }
    try {
        const accessToken = await fetchYouTubeAccessToken();
        const metadata = {
            snippet: {
                title: (asset.seo?.title || asset.title).slice(0, 100),
                description: asset.seo?.description || `${asset.body}\n\n${asset.attribution.landingUrl}`,
                tags: asset.seo?.tags || ['UPSC Principal', 'DSSSB', 'Astra Exam AI'],
                categoryId: '27', // Education
            },
            status: {
                privacyStatus: 'public',
                selfDeclaredMadeForKids: false,
            },
        };
        const initRes = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json; charset=UTF-8',
            },
            body: JSON.stringify(metadata),
        });
        if (!initRes.ok) {
            const errText = await initRes.text();
            throw new Error(`YouTube resumable init failed (${initRes.status}): ${errText}`);
        }
        const uploadUrl = initRes.headers.get('location');
        if (!uploadUrl) {
            throw new Error('YouTube API did not return resumable upload location');
        }
        const videoBuffer = fs_1.default.readFileSync(videoFilePath);
        const uploadRes = await fetch(uploadUrl, {
            method: 'PUT',
            headers: {
                'Content-Type': 'video/mp4',
                'Content-Length': String(videoBuffer.length),
            },
            body: videoBuffer,
        });
        const uploadData = await uploadRes.json();
        if (!uploadRes.ok || !uploadData.id) {
            throw new Error(uploadData?.error?.message || `YouTube upload failed (${uploadRes.status})`);
        }
        (0, content_store_1.appendGrowthAudit)('youtube_published', {
            contentId: asset.contentId,
            videoId: uploadData.id,
        });
        return { success: true, videoId: uploadData.id };
    }
    catch (err) {
        (0, content_store_1.appendGrowthAudit)('youtube_publish_failed', {
            contentId: asset.contentId,
            error: err.message,
        });
        return { success: false, error: err.message };
    }
}
//# sourceMappingURL=youtube-publisher.js.map