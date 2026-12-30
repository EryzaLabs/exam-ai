#!/usr/bin/env bash
# Detects changes between HEAD and a base ref that require a new native Android AAB
# instead of an Expo OTA update.
set -euo pipefail

BASE_REF="${1:-HEAD~1}"
CHANGED_FILES=$(git diff --name-only "$BASE_REF" HEAD 2>/dev/null || true)

if [ -z "$CHANGED_FILES" ]; then
  echo "No changed files detected relative to $BASE_REF."
  exit 0
fi

NATIVE_HIT=0
while IFS= read -r file; do
  case "$file" in
    project/android/*|project/ios/*|project/app.json|project/app.config.*)
      echo "[NATIVE BUILD REQUIRED] $file"
      NATIVE_HIT=1
      ;;
    project/package.json|project/package-lock.json)
      echo "[REVIEW DEPENDENCIES] $file changed — verify no new native modules were added."
      NATIVE_HIT=1
      ;;
  esac
done <<< "$CHANGED_FILES"

if [ "$NATIVE_HIT" -eq 1 ]; then
  echo ""
  echo "RESULT: Native runtime changes detected. Build a new AAB and bump versionCode/runtimeVersion."
  echo "Do NOT push an incompatible JS bundle to an older native runtime."
  exit 2
fi

echo "RESULT: Safe for Expo OTA update (no native/manifest changes detected)."
exit 0
