"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateContentAsset = validateContentAsset;
const VALID_EXAMS = new Set(['upsc', 'uppsc', 'tgt', 'pgt']);
const FORBIDDEN_PATTERNS = [
    /instagram/i,
    /ig_reel/i,
    /guaranteed\s+selection/i,
    /100%\s+pass\s+guarantee/i,
    /official\s+cutoff\s+released/i,
];
/**
 * Validates a ContentAsset before it can transition to quality_checked, scheduled, or published.
 * Low-confidence or unverified assets are rejected from auto-publishing.
 */
function validateContentAsset(asset, existingHashes) {
    const reasons = [];
    if (!VALID_EXAMS.has(asset.exam)) {
        reasons.push(`Invalid exam category: ${asset.exam}`);
    }
    if (asset.platform === 'instagram') {
        reasons.push('Instagram platform is explicitly excluded');
    }
    if (asset.factualVerificationStatus !== 'verified_from_bank') {
        reasons.push(`Unverified factual status: ${asset.factualVerificationStatus}`);
    }
    if (!asset.sourceRef?.paperFilename || !asset.sourceRef?.questionId) {
        reasons.push('Missing verified source paper/question reference');
    }
    if (!asset.title || asset.title.trim().length < 5) {
        reasons.push('Title is too short or missing');
    }
    if (!asset.body || asset.body.trim().length < 15) {
        reasons.push('Body/script content is too short');
    }
    if (!asset.attribution?.landingUrl?.startsWith('https://astra.eryzalabs.cloud/')) {
        reasons.push('Invalid or missing campaign attribution URL');
    }
    if (!asset.attribution?.utm_source ||
        !asset.attribution?.utm_campaign ||
        !asset.attribution?.utm_content) {
        reasons.push('Missing required UTM attribution parameters');
    }
    const combinedText = `${asset.title} ${asset.body} ${asset.script?.explanation || ''}`;
    for (const pat of FORBIDDEN_PATTERNS) {
        if (pat.test(combinedText)) {
            reasons.push(`Policy check failed: matches forbidden pattern ${pat}`);
        }
    }
    if (asset.script) {
        if (!asset.script.hook || asset.script.hook.length < 5) {
            reasons.push('Video script missing opening hook');
        }
        if (!Array.isArray(asset.script.options) || asset.script.options.length < 2) {
            reasons.push('Video script missing answer options');
        }
        if (!asset.script.explanation || asset.script.explanation.trim().length < 10) {
            reasons.push('Video script missing verified explanation');
        }
    }
    if (existingHashes && existingHashes.has(asset.dedupeHash)) {
        reasons.push(`Duplicate content hash detected: ${asset.dedupeHash}`);
    }
    return { passed: reasons.length === 0, reasons };
}
//# sourceMappingURL=quality-control.js.map