// Local by default. Allowlisted transitions shared only on explicit request. No mission payloads or raw error strings.
const labels=Object.freeze({
 screen_locked:'Écran verrouillé',unlock_press:'Appui de déverrouillage',unlock_cancel:'Appui interrompu',unlock_ok:'Déverrouillage réussi',unlock_backup:'Déverrouillage de secours',
 tracking_started:'Pistage démarré',tracking_paused:'Pistage en pause',tracking_resumed:'Pistage repris',tracking_stopped:'Pistage arrêté',
 acquiring:'Recherche du signal GPS',fresh:'Position GPS reçue',poor:'Précision GPS insuffisante',
 recovering:'Signal GPS perdu',stale:'Position GPS trop ancienne',unavailable:'GPS indisponible',
 denied:'Localisation refusée',unsupported:'GPS non pris en charge',hidden:'GPS suspendu',
 offline:'Réseau perdu',online:'Réseau de nouveau détecté',background:'Application masquée',foreground:'Retour à l’écran',
 pagehide:'Page quittée ou suspendue',pageshow:'Page restaurée',
 write_failed:'Sauvegarde locale non confirmée',write_ok:'Sauvegarde locale rétablie',
 conflict:'Modification détectée dans un autre onglet',rescue_ok:'Copie de secours enregistrée',
 rescue_failed:'Échec de la copie de secours',restored:'Copie de secours récupérée'
});
const max=80,week=7*86400000;
const known=code=>typeof code==='string'&&Object.hasOwn(labels,code);
// Independent copy of the compact transition list, never the mission or its GPS points.
function mirror(key){
 let db,chain=Promise.resolve();
 function access(mode,fn){
  return new Promise((resolve,reject)=>{
   function run(){
    try{
     const tx=db.transaction('events',mode),request=fn(tx.objectStore('events'));
     tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error);
    }catch(error){reject(error);}
   }
   if(db)return run();
   const req=globalThis.indexedDB.open('piste-ops-journal-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('events');
   req.onerror=req.onblocked=()=>reject(Error());
   req.onsuccess=()=>{db=req.result;db.onversionchange=()=>{db.close();db=null;};run();};
  });
 }
 function queue(mode,fn){
  chain=chain.then(()=>access(mode,fn)).catch(()=>undefined);return chain;
 }
 return {get:()=>queue('readonly',s=>s.get(key)),save:rows=>queue('readwrite',s=>rows.length?s.put(rows,key):s.delete(key))};
}
export function createOpsDiagnostics({storage,ownerId,clock=Date.now}){
 const key='piste-v2-ops-diagnostics:'+encodeURIComponent(ownerId);
 let pending=[],unavailable=false,gps='',cleared=false;
 const backup=ownerId?mirror(key):null;
 function read(){
  const now=clock();
  const valid=rows=>rows.filter(r=>Array.isArray(r)&&Number.isSafeInteger(r[0])&&r[0]>now-week&&r[0]<=now&&known(r[1])).map(([at,code])=>[at,code]).slice(-max);
  pending=valid(pending);
  let rows=[];
  try{
   const raw=storage.getItem(key);
   if(raw!==null){
    const data=JSON.parse(raw);
    if(data?.ownerId!==ownerId||!Array.isArray(data.rows))throw Error();
    rows=valid(data.rows);
    if(rows.length!==data.rows.length)save(rows);
   }
   unavailable=false;
  }catch{unavailable=true;}
  return [...rows,...pending].slice(-max);
 }
 function save(rows){
  if(rows.length)storage.setItem(key,JSON.stringify({ownerId,rows}));
  else storage.removeItem(key);
 }
 function record(code){
  if(!ownerId||!known(code))return;
  const rows=read(),now=clock();
  if(rows.at(-1)?.[1]===code&&now-rows.at(-1)[0]<3000)return;
  const row=[now,code];
  backup?.save([...rows,row].slice(-max));
  if(!unavailable)try{save([...rows,row].slice(-max));pending=[];return;}catch{unavailable=true;}
  pending=[...pending,row].slice(-max);
 }
 const ready=backup?.get().then(saved=>{
  if(cleared||!Array.isArray(saved))return;
  const now=clock(),current=read(),merged=new Map();
  for(const entry of [...saved,...current]){
   if(!Array.isArray(entry))continue;
   const [at,code]=entry;
   if(Number.isSafeInteger(at)&&at>now-week&&at<=now&&known(code))merged.set(at+'-'+code,[at,code]);
  }
  const rows=[...merged.values()].sort((a,b)=>a[0]-b[0]).slice(-max);
  if(JSON.stringify(rows)!==JSON.stringify(saved))backup.save(rows);
  if(rows.length&&JSON.stringify(current)!==JSON.stringify(rows)){
   try{save(rows);pending=[];}catch{pending=rows.filter(([t,c])=>!current.some(x=>x[0]===t&&x[1]===c)).concat(pending);unavailable=true;}
  }
 }).catch(()=>{});
 if(ownerId)read();
 return {
  record,ready,
  gps(code){if(gps!==code){gps=code;record(code);}},
  list(){return read().map(([at,code])=>({at,label:labels[code],code}));},
  limited:()=>unavailable||pending.length>0,
  clear(){
   try{storage.removeItem(key);cleared=true;backup?.save([]);pending=[];gps='';unavailable=false;return true;}
   catch{return false;}
  }
 };
}
export function diagnosticText(rows){
 const start=rows[0]?.at;
 return ['PISTE V2 · Diagnostic OPS · Temps écoulé depuis le premier événement',
  ...rows.map(({at,label})=>'+'+Math.floor((at-start)/1000)+' s · '+label)].join('\n');
}
export function reportRows(rows){
 return rows.map(({at,code})=>[Math.floor((at-rows[0].at)/1000),code]);
}
export function eventLabel(code){return known(code)?labels[code]:'Événement inconnu';}
export function rescueGpx(points){
 if(!points?.length)throw Error();
 let previous,xml='<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="PISTE" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>OPS récupérée</name>';
 for(const [segment,lat,lon,t] of points){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error();
  if(segment!==previous){if(previous!==undefined)xml+='</trkseg>';xml+='<trkseg>';previous=segment;}
  xml+='<trkpt lat="'+lat+'" lon="'+lon+'"><time>'+new Date(t).toISOString()+'</time></trkpt>';
 }
 return xml+'</trkseg></trk></gpx>';
}

