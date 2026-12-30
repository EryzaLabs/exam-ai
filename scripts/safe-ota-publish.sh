#!/usr/bin/env bash
# Safeguarded Expo OTA publisher for Astra Exam Prep.
# Refuses to publish if:
#   - app.json lacks a real EAS projectId or updates.url
#   - native/manifest changes are detected (run check-native-changes.sh)
#   - targeting play-production without explicit --confirm-production
set -euo pipefail

CHANNEL="${1:-}"
CONFIRM="${2:-}"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_JSON="$ROOT_DIR/project/app.json"

if [ -z "$CHANNEL" ]; then
  echo "Usage: $0 <direct-preview|play-production> [--confirm-production]"
  exit 1
fi

if [ "$CHANNEL" = "play-production" ] && [ "$CONFIRM" != "--confirm-production" ]; then
  echo "BLOCKED: Publishing to play-production requires --confirm-production."
  exit 1
fi

# 1. Verify native compatibility
"$ROOT_DIR/scripts/check-native-changes.sh" origin/main

# 2. Verify real EAS projectId and updates.url exist in app.json
if ! grep -q '"projectId"' "$APP_JSON" || ! grep -q 'u.expo.dev' "$APP_JSON"; then
  echo "BLOCKED: Real EAS projectId / updates.url not found in project/app.json."
  echo "Run: cd project && npx eas-cli@latest login && npx eas-cli@latest init && npx eas-cli@latest update:configure"
  exit 1
fi

# 3. Publish to the exact channel
echo "Publishing OTA update to channel: $CHANNEL"
cd "$ROOT_DIR/project"
npx eas-cli@latest update --channel "$CHANNEL" --message "Astra OTA ($CHANNEL) $(date -u +%Y-%m-%dT%H:%M:%SZ)"
