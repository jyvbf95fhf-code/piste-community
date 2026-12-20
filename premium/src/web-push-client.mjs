const savedKey='piste-v2-push-owner';
const preference=id=>'piste-v2-push-choice:'+id;
const saved=storage=>JSON.parse(storage.getItem(savedKey)||'null');
const unsupported='Sur iPhone, ouvrez PISTE depuis son icône sur l’écran d’accueil.';
const changed='Le compte a changé.';
let tail=Promise.resolve();
function serialize(fn){
 const result=tail.then(fn,fn);
 tail=result.catch(()=>{});
 return result;
}
async function ready(sw){
 let timer;
 try{return await Promise.race([sw.ready,new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('Installation en cours. Rechargez PISTE puis réessayez.')),12000);
 })])}finally{clearTimeout(timer)}
}
// Only the account that registered an endpoint can remove it remotely.
const retiredKey=id=>'piste-v2-push-retired:'+id;
function retired(storage,id){
 try{
  const list=JSON.parse(storage.getItem(retiredKey(id))||'[]');
  return Array.isArray(list)?list.filter(x=>typeof x==='string').slice(-5):[];
 }catch{return []}
}
function retire(storage,record){
 if(!record?.ownerId||!record.endpoint)return;
 try{
  const list=retired(storage,record.ownerId).filter(x=>x!==record.endpoint);
  storage.setItem(retiredKey(record.ownerId),JSON.stringify([...list,record.endpoint].slice(-5)));
 }catch{}
}
function forgetRetired(storage,id,endpoint){
 const list=retired(storage,id);
 if(!list.includes(endpoint))return;
 const pending=list.filter(x=>x!==endpoint);
 if(pending.length)storage.setItem(retiredKey(id),JSON.stringify(pending));
 else storage.removeItem(retiredKey(id));
}
async function drain(storage,id,getOwnerId,call){
 const list=retired(storage,id);
 for(const endpoint of list){
  if(getOwnerId()!==id)return;
  try{
   const result=await call({operation:'push-unsubscribe',endpoint});
   if(result?.subscribed!==false||getOwnerId()!==id)continue;
   forgetRetired(storage,id,endpoint);
  }catch{return}
 }
}
export async function leavePushAccount({ownerId,getOwnerId,call,navigator=globalThis.navigator,storage=globalThis.localStorage}){
 if(!ownerId||!navigator?.serviceWorker)return;
 let timer;
 const work=serialize(async()=>{
  if(getOwnerId()!==ownerId)return;
  try{if(saved(storage)?.ownerId===ownerId)await detach('__signed-out__',navigator,storage);}
  finally{await drain(storage,ownerId,getOwnerId,call);}
 });
 // A slow connection must not block sign-out.
 try{await Promise.race([work,new Promise(resolve=>{timer=setTimeout(resolve,1800)})]);}
 catch{}finally{clearTimeout(timer)}
}
async function detach(ownerId,navigator,storage){
 const record=saved(storage);
 if(!record||record.ownerId===ownerId)return;
 retire(storage,record);
 const reg=await navigator.serviceWorker.getRegistration('/');
 const sub=await reg?.pushManager.getSubscription();
 if(sub&&sub.endpoint===record.endpoint){
  // Import only a still-active legacy opt-in. Old manual deactivations left a stale record.
  if(storage.setItem&&!storage.getItem(preference(record.ownerId)))storage.setItem(preference(record.ownerId),'on');
  await sub.unsubscribe();
 }
 if(saved(storage)?.endpoint===record.endpoint)storage.removeItem(savedKey);
}
export function reconcileWebPushOwner(ownerId,{navigator=globalThis.navigator,storage=globalThis.localStorage}={}){
 return serialize(async()=>{if(ownerId&&navigator?.serviceWorker)await detach(ownerId,navigator,storage)}).catch(()=>{});
}
export async function hasWebPushSubscription(ownerId,{navigator=globalThis.navigator,storage=globalThis.localStorage,Notification=globalThis.Notification}={}){
 try{
  if(!ownerId||Notification?.permission!=='granted'||storage.getItem(preference(ownerId))==='off')return false;
  const record=saved(storage);
  if(record?.ownerId!==ownerId)return false;
  const reg=await navigator?.serviceWorker?.getRegistration('/');
  const sub=await reg?.pushManager.getSubscription();
  return !!sub&&sub.endpoint===record.endpoint;
 }catch{return false}
}
export async function configureWebPush({call,enable,navigator=globalThis.navigator,Notification=globalThis.Notification,ownerId,getOwnerId,storage=globalThis.localStorage,automatic=false,test=false}={}){
 const check=()=>{if(!ownerId||getOwnerId()!==ownerId)throw Error(changed)};
 check();
 if(!navigator?.serviceWorker||!Notification)throw Error(unsupported);
 // Request permission synchronously inside the user's tap, never during startup.
 const permission=enable&&!automatic&&!test&&Notification.permission==='default'?Notification.requestPermission():Notification.permission;
 return serialize(async()=>{
  check();
  const key=preference(ownerId);
  await detach(ownerId,navigator,storage);
  check();
  await drain(storage,ownerId,getOwnerId,call);
  check();
  if((automatic||test)&&storage.getItem(key)==='off')return;
  if(automatic&&storage.getItem(key)!=='on'&&saved(storage)?.ownerId!==ownerId)return;
  if(enable&&await permission!=='granted')throw Error('Autorisez les notifications de PISTE dans les réglages de votre appareil.');
  check();
  if(!enable)storage.setItem(key,'off');
  const reg=await ready(navigator.serviceWorker);
  check();
  if(!reg?.pushManager)throw Error(unsupported);
  let sub=await reg.pushManager.getSubscription();
  check();
  const previous=saved(storage);
  if(previous?.ownerId===ownerId&&previous.endpoint!==sub?.endpoint){
   retire(storage,previous);
   storage.removeItem(savedKey);
   await drain(storage,ownerId,getOwnerId,call);
   check();
  }
  if(!enable){
   if(sub&&saved(storage)?.ownerId===ownerId){
    retire(storage,previous);
    await sub.unsubscribe();
    check();
    storage.removeItem(savedKey);
    await drain(storage,ownerId,getOwnerId,call);
   }else storage.removeItem(savedKey);
   return 'Notifications désactivées sur cet appareil.';
  }
  if(automatic&&storage.getItem(key)!=='on'&&!(sub&&saved(storage)?.ownerId===ownerId&&saved(storage)?.endpoint===sub.endpoint))return;
  if(test&&(!sub||saved(storage)?.ownerId!==ownerId||saved(storage)?.endpoint!==sub.endpoint))throw Error('Activez les notifications avant le test.');
  if(sub&&saved(storage)?.ownerId!==ownerId){
   await sub.unsubscribe();sub=null;check();
  }
  if(!sub){
   const {publicKey}=await call({operation:'push-public-key'});
   check();
   const base=publicKey.replace(/-/g,'+').replace(/_/g,'/');
   const raw=atob(base+'='.repeat((4-base.length%4)%4));
   sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});
  }
  try{
   check();
   await call({operation:'push-subscribe',subscription:sub.toJSON()});
   check();
   storage.setItem(savedKey,JSON.stringify({ownerId,endpoint:sub.endpoint}));
   forgetRetired(storage,ownerId,sub.endpoint);
   storage.setItem(key,'on');failed=false;
  }catch(error){
   if(getOwnerId()!==ownerId||saved(storage)?.endpoint!==sub.endpoint){
    if(getOwnerId()!==ownerId)retire(storage,{ownerId,endpoint:sub.endpoint});
    await sub.unsubscribe();
   }
   throw error;
  }
  if(test){
   await reg.showNotification('PISTE · Test local',{body:'Les notifications peuvent s’afficher sur cet appareil.',tag:'piste-local-test'});
   return 'Inscription serveur vérifiée. Test local demandé, sans envoi Live.';
  }
  return 'Notifications activées sur cet appareil.';
 });
}
let owner=null,attempt=0,failed=false,pending;
export function refreshPushDevice(options,force=false){
 const id=options.ownerId;
 if(!id){owner=null;attempt++;failed=false;return}
 if(owner===id&&!force)return pending;
 owner=id;failed=false;
 const token=++attempt;
 return pending=configureWebPush({...options,enable:true,automatic:true}).catch(()=>{
  if(token===attempt)failed=true;
 });
}
export function offerPush(options,done){
 const id=options.ownerId;
 if(!id||options.getOwnerId()!==id||location.pathname!=='/'||document.querySelector('dialog[open]')||!navigator.serviceWorker||!globalThis.PushManager||!globalThis.Notification||Notification.permission==='denied')return;
 try{
  const choice=localStorage.getItem(preference(id));
  if(choice==='off'||choice==='on'&&!failed||+localStorage.getItem(preference(id)+':later')>Date.now())return;
  const dialog=document.createElement('dialog');
  Object.assign(dialog.style,{position:'fixed',margin:'auto',width:'min(90vw,390px)',padding:'22px',border:'1px solid #43576b',borderRadius:'22px',background:'#102339',color:'#f5f8fc',boxSizing:'border-box'});
  dialog.className='card';dialog.dataset.pisteOwner=id;dialog.dataset.pisteRoute=location.pathname+location.search;
  dialog.setAttribute('aria-label','Notifications PISTE');
  dialog.innerHTML='<h2>Recevoir les alertes PISTE ?</h2><p>Sur cet appareil, soyez prévenu des départs Live autorisés, des invitations Coaching et des demandes de contact.</p><p role="status"></p><button class="button button-gold" type="button">Activer sur cet appareil</button> <button class="button button-dark" type="button">Plus tard</button> <button class="button button-dark" type="button">Non merci</button>';
  const [yes,later,no]=dialog.querySelectorAll('button');
  for(const button of [yes,later,no])Object.assign(button.style,{width:'100%',marginTop:'8px',minHeight:'44px'});
  dialog.onclose=()=>dialog.remove();
  const defer=()=>localStorage.setItem(preference(id)+':later',String(Date.now()+7*86400000));
  dialog.oncancel=defer;
  later.onclick=()=>{defer();dialog.close()};
  no.onclick=()=>{if(options.getOwnerId()===id)configureWebPush({...options,enable:false}).catch(()=>{});dialog.close()};
  yes.onclick=async()=>{
   yes.disabled=later.disabled=no.disabled=true;
   try{await configureWebPush({...options,enable:true});failed=false;dialog.close();done()}
   catch(e){dialog.querySelector('[role=status]').textContent=e.message;yes.disabled=later.disabled=no.disabled=false}
  };
  document.body.append(dialog);dialog.showModal();
 }catch{}
}