export function openOpsDiagnostics(log,owner,verified,rpc){
 if(!owner||!log||!verified())return;
 const dialog=document.createElement('dialog');
 dialog.className='proposal-save-dialog';
 dialog.dataset.pisteOwner=owner;dialog.dataset.pisteRoute=location.pathname+location.search;
 dialog.setAttribute('aria-label','Diagnostic OPS');
 dialog.style.cssText='max-height:85dvh;overflow:auto;overscroll-behavior:contain';
 dialog.innerHTML=`<h2>Diagnostic OPS</h2>
 <section data-recovery></section>
 <p>Sur ce téléphone · 80 événements maximum sur 7 jours, toutes missions confondues.</p>
 <p role="status"></p><div style="max-height:27dvh;overflow:auto" tabindex="0" aria-label="Événements récents"></div>
 <section data-actions>
 <p>Le diagnostic contient les événements et les délais, sans coordonnées GPS ni heure exacte.</p>
 <button type="button" class="button button-gold" data-send>Envoyer à l’administration</button>
 <button type="button" class="button" data-share>Partager</button>
 <button type="button" class="button" data-copy>Copier</button>
 <a class="button" data-export-log download="diagnostic-ops.txt">Télécharger le diagnostic</a>
 <output aria-live="polite" style="display:block"></output>
 <button type="button" class="button" data-clear-log>Effacer le journal</button>
 </section><button type="button" class="button" data-close-log>Fermer</button>`;
 const el=q=>dialog.querySelector(q),list=el('div'),status=el('[role=status]'),download=el('[data-export-log]'),out=el('output');
 const urls=[],alive=()=>dialog.open&&verified();
 const fileLink=(a,body,type)=>{
  const url=URL.createObjectURL(new Blob([body],{type}));urls.push(url);a.href=url;
  a.onclick=ev=>{if(!alive())ev.preventDefault();ev.stopPropagation();};
 };
 let rows=[],text='';
 function draw(){
  rows=log.list();text=diagnosticText(rows);
  status.textContent=log.limited()?(rows.length?'Stockage incomplet. Sauvegardez ce diagnostic avant de fermer PISTE.':'Journal local indisponible. Conservez les données de PISTE sur ce téléphone.'):rows.length?'Du plus récent au plus ancien':'Aucun événement récent. Rien à télécharger ici. Vérifiez le compte et ouvrez PISTE depuis la même icône ou le même navigateur que pendant la mission.';
  list.replaceChildren();out.replaceChildren();
  for(const {at,label} of [...rows].reverse()){
   const p=document.createElement('p');p.textContent=new Date(at).toLocaleString('fr-FR')+' · '+label;list.append(p);
  }
  el('[data-actions]').style.display=rows.length?'':'none';
  if(rows.length){
   try{fileLink(download,text,'text/plain;charset=utf-8');}catch{download.style.display='none';}
  }else download.removeAttribute('href');
 }
 const fallback=()=>{
  if(!alive()||!rows.length)return;
  const area=document.createElement('textarea');area.value=text;area.readOnly=true;
  area.setAttribute('aria-label','Diagnostic à copier');area.style.width='100%';
  out.replaceChildren('Sélectionnez le texte pour le copier.',area);area.focus();area.select();
 };
 el('[data-copy]').onclick=async()=>{
  if(!alive()||!rows.length)return;
  try{await navigator.clipboard.writeText(text);out.textContent='Diagnostic copié.';}catch{fallback();}
 };
 el('[data-share]').onclick=async()=>{
  if(!alive()||!rows.length)return;
  try{
   const files=[new File([text],'diagnostic-ops.txt',{type:'text/plain'})];
   await navigator.share(navigator.canShare?.({files})?{files}:{title:'Diagnostic OPS',text});
  }catch(err){if(err.name!=='AbortError')fallback();}
 };
 if(!navigator.share)el('[data-share]').style.display='none';
 const send=el('[data-send]');
 if(!rpc)send.style.display='none';
 send.onclick=async()=>{
  if(!alive()||!rows.length||send.disabled||!window.confirm('Transmettre les événements de ce téléphone, toutes missions confondues, et leurs délais avec votre nom de profil à l’administration PISTE ? Conservation 7 jours. Aucun tracé GPS ne sera envoyé.'))return;
  send.disabled=true;out.textContent='Envoi en cours…';
  try{
   if(!(await rpc('send',reportRows(rows)))?.ok)throw Error();
   out.textContent='Diagnostic transmis à l’administration.';
  }catch(err){send.disabled=false;out.textContent=err.message==='rate_limit'?'Attendez une minute avant un nouvel envoi.':'Envoi impossible. Votre journal est conservé.';}
 };
 el('[data-clear-log]').onclick=()=>{
  if(!alive()||!window.confirm('Effacer le diagnostic OPS de ce compte sur cet appareil ? Vos missions seront conservées.'))return;
  if(log.clear())draw();else status.textContent='Effacement impossible sur cet appareil.';
 };
 el('[data-close-log]').onclick=()=>dialog.close();
 dialog.onclose=()=>{for(const url of urls)URL.revokeObjectURL(url);dialog.remove();};
 draw();document.body.append(dialog);dialog.showModal();
 log.ready?.then(()=>{if(alive()&&JSON.stringify(log.list())!==JSON.stringify(rows))draw();});
 if(!rpc)return;
 const box=el('[data-recovery]');
 const date=v=>new Date(v).toLocaleString('fr-FR',{timeZone:'Europe/Paris'});
 box.textContent='Recherche de tracés de secours…';
 rpc('recovery').then(r=>{
  if(!alive())return;
  if(!r?.id){box.replaceChildren();return;}
  const b=document.createElement('button');b.type='button';b.className='button button-gold';b.textContent='Préparer le GPX';
  box.replaceChildren('Secours Live · '+date(r.start)+' (Paris) · '+(r.meters/1000).toFixed(3).replace('.',',')+' km. Sauvegarde de '+r.savedCount+' points jusqu’au '+date(r.savedEnd)+'. Live de '+r.count+' points jusqu’au '+date(r.last)+'. Disponible jusqu’au '+date(r.expires)+'. Le GPX contient vos positions et horaires. Il ne modifie pas la mission.',b);
  b.onclick=async()=>{
   if(!alive())return;
   b.disabled=true;
   try{
    const points=await rpc('points',{id:r.id});if(!alive())return;
    if(points?.length!==r.count)throw Error();
    const a=document.createElement('a');a.download='PISTE-OPS.gpx';a.className='button button-gold';a.textContent='Télécharger le GPX';
    fileLink(a,rescueGpx(points),'application/gpx+xml');b.replaceWith(a);
   }catch{b.disabled=false;b.textContent='GPX indisponible · Réessayer';}
  };
 }).catch(()=>{if(alive())box.textContent='Vérification du secours Live impossible. Vérifiez votre connexion.';});
}
