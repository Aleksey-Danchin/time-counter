#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export PATH="$ANDROID_HOME/platform-tools:$PATH"

if [[ ! -d "$ANDROID_HOME" ]]; then
	echo "Android SDK not found at: $ANDROID_HOME" >&2
	echo "Set ANDROID_HOME or install the SDK under ~/Android/Sdk" >&2
	exit 1
fi

npx expo run:android --device --variant release
