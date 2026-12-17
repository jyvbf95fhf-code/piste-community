#!/bin/sh
set -eu
node scripts/check-retry-safety.mjs
node --test \
  tests/ops-departures.test.mjs \
  tests/ops-field-efficiency.test.mjs \
  tests/coaching-assistance.test.mjs \
  tests/ops-live-retry-protection.test.mjs \
  tests/retry-safety-gate.test.mjs \
  tests/business-conflicts.test.mjs \
  tests/ops-live-conflict-status.test.mjs \
  tests/ops-privacy.test.mjs \
  tests/backup-integrity.test.mjs \
  tests/gps-live-performance.test.mjs \
  tests/gps-continuity.test.mjs \
  tests/offline-recovery.test.mjs \
  tests/account-boundaries.test.mjs \
  tests/live-cost.test.mjs \
  tests/video-message-recovery.test.mjs
node scripts/build-offline-assets.mjs
