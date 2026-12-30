/**
 * Google Play Integrity API — Monitor-Only Verification Helper.
 *
 * Enforcement defaults to 'monitor_only' so legitimate users (including
 * direct-distribution APK users or users experiencing transient Play failures)
 * are NEVER blocked or banned automatically.
 */
export type IntegrityMode = 'disabled' | 'monitor_only' | 'enforce';
export interface IntegrityCheckResult {
    checked: boolean;
    verdict: 'unconfigured' | 'missing_token' | 'monitor_logged' | 'skipped_non_play';
    mode: IntegrityMode;
}
export declare function getIntegrityMode(): IntegrityMode;
export declare function evaluatePlayIntegrityHeader(integrityToken: string | undefined, distributionMode: string | undefined): IntegrityCheckResult;
//# sourceMappingURL=play-integrity.d.ts.map