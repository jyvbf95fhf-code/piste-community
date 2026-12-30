import {fieldMediaTrack} from './field-media.mjs';
import {escapeHTML as e} from './components.mjs';

export function coachingVideoSlot(sessionId,kind,sessionType='coaching',localId=sessionId,surface){
 return sessionId||(kind==='camera'&&sessionType==='ops')?`<div class="coaching-video-pilot" data-coaching-video="${e(kind)}" data-video-session="${e(sessionId||'')}" data-video-type="${e(sessionType)}" data-field-live-local="${e(localId||'')}"${surface?' data-video-surface="'+e(surface)+'"':''}></div>`:'';
}

// Load the pinned SDK only when the user opens a video room.
const isTeamViewer=state=>state.kind==='viewer'&&['session','coach'].includes(state.surface);
const sdkUrl=new URL('./vendor/livekit-client.mjs',import.meta.url).href;
let current;

export function liveCameraTrack(sessionId,type){
 return (current?.slot.dataset.fieldLiveLocal||current?.sessionId)===sessionId&&current?.sessionType===type?current.cameraTrack:null;
}

import {splitVideo,removeSplit} from './terrain-stream.mjs';
// Keep the last authorization only for the existing 18 s check window.
// A refusal is final. Retry one transient failure without starting another room.
export async function verifyVideoAccess(check,active,waiting,delay=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now){
 const deadline=now()+18000;
 for(let attempt=0;attempt<2;attempt++){
  if(!active()||deadline<=now())return false;
  try{
   const response=await check(Math.max(1,deadline-now()));
   if(!active()||now()>deadline)return false;
   if(response.ok)return true;
   if(![408,429,500,502,503,504,520,522,524].includes(response.status))return false;
  }catch(error){
   if(!['AbortError','TimeoutError','TypeError','NetworkError'].includes(error?.name))return false;
  }
  if(attempt||!active()||deadline-now()<1800)return false;
  waiting();await delay(850);
 }
 return false;
}
function cameraPreview(state,slot){
 const video=state.media;
 if(!slot.closest?.('.shared-terrain[data-coaching-heading="active"] .gps-map-controls')){slot.append(video);return;}
 const box=document.createElement('div'),toggle=document.createElement('button');
 box.className='piste-self-view';toggle.type='button';
 box.append(video,toggle);slot.append(box);
 const frame=slot.closest('.gps-map-stage')||slot.closest('.shared-terrain');
 let drag=null;
 function place(){
  const r=frame.getBoundingClientRect(),anchor=slot.getBoundingClientRect();
  const floor=frame.closest('.shared-terrain')?.querySelector('.gps-actions')?.getBoundingClientRect().top||r.bottom;
  const x=Math.max(r.left+8,Math.min(r.left+(state.previewX??12),r.right-box.offsetWidth-72));
  const y=Math.max(r.top+8,Math.min(r.top+(state.previewY??Math.min(246,r.height*.21+62)),floor-box.offsetHeight-12,r.bottom-box.offsetHeight-12));
  box.style.left=(x-anchor.left)+'px';box.style.top=(y-anchor.top)+'px';
 }
 function resize(){
  video.hidden=!!state.mini;
  toggle.textContent=state.mini?'Voir mon retour':'Réduire';
  toggle.setAttribute('aria-expanded',String(!state.mini));place();
 }
 toggle.onclick=event=>{event.stopPropagation();state.mini=!state.mini;resize();};
 box.onpointerdown=event=>{
  if(event.target===toggle||event.isPrimary===false)return;
  event.preventDefault();event.stopPropagation();box.setPointerCapture(event.pointerId);
  const r=box.getBoundingClientRect();drag={x:event.clientX-r.left,y:event.clientY-r.top};
 };
 box.onpointermove=event=>{
  if(!drag)return;
  const r=frame.getBoundingClientRect();
  state.previewX=event.clientX-drag.x-r.left;state.previewY=event.clientY-drag.y-r.top;place();
 };
 box.onpointerup=box.onpointercancel=box.onlostpointercapture=()=>{drag=null;};
 resize();
 if(globalThis.ResizeObserver){
  state.previewObserver=new ResizeObserver(place);state.previewObserver.observe(frame);state.previewObserver.observe(box);
 }
}
function paint(state){
 state.previewObserver?.disconnect();
 const slot=state.slot;
 if(!slot?.isConnected)return;
 slot.replaceChildren();
 const camera=state.kind==='camera';
 const placeholder=camera&&(!state.sessionId||state.unavailable);
 if(!state.allowed&&!placeholder){
  if(state.message){
   const status=document.createElement('small');
   status.setAttribute('role','status');
   status.textContent=state.message;
   slot.append(status);
   const retry=document.createElement('button');
   retry.type='button';
   retry.className='button button-dark';
   retry.textContent='Réessayer la caméra';
   retry.addEventListener('click',()=>void checkAccess(state));
   slot.append(retry);
  }
  return;
 }
 const button=document.createElement('button');
 button.type='button';
 button.className='button button-dark';
 const label=placeholder?'Caméra':state.busy?'Connexion vidéo…':state.room?camera?'Couper la vidéo':'Fermer la vidéo':camera?'Activer la caméra':'Ouvrir la vidéo';
 if(camera||isTeamViewer(state)){
  button.classList.add('video-camera-toggle');
  button.setAttribute('aria-label',label+(isTeamViewer(state)&&state.broadcasting?' · caméra en direct':''));
  button.setAttribute('aria-pressed',String(!!state.media));
  button.title=label;
  const stopIcon=camera&&state.media?'<path d="m3 3 18 18" stroke-width="2.5"/>':'';
  button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 5-3v10l-5-3"/>'+stopIcon+'</svg>';
  if(isTeamViewer(state)&&state.broadcasting)button.insertAdjacentHTML('beforeend','<span class="coaching-unread-dot" aria-hidden="true"></span>');
 }else button.textContent=label;
 button.disabled=state.busy;
 button.addEventListener('click',()=>{
  if(placeholder){
   state.message='Caméra pas encore disponible';
   paint(state);
   slot.querySelector('.video-camera-toggle')?.focus();
  }else if(state.room){state.dismissed=!camera;void close(state,camera?'Caméra coupée · la vidéo n’est plus diffusée.':'');}
  else {state.dismissed=false;void join(state);}
 });
 slot.append(button);
 if(camera&&state.sessionType==='ops'){
  const caption=document.createElement('span');
  caption.className='ops-live-camera-caption';
  caption.textContent='Direct';
  caption.setAttribute('aria-hidden','true');
  slot.append(caption);
 }
 if(state.message){
  const status=document.createElement('small');status.setAttribute('role','status');
  status.textContent=state.message;slot.append(status);
 }
 if(!state.media)return;
 if(camera){
  cameraPreview(state,slot);
  return;
 }
 if(slot.closest?.('.live-observer-view, .shared-terrain')&&!state.requestVideo){splitVideo(state,()=>{state.dismissed=true;void close(state);});return;}
 const resize=document.createElement('button');
 resize.type='button';
 resize.className='button button-dark';
 resize.textContent=state.expanded?'Revenir à la carte':'Agrandir';
 const toggleSize=()=>{
  state.expanded=!state.expanded;
  paint(state);
  slot.querySelector('.video-resize')?.focus();
 };
 resize.classList.add('video-resize');
 resize.addEventListener('click',toggleSize);
 if(state.expanded){
  const dialog=document.createElement('dialog');
  dialog.className='ops-video-fullscreen';
  dialog.setAttribute('aria-label',state.sessionType==='ops'?'Vidéo OPS en direct':'Vidéo Coaching en direct');
  dialog.addEventListener('cancel',event=>{event.preventDefault();toggleSize();});
  dialog.append(resize,state.media);
  slot.append(dialog);
  dialog.showModal();
 }else slot.append(state.media,resize);
}

