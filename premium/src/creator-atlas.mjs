const key='piste.creator.carto.v1';
export function preferred(premium,initial,storageKey=key){
 if(!premium)return 'standard';
 try{return localStorage.getItem(storageKey)||initial}catch{return initial}
}
export function picker(controls,premium,choose,storageKey=key){
 const menu=controls.querySelector('.creator-layers,.gps-layer-picker'),trigger=menu?.querySelector('summary');
 if(!trigger)return;
 const dialog=controls.ownerDocument.createElement('dialog');
 dialog.id='creator-atlas';
 const cards=[
  ['standard','OpenStreetMap','Repérer les rues, bâtiments et chemins.'],
  ['terrain','Plan IGN','Préparer un tracé avec les repères du Plan IGN.'],
  ['satellite','Satellite','Observer les bâtiments et les zones dégagées.'],
  ['hybrid','Satellite + chemins','Repérer les sentiers sur la vue aérienne.'],
  ['night','Nuit','Réduire la luminosité de la carte.']
 ];
 const future=[
  ['topo','IGN 1:25 000','Lire les sentiers et le relief à grande échelle.'],
  ['forest','Carte forestière','Distinguer les types de peuplements forestiers.'],
  ['plots','Cadastre','Visualiser les limites des parcelles.'],
  ['height','Relief et courbes de niveau','Repérer les pentes et les vallons.'],
  ['aerial','Satellite + cadastre','Situer les parcelles sur la photographie aérienne.'],
  ['snow','Carte hivernale','Lire le relief dans un style hivernal.'],
  ['past','Photos aériennes historiques','Comparer les anciens chemins au terrain actuel.']
 ];
 // Schémas locaux, sans requête vers les fournisseurs envisagés.
 function sample(id){
  const [bg,land,line]=({
   topo:['#fff8df','#a4cc89','#ac7549'],forest:['#b8d499','#328261','#639060'],
   plots:['#fffae9','#ffecb6','#91643a'],height:['#f8eaca','#ecd2a2','#af6b38'],
   aerial:['#70824d','#3a573e','#ffe7a2'],snow:['#f6fcff','#bfdef4','#6599c4'],
   past:['#ada896','#645f55','#d7d0bc']
  })[id];
  const plots=['plots','aerial','past'].includes(id);
  const lines=Array.from({length:9},(_,i)=>plots
   ? '<path d="M'+(i*18-20)+' 0l32 80"/>'
   : '<path transform="translate(0 '+(i*8-21)+')" d="M-5 5Q25 37 58 16T130 20"/>').join('');
  return `<svg class="atlas-sketch" aria-hidden="true" viewBox="0 0 120 72" preserveAspectRatio="xMidYMid slice">
   <rect width="120" height="72" fill="${bg}"/><path fill="${land}" d="M0 0H63L33 27L42 45L0 63ZM120 17L81 44L71 72H120Z"/>
   <g fill="none" stroke="${line}" stroke-width=".85">${lines}${plots?'<path d="M0 23L120 8M0 63L120 39"/>':''}</g>
   <path d="M-5 54Q40 24 61 34T126 11" fill="none" stroke="white" stroke-width="4"/>
   <path d="M-5 54Q40 24 61 34T126 11" fill="none" stroke="${plots?'#56564b':'#a14b3d'}" stroke-dasharray="4 2"/>
  </svg>`;
 }
 function card([id,label],soon=false){
  const free=id==='standard',locked=!free&&!premium;
  return `<div class="atlas-item">
   <button type="button" ${soon?'data-future':('data-choice="'+id+'"')} ${soon||locked?'disabled':''}>
   ${soon?sample(id):'<img alt="" data-preview="'+id+'">'}${label}
   <small class="${free?'basic':'paid'}">${free?'Gratuit':locked&&!soon?'🔒 Premium':'Premium'}</small>
   ${soon?'<span class="atlas-soon">Bientôt</span>':''}</button>
   <button type="button" data-about="${id}" aria-label="Informations sur ${label}" aria-expanded="false">i</button>
   </div>`;
 }
 dialog.innerHTML=`<header><strong>Fonds de carte</strong><button type="button" aria-label="Fermer">×</button></header>
 <section>${cards.map(c=>card(c)).join('')}</section>
 <footer class="${premium?'':'free'}">${premium?'':'Passez à Premium pour utiliser les quatre autres fonds disponibles.'}</footer>
 <div class="atlas-next"><strong>À venir dans Premium</strong><p>Aperçus illustratifs · cartes indisponibles pour le moment</p></div>
 <section>${future.map(c=>card(c,true)).join('')}</section>`;
 dialog.setAttribute('aria-label','Fonds de carte');
 const panel=menu.querySelector('div');
 for(const el of panel.querySelectorAll('[data-editor-terrain-toggle],[data-terrain-legend],[data-gps-terrain-details],[data-gps-terrain-legend],[data-gps-map-status]'))dialog.querySelector('footer').append(el);
 panel.remove();
 controls.append(dialog);
 trigger.style.borderRadius='50%';
 for(const el of [trigger,dialog]){
  el.addEventListener('pointerdown',()=>{trigger.dataset.touch='';dialog.dataset.touch=''});
  el.addEventListener('keydown',()=>{delete trigger.dataset.touch;delete dialog.dataset.touch});
 }
 trigger.onclick=e=>{
  e.preventDefault();e.stopPropagation();
  for(const img of dialog.querySelectorAll('img:not([src])')){
   const id=img.dataset.preview;
   const photo=id==='satellite'||id==='hybrid';
   img.src='https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER='+(photo?'ORTHOIMAGERY.ORTHOPHOTOS':'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2')+'&STYLE=normal&FORMAT=image/'+(photo?'jpeg':'png')+'&TILEMATRIXSET='+(photo?'PM':'PM_0_19')+'&TILEMATRIX=15&TILEROW=11353&TILECOL=17063';
   if(id==='standard'||id==='night')img.src='https://tile.openstreetmap.org/15/17063/11353.png';
  }
  dialog.showModal();dialog.scrollTop=0;
 };
 dialog.querySelector('header button').onclick=()=>dialog.close();
 dialog.onclick=e=>{
  if(e.target===dialog&&e.clientY<dialog.getBoundingClientRect().top)dialog.close();
  const info=e.target.closest('[data-about]');
  if(info){
   const open=info.getAttribute('aria-expanded')==='true';
   dialog.querySelector('.atlas-info')?.remove();
   for(const b of dialog.querySelectorAll('[data-about]'))b.setAttribute('aria-expanded','false');
   if(!open){
    const [,label,description]=[...cards,...future].find(c=>c[0]===info.dataset.about);
    const note=document.createElement('div');note.className='atlas-info';note.setAttribute('role','status');
    note.textContent=label+' · '+description;
    info.setAttribute('aria-expanded','true');
    const group=info.closest('section'),items=Array.from(group.children);
    items[Math.min(items.length-1,Math.floor(items.indexOf(info.parentElement)/3)*3+2)].after(note);
    note.scrollIntoView({block:'nearest'});
   }
   return;
  }
  const id=e.target.closest('[data-choice]')?.dataset.choice;
  if(!id||(!premium&&id!=='standard'))return;
  try{localStorage.setItem(storageKey,id)}catch{}
  dialog.close();choose(id);
 };
 return id=>{for(const b of dialog.querySelectorAll('[data-choice]'))b.setAttribute('aria-pressed',String(b.dataset.choice===id))};
}
let assets;
function script(src){
 return new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=fail;document.head.append(s)});
}
async function style(){
 const res=await fetch('/carto/liberty.json');
 if(!res.ok)throw Error('style');
 const json=await res.json();
 const css=document.createElement('link');css.rel='stylesheet';css.href='/carto/gl.css';document.head.append(css);
 await script('/carto/gl.js');await script('/carto/bridge.js');
 for(const layer of json.layers){
  const paint=layer.paint??={};
  if(layer.type==='fill'&&layer['source-layer']==='building')Object.assign(paint,{'fill-color':'#cacaca','fill-outline-color':'#aaa'});
  if(layer.type==='background')paint['background-color']='#efefed';
  if(layer.type==='line'&&layer['source-layer']==='transportation'&&/minor|residential|service/i.test(layer.id))paint['line-color']=/case|casing|outline/i.test(layer.id)?'#595959':'#fff';
  if(layer.type==='symbol'&&layer['source-layer']==='transportation_name')Object.assign(paint,{'text-color':'#161616','text-halo-color':'white','text-halo-width':2});
 }
 return json;
}
export async function vector(row,current,ready,fail){
 let layer,timer;
 const abort=()=>{clearTimeout(timer);if(layer&&row.vector===layer){row.vector=null;row.map.removeLayer(layer)}};
 try{
  const json=await (assets??=style());
  if(!current())return;
  layer=row.L.maplibreGL({style:structuredClone(json),interactive:false,pane:'tilePane',attribution:'<a href="https://openfreemap.org/">OpenFreeMap</a> · © OpenMapTiles · © OpenStreetMap contributors'});
  row.vector=layer;layer.addTo(row.map);
  const gl=layer.getMaplibreMap?.()||layer._glMap;const el=gl.getContainer();el.style.zIndex='2';el.style.opacity=0;el.style.pointerEvents='none';
  const fallback=()=>{if(current()&&row.vector===layer){abort();fail()}};
  timer=setTimeout(fallback,12000);

  gl.on('error',fallback);
  gl.once('idle',()=>{clearTimeout(timer);if(current()&&row.vector===layer){el.style.opacity=1;ready()}});
 }catch{abort();if(current())fail()}
}

