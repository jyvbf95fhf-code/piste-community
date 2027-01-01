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
  tests/ops-observer-info.test.mjs \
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
  tests/map-release.test.mjs \
  tests/installed-notice.test.mjs \
  tests/production-gate.test.mjs \
  tests/coaching-session-exit-app.test.mjs \
  tests/screen-timer.test.mjs \
  tests/offline-shell.test.mjs \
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
# Preview toolbar changes index.html after build. Only production serves exact build bytes.
if [ "${VERCEL_ENV:-}" = production ]; then
  node scripts/build-offline-assets.mjs --deployment
else
  node scripts/build-offline-assets.mjs
fi

if [ "${VERCEL_ENV:-}" = production ]; then rm -f admin-essai.html; fi

if [ "${VERCEL_ENV:-}" = preview ]; then cp tests/satellite-preview.html satellite.html; cp tests/assistance-preview.html assistance.html; cp tests/gps-preview.html gps.html; else rm -f tests/assistance-preview.html tests/gps-preview.html; fi

if [ "${VERCEL_ENV:-}" = preview ] && [ -f assistance.html ]; then
node --input-type=module <<'JS'
import {chromium} from '@playwright/test';
import binary from '@sparticuz/chromium';
const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args});
try{
 const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(4000);
 page.on('pageerror',e=>console.log(e.message));
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='test.local'?r.fulfill({path:'.'+new URL(r.request().url()).pathname}):r.abort());
 {
  const pattern='https://data.geopf.fr/**';
  const levels=new Set();
  await page.route(pattern,r=>{
   const level=Number(new URL(r.request().url()).searchParams.get('TILEMATRIX'));
   levels.add(level);
   return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="'+(level===17?'red':'blue')+'"/></svg>'});
  });
  await page.goto('https://test.local/satellite.html');
  await page.waitForSelector('.leaflet-retina-pane img.leaflet-tile-loaded');
  if(!levels.has(17)||!levels.has(18))throw Error('Satellite levels missing');
  const inspect=async()=>{
   const image=(await page.screenshot()).toString('base64');
   return page.evaluate(async base64=>{
    const i=new Image();i.src='data:image/png;base64,'+base64;await i.decode();
    const c=document.createElement('canvas');c.width=i.width;c.height=i.height;
    const ctx=c.getContext('2d');ctx.drawImage(i,0,0);
    return [90,290].map(x=>ctx.getImageData(x,310,1,1).data[0]).join(',');
   },image);
  };
  if(await inspect()!=='255,0')throw Error('Satellite split');
  await page.locator('[data-pos="0"]').tap();
  if(await inspect()!=='0,0')throw Error('Satellite HD');
  await page.locator('[data-pos="100"]').tap();
  if(await inspect()!=='255,255')throw Error('Satellite original');
  await page.locator('[data-pos="50"]').tap();
  await page.locator('#plus').tap();
  await page.waitForSelector('img[src*="TILEMATRIX=19&"]');
  await page.locator('#site').selectOption({index:1});
  await page.locator('#trace').tap();
  await page.waitForSelector('.hd-ribbon',{state:'attached'});
  await page.unroute(pattern);
  console.log('Mobile satellite 17/18/19 split and HD OK');
 }
 await page.goto('https://test.local/assistance.html');
 const click=s=>page.locator(s).tap();
 for(const free of [true,false]){
  if(!free)await click('[data-assist=driverChoice]');
  await click('#join');
  if(free){
   await page.locator('dialog [data-assist=radius]').fill('37');
   await click('.da-confirm');
   await page.getByText(/37 m de chaque/).waitFor();
  }else await page.getByText('Réglages imposés').waitFor();
  await click('#start');
  await page.getByText('Réglages verrouillés').waitFor();
  await click('main>button');
  await page.getByText('Assistance utilisée').waitFor();
  await click('main>button');
 }
 console.log('Mobile assistance OK');
 const {checkMapRelease}=await import('./tests/map-release.browser.mjs');
 await checkMapRelease(page);
 await page.route(/^https:\/\/(?:tile.openstreetmap.org|data.geopf.fr)\//,r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'}));
 await page.clock.install();
 await page.goto('https://test.local/gps.html');
 await page.waitForSelector('[data-local-progress]');
 for(const role of ['driver','tracer']){
  await click('#'+role);await click('#run');
  await page.clock.runFor(9500);
  const local=await page.locator('[data-local-progress]').textContent();
  if(!local.includes('en attente')||await page.locator('[data-gps-distance]').textContent()==='0,00 km')throw Error('Local progress missing '+local);
  await page.clock.runFor(5500);
  const done=await page.locator('#count').textContent();
  if(done!=='195 / 195'||await page.locator('[data-local-progress]').textContent()!=='Synchronisé')throw Error('Catch up '+done);
  console.log('GPS mobile',role,local,done);
 }
}finally{await browser.close()}
JS
fi

# Require the two GitHub Actions runs for the exact production commit.
if [ "${VERCEL_ENV:-}" = production ]; then
 node scripts/verify-production.mjs
fi
