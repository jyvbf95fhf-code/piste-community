const routes=new Set(['/','/community','/community/contacts','/live','/sessions','/tracks','/dogs','/notifications','/profile','/profile/account','/statistics']);
export const refreshPage=path=>routes.has(path)||/^\/community\/(profile|post)\/[a-zA-Z0-9_-]+$/.test(path);
export function pullState(dx,dy){
 if(Math.max(Math.abs(dx),Math.abs(dy))<8)return 'wait';
 if(dy<=0||Math.abs(dx)>.7*dy)return 'cancel';
 return dy>=84?'ready':'pull';
}
export function attachPullRefresh({refresh,enabled,doc=document,win=window}){
 const hint=doc.createElement('div');
 hint.className='piste-pull';
 hint.setAttribute('role','status');
 hint.setAttribute('aria-live','polite');
 hint.hidden=true;
 doc.body.append(hint);
 let drag=null,busy=false,timer;
 const eligible=()=>refreshPage(win.location.pathname)&&enabled()&&!doc.querySelector('dialog[open],[aria-modal="true"],[data-sync-dirty="true"],[data-gps-live],.live-observer-view,.terrain-stream,video,form:focus-within');
 function clear(){
  doc.removeEventListener('touchmove',move);drag=null;hint.hidden=true;hint.textContent='';clearTimeout(timer);
 }
 function show(state,label){
  hint.hidden=false;
  hint.dataset.state=state;
  if(hint.textContent!==label)hint.textContent=label;
 }
 function start(event){
  if(busy)return;
  clear();
  if(event.touches.length!==1||win.scrollY>0||!eligible())return;
  const target=event.target;
  if(!target.closest?.('#app')||target.closest('.leaflet-container,.gps-map,.maplibregl-map,[data-real-map-reader],canvas,svg.leaflet-zoom-animated,label,input,button,select,textarea,[contenteditable],.bottom-nav,[role="slider"]'))return;
  for(let n=target;n&&n!==doc.body;n=n.parentElement)if(n.scrollTop>0)return;
  const {clientX:x,clientY:y}=event.touches[0];
  if(x<24||x>win.innerWidth-24)return;
  drag={x,y,href:win.location.href,ready:false};
  doc.addEventListener('touchmove',move,{passive:false});
 }
 function move(event){
  if(!drag)return;
  if(event.touches.length!==1||win.scrollY>0||win.location.href!==drag.href)return clear();
  const t=event.touches[0],dy=t.clientY-drag.y;
  const state=pullState(t.clientX-drag.x,dy);
  if(state==='cancel'||!event.cancelable)return clear();
  if(state==='wait'){if(!hint.hidden)clear();return;}
  event.preventDefault();
  drag.ready=state==='ready';
  hint.style.setProperty('--pull-offset',Math.min(58,dy*.58)+'px');
  show(state,drag.ready?'Relâche pour actualiser':'Tire pour actualiser');
 }
 async function end(event){
  if(!drag)return;
  if(!drag.ready||event.touches.length||win.location.href!==drag.href||!eligible())return clear();
  doc.removeEventListener('touchmove',move);
  const url=drag.href;
  drag=null;busy=true;
  show('busy','Actualisation…');
  try{
   if(win.navigator.onLine===false)throw Error();
   await refresh(win.location.pathname);
   show('done','Actualisé');
  }catch{show('failed',win.navigator.onLine===false?'Hors connexion':'Actualisation impossible');}
  finally{
   busy=false;
   if(win.location.href!==url)clear();
   else timer=setTimeout(clear,hint.dataset.state==='done'?1000:2400);
  }
 }
 doc.addEventListener('touchstart',start,{passive:true});
 
 doc.addEventListener('touchend',end,{passive:true});
 doc.addEventListener('touchcancel',clear,{passive:true});
 win.addEventListener('pagehide',clear);
}
