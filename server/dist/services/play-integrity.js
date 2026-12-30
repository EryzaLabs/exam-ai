"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getIntegrityMode = getIntegrityMode;
exports.evaluatePlayIntegrityHeader = evaluatePlayIntegrityHeader;
function getIntegrityMode() {
    const raw = String(process.env.PLAY_INTEGRITY_MODE || 'monitor_only').toLowerCase();
    if (raw === 'disabled' || raw === 'enforce')
        return raw;
    return 'monitor_only';
}
function evaluatePlayIntegrityHeader(integrityToken, distributionMode) {
    const mode = getIntegrityMode();
    if (mode === 'disabled') {
        return { checked: false, verdict: 'unconfigured', mode };
    }
    if (distributionMode === 'direct') {
        return { checked: false, verdict: 'skipped_non_play', mode };
    }
    if (!integrityToken) {
        return { checked: false, verdict: 'missing_token', mode };
    }
    // Full server-side decode requires Google Cloud Play Integrity API credentials
    return { checked: false, verdict: 'monitor_logged', mode };
}
//# sourceMappingURL=play-integrity.js.map