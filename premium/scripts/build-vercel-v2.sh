#!/bin/sh
set -eu
node scripts/check-retry-safety.mjs
node --test \
  tests/admin-invite.test.mjs \
  tests/admin-camera.test.mjs \
  tests/coaching-video-pilot.test.mjs \
  tests/coaching-planned-overlay.test.mjs \
  tests/jumolf-pause.test.mjs \
  tests/beta-welcome.test.mjs \
  tests/web-push.test.mjs \
  tests/admin-economics.test.mjs \
  tests/admin-hub.test.mjs \
  tests/admin-health.test.mjs \
  tests/admin-mobile.test.mjs \
  tests/community-window.test.mjs \
  tests/fluid-navigation.test.mjs \
  tests/pull-refresh.test.mjs \
  tests/profile-photo-ui.test.mjs \
  tests/field-ranks.test.mjs \
  tests/terrain-trial.test.mjs \
  tests/ops-departures.test.mjs \
  tests/ops-field-efficiency.test.mjs \
  tests/coaching-assistance.test.mjs \
  tests/ops-live-retry-protection.test.mjs \
  tests/retry-safety-gate.test.mjs \
  tests/business-conflicts.test.mjs \
  tests/ops-live-conflict-status.test.mjs \
  tests/ops-support.test.mjs \
  tests/ops-privacy.test.mjs \
  tests/backup-integrity.test.mjs \
  tests/gps-live-performance.test.mjs \
  tests/gps-continuity.test.mjs \
  tests/offline-recovery.test.mjs \
  tests/account-boundaries.test.mjs \
  tests/live-cost.test.mjs \
  tests/video-message-recovery.test.mjs
# Isolated Creator preview. Keep raster maps usable if the optional assets fail.
mkdir -p carto
if curl -fsSL --max-time 25 https://unpkg.com/maplibre-gl@5.23.0/dist/maplibre-gl.js -o carto/gl.js &&
   curl -fsSL --max-time 20 https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.1.3/leaflet-maplibre-gl.js -o carto/bridge.js &&
   curl -fsSL --max-time 20 https://unpkg.com/maplibre-gl@5.23.0/dist/maplibre-gl.css -o carto/gl.css &&
   curl -fsSL --max-time 20 https://tiles.openfreemap.org/styles/liberty -o carto/liberty.json; then
  echo "Vector assets ready"
else
  rm -f carto/liberty.json
fi
if [ "${VERCEL_ENV:-}" = preview ] && [ -f carto/liberty.json ]; then
 node tests/map-rotation.browser.cjs
fi
node scripts/build-offline-assets.mjs

if [ "${VERCEL_ENV:-}" = production ]; then rm -f admin-essai.html; fi
