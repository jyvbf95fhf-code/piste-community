// Complete signed-in application. Isolated account/GPS/weather fixtures; no cloud writes.
import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import path from 'node:path';
const root=path.resolve(new URL('..',import.meta.url).pathname),owner='11111111-1111-4111-8111-111111111111';
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage'],headless:true});
const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[];page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.stack||e.message));let geoCalls=0,weatherCalls=0,weatherFail=false;
await context.addInitScript(owner=>{localStorage.setItem('qa-user',owner);if(!localStorage.getItem('qa-dog-seeded')){localStorage.setItem('piste-v2-dogs:'+owner,JSON.stringify({version:1,ownerId:owner,dogs:[{id:'isolated-dog',name:'Ninja QA',breed:'Berger',status:'active',disciplines:['tracking']}]}));localStorage.setItem('qa-dog-seeded','1');}window.qaGPS={callbacks:new Map(),seq:0};Object.defineProperty(navigator,'geolocation',{value:{watchPosition(cb,error){const id=++qaGPS.seq;qaGPS.callbacks.set(id,{cb,error});return id;},clearWatch(id){qaGPS.callbacks.delete(id);}}});},owner);
await context.route('**/*',async route=>{const url=new URL(route.request().url()),req=route.request();
 if(url.hostname==='shnwqdkiapgcftbnhilh.supabase.co'){const b=req.method()==='POST'?req.postDataJSON():{};return route.fulfill({json:b.operation==='profile'?{id:owner,name:'QA',qa:false}:b.operation==='list'?{sessions:[]}:b.operation==='catalogue'?{sessions:[],records:[],hidden:[],cursor:null}:b.operation==='coaching-inbox'?{invitations:[],notifications:[]}:{records:[],cursor:null}});}
 if(url.hostname==='data.geopf.fr'&&url.pathname==='/geocodage/search'){geoCalls++;return route.fulfill({json:{features:[{geometry:{type:'Point',coordinates:[7.39,48.29]},properties:{id:'qa',label:'Châtenois QA',score:.99}}]}});}
 if(url.hostname==='api.open-meteo.com'){weatherCalls++;return route.fulfill({status:weatherFail?503:200,json:weatherFail?{error:true}:{current:{time:Math.floor(Date.now()/1000),temperature_2m:18+weatherCalls,wind_speed_10m:10,wind_direction_10m:270,relative_humidity_2m:60}}});}
 if(url.origin!=='https://stabilisation.test')return route.abort();
 if(url.pathname==='/src/vendor/supabase-client.mjs')return route.fulfill({contentType:'text/javascript',body:`export function createClient(url){const user={id:'${owner}',email:'qa@example.invalid'};return {supabaseUrl:url,channel(){return {on(){return this},subscribe(cb){cb('SUBSCRIBED');return this}}},removeChannel:async()=>{},auth:{getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{user,access_token:'synthetic'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({})}}}`});
 const pathname=/\.(mjs|js|css|png|jpg|jpeg|svg|html|webmanifest)$/.test(url.pathname)?url.pathname:'/index.html';try{let body=await readFile(path.join(root,pathname));if(process.env.REPRODUCE_RELATIVE_CSS&&pathname==='/src/iphone-global-fix.css')body=Buffer.from(body.toString().replace('.tracer-gps[data-gps-live]{position:fixed}', '.tracer-gps[data-gps-live]{position:relative}'));if(pathname==='/src/vendor/leaflet.js')body=Buffer.from(body.toString()+'\nwindow.qaMaps=[];const original=L.map;L.map=(...a)=>{const m=original(...a);qaMaps.push(m);return m};');return route.fulfill({body,contentType:/\.(mjs|js)$/.test(pathname)?'text/javascript':pathname.endsWith('.css')?'text/css':pathname.endsWith('.html')?'text/html':pathname.endsWith('.svg')?'image/svg+xml':undefined});}catch{return route.fulfill({status:404,body:''});}
});
await page.clock.install({time:new Date()});
const go=p=>page.goto('https://stabilisation.test'+p);
const fix=async(longitude=7.39)=>page.evaluate(lon=>{const item=[...qaGPS.callbacks.values()].at(-1);if(!item)throw Error('No active GPS watcher');item.cb({timestamp:Date.now(),coords:{latitude:48.29,longitude:lon,accuracy:5}});},longitude);
const geometry=()=>page.evaluate(()=>{const r=document.querySelector('[data-gps-live]').getBoundingClientRect(),m=document.querySelector('[data-gps-map]').getBoundingClientRect();return {root:[r.x,r.y,r.width,r.height],map:[m.x,m.y,m.width,m.height],viewport:[innerWidth,innerHeight],position:getComputedStyle(document.querySelector('[data-gps-live]')).position};});
try{
 await page.addInitScript(()=>Object.defineProperty(navigator,'storage',{value:{estimate:async()=>({usage:95e6,quota:100e6})}}));
 await go('/operational');await page.getByRole('link',{name:/Départ rapide/}).click();await page.locator('[data-operational-place-options]').evaluate(e=>e.open=true);await page.locator('[name=interventionAddress]').fill('Châtenois');await page.locator('[data-operational-intake-form] button[type=submit]').click();await page.locator('[data-operational-status]').waitFor();const missionURL=page.url();
 await page.locator('[data-ops-capacity]').waitFor();
 // Existing full-screen regressions must fail here before the style fix.
 await page.getByRole('button',{name:'Commencer le pistage',exact:true}).click();await page.locator('[data-gps-kind=ops]').waitFor();
 await page.waitForFunction(()=>document.querySelector('[data-ops-gps-status]')?.textContent.includes('Stockage à surveiller'));
 for(const [width,height] of [[320,844],[390,844],[430,844],[844,390]]){await page.setViewportSize({width,height});const g=await geometry();assert.equal(g.position,'fixed');assert.ok(Math.abs(g.root[0])<1&&Math.abs(g.root[1])<1,JSON.stringify(g));assert.ok(Math.abs(g.map[2]-width)<2&&Math.abs(g.map[3]-height)<2,JSON.stringify(g));}
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.locator('.leaflet-container').count(),0,'no map at invented coordinates');
 await page.evaluate(()=>[...qaGPS.callbacks.values()].at(-1).error({code:1}));await page.getByRole('button',{name:'Reprendre le GPS',exact:true}).waitFor();assert.match(await page.locator('[data-ops-gps-status]').innerText(),/refusée/);await page.getByRole('button',{name:'Reprendre le GPS',exact:true}).click();
 await fix();await page.locator('.leaflet-container').waitFor();assert.ok(await page.evaluate(()=>qaMaps.at(-1).getCenter().distanceTo(L.latLng(48.29,7.39))<2));assert.ok(await page.evaluate(()=>qaMaps.at(-1).getZoom()>=16));
 await page.getByRole('button',{name:'Démarrer le pistage',exact:true}).click();await page.clock.fastForward(1);await fix();await page.clock.fastForward(10000);await fix(7.391);await page.waitForFunction(()=>document.querySelector('[data-gps-distance]').textContent!=='0,00 km');
 await page.screenshot({path:'/tmp/stabilisation-gps-390.png'});
 await page.evaluate(()=>{window.dispatchEvent(new Event('offline'));window.dispatchEvent(new Event('online'));});
 const distance=await page.locator('[data-gps-distance]').innerText();await page.getByRole('button',{name:'Pause',exact:true}).click();await page.clock.fastForward(1000);await fix(7.4);assert.equal(await page.locator('[data-gps-distance]').innerText(),distance);await page.getByRole('button',{name:'Reprendre',exact:true}).click();await page.clock.fastForward(1000);await fix(7.41);assert.equal(await page.locator('[data-gps-distance]').innerText(),distance,'no bridge over pause');
 // Temporary interruption, a late sample, and a fresh fix far from the last point.
 await page.clock.fastForward(1000);
 await page.evaluate(()=>[...qaGPS.callbacks.values()].at(-1).error({code:2}));
 await page.getByRole('button',{name:'Relancer le GPS',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>qaGPS.callbacks.size),1);
 await page.evaluate(()=>[...qaGPS.callbacks.values()].at(-1).cb({timestamp:Date.now()-500,coords:{latitude:48.29,longitude:7.41001,accuracy:5}}));
 assert.match(await page.locator('[data-ops-gps-status]').innerText(),/Signal GPS perdu/);
 await page.clock.fastForward(1000);await fix(7.415);
 assert.match(await page.locator('[data-ops-gps-status]').innerText(),/Position GPS disponible/);
 assert.equal(await page.locator('[data-gps-distance]').innerText(),distance,'no bridge across signal loss');
 assert.equal(await page.evaluate(()=>qaGPS.callbacks.size),1);
 await page.evaluate(()=>{
  window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
  window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
 });
 await page.getByRole('button',{name:'Reprendre le GPS',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>qaGPS.callbacks.size),0);
 await page.reload();await page.getByRole('button',{name:'Reprendre le GPS',exact:true}).waitFor();assert.equal(await page.evaluate(()=>qaGPS.callbacks.size),0);await page.getByRole('button',{name:'Reprendre le GPS',exact:true}).click();await page.clock.fastForward(1000);await fix(7.42);assert.equal(await page.locator('[data-gps-distance]').innerText(),distance,'reload gap remains separate');
 await page.evaluate(()=>qaMaps.at(-1).setZoom(6,{animate:false}));await page.locator('[data-gps-center]').click();assert.ok(await page.evaluate(()=>qaMaps.at(-1).getZoom()>=16));assert.ok(await page.evaluate(()=>qaMaps.at(-1).getCenter().distanceTo(L.latLng(48.29,7.42))<2));
 await page.locator('.session-exit-menu').evaluate(e=>e.open=true);await page.locator('.session-exit-menu [data-ops=details]').click();await page.locator('[data-ops-weather-auto]').waitFor();await page.waitForFunction(()=>document.querySelector('[data-operational-weather]').textContent.includes('Open-Meteo'));await page.screenshot({path:'/tmp/stabilisation-weather-390.png'});const before=weatherCalls;await page.locator('[data-ops-weather-auto]').click();await page.waitForFunction(()=>!document.querySelector('[data-ops-weather-auto]').disabled);assert.equal(weatherCalls,before+1,'explicit refresh makes a network request');weatherFail=true;await page.locator('[data-ops-weather-auto]').click();await page.getByText(/HTTP 503/).waitFor();assert.ok((await page.locator('[data-operational-weather]').innerText()).includes('Open-Meteo'));weatherFail=false;await page.locator('[data-ops-weather-auto]').click();await page.waitForFunction(()=>!document.querySelector('[data-ops-weather-auto]').disabled);
 await page.locator('[data-ops=cockpit]').first().click();await page.getByRole('button',{name:'Terminer le pistage',exact:true}).click();await page.locator('[data-operational-action=complete]').click();const callsAtClose=weatherCalls;await page.reload();assert.equal(weatherCalls,callsAtClose,'closed dossier never fetches current weather');
 await go('/operational');
 await page.getByRole('button',{name:'Diagnostic OPS'}).click();
 const panel=page.getByRole('dialog',{name:'Diagnostic OPS'});
 for(const label of ['Localisation refusée','Pistage démarré','Réseau perdu','Signal GPS perdu','Pistage arrêté','Page restaurée'])assert.ok((await panel.innerText()).includes(label),label);
 assert.doesNotMatch(await panel.innerText(),/48[.,]29|Châtenois|11111111-/);
 assert.ok(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 const file=page.waitForEvent('download');
 await panel.getByText('Télécharger le diagnostic').click();
 const download=await file;
 assert.equal(download.suggestedFilename(),'diagnostic-ops.txt');
 const exported=await readFile(await download.path(),'utf8');
 assert.match(exported,/Signal GPS perdu/);assert.doesNotMatch(exported,/48[.,]29|Châtenois|11111111-|\d{2}:\d{2}/);
 const saved=()=>page.evaluate(id=>localStorage.getItem('piste-v2-ops-gps:'+id),owner);
 const beforeClear=await saved();assert.ok(beforeClear);
 page.once('dialog',d=>d.accept());await panel.getByText('Effacer le journal').click();
 await panel.getByText('Aucun événement récent.').waitFor();
 assert.equal(await saved(),beforeClear);
 await panel.getByText('Fermer',{exact:true}).click();
 assert.deepEqual(errors,[]);console.log(JSON.stringify({status:'PASS',widths:[320,390,430],landscape:true,gps:['first fix','centering','distance','pause','reload','explicit resume','no gap bridge'],weather:{geoCalls,weatherCalls,refresh:true,error503:true,closedReadOnly:true}}));
}catch(error){console.error('BROWSER STATE',JSON.stringify({errors,url:page.url(),body:(await page.locator('body').innerText()).slice(0,2500)}));await page.screenshot({path:'/tmp/stabilisation-gps-failure.png',fullPage:true});throw error;}finally{await browser.close();}
