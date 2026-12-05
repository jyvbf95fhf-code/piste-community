import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const origin='https://demo.piste.test';
const token='a'.repeat(43);
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
let frame={status:'waiting'};
let watches=0;
let rendererRequests=0;
let failMap=false;
try{
 await page.clock.install();
 await page.route('https://api.open-meteo.com/**',route=>route.fulfill({json:{current:{time:Math.floor(Date.now()/1000),wind_speed_10m:14,wind_direction_10m:260}}}));
 await page.route('https://data.geopf.fr/**',route=>route.fulfill({status:200,contentType:'image/png',
  body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0y8AAAAASUVORK5CYII=','base64')}));
 await page.route(`${origin}/**`,async route=>{
  const request=route.request(),pathname=new URL(request.url()).pathname;
  if(pathname==='/api/coaching-guest-demo'){
   assert.deepEqual(request.postDataJSON(),{action:'watch',token,...(new URL(page.url()).searchParams.get('kind')==='ops'?{kind:'ops'}:{})});
   assert.equal(request.headers().authorization,undefined);
   watches++;
   return route.fulfill({json:frame});
  }
  if(pathname==='/src/coaching-shared-cockpit.mjs'){
   rendererRequests++;
   if(failMap)return route.abort();
  }
  if(pathname!=='/coaching-demo.html'&&!pathname.startsWith('/src/'))return route.abort();
  const type=pathname.endsWith('.html')?'text/html':pathname.endsWith('.css')?'text/css':'text/javascript';
  return route.fulfill({contentType:type,body:await readFile(new URL('..'+pathname,import.meta.url))});
 });
 await page.goto(`${origin}/coaching-demo.html#${token}`);
 await page.getByText('En attente du début de la séance.',{exact:false}).waitFor();
 assert.equal(await page.locator('[data-gps-map]').count(),0);
 assert.equal(rendererRequests,0);
 const first=[48.2,7.7],second=[48.201,7.701],third=[48.202,7.702];
 const lastTime=Date.now()-4000;
 const gps=points=>({sessionId:'guest-demo',provenance:'device-geolocation',phase:'finished',distanceM:200,elapsedMs:3000,
  segments:[points.map(([latitude,longitude],index)=>({latitude,longitude,accuracy:5,timestamp:lastTime+index*1000}))]});
 frame={status:'live',phase:'PREPARATION',referenceProposed:true,reference:[[first,third]],pose:[],search:[]};
 await page.clock.fastForward(5100);
 await page.getByText('Tracé proposé',{exact:true}).waitFor();
 await page.locator('img.leaflet-tile[src*="ORTHOIMAGERY.ORTHOPHOTOS"]').first().waitFor({state:'attached'});
 assert.equal(await page.getByRole('button',{name:'Session',exact:false}).isDisabled(),true);
 assert.equal(await page.getByRole('button',{name:'Couloir olfactif',exact:false}).isDisabled(),true);
 assert.equal(await page.locator('.gps-endpoint-marker').count(),2);
 const map=await page.locator('[data-gps-map]').elementHandle();
 assert.ok((await map.boundingBox()).height>=835);
 const mapView=()=>page.evaluate(async()=>{
  const {mountedGpsMap}=await import('/src/coaching-gps-screen.mjs');
  const map=mountedGpsMap(document.querySelector('[data-gps-map]')).map;
  return {center:map.getCenter(),zoom:map.getZoom(),touch:map.touchZoom.enabled(),drag:map.dragging.enabled()};
 });
 const initialView=await mapView();
 assert.equal(initialView.touch,true);
 assert.equal(initialView.drag,true);
 await page.getByRole('button',{name:'Zoom arrière',exact:true}).tap();
 await page.clock.runFor(450);
 assert.equal((await mapView()).zoom,initialView.zoom-1);
 await page.getByRole('button',{name:'Zoom avant',exact:true}).tap();
 await page.clock.runFor(450);
 assert.equal((await mapView()).zoom,initialView.zoom);
 const beforeDrag=await mapView();
 await page.mouse.move(110,390);
 await page.mouse.down();
 await page.mouse.move(180,420,{steps:10});
 await page.mouse.up();
 await page.clock.runFor(750);
 assert.notDeepEqual((await mapView()).center,beforeDrag.center);
 const touch=await page.context().newCDPSession(page);
 const touchPoints=(left,right)=>[{x:left,y:480,id:0},{x:right,y:480,id:1}];
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:touchPoints(124,174)});
 for(const spread of [10,20,30,40]){
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:touchPoints(124-spread,174+spread)});
  await page.clock.runFor(35);
 }
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await page.clock.runFor(550);
 const chosenView=await mapView();
 assert.ok(chosenView.zoom>beforeDrag.zoom);

 frame={status:'live',phase:'LAYING',reference:[[first,third]],poseGps:gps([first,second]),search:[]};
 await page.clock.fastForward(5100);
 await page.getByText('Pose en cours',{exact:false}).first().waitFor();
 await page.locator('.leaflet-gpsCorridor-pane path').first().waitFor({state:'attached'});
 assert.ok(await page.locator('.leaflet-overlay-pane path[stroke="#63ff70"]').count()>=1);
 assert.ok(await page.locator('.leaflet-overlay-pane path[stroke="#ff405d"]').count()>=1);
 frame={...frame,phase:'SEARCH_RUNNING',searchGps:gps([first,second])};
 await page.clock.fastForward(5100);
 await page.getByText('Recherche en cours',{exact:false}).first().waitFor();
 assert.equal(await page.locator('[data-gps-map]').evaluate((node,initial)=>node===initial,map),true);
 assert.ok(await page.locator('.leaflet-overlay-pane path[stroke="#62c6e5"]').count()>=1);
 assert.equal(await page.locator('form,video').count(),0);
 assert.equal(await page.getByRole('button',{name:'Caméra',exact:true}).isDisabled(),true);
 assert.deepEqual(await mapView(),chosenView);
 assert.deepEqual(await page.locator('button:not(:disabled)').evaluateAll(buttons=>buttons.map(button=>button.getAttribute('aria-label'))),['Recentrer sur la piste']);
 await page.getByRole('button',{name:'Recentrer sur la piste',exact:true}).tap();
 const recentered=await mapView();
 assert.equal(recentered.zoom,initialView.zoom);
 assert.ok(Math.abs(recentered.center.lat-initialView.center.lat)<0.00002);
 assert.ok(Math.abs(recentered.center.lng-initialView.center.lng)<0.00002);
 frame={status:'closed'};
 await page.clock.fastForward(5100);
 await page.getByText('La démonstration est terminée ou ce lien est fermé.',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-gps-map]').count(),0);
 const requestsAtEnd=watches;
 await page.clock.fastForward(18000);
 assert.equal(watches,requestsAtEnd);

 const distant=[48.56,7.7];
 frame={status:'live',phase:'TRACK_FINISHED',reference:[[first,third]],poseGps:gps([distant]),search:[]};
 await page.reload();
 await page.getByText('Tracé intégré · Parcours prévu',{exact:true}).waitFor();
 const zoom=await page.locator('img.leaflet-tile').first().evaluate(tile=>Number(new URL(tile.src).searchParams.get('TILEMATRIX')));
 assert.ok(zoom>=16,`A distant pose must not zoom away from the planned course (zoom ${zoom})`);
 assert.equal(await page.getByRole('button',{name:'Recentrer sur la piste',exact:true}).isEnabled(),true);
 assert.equal(await page.locator('.leaflet-control-zoom').count(),1);

 failMap=true;
 await page.reload();
 await page.getByText('Séance reçue, mais la carte est momentanément indisponible.',{exact:true}).waitFor();
 failMap=false;
 await page.getByRole('button',{name:'Recharger la démo'}).click();
 await page.getByText('Tracé intégré · Parcours prévu',{exact:true}).waitFor();

 frame={status:'live',kind:'ops',phase:'SEARCH_RUNNING',searchGps:gps([first,second])};
 await page.goto(`${origin}/coaching-demo.html?kind=ops#${token}`);
 await page.getByText('LIVE · OPS',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Recentrer sur la piste',exact:true}).isEnabled(),true);
 assert.equal(await page.locator('[data-gps-corridor-allowed="false"]').count(),1);
 assert.ok(await page.locator('.leaflet-overlay-pane path[stroke="#62c6e5"]').count()>=1);

 const owner=await browser.newPage();
 const productionOrigin='https://piste-community-v2-premium.vercel.app';
 const actions=[];
 await owner.route(`${productionOrigin}/**`,async route=>{
  const {pathname}=new URL(route.request().url());
  if(pathname==='/api/coaching-guest-demo'){
   const body=route.request().postDataJSON();
   assert.equal(route.request().headers().authorization,'Bearer owner-fixture');
   actions.push(body);
   return route.fulfill({json:body.action==='create'?{token,expiresAt:'2026-12-05T12:00:00Z'}:{status:'inactive'}});
  }
  if(['/src/coaching-guest-demo-controls.mjs','/src/ops-guest-demo-access.mjs'].includes(pathname))return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+pathname,import.meta.url))});
  return route.fulfill({contentType:'text/html',body:'<main><section><header class="session-panel-heading"><h2>Session</h2></header></section></main>'});
 });
 await owner.goto(`${productionOrigin}/new-session?demo_access=unexpected-preview-link`);
 await owner.evaluate(async()=>{
  const {createCoachingGuestDemoControls}=await import('/src/coaching-guest-demo-controls.mjs');
  const controls=createCoachingGuestDemoControls({getAccessToken:async()=> 'owner-fixture'});
  const sheet=document.querySelector('main > section');
  const profile={id:'owner',admin_role:'owner_admin'};
  const session={id:'created-session',ownerId:'owner',role:'coach',mode:'normal',traceType:'prepared'};
  controls.mount(sheet,profile,null);
  if(sheet.querySelector('.coaching-guest-demo-controls'))throw Error('Link creation exposed in wizard');
  controls.mount(sheet,{id:'owner'},session);
  if(sheet.querySelector('.coaching-guest-demo-controls'))throw Error('Link creation exposed to a non-admin');
  controls.mount(null,profile,session);
  if(sheet.querySelector('.coaching-guest-demo-controls'))throw Error('Link creation exposed outside Session');
  controls.mount(sheet,{id:'owner',admin_role:'readonly_admin'},session);
  if(sheet.querySelector('.coaching-guest-demo-controls'))throw Error('Link creation exposed to a read-only admin');
  controls.mount(sheet,profile,{...session,ownerId:'another-organizer',role:'driver'});
  if(sheet.querySelector('.coaching-guest-demo-controls'))throw Error('Link creation exposed on another organizer’s session');
  for(const role of ['coach','traceur','driver']){
   controls.mount(sheet,{...profile,admin_role:role==='driver'?'admin':'owner_admin'},{...session,role});
   if(!sheet.querySelector('.coaching-guest-demo-controls'))throw Error('Link controls missing for '+role);
  }
 });
 await owner.getByRole('button',{name:'Créer le lien invité',exact:true}).click();
 await owner.getByText('Lien actif pour cette séance.',{exact:true}).waitFor();
 const link=new URL(await owner.getByRole('link',{name:'Ouvrir le lien invité'}).getAttribute('href'));
 assert.equal(link.origin,productionOrigin);
 assert.equal(link.search,'');
 assert.equal(link.hash,'#'+token);
 assert.deepEqual(actions,[{action:'status',sessionId:'created-session'},{action:'create',sessionId:'created-session'}]);
 await owner.evaluate(async()=>{
  const {createCoachingGuestDemoControls}=await import('/src/coaching-guest-demo-controls.mjs');
  const {OPS_GUEST_DEMO_OWNER_ID}=await import('/src/ops-guest-demo-access.mjs');
  const controls=createCoachingGuestDemoControls({getAccessToken:async()=> 'owner-fixture'});
  const profile={id:OPS_GUEST_DEMO_OWNER_ID,admin_role:'owner_admin'};
  const session={id:'joined-session',ownerId:'another-organizer',role:'traceur',mode:'normal',traceType:'direct'};
  controls.mount(document.querySelector('main > section'),profile,session);
 });
 await owner.getByRole('button',{name:'Créer le lien invité',exact:true}).last().click();
 await owner.getByText('Lien actif pour cette séance.',{exact:true}).last().waitFor();
 assert.deepEqual(actions.slice(-2),[{action:'status',sessionId:'joined-session'},{action:'create',sessionId:'joined-session'}]);
 console.log('The administrator explicitly creates a guest link inside the selected Coaching session.');
}finally{
 await browser.close();
}
