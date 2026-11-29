.PHONY: help up android-release

help:
	@echo "Targets:"
	@echo "  make up               Start Expo Metro with --localhost"
	@echo "  make android-release  Build release APK and install on a connected device"

up:
	npx expo start --localhost

android-release:
	./scripts/android-release.sh