async function request(state,action,kind=state.kind,timeout=18000){
 const surface=state.surface==='coach'?(kind==='viewer'?'session':undefined):state.surface;
 if(state.requestVideo)return state.requestVideo(action,{kind,surface});
 const accessToken=await state.getAccessToken();
 if(!accessToken)throw Error('Connexion requise.');
 return fetch('/api/coaching-video',{method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},
  body:JSON.stringify({sessionId:state.sessionId,kind,sessionType:state.sessionType,surface,action,connected:!!state.room&&kind==='camera'}),signal:AbortSignal.timeout(timeout)});
}

function detachVideo(state){
 state.previewObserver?.disconnect();
 removeSplit(state);
 const track=state.videoTrack,media=state.media;
 state.videoTrack=null;state.media=null;
 if(media){
  try{track?.detach?.(media);}catch{}
  media.remove();
 }
}

async function close(state,message=''){
 state.attempt++;
 clearInterval(state.timer);
 state.timer=null;
 const room=state.room;
 state.room=null;
 detachVideo(state);
 state.reconnecting=false;
 state.cameraTrack=null;
 state.expanded=false;
 state.busy=false;
 state.message=message;
 if(room)await room.disconnect().catch(()=>{});
 if(current===state)paint(state);
}

function showTrack(state,track){
 if(current!==state||!state.room||track.kind!=='video')return;
 if(state.videoTrack===track)return;
 detachVideo(state);
 const video=track.attach();
 state.videoTrack=track;
 video.muted=true;
 video.playsInline=true;
 video.autoplay=true;
 state.media=video;
 if(isTeamViewer(state))state.broadcasting=true;
 state.message=state.kind==='camera'?'Caméra active · vidéo diffusée, micro coupé':'Vidéo en direct';
 paint(state);
 void video.play().catch(()=>{video.controls=true;});
}

