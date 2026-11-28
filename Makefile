.PHONY: help android-release

help:
	@echo "Targets:"
	@echo "  make android-release  Build release APK and install on a connected device"

android-release:
	./scripts/android-release.sh
