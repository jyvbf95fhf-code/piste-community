const key='piste.creator.carto.v1';
export function preferred(premium,initial){
 if(!premium)return 'standard';
 try{return localStorage.getItem(key)||initial}catch{return initial}
}
export function picker(controls,premium,choose){
 const menu=controls.querySelector('.creator-layers'),trigger=menu?.querySelector('summary');
 if(!trigger)return;
 const dialog=document.createElement('dialog');
 dialog.id='creator-atlas';
 const cards=[['standard','OpenStreetMap'],['terrain','Plan IGN'],['satellite','Satellite'],['hybrid','Satellite + chemins'],['night','Nuit']];
 dialog.innerHTML=`<style>
 #creator-atlas{position:fixed;inset:auto 0 0;margin:auto auto 0;background:#fff;color:#152637;width:min(100%,520px);max-width:100%;max-height:80dvh;box-sizing:border-box;border:0;border-radius:26px 26px 0 0;padding:16px 18px max(24px,env(safe-area-inset-bottom));box-shadow:0 -8px 36px #00162720;font:15px system-ui;overflow:auto}
 #creator-atlas:not([open]){display:none}
 #creator-atlas::backdrop{background:#10243852}
 #creator-atlas header{display:flex;align-items:center;justify-content:space-between;font-size:19px;margin-bottom:16px;position:static;background:none}
 #creator-atlas button{display:block;position:static;width:auto;height:auto;min-width:0;background:none;color:inherit;border:0;padding:0;box-shadow:none;font:600 13px system-ui;white-space:normal;cursor:pointer}
 #creator-atlas header button{border-radius:50%;background:#eef3f6;font-size:24px;width:44px;height:44px}
 #creator-atlas section{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px 10px;align-items:start}
 #creator-atlas img{width:100%;height:72px;display:block;object-fit:cover;border-radius:11px;margin-bottom:7px;background:linear-gradient(35deg,#cae4bd,#ece9dc)}
 #creator-atlas [aria-pressed=true] img{outline:3px solid #007996;outline-offset:2px}
 #creator-atlas [aria-pressed=true]{color:#00738e}
 #creator-atlas :disabled img{opacity:.42}
 #creator-atlas small{display:block;color:#805516;font-size:11px;margin-top:3px}
 #creator-atlas footer{margin-top:20px;border-top:1px solid #ddd;padding-top:14px;color:#516476;font-size:13px;position:static;background:none}
 #creator-atlas [hidden]{display:none!important}
 #creator-atlas footer button{padding:10px;background:#eef3f6;border-radius:10px}
 #creator-atlas footer button[aria-pressed=true]{background:#d4f1f6}
 </style><header><strong>Fonds de carte</strong><button type="button" aria-label="Fermer">×</button></header><section>${cards.map(([id,label])=>`<button type="button" data-choice="${id}" ${!premium&&id!=='standard'?'disabled':''}><img alt="" data-preview="${id}">${label}${!premium&&id!=='standard'?'<small>🔒 Premium</small>':''}</button>`).join('')}</section><footer>${premium?'':'Les autres cartes sont incluses dans Premium.'}</footer>`;
 dialog.setAttribute('aria-label','Fonds de carte');
 const panel=menu.querySelector('div');
 for(const el of panel.querySelectorAll('[data-editor-terrain-toggle],[data-terrain-legend]'))dialog.querySelector('footer').append(el);
 panel.remove();
 controls.append(dialog);
 trigger.style.borderRadius='50%';
 trigger.onclick=e=>{
  e.preventDefault();e.stopPropagation();
  for(const img of dialog.querySelectorAll('img:not([src])')){
   const id=img.dataset.preview;
   const photo=id==='satellite'||id==='hybrid';
   img.src='https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER='+(photo?'ORTHOIMAGERY.ORTHOPHOTOS':'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2')+'&STYLE=normal&FORMAT=image/'+(photo?'jpeg':'png')+'&TILEMATRIXSET='+(photo?'PM':'PM_0_19')+'&TILEMATRIX=15&TILEROW=11353&TILECOL=17063';
   img.style.filter=id==='night'?'invert(1) hue-rotate(180deg)':id==='standard'?'grayscale(.7)':id==='hybrid'?'contrast(1.3)':'';
  }
  dialog.showModal();
 };
 dialog.querySelector('header button').onclick=()=>dialog.close();
 dialog.onclick=e=>{
  if(e.target===dialog&&e.clientY<dialog.getBoundingClientRect().top)dialog.close();
  const id=e.target.closest('[data-choice]')?.dataset.choice;
  if(!id||(!premium&&id!=='standard'))return;
  try{localStorage.setItem(key,id)}catch{}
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
