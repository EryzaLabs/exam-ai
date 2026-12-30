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

export function getIntegrityMode(): IntegrityMode {
  const raw = String(process.env.PLAY_INTEGRITY_MODE || 'monitor_only').toLowerCase();
  if (raw === 'disabled' || raw === 'enforce') return raw;
  return 'monitor_only';
}

export function evaluatePlayIntegrityHeader(
  integrityToken: string | undefined,
  distributionMode: string | undefined
): IntegrityCheckResult {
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