async function join(state){
 if(!state.allowed||state.busy||state.room)return;
 const attempt=++state.attempt;
 const active=()=>current===state&&state.attempt===attempt;
 state.busy=true;state.message='';paint(state);
 try{
  let response=await request(state,'join');
  if(response.status===409&&state.sessionType==='coaching'&&state.kind==='camera'){
   if(!active())return;
   if(state.surface!=='coach'){await close(state,'Une caméra diffuse déjà dans cette séance.');return;}
   state.kind='viewer';
   response=await request(state,'join');
  }
  if(!response.ok)throw Error('Accès vidéo indisponible.');
  const {url,token}=await response.json();
  const {Room,RoomEvent,DisconnectReason}=await state.loadSdk();
  if(!active())return;
  const room=new Room({adaptiveStream:true,stopLocalTrackOnUnpublish:true});
  state.room=room;
  const connected=()=>active()&&state.room===room;
  let checking=false,checkAgain=false;
  async function verify(){
   if(!connected())return;
   if(checking){checkAgain=true;return;}
   checking=true;
   try{
    const ok=await verifyVideoAccess(ms=>request(state,'check',state.kind,ms),connected,()=>{
     state.reconnecting=true;state.message='Vérification vidéo en cours…';paint(state);
    });
    if(!connected())return;
    if(!ok){await close(state,'Accès à la vidéo interrompu.');return;}
    if(state.reconnecting&&!checkAgain){
     state.reconnecting=false;
     state.message=state.media?(state.kind==='camera'?'Caméra active · vidéo diffusée, micro coupé':'Vidéo en direct'):'En attente d’une caméra en direct.';
     paint(state);
    }
   }catch{if(connected())await close(state,'Connexion vidéo interrompue.');}
   finally{checking=false;if(checkAgain&&connected()){checkAgain=false;void verify();}}
  }
  const recovering=()=>{
   if(!connected()||state.reconnecting)return;
   state.reconnecting=true;state.message='Reconnexion vidéo en cours…';paint(state);
  };
  room.on(RoomEvent.Reconnecting,recovering);
  if(RoomEvent.SignalReconnecting)room.on(RoomEvent.SignalReconnecting,recovering);
  room.on(RoomEvent.Reconnected,()=>{if(connected())void verify();});
  room.on(RoomEvent.TrackSubscribed,track=>{if(connected())showTrack(state,track);});
  room.on(RoomEvent.TrackUnsubscribed,track=>{
   if(!connected()||state.videoTrack!==track)return;
   detachVideo(state);state.expanded=false;state.broadcasting=false;state.message='En attente d’une caméra en direct.';paint(state);
  });
  room.on(RoomEvent.Disconnected,reason=>{
   if(!connected())return;
   const network=Number.isInteger(reason)&&[DisconnectReason?.SIGNAL_CLOSE,DisconnectReason?.STATE_MISMATCH,DisconnectReason?.CONNECTION_TIMEOUT].includes(reason);
   if(network&&state.sessionType==='coaching'&&state.kind==='camera'&&state.cameraTrack&&
      !state.requestVideo&&Date.now()-(state.lastReconnect||0)>60000&&document.visibilityState==='visible'){
    state.lastReconnect=Date.now();
    const nextAttempt=state.attempt+1;
    void close(state,'Connexion perdue · nouvelle tentative…').then(()=>{
     if(current===state&&state.attempt===nextAttempt&&state.slot?.isConnected&&document.visibilityState==='visible')void join(state);
    });
   }else void close(state,'Vidéo interrompue'+(Number.isInteger(reason)?' · code LiveKit '+reason:'')+'.');
  });
  await room.connect(url,token);
  if(!active()){await room.disconnect();return;}
  if(state.kind==='camera'){
   const options={simulcast:false,videoCodec:'h264',videoEncoding:{maxBitrate:550000,maxFramerate:15}};
   const existing=fieldMediaTrack(state.slot.dataset.fieldLiveLocal||state.sessionId,state.sessionType);
   const liveTrack=existing?.clone();
   let publication;
   try{
    publication=liveTrack
     ?await room.localParticipant.publishTrack(liveTrack,{...options,source:'camera'})
     :await room.localParticipant.setCameraEnabled(true,{facingMode:'environment',resolution:{width:640,height:480,frameRate:15}},options);
   }catch(error){liveTrack?.stop();throw error;}
   if(!active()){publication?.track?.stop();await room.disconnect();return;}
   if(publication?.track){
    state.cameraTrack=publication.track.mediaStreamTrack;
    showTrack(state,publication.track);
   }
  }else if(!state.media)state.message='En attente d’une caméra en direct.';
  state.busy=false;paint(state);
  if(connected())state.timer=setInterval(verify,20000);
 }catch(error){
  if(!active())return;
  const detail=String(error?.message||'');
  const message=error?.name==='NotAllowedError'?'Autorise la caméra dans les réglages de ton navigateur.'
   :/401|invalid token|invalid api key|unauthorized/i.test(detail)?'LiveKit refuse les identifiants du pilote.'
   :/websocket|network|signal|connect|fetch/i.test(detail)?'Connexion LiveKit impossible.'
   :'Impossible de démarrer la vidéo.';
  await close(state,message);
 }
}

