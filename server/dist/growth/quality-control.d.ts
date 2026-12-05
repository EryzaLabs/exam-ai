import { ContentAsset } from './content-store';
export interface QualityCheckResult {
    passed: boolean;
    reasons: string[];
}
/**
 * Validates a ContentAsset before it can transition to quality_checked, scheduled, or published.
 * Low-confidence or unverified assets are rejected from auto-publishing.
 */
export declare function validateContentAsset(asset: ContentAsset, existingHashes?: Set<string>): QualityCheckResult;
//# sourceMappingURL=quality-control.d.ts.map