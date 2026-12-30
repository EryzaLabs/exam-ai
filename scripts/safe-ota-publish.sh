#!/usr/bin/env bash
# Safeguarded flavor-aware Expo OTA publisher for Astra Exam Prep.
# Resolves the exact native runtimeVersion for each Gradle flavor:
#   direct-preview  -> ASTRA_FLAVOR=direct -> runtimeVersion=<version>-direct
#   play-production -> ASTRA_FLAVOR=play   -> runtimeVersion=<version>-play
set -euo pipefail

CHANNEL="${1:-}"
CONFIRM="${2:-}"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PROJECT_DIR="$ROOT_DIR/project"

if [ "$CHANNEL" = "direct-preview" ]; then
  export ASTRA_FLAVOR="direct"
elif [ "$CHANNEL" = "play-production" ]; then
  if [ "$CONFIRM" != "--confirm-production" ]; then
    echo "BLOCKED: Publishing to play-production requires --confirm-production."
    exit 1
  fi
  export ASTRA_FLAVOR="play"
else
  echo "Usage: $0 <direct-preview|play-production> [--confirm-production]"
  exit 1
fi

# 1. Verify native compatibility
"$ROOT_DIR/scripts/check-native-changes.sh" origin/main

# 2. Verify real EAS projectId and updates.url exist
if ! grep -q '"projectId"' "$PROJECT_DIR/app.json" || ! grep -q 'u.expo.dev' "$PROJECT_DIR/app.json"; then
  echo "BLOCKED: Real EAS projectId / updates.url not found in project/app.json."
  exit 1
fi

# 3. Print resolved flavor config (channel + runtimeVersion)
cd "$PROJECT_DIR"
RESOLVED=$(node -e 'const c = require("./app.config.js")(); console.log(JSON.stringify({ flavor: c.extra.flavor, channel: c.extra.otaChannel, runtimeVersion: c.runtimeVersion }));')
echo "Resolved OTA target: $RESOLVED"

# 4. Publish to the exact channel
npx eas-cli@latest update --channel "$CHANNEL" --message "Astra OTA ($CHANNEL) $(date -u +%Y-%m-%dT%H:%M:%SZ)"
