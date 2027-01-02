/* Static shell only. Never cache account API responses, GPS, reports or tokens. */
const CACHE='piste-v2-static-114d4acb904be77a';
const RELEASE={id:'v2-departs-20270102',items:[
 'Mettez à jour tous vos appareils entre deux séances. Terminez votre pistage avant toute mise à jour.',
 'Communauté et Live · une couleur par départ et numéro de la relance sur la position du conducteur.',
 'Fonds plus lumineux, titres harmonisés et lecture améliorée dans Mes chiens et Mes pistes.',
 'Interface HD · fonds allégés et présentation harmonisée dans les rubriques.',
 'En cours · nouvelle présentation, accès à Mes pistes et invitations regroupés sur un fond de montagne.',
 'En cours · retrouve les activités à reprendre dans la barre du bas. Mes pistes regroupe l’historique et les parcours préparés.',
 'Cartes · HD par défaut. Choisissez Classique, HD ou Ultra dans Profil → Préférences. Votre choix précédent reste actif.',
 'Live OPS · pause, fin de piste, arrêt sur la carte, départs et commune. La cloche affiche les suivis en cours et les noms partagés.',
 'Profil · les nouveautés installées restent consultables sur l’accueil sans masquer les commandes.',
 'Live · les mises à jour du statut conservent le tracé et les marqueurs inchangés.',
 'Cartes · libération des anciens fonds et arrêt des traitements après fermeture.',
 'Affichage · pause des chronomètres hors écran et moins de lectures répétées des contacts.',
 'Mises à jour · seuls les fichiers modifiés ou manquants sont téléchargés si la copie locale est valide.',
 'Live · liste allégée et moins de traitements sur les séances déjà publiées.',
 'Coaching · lectures allégées, alertes tardives signalées et âge du dernier point dans Santé de PISTE.',
 'Coaching · couloir olfactif plus discret et bouton de masquage accessible sur mobile.',
 'Coaching · envoi GPS allégé et reprise de la carte Live après une coupure réseau.',
 'Diagnostic des séances complètes et délais de réception des observateurs.'
]};
async function matchesAsset(response,expected){
 if(!response?.ok||response.type!=='basic'||response.redirected)return false;
 const bytes=await response.clone().arrayBuffer();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===expected;
}
async function installShell(){
 const response=await fetch('/offline-assets.json',{cache:'no-store'});
 if(!response.ok)throw Error('Offline asset list unavailable.');
 const manifest=await response.json();
 if(manifest.version!==1||CACHE!=='piste-v2-static-'+manifest.revision||
    !Array.isArray(manifest.files)||!manifest.files.includes('/index.html')||
    manifest.files.some(url=>typeof url!=='string'||(url!=='/index.html'&&
      (!/^\/src\/[a-zA-Z0-9._/-]+$/.test(url)||url.includes('..')||url.includes('/api/')))))
  throw Error('Invalid static asset list.');
 const target=await caches.open(CACHE);
 // Local development builds can still use the original manifest.
 if(!manifest.digests){await target.addAll(manifest.files);return;}
 const names=(await caches.keys()).filter(k=>k!==CACHE&&k.startsWith('piste-v2-static-'));
 const previous=names.length?await caches.open(names.at(-1)):null;
 let cursor=0;
 async function copyAssets(){
  while(cursor<manifest.files.length){
   const url=manifest.files[cursor++],expected=manifest.digests[url];
   if(!/^[a-f0-9]{64}$/.test(expected))throw Error('Missing asset digest.');
   try{
    if(await matchesAsset(await target.match(url),expected))continue;
    const local=await previous?.match(url);
    if(await matchesAsset(local,expected)){await target.put(url,local);continue;}
   }catch{ /* Unreadable local entry, try a fresh response. */ }
   const fresh=await fetch(url,{cache:'no-store'});
   if(!await matchesAsset(fresh,expected))throw Error('Static asset mismatch: '+url);
   await target.put(url,fresh);
  }
 }
 await Promise.all(Array.from({length:6},copyAssets));
}
self.addEventListener('install',event=>event.waitUntil(installShell()));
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
 'piste-update-terrain':'Tes idées sont en ligne ! Retrouve les nouveautés dans PISTE.',
 'piste-contact':'Vous avez reçu une demande de contact.',
 'piste-coaching':'Vous avez reçu une invitation Coaching.',
 'piste-coaching-pose-started':'La pose de la piste vient de commencer.',
 'piste-coaching-traceur-ready':'La piste est prête. Le conducteur peut démarrer.',
 'piste-live-ops':'Touchez pour suivre le direct.',
 'piste-live-coaching':'Un Live Coaching vient de démarrer.'
};
const coachingPushRoute=value=>typeof value==='string'&&/^\/coaching\/session\?session=[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const messagePushRoute=(value,kind)=>typeof value==='string'&&(kind==='ops'
 ? /^\/live\/ops\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\?messages=1$/i.test(value)
 : value.endsWith('&messages=1')&&coachingPushRoute(value.slice(0,-11)));
const messagePushKind=payload=>{
 for(const kind of ['ops','coaching']){
  if(messagePushRoute(payload.url,kind)&&payload.tag==='piste-message-'+kind+'-'+payload.url.match(/[0-9a-f-]{36}/i)?.[0])return kind;
 }
 return null;
};
self.addEventListener('push',event=>event.waitUntil((async()=>{
 let payload={};
 try{payload=event.data?.json()||{};}catch{}
 const type=Object.hasOwn(PUSH_MESSAGES,payload.tag)?payload.tag:null;
 const live=type?.startsWith('piste-live-');
 const stage=type==='piste-coaching-pose-started'||type==='piste-coaching-traceur-ready';
 const chat=messagePushKind(payload);
 const sessionRoute=chat?payload.url:stage&&coachingPushRoute(payload.url)?payload.url:null;
 const conductor=live&&typeof payload.conductorName==='string'?payload.conductorName.replace(/[\p{Cc}\p{Cf}]+/gu,' ').trim().slice(0,160):'';
 const ops=type==='piste-live-ops';
 const title=chat?'Nouveau message · '+(chat==='ops'?'OPS':'Coaching'):live?(ops?'🔴 Piste opérationnelle en cours':'Live Coaching · PISTE Community'):'PISTE COMMUNITY';
 const body=chat?'Ouvrir la messagerie de la session.':conductor?(ops?`${conductor} a démarré le pistage. ${PUSH_MESSAGES[type]}`:`${conductor} et son chien viennent de démarrer la recherche.`)
  :PUSH_MESSAGES[type]||'Une notification vous attend dans PISTE.';
 await self.registration.showNotification(title,{
  body,
  icon:'/src/assets/brand/icons/icon-192.png',
  ...(live?{}:{tag:sessionRoute?(chat?payload.tag:type+':'+sessionRoute):type||'piste-coaching'}),
  data:{url:sessionRoute||(live?'/live':'/notifications')}
 });
})()));
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const route=event.notification.data?.url;
 const destination=route==='/live'||coachingPushRoute(route)||messagePushRoute(route,'ops')||messagePushRoute(route,'coaching')?route:'/notifications';
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const current=windows.find(w=>{const url=new URL(w.url);return url.origin===self.location.origin&&url.pathname+url.search===destination;});
  if(current)return current.focus();
  return self.clients.openWindow(destination);
 })());
});
