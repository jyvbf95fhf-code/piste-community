import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const origin='https://demo.piste.test';
const token='a'.repeat(43);
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
let frame={status:'waiting'};
let watches=0;
try{
 await page.clock.install();
 await page.route('https://api.open-meteo.com/**',route=>route.fulfill({json:{current:{time:Math.floor(Date.now()/1000),wind_speed_10m:14,wind_direction_10m:260}}}));
 await page.route('https://data.geopf.fr/**',route=>route.fulfill({status:200,contentType:'image/png',
  body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0y8AAAAASUVORK5CYII=','base64')}));
 await page.route(`${origin}/**`,async route=>{
  const request=route.request(),pathname=new URL(request.url()).pathname;
  if(pathname==='/api/coaching-guest-demo'){
   assert.deepEqual(request.postDataJSON(),{action:'watch',token});
   assert.equal(request.headers().authorization,undefined);
   watches++;
   return route.fulfill({json:frame});
  }
  if(pathname!=='/coaching-demo.html'&&!pathname.startsWith('/src/'))return route.abort();
  const type=pathname.endsWith('.html')?'text/html':pathname.endsWith('.css')?'text/css':'text/javascript';
  return route.fulfill({contentType:type,body:await readFile(new URL('..'+pathname,import.meta.url))});
 });
 await page.goto(`${origin}/coaching-demo.html#${token}`);
 await page.getByText('En attente du début de la séance.',{exact:false}).waitFor();
 assert.equal(await page.locator('[data-gps-map]').count(),0);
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
 assert.equal(await page.locator('button:not(:disabled)').count(),0);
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
 assert.equal(await page.getByRole('button',{name:'Recentrer sur ma position',exact:true}).isDisabled(),true);
 assert.equal(await page.locator('.leaflet-control-zoom').count(),0);

 const owner=await browser.newPage();
 const actions=[];
 await owner.route(`${origin}/**`,async route=>{
  const {pathname}=new URL(route.request().url());
  if(pathname==='/api/coaching-guest-demo'){
   const body=route.request().postDataJSON();
   assert.equal(route.request().headers().authorization,'Bearer owner-fixture');
   actions.push(body);
   return route.fulfill({json:{status:body.action==='attach'?'attached':'waiting'}});
  }
  if(pathname==='/src/coaching-guest-demo-controls.mjs')return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+pathname,import.meta.url))});
  return route.fulfill({contentType:'text/html',body:'<main><button data-coaching="create">Créer la session</button></main>'});
 });
 await owner.goto(`${origin}/new-session?demo=1`);
 await owner.evaluate(async()=>{
  const {createCoachingGuestDemoControls}=await import('/src/coaching-guest-demo-controls.mjs');
  const controls=createCoachingGuestDemoControls({getAccessToken:async()=> 'owner-fixture'});
  controls.mount(document.querySelector('main'),{id:'owner',admin_role:'owner_admin'},null);
  document.querySelector('[data-coaching="create"]').addEventListener('click',()=>void controls.linkOnCreate('created-session'));
 });
 await owner.getByText('Lien prêt. Crée la séance depuis cet écran',{exact:false}).waitFor();
 await owner.getByRole('button',{name:'Créer la session et ouvrir la démo'}).click();
 await owner.getByText('Lien associé à une séance Coaching.',{exact:true}).waitFor();
 assert.deepEqual(actions,[{action:'status'},{action:'attach',sessionId:'created-session'}]);
 console.log('The owner links the exercise when creating it; the guest sees the proposal and follows without logging in.');
}finally{
 await browser.close();
}
