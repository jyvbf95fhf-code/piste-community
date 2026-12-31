// Run only on an isolated local origin with synthetic GPS points.
export async function checkMapRelease(browser){
 const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
 try{
  await page.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.hostname!=='test.local')return r.abort();
   if(url.pathname==='/maps.html')return r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/src/vendor/leaflet.css"><script src="/src/vendor/leaflet.js"></script><script src="/src/vendor/leaflet-rotate.js"></script><body></body>'});
   return r.fulfill({path:'.'+url.pathname});
  });
  await page.goto('https://test.local/maps.html');
  const result=await page.evaluate(async()=>{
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
     el.dataset.communityMap=JSON.stringify({segments:[points.map(p=>({x:p.longitude,y:p.latitude}))]});
     mountCommunityMaps(document,{IntersectionObserver:null});
     el.remove();mountCommunityMaps();
    }
   }
   return {created,unloaded,remaining};
  });
  console.log('Mobile maps',JSON.stringify(result));
  if(result.created!==20||result.unloaded!==20||result.remaining)throw Error('Map cleanup failed');
 }finally{await page.close()}
}
