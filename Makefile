# Mindgrift - Agent-ready Makefile
# verify-fast: <30s, 0 secrets, hermetic

.PHONY: verify-fast verify-rig build test clean

# Fast verification: build + test (<30s, no secrets)
verify-fast: build test

# Rig verification: full validation (currently same as verify-fast)
verify-rig: verify-fast

# Build step (no compilation needed for Chrome extension)
build:
	@echo "Build: no compilation step for manifest v3 extension"

# Run unit tests
test:
	node --test tests/manifest.test.js tests/landing.test.js

# Clean build artifacts
clean:
	@echo "Clean: nothing to clean"