// Local touch protection only. No GPS, session or persistence mutation.
export function createGpsTouchGuard({onLock=()=>{},onUnlock=()=>{},setTimeout=globalThis.setTimeout,clearTimeout=globalThis.clearTimeout}={}){
 let locked=false,timer=null,epoch=0;
 const release=()=>{epoch++;if(timer!==null)clearTimeout(timer);timer=null;};
 const unlock=()=>{release();if(!locked)return;locked=false;onUnlock();};
 return {lock(){release();locked=true;onLock();},press(){release();if(!locked)return;const current=epoch;timer=setTimeout(()=>{if(current===epoch&&locked)unlock();},2000);},release,unlock,dispose(){release();locked=false;}};
}

// Keep the hold owned by the button instead of Safari's text/callout gestures.
export function bindGpsTouchUnlock(button,guard){
 let pointerId=null,touchId=null;
 const cancel=()=>{
  const id=pointerId;pointerId=null;touchId=null;guard.release();
  delete button.dataset.holdActive;
  try{if(id!==null&&button.hasPointerCapture?.(id))button.releasePointerCapture(id);}catch{}
 };
 const outside=point=>{
  const r=button.getBoundingClientRect();
  return point.clientX<r.left||point.clientX>r.right||point.clientY<r.top||point.clientY>r.bottom;
 };
 const release=event=>{
  if(pointerId===null||event.pointerId!==pointerId)return;
  cancel();
 };
 button.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch'||touchId!==null||event.isPrimary===false||event.button!==0||pointerId!==null)return;
  event.preventDefault();pointerId=event.pointerId;
  try{button.setPointerCapture?.(pointerId);}catch{}
  button.dataset.holdActive='true';
  guard.press();
 });
 for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,release);
 button.addEventListener('pointerleave',event=>{
  if(!button.hasPointerCapture?.(event.pointerId))release(event);
 });
 button.addEventListener('pointermove',event=>{
  if(event.pointerId!==pointerId)return;
  if(outside(event))release(event);
 });
 // Touch Events are handled directly in iPhone web views as well as Safari.
 button.addEventListener('touchstart',event=>{
  event.preventDefault();
  if(touchId!==null||pointerId!==null)return;
  if(event.touches.length!==1)return;
  touchId=event.touches[0].identifier;button.dataset.holdActive='true';guard.press();
 },{passive:false});
 button.addEventListener('touchmove',event=>{
  if(touchId===null)return;event.preventDefault();
  const touch=[...event.touches].find(point=>point.identifier===touchId);
  if(!touch||event.touches.length!==1||outside(touch))cancel();
 },{passive:false});
 button.addEventListener('touchend',event=>{
  if(touchId!==null&&[...event.changedTouches].some(point=>point.identifier===touchId))cancel();
 });
 button.addEventListener('touchcancel',()=>{if(touchId!==null)cancel();});
 button.addEventListener('contextmenu',event=>event.preventDefault());
 return cancel;
}

// Real OPS map. A timer only arms the prompt. An independent confirmation is mandatory.
export function bindOpsGpsUnlock(panel,guard,note=()=>{},win=window){
 const doc=panel.ownerDocument,remove=[];
 let current=null;
 function listen(el,name,fn){el.addEventListener(name,fn,{passive:false});remove.push(()=>el.removeEventListener(name,fn));}
 function reset(){
  if(!current)return;
  const {button,label,timer}=current;current=null;
  win.clearTimeout(timer);delete button.dataset.holdActive;button.textContent=label;
 }
 function cancel(){if(current){reset();note('unlock_cancel');}}
 function outside(b,p){
  const r=b.getBoundingClientRect();
  return p.clientX<r.left||p.clientX>r.right||p.clientY<r.top||p.clientY>r.bottom;
 }
 function start(button,id,event){
  if(panel.hidden||!panel.isConnected||doc.hidden)return;
  event.preventDefault();
  if(current){cancel();return;}
  const hold=current={button,id,label:button.textContent,at:event.timeStamp,ready:false};
  button.dataset.holdActive='true';note('unlock_press');
  hold.timer=win.setTimeout(()=>{
   if(current!==hold)return;
   hold.ready=true;button.textContent='Relâchez pour confirmer';
  },2000);
 }
 function end(button,id,event,point){
  if(current?.button!==button||current.id!==id)return;
  event.preventDefault();
  if(!current.ready||!(event.timeStamp-current.at>=2000)||doc.hidden||panel.hidden||!panel.isConnected||point&&outside(button,point))return cancel();
  reset();
  const rescue=button.hasAttribute('data-gps-rescue');
  if(!win.confirm(rescue?'Confirmer le déverrouillage de secours ?':'Déverrouiller l’écran et revenir à la carte ?')||doc.hidden||panel.hidden||!panel.isConnected){note('unlock_cancel');return;}
  if(rescue)note('unlock_backup');
  guard.unlock();
 }
 for(const button of panel.querySelectorAll('[data-gps-touch-unlock]')){
  // The backup uses Pointer Events on iPhone, independently of native touch handlers.
  const nativeTouch=!button.hasAttribute('data-gps-rescue')||!win.PointerEvent;
  if(nativeTouch){
   listen(button,'touchstart',e=>{e.preventDefault();if(e.touches.length!==1)return cancel();start(button,'t'+e.touches[0].identifier,e);});
   listen(button,'touchmove',e=>{e.preventDefault();if(e.touches.length!==1||outside(button,e.touches[0]))cancel();});
   listen(button,'touchend',e=>{for(const t of e.changedTouches)end(button,'t'+t.identifier,e,t);});
   listen(button,'touchcancel',cancel);
  }
  listen(button,'pointerdown',e=>{
   if(nativeTouch&&e.pointerType==='touch'||e.button!==0)return;
   if(e.isPrimary===false)return cancel();
   start(button,'p'+e.pointerId,e);
   try{button.setPointerCapture(e.pointerId);}catch{}
  });
  listen(button,'pointermove',e=>{if(current?.id==='p'+e.pointerId&&outside(button,e))cancel();});
  listen(button,'pointerup',e=>end(button,'p'+e.pointerId,e,e));
  for(const name of ['pointercancel','lostpointercapture'])listen(button,name,e=>{if(current?.id==='p'+e.pointerId)cancel();});
  listen(button,'keydown',e=>{if(!e.repeat&&[' ','Enter'].includes(e.key))start(button,e.key,e);});
  listen(button,'keyup',e=>end(button,e.key,e));
  listen(button,'blur',cancel);
  listen(button,'contextmenu',e=>e.preventDefault());
 }
 listen(doc,'visibilitychange',()=>{if(doc.hidden)cancel();});
 listen(win,'pagehide',cancel);listen(win,'blur',cancel);
 const dispose=guard.dispose;
 guard.dispose=()=>{reset();for(const off of remove)off();dispose();};
 return reset;
}
