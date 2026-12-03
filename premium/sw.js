/* Static shell only. Never cache account API responses, GPS, reports or tokens. */
const CACHE='piste-v2-static-5b16f00aac1a9c67';
const RELEASE={id:'coaching-session-preparation',items:[
 'Carte de préparation en Coaching et affichage du tracé selon le mode et le rôle.',
 'Couloir olfactif estimé pour les rôles autorisés. Caméra du coach accessible aux comptes pilotes.',
 'Itinéraire vers le départ dans Session et Mission, avec Plans, Google Maps ou Waze.',
 'Menu Session plus compact, invitations dans L’équipe et bouton Fermer mieux placé sur iPhone.'
]};
self.addEventListener('install',event=>event.waitUntil((async()=>{const response=await fetch('/offline-assets.json',{cache:'no-store'});if(!response.ok)throw Error('Offline asset list unavailable.');const manifest=await response.json();if(manifest.version!==1||!Array.isArray(manifest.files)||manifest.files.some(url=>typeof url!=='string'||!url.startsWith('/')||url.startsWith('//')||url.includes('?')||url.includes('/api/')))throw Error('Invalid static asset list.');const cache=await caches.open(CACHE);await cache.addAll(manifest.files);})()));
// An open terrain session keeps its worker until the user requests the update.
self.addEventListener('message',event=>{
 if(event.data?.type==='PISTE_RELEASE_NOTES')event.ports?.[0]?.postMessage(RELEASE);
 if(event.data?.type==='PISTE_ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('piste-v2-static-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.search)return;
 if(request.mode==='navigate'&&url.pathname!=='/index.html'&&/\.[a-z0-9]+$/i.test(url.pathname))return;
 if(request.mode==='navigate'){
  event.respondWith(caches.open(CACHE).then(cache=>cache.match('/index.html')).then(value=>value||fetch(request)));return;
 }
 if(!url.pathname.startsWith('/src/')||!(/\.(mjs|js|css|svg|png|webp|jpg|jpeg|webmanifest)$/.test(url.pathname)))return;
 event.respondWith(caches.open(CACHE).then(cache=>cache.match(request)).then(cached=>cached||fetch(request).then(response=>{if(response.ok&&response.type==='basic'){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,copy)));}return response;}).catch(()=>caches.match(request).then(value=>value||Response.error()))));
});

const PUSH_MESSAGES={
 'piste-contact':'Vous avez reçu une demande de contact.',
 'piste-coaching':'Vous avez reçu une invitation Coaching.',
 'piste-live-ops':'Un Live OPS vient de démarrer.',
 'piste-live-coaching':'Un Live Coaching vient de démarrer.'
};
self.addEventListener('push',event=>event.waitUntil((async()=>{
 let payload={};
 try{payload=event.data?.json()||{};}catch{}
 const type=Object.hasOwn(PUSH_MESSAGES,payload.tag)?payload.tag:null;
 const live=type?.startsWith('piste-live-');
 await self.registration.showNotification('PISTE COMMUNITY',{
  body:PUSH_MESSAGES[type]||'Une notification vous attend dans PISTE.',
  icon:'/src/assets/brand/icons/icon-192.png',
  ...(live?{}:{tag:type||'piste-coaching'}),
  data:{url:live?'/live':'/notifications'}
 });
})()));
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const destination=event.notification.data?.url==='/live'?'/live':'/notifications';
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const current=windows.find(w=>{const url=new URL(w.url);return url.origin===self.location.origin&&url.pathname===destination;});
  if(current)return current.focus();
  return self.clients.openWindow(destination);
 })());
});
