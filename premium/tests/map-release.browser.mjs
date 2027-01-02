// Run only on an isolated local origin with synthetic GPS points.
export async function checkMapRelease(page){
 const serve=r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/src/vendor/leaflet.css"><script src="/src/vendor/leaflet.js"></script><script src="/src/vendor/leaflet-rotate.js"></script><body></body>'});
 await page.route('https://test.local/maps.html',serve);
 try{
  await page.route('https://test.local/activity.html',async r=>{
   const {readFile}=await import('node:fs/promises');
   const html=await readFile('index.html','utf8');
   await r.fulfill({contentType:'text/html',body:html.replace(/<script[^>]*><\/script>/g,'')});
  });
  await page.goto('https://test.local/activity.html');
  for(const width of [393,320,430]){
   await page.setViewportSize({width,height:852});
   await page.evaluate(async()=>{
    const {AppShell}=await import('/src/components.mjs');
    const {DogsListScreen}=await import('/src/dogs-screen.mjs');
    const root=document.querySelector('#app');
    for(const route of ['/','/live','/operational','/tracks','/coaching','/track-builder','/community','/profile','/admin','/jumolf','/scientific','/dogs']){
     const content=route==='/dogs'?DogsListScreen([],{realMode:true}):'';
     root.innerHTML=AppShell(content,route,'Test','T',route==='/dogs'?'dogs':'base',0,{realMode:true});
     if(!getComputedStyle(root.firstElementChild).getPropertyValue('--field-panel'))throw Error('Missing HD palette '+route);
    }
    const panel=root.querySelector('.dogs-empty-list');
    const actions=[...root.querySelectorAll('a[href="/dogs/new"]')].filter(a=>a.getClientRects().length);
    if(actions.length!==1)throw Error('Expected one visible add dog action');
    if(!getComputedStyle(panel).backgroundImage.includes('linear-gradient')||document.documentElement.scrollWidth>innerWidth)throw Error('Dogs mobile layout '+innerWidth);
   });
   for(const view of ['dogs','tracks']){
    await page.evaluate(async view=>{
     const {AppShell}=await import('/src/components.mjs');
     const {DogsListScreen}=await import('/src/dogs-screen.mjs');
     const {TrackListScreen}=await import('/src/tracks-screen.mjs');
     const dog={id:'test',name:'Nox',status:'active',specialty:'Piste',breed:'Berger belge',disciplines:['tracking']};
     const track={id:'p',libraryId:'test',lifecycle:'prepared',name:'Parcours en forêt',dogName:'Nox',href:'/tracks/p'};
     const content=view==='dogs'?DogsListScreen([dog],{realMode:true,primaryDogId:dog.id,mileageTotals:{test:{meters:10080,sessions:62}}}):TrackListScreen([track],[],{category:'prepared'});
     document.querySelector('#app').innerHTML=AppShell(content,'/'+view,'Test','T',view,0,{realMode:true});
     const box=document.querySelector(view==='dogs'?'.dog-default-selection':'.archive-row');
     if(!box||parseFloat(getComputedStyle(box).paddingLeft)<10||document.documentElement.scrollWidth>innerWidth)throw Error('Layout '+view+' '+innerWidth+' '+document.documentElement.scrollWidth+' '+!!box);
     if(view==='tracks'&&parseFloat(getComputedStyle(document.querySelector('.archive-search-line input')).fontSize)<16)throw Error('Archive search font');
    },view);
    // End of populated screen check
   }
   for(const busy of [false,true]){
    const report=await page.evaluate(async busy=>{
     const {AppShell}=await import('/src/components.mjs');
     const {SessionListScreen}=await import('/src/sessions-screen.mjs');
     const {CoachingInvitations}=await import('/src/coaching-invitations.mjs');
     const {DataExportsPanel}=await import('/src/data-exports-client.mjs');
     const row={kind:'operational',id:'example',status:'En cours',trackingState:'paused',href:'/operational/missions/example',title:'Mission terrain',dogName:'Nox'};
     const invitationsMarkup=CoachingInvitations({invitations:busy?[{sessionId:'test',role:'driver',session:'Exercice en forêt',organizer:'Équipe'}]:[]},{compact:true});
     const content=SessionListScreen(busy?[row]:[],{activeOnly:true,invitationsMarkup})+DataExportsPanel({user:{user_id:'example'},domain:'coaching'});
     document.querySelector('#app').innerHTML=AppShell(content,'/sessions','Test','T','sessions',0,{realMode:true});
     const img=new Image();img.src='/src/assets/activity-field.webp';await img.decode();
     const q=s=>document.querySelector(s);
     if(!q('[data-activity-hd] .activity-library')||!q('[data-data-exports]')||img.naturalWidth<800)throw Error('Missing activity HD');
     if(busy&&(!q('[data-session-resume]')||!q('[data-coaching-invitation]')))throw Error('Missing activity control');
     const pos=s=>Math.round(q(s).getBoundingClientRect().top);
     return [document.documentElement.scrollWidth,innerWidth,pos('[data-data-exports]'),pos('.bottom-nav')];
    },busy);
    if(report[0]>report[1]+1)throw Error('Activity overflow '+report);
    console.log('Mobile activity HD',width,busy,JSON.stringify(report));
    await page.locator('[data-data-exports] summary').evaluate(el=>el.click());
    if(!await page.locator('[data-data-export-form]').isVisible())throw Error('Exports');
   }
  }
  await page.setViewportSize({width:393,height:852});
  await page.goto('https://test.local/maps.html');
  await page.addStyleTag({url:'/src/ultra-traces.css'});
  const result=await page.evaluate(async()=>{
   const {installUltra,chooseTraceStyle}=await import('/src/ultra-traces.mjs');
   installUltra(L);
   const host=document.createElement('div');host.style.cssText='width:320px;height:340px';document.body.appendChild(host);
   const test=L.map(host).setView([48,7],16);
   const {createTrial,retinaTrial}=await import('/src/retina-trial.mjs');
   const user={user_id:'trial-user',assurance:'supabase-auth',admin_role:'owner_admin'};
   const session={authenticated:true,access:'enabled',user};
   const profile={id:user.user_id,admin_role:user.admin_role};
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('retina-v1:'+profile.id));
   const trial=createTrial(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join(''));
   for(const t of [retinaTrial,trial]){t.bind(()=>session,localStorage);await t.verify(profile);}
   if(retinaTrial.allowed()||retinaTrial.panel()||retinaTrial.set(true)||trial.active()||!trial.panel())throw Error('Trial allowlist');
   trial.set(true);
   const tiles=L.tileLayer('/disabled/{z}/{x}/{y}',{...trial.options(),maxZoom:19});
   const matrix=zoom=>{tiles._tileZoom=tiles._clampZoom(zoom);return tiles._getZoomForUrl();};
   if(tiles.getTileSize().x!==128||matrix(17)!==18||matrix(18)!==19||matrix(19)!==19)throw Error('Trial zoom');
   user.user_id='different-owner';
   if(trial.panel()||trial.set(true)||trial.options().zoomOffset)throw Error('Second owner access');
   user.user_id=profile.id;user.admin_role='admin';
   if(trial.allowed()||trial.active())throw Error('Owner role required');
   user.admin_role='owner_admin';trial.bind(()=>session,localStorage);await trial.verify(profile);
   if(!trial.active())throw Error('Trial setting not restored');
   trial.set(false);
   if(trial.options().tileSize)throw Error('Trial reset');
   console.log('Private Retina OK');
   const route=[[48,6.997],[48,7.003]];
   const line=L.polyline(route,{pisteTrace:true,color:'#62c6e5'}).addTo(test);
   if(!host.querySelector('.hd-ribbon')||line.getElement().nextSibling.childElementCount!==1)throw Error('Default HD missing');
   line.remove();chooseTraceStyle('ultra');line.addTo(test);
   const glow=host.querySelector('.ultra-ribbon');
   if(!glow||!line.getElement().nextSibling.lastChild.getAttribute('d'))throw Error('Missing Ultra direction');
   line.setLatLngs([[48,7],[48,7.001]]);
   await Promise.resolve();
   if(glow.firstChild.getAttribute('d')!==line.getElement().getAttribute('d'))throw Error('Stale Ultra geometry');
   line.remove();
   if(glow.isConnected)throw Error('Stale effect');
   chooseTraceStyle('classic');line.addTo(test);
   if(host.querySelector('.ultra-ribbon,.hd-ribbon'))throw Error('Classic preference');
   chooseTraceStyle('hd');
   if(localStorage.getItem('piste-v2-trace-style')!=='hd')throw Error('HD persistence');
   test.remove();host.remove();chooseTraceStyle('ultra');
   const {mountGpsMaps,mountedGpsMap}=await import('/src/coaching-gps-screen.mjs');
   const {mountCommunityMaps}=await import('/src/community-map.mjs');
   let created=0,unloaded=0,remaining=0;
   L.Map.addInitHook(function(){created++;this.once('unload',()=>unloaded++);});
   const points=[{latitude:48,longitude:7,accuracy:4,timestamp:1000},{latitude:48.001,longitude:7.001,accuracy:4,timestamp:5000}];
   for(let i=0;i<20;i++){
    const el=document.createElement('div');el.style.cssText='width:320px;height:340px';
    document.body.replaceChildren(el);
    if(i%2===0){
     el.dataset.gpsMap='';el.dataset.gpsPose=JSON.stringify({segments:[points],sessionId:String(i)});
     mountGpsMaps();mountGpsMaps();
     const row=mountedGpsMap(el);
     if(!row?.liveDot)throw Error('Missing live marker');
     el.remove();mountGpsMaps();
     if(mountedGpsMap(el))throw Error('Detached GPS map');
     row.map.eachLayer(()=>remaining++);
    }else{
     const path=points.map(p=>({x:p.longitude,y:p.latitude}));
     el.dataset.communityMap=JSON.stringify({segments:[path,path,path],departures:[2],plannedSegments:[path]});
     mountCommunityMaps(document,{IntersectionObserver:null});
     if(el.querySelectorAll('.ops-attempt-pin').length!==2||el.querySelector('.gps-current-attempt')?.textContent!=='D2'||el.querySelector('.gps-conductor-marker')?.style.getPropertyValue('--beacon')!=='#ff922b')throw Error('Missing community restart');
     el.remove();mountCommunityMaps();
    }
   }
   return {created,unloaded,remaining};
  });
  const refresh=await page.evaluate(async()=>{
   const {mountGpsMaps,mountedGpsMap}=await import('/src/coaching-gps-screen.mjs');
   const {retainLiveScreen}=await import('/src/live-render.mjs');
   const {ReadOnlyRealMap}=await import('/src/read-only-real-map.mjs');
   const root=document.body;
   const point=(latitude,timestamp)=>({latitude,longitude:7,accuracy:4,timestamp});
   const track=points=>({provenance:'device-geolocation',segments:[points]});
   const points=[point(48,1000),point(48.001,2000),point(48.002,3000)];
   let relaunch=false;
   let reference=track([point(48.01,1000),point(48.02,2000)]);
   let count=0;
   const draw=(session='A',owner='one')=>{
    const html='<section data-live-view-session="'+session+'" data-live-role="observer"><header>'+ (++count) +'</header>'+
     ReadOnlyRealMap({gpsSearch:relaunch?{...track(points),segments:[points.slice(0,2),points.slice(2)],departures:[{index:1}]}:track(points),gpsPose:reference,showTracerMarker:!!reference},{followSessionId:session,conductorMarker:true})+'</section>';
    if(!retainLiveScreen(root,html,owner))root.innerHTML=html;
    const element=root.querySelector('[data-gps-map]');
    element.style.cssText='width:320px;height:340px';
    mountGpsMaps();
    return mountedGpsMap(element);
   };
   const row=draw(),map=row.map,dot=row.liveDot;
   if(root.querySelectorAll('.ultra-ribbon').length!==2)throw Error('Missing observer trace');
   map.fire('dragstart');
   map.setView([48.04,7.05],14,{animate:false});
   const center=map.getCenter();
   let resets=0;
   row.layers.on('layerremove',()=>resets++);
   for(let i=0;i<30;i++)if(draw()!==row||row.liveDot!==dot)throw Error('Live marker was replaced');
   if(resets||root.querySelector('header').textContent!=='31')throw Error('Status refresh');
   const unchanged=resets;
   points[1]=point(48.003,2000);draw();
   if(row.pose.segments[0][1].latitude!==48.003)throw Error('Missed correction');
   reference=null;draw();
   if(root.querySelectorAll('.ultra-ribbon').length!==1)throw Error('Hidden observer trace retained');
   if(row.reference||root.querySelector('.gps-tracer-marker'))throw Error('Hidden reference still present');
   points.push(point(48.006,4000));draw();
   if(row.liveDot.getLatLng().lat!==48.006||map.getZoom()!==14||!center.equals(map.getCenter()))throw Error('Manual view lost');
   root.querySelector('[data-gps-center]').click();
   points.push(point(48.007,5000));draw();
   if(Math.abs(map.getCenter().lat-48.007)>.0001)throw Error('Follow did not resume');
   relaunch=true;draw();
   if(root.querySelectorAll('.ops-attempt-pin').length!==2||root.querySelector('.gps-current-attempt')?.textContent!=='D2')throw Error('Missing Live restart');
   const other=draw('B');
   if(other===row||draw('B','two')===other)throw Error('Live identity isolation');
   root.replaceChildren();mountGpsMaps();
   return {updates:30,removed:unchanged,zoom:14};
  });
  console.log('Mobile Live refresh',JSON.stringify(refresh));
  console.log('Mobile maps',JSON.stringify(result));
  if(result.created!==20||result.unloaded!==20||result.remaining)throw Error('Map cleanup failed');
 }finally{await page.unroute('https://test.local/maps.html',serve)}
}
