import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const origin='https://demo.piste.test';
const token='a'.repeat(43);
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const first=[48.2,7.7],second=[48.201,7.701],third=[48.202,7.702];
let frame={status:'waiting'},watches=0;
const gps=points=>({sessionId:'guest-demo',provenance:'device-geolocation',phase:'finished',distanceM:200,elapsedMs:3000,
 segments:[points.map(([latitude,longitude],index)=>({latitude,longitude,accuracy:5,timestamp:Date.now()-4000+index*1000}))]});
try{
 await page.clock.install();
 await page.route('https://api.open-meteo.com/**',r=>r.fulfill({json:{current:{time:Math.floor(Date.now()/1000),wind_speed_10m:14,wind_direction_10m:260}}}));
 await page.route('https://data.geopf.fr/**',r=>r.fulfill({status:200,contentType:'image/png',
  body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0y8AAAAASUVORK5CYII=','base64')}));
 await page.route(`${origin}/**`,async r=>{
  const request=r.request(),{pathname}=new URL(request.url());
  if(pathname==='/api/coaching-guest-demo'){
   assert.deepEqual(request.postDataJSON(),{action:'watch',token,format:'gps-tuples-v1',...(new URL(page.url()).searchParams.get('kind')==='ops'?{kind:'ops'}:{})});
   assert.equal(request.headers().authorization,undefined);
   watches++;return r.fulfill({json:frame});
  }
  if(pathname!=='/coaching-demo.html'&&!pathname.startsWith('/src/'))return r.abort();
  const contentType=pathname.endsWith('.html')?'text/html':pathname.endsWith('.css')?'text/css':'text/javascript';
  return r.fulfill({contentType,body:await readFile(new URL('..'+pathname,import.meta.url))});
 });
 await page.goto(`${origin}/coaching-demo.html#${token}`);
 await page.locator('.guest-stage').getByText('La séance va bientôt commencer',{exact:true}).waitFor();
 const waitRequests=watches;
 await page.clock.fastForward(7000);
 assert.equal(watches,waitRequests);
 frame={status:'live',phase:'PREPARATION',reference:[[first,third]]};
 await page.clock.fastForward(6000);
 await page.locator('.guest-stage').getByText('Le traceur va bientôt poser la piste',{exact:true}).waitFor();
 await page.locator('img.leaflet-tile[src*="ORTHOIMAGERY.ORTHOPHOTOS"]').first().waitFor({state:'attached'});
 assert.equal(await page.getByRole('button',{name:/Messages|Session|Météo/}).count(),0);
 assert.equal(await page.locator('.gps-endpoint-marker').count(),2);
 const map=await page.locator('[data-gps-map]').elementHandle();
 assert.ok((await map.boundingBox()).height>=835);
 const mapView=()=>page.evaluate(async()=>{
  const {mountedGpsMap}=await import('/src/coaching-gps-screen.mjs');
  const map=mountedGpsMap(document.querySelector('[data-gps-map]')).map;
  return {center:map.getCenter(),zoom:map.getZoom()};
 });
 const initial=await mapView();
 await page.getByRole('button',{name:'Zoom arrière',exact:true}).tap();
 await page.clock.runFor(450);
 assert.equal((await mapView()).zoom,initial.zoom-1);
 await page.getByRole('button',{name:'Zoom avant',exact:true}).tap();
 await page.clock.runFor(450);
 assert.equal((await mapView()).zoom,initial.zoom);
 const touch=await page.context().newCDPSession(page);
 const touchPoints=(left,right)=>[{x:left,y:480,id:0},{x:right,y:480,id:1}];
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:touchPoints(124,174)});
 for(const spread of [10,20,30,40]){
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:touchPoints(124-spread,174+spread)});
  await page.clock.runFor(35);
 }
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await page.clock.runFor(550);
 assert.ok((await mapView()).zoom>initial.zoom);
 const chosen=await mapView();
 frame={status:'live',phase:'LAYING',reference:[[first,third]],poseGps:gps([first,second])};
 await page.clock.fastForward(12500);
 await page.locator('.guest-stage').getByText('Le traceur pose la piste',{exact:true}).waitFor();
 await page.locator('.leaflet-gpsCorridor-pane path').first().waitFor({state:'attached'});
 assert.deepEqual(await mapView(),chosen);
 assert.equal(await page.locator('[data-gps-map]').evaluate((node,initial)=>node===initial,map),true);
 await page.getByRole('button',{name:'Recentrer sur la piste',exact:true}).tap();
 assert.equal((await mapView()).zoom,initial.zoom);
 frame={...frame,phase:'SEARCH_RUNNING',searchGps:gps([first,second]),trackingState:'paused',searchActiveMs:12000,pauseMs:4000,trackAgeAtSearchStart:305};
 await page.clock.fastForward(5100);
 await page.locator('.guest-stage').getByText('Recherche en pause',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-active]').textContent(),'0 min 12 s');
 assert.equal(await page.locator('[data-track-age] dd').textContent(),'5 min');
 await page.clock.runFor(2100);
 assert.equal(await page.locator('[data-active]').textContent(),'0 min 12 s');
 assert.notEqual(await page.locator('[data-pause]').textContent(),'0 min 04 s');
 frame={status:'finished',recapUntil:Date.now()+600000,distanceM:240,activeMs:12000,pauseMs:4000,weather:{temperature_c:13,wind_speed_kmh:14}};
 await page.clock.fastForward(5100);
 await page.getByRole('heading',{name:'Séance terminée'}).waitFor();
 await page.getByText('240 m',{exact:true}).waitFor();
 await page.getByText('13 °C · Vent 14 km/h',{exact:true}).waitFor();
 const endRequests=watches;
 await page.clock.fastForward(18000);
 assert.equal(watches,endRequests);
 frame={status:'live',phase:'SEARCH_RUNNING',blind:true,searchGps:gps([first,second]),searchActiveMs:12000,pauseMs:4000};
 await page.reload();
 await page.locator('.guest-stage').getByText('Le chien suit la piste',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-legend-corridor]').isVisible(),false);
 assert.equal(await page.locator('[data-track-age]').isVisible(),false);
 assert.equal(await page.locator('.leaflet-gpsCorridor-pane path').count(),0);
 frame={status:'live',kind:'ops',phase:'SEARCH_RUNNING',searchGps:gps([first,second]),pauseMs:1500,pauseEstimated:true};
 await page.goto(`${origin}/coaching-demo.html?kind=ops#${token}`);
 await page.getByRole('button',{name:'Recentrer sur la piste',exact:true}).waitFor();
 assert.equal(await page.locator('[data-approximate]').isVisible(),true);
 assert.equal(await page.locator('[data-legend-pose]').isVisible(),false);
 console.log('Guest page: satellite, mobile pinch, live framing, pause clocks, modes and final recap checked.');
}finally{
 await browser.close();
}
