export const pagePath=path=>path.replace(/\/+$/,'')||'/';
const routes=new Set(['/','/community','/community/search','/community/contacts','/live','/sessions','/tracks','/dogs','/notifications','/profile','/profile/account','/profile/notifications','/notifications/preferences','/statistics','/profile/dogs','/profile/sync','/operational','/admin','/jumolf','/scientific']);
export function refreshPage(path){
 const page=pagePath(path);
 if(routes.has(page))return true;
 const match=page.match(/^\/(community\/(?:profile|post)|dogs|sessions|tracks)\/([^/]+)$/);
 if(!match)return false;
 try{
  const id=decodeURIComponent(match[2]);
  return !!id&&!id.includes('/')&&!['new','edit','.','..'].includes(id);
 }catch{return false;}
}
export function finishedSession(record){
 const phase=record?.searchState?.phase??record?.phase??record?.preparationState?.phase;
 if(['active','paused'].includes(record?.trackingState)||record?.status==='En cours')return false;
 if(['SEARCH_RUNNING','SEARCH_PAUSED','LAYING','PREPARATION','LAYING_WAIT','SEARCH_READY'].includes(phase))return false;
 return ['DEBRIEF','ARCHIVED'].includes(phase)||['Terminée','Archivée'].includes(record?.status);
}
export function checkSync(result){
 if(!result||result.errors?.length||['error','offline','conflict','deferred','pending','syncing'].includes(result.state))throw Error('Synchronisation incomplète');
}
export function pullButtons(path,enabled){
 return enabled&&['/','/notifications','/community','/sessions','/tracks','/live','/profile/sync'].includes(pagePath(path));
}
const threshold=55;
export function pullState(dx,dy){
 if(Math.max(Math.abs(dx),Math.abs(dy))<4)return 'wait';
 if(dy<=0||Math.abs(dx)>.95*dy)return 'cancel';
 return dy>=threshold?'ready':'pull';
}
export function attachPullRefresh({refresh,enabled,doc=document,win=window}){
 const hint=doc.createElement('div');
 hint.className='piste-pull';
 hint.setAttribute('role','status');
 hint.setAttribute('aria-live','polite');
 hint.hidden=true;
 doc.body.append(hint);
 let drag=null,busy=false,timer;
 function visibleOverlay(){
  const nodes=doc.querySelectorAll?.('[aria-modal="true"],video')||[];
  return Array.from(nodes).some(node=>node.getClientRects().length&&!node.closest('[hidden],dialog:not([open])'));
 }
 const eligible=()=>!visibleOverlay()&&refreshPage(win.location.pathname)&&enabled()&&!doc.querySelector('dialog[open],[data-sync-dirty="true"],[data-gps-live],.live-observer-view,.terrain-stream,form:focus-within,[data-personal-cloud-form] input:checked,[data-piste-select]:checked,[data-web-push]:disabled');
 function clear(){
  drag=null;hint.hidden=true;hint.textContent='';clearTimeout(timer);
 }
 function show(state,label){
  hint.hidden=false;
  hint.dataset.state=state;
  if(hint.textContent!==label)hint.textContent=label;
 }
 function start(event){
  if(busy)return;
  clear();
  if(event.touches.length!==1||win.scrollY>3||!eligible())return;
  const target=event.target;
  if((target!==doc.body&&!target.closest?.('#app'))||target.closest?.('.leaflet-container,.gps-map,.maplibregl-map,[data-real-map-reader],canvas,svg.leaflet-zoom-animated,label,input,button[disabled],button[type="submit"],[data-web-push],select,textarea,[contenteditable],.bottom-nav,[role="slider"]'))return;
  for(let n=target;n&&n!==doc.body;n=n.parentElement)if(n.scrollTop>3)return;
  const {clientX:x,clientY:y}=event.touches[0];
  if(x<14||x>win.innerWidth-14)return;
  drag={x,y,href:win.location.href,ready:false,claimed:false};

 }
 function move(event){
  if(!drag)return;
  if(event.touches.length!==1||win.scrollY>3||win.location.href!==drag.href)return clear();
  const t=event.touches[0],dy=t.clientY-drag.y;
  const dx=t.clientX-drag.x;
  const state=pullState(dx,dy);
  // WebKit may own the bounce already. We can still track a pull at the top.
  if(state==='cancel'){
   if(!drag.claimed&&Math.abs(dx)<12&&Math.abs(dy)<8)return;
   return clear();
  }
  if(state==='wait'){if(!hint.hidden)clear();return;}
  if(event.cancelable)event.preventDefault();
  drag.claimed=true;
  drag.ready=state==='ready'||(drag.ready&&dy>=threshold-7);
  hint.style.setProperty('--pull-progress',Math.min(1,dy/threshold)*360+'deg');
  hint.style.setProperty('--pull-offset',Math.min(58,dy*.58)+'px');
  show(state,drag.ready?'Relâche pour actualiser':'Tire pour actualiser');
 }
 async function end(event){
  if(!drag)return;
  if(drag.claimed&&event.cancelable)event.preventDefault();
  if(!drag.ready||win.scrollY>3||event.touches.length||win.location.href!==drag.href||!eligible())return clear();
  
  const url=drag.href;
  drag=null;busy=true;
  show('busy','Actualisation…');
  try{
   if(win.navigator.onLine===false)throw Error();
   const complete=await refresh(pagePath(win.location.pathname));
   if(complete===false||win.location.href!==url)return clear();
   show('done','Actualisé');
  }catch{show('failed',win.navigator.onLine===false?'Hors connexion':'Actualisation incomplète');}
  finally{
   busy=false;
   if(hint.hidden||win.location.href!==url)clear();
   else timer=setTimeout(clear,hint.dataset.state==='done'?1000:2400);
  }
 }
 // Install before the first finger lands, and capture before child widgets.
 let listening=false;
 function syncPage(){
  const active=refreshPage(win.location.pathname);
  if(active===listening)return;
  listening=active;
  if(!active)clear();
  for(const [name,handler,passive] of [['touchstart',start,true],['touchmove',move,false],['touchend',end,false],['touchcancel',clear,true]]){
   if(active)doc.addEventListener(name,handler,{passive,capture:true});
   else doc.removeEventListener(name,handler,true);
  }
 }
 win.addEventListener('pagehide',clear);
 syncPage();
 return syncPage;
}
