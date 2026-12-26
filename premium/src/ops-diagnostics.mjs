// Device-only, allowlisted transitions. No mission payloads or raw error strings.
const labels=Object.freeze({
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
export function createOpsDiagnostics({storage,ownerId,clock=Date.now}){
 const key='piste-v2-ops-diagnostics:'+encodeURIComponent(ownerId);
 let pending=[],unavailable=false,gps='';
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
  if(!unavailable)try{save([...rows,row].slice(-max));pending=[];return;}catch{unavailable=true;}
  pending=[...pending,row].slice(-max);
 }
 if(ownerId)read();
 return {
  record,
  gps(code){if(gps!==code){gps=code;record(code);}},
  list(){return read().map(([at,code])=>({at,label:labels[code]}));},
  limited:()=>unavailable||pending.length>0,
  clear(){
   try{storage.removeItem(key);pending=[];gps='';unavailable=false;return true;}
   catch{return false;}
  }
 };
}
export function diagnosticText(rows){
 const start=rows[0]?.at;
 return ['PISTE V2 · Diagnostic OPS · Temps écoulé depuis le premier événement',
  ...rows.map(({at,label})=>'+'+Math.floor((at-start)/1000)+' s · '+label)].join('\n');
}
export function openOpsDiagnostics(log,owner,verified){
 if(!owner||!log||!verified())return;
 const dialog=document.createElement('dialog');
 dialog.className='proposal-save-dialog';
 dialog.dataset.pisteOwner=owner;dialog.dataset.pisteRoute=location.pathname+location.search;
 dialog.setAttribute('aria-label','Diagnostic OPS');
 dialog.innerHTML=`<h2>Diagnostic OPS</h2>
 <p>Sur cet appareil, toutes vos missions confondues. Jusqu’à 80 événements sur les 7 derniers jours.</p>
 <p>Le fichier contient les événements et les délais, sans heure, identité ni position.</p>
 <p role="status"></p><div style="max-height:32dvh;overflow:auto" tabindex="0" aria-label="Événements récents"></div>
 <button type="button" class="button button-gold" data-export-log>Télécharger le diagnostic</button>
 <button type="button" class="button" data-clear-log>Effacer le journal</button>
 <button type="button" class="button" data-close-log>Fermer</button>`;
 const list=dialog.querySelector('div'),status=dialog.querySelector('[role=status]'),download=dialog.querySelector('[data-export-log]'),clear=dialog.querySelector('[data-clear-log]');
 let rows=[];
 function draw(){
  rows=log.list();
  status.textContent=log.limited()?'Stockage indisponible ou incomplet. Certains événements restent en mémoire uniquement.':rows.length?'Du plus récent au plus ancien':'Aucun événement récent. Rien à télécharger ici. Ouvrez PISTE avec le même compte, sur le téléphone et depuis la même application ou le même navigateur que pendant la mission.';
  list.replaceChildren();
  for(const {at,label} of [...rows].reverse()){
   const p=document.createElement('p');
   p.textContent=new Date(at).toLocaleString('fr-FR')+' · '+label;
   list.append(p);
  }
  download.disabled=!rows.length;
  download.style.display=rows.length?'':'none';
  clear.disabled=!rows.length;
  clear.style.display=clear.disabled?'none':'';
  if(!rows.length&&log.limited())status.textContent='Journal local indisponible. Aucun fichier à télécharger. Conservez les données de PISTE sur ce téléphone.';
 }
 download.onclick=()=>{
  if(!verified()||!rows.length)return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([diagnosticText(rows)],{type:'text/plain;charset=utf-8'}));
  a.download='diagnostic-ops.txt';dialog.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 clear.onclick=()=>{
  if(!verified()||!window.confirm('Effacer le diagnostic OPS de ce compte sur cet appareil ? Vos missions seront conservées.'))return;
  if(log.clear())draw();else status.textContent='Effacement impossible sur cet appareil.';
 };
 dialog.querySelector('[data-close-log]').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 draw();document.body.append(dialog);dialog.showModal();
}