const videoSlotKey=(slot,ownerId)=>slot&&ownerId&&[ownerId,slot.dataset.videoSession,slot.dataset.coachingVideo,slot.dataset.videoType,slot.dataset.videoSurface].join(':');

export function matchesLiveViewer(slot,nextSlot,ownerId){
 return current?.kind==='viewer'&&!!current.media&&current.slot===slot&&videoSlotKey(nextSlot,ownerId)===current.key;
}

export function syncCoachingVideo(document,{ownerId,getAccessToken,requestVideo,loadSdk=()=>import(sdkUrl)}={}){
 const slot=ownerId&&document.querySelector('[data-coaching-video]');
 const key=videoSlotKey(slot,ownerId);
 if(current?.key===key&&key){
  if(current.slot!==slot){current.slot=slot;paint(current);}
  return;
 }
 if(current){const previous=current;current=null;clearInterval(previous.statusTimer);void close(previous);}
 if(!slot)return;
 const state={key,slot,getAccessToken,requestVideo,loadSdk,kind:slot.dataset.coachingVideo,sessionId:slot.dataset.videoSession,sessionType:slot.dataset.videoType,surface:slot.dataset.videoSurface,attempt:0,allowed:false};
 current=state;
 if(!requestVideo&&state.kind==='viewer')state.statusTimer=setInterval(()=>{
  if(!state.room&&!state.busy&&globalThis.document?.visibilityState!=='hidden')void checkAccess(state);
 },state.sessionType==='coaching'&&state.surface==='session'?30000:8000);
 if(state.sessionId)void checkAccess(state);
 else paint(state);
}

async function checkAccess(state){
 if(state.checking)return;
 state.checking=true;
 try{
  const coach=state.surface==='coach';
  const team=coach||state.surface==='session';
  const response=await request(state,'check',coach?'viewer':state.kind);
  const result=await response.json?.().catch(()=>null);
  const error=response.ok?null:result;
  if(current!==state||state.room||state.busy)return;
  const broadcasting=response.ok&&result?.broadcasting===true;
  const kind=coach?(response.ok&&result?.canPublish===true&&!broadcasting?'camera':'viewer'):state.kind;
  if(response.ok&&!broadcasting)state.dismissed=false;
  const auto=broadcasting&&kind==='viewer'&&!state.dismissed&&!state.requestVideo&&state.surface!=='session';
  if(!auto&&state.allowed===response.ok&&state.broadcasting===broadcasting&&state.kind===kind&&kind==='viewer')return;
  state.kind=kind;
  state.allowed=response.ok;
  state.broadcasting=broadcasting;
  state.unavailable=error?.code==='publisher-unavailable';
  state.message=!response.ok&&!state.unavailable&&state.kind==='camera'
   ?error?.error||'Caméra indisponible · HTTP '+response.status+'.':'';
  paint(state);
  if(auto)void join(state);
 }catch{
  if(current!==state||state.kind!=='camera')return;
  state.message='Caméra indisponible · connexion au service vidéo impossible.';
  paint(state);
 }finally{state.checking=false;}
}

if(typeof window!=='undefined')window.addEventListener('pagehide',()=>{
 if(current){const previous=current;current=null;clearInterval(previous.statusTimer);void close(previous);}
});

export function videoObservation(){
 const camera=broadcastingCamera();
 const watching=!!(current?.room&&current.kind==='viewer'&&current.videoTrack&&current.media&&!current.media.paused);
 return {camera,watching,viewers:camera?current.room.remoteParticipants?.size||0:0};
}
export const broadcastingCamera=()=>Boolean(current?.room&&current.kind==='camera'&&current.cameraTrack?.readyState==='live');
