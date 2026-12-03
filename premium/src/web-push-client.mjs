export async function configureWebPush({call,enable,navigator=globalThis.navigator,Notification=globalThis.Notification,ownerId,getOwnerId}={}){
 if(!ownerId||!navigator?.serviceWorker||!globalThis.PushManager||!Notification)throw Error('Web Push indisponible. Sur iPhone, ouvrez PISTE depuis l’icône ajoutée à l’écran d’accueil.');
 const registration=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('L’installation hors connexion n’est pas encore prête. Rechargez PISTE puis réessayez.')),12000);navigator.serviceWorker.ready.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});});const active=()=>getOwnerId()===ownerId;let subscription=await registration.pushManager.getSubscription();
 if(!active())throw Error('Le compte a changé.');
 if(!enable){if(subscription){await call({operation:'push-unsubscribe',endpoint:subscription.endpoint});await subscription.unsubscribe();}return 'Notifications Push désactivées sur cet appareil.';}
 if(await Notification.requestPermission()!=='granted')throw Error('Autorisation de notifications non accordée.');if(!active())throw Error('Le compte a changé.');
 const {publicKey}=await call({operation:'push-public-key'});if(!subscription){const base=publicKey.replace(/-/g,'+').replace(/_/g,'/'),raw=atob(base+'='.repeat((4-base.length%4)%4));subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});}
 if(!active()){await subscription.unsubscribe();throw Error('Le compte a changé.');}await call({operation:'push-subscribe',subscription:subscription.toJSON()});if(!active()){await subscription.unsubscribe();throw Error('Le compte a changé.');}localStorage.setItem('piste-v2-push-owner',JSON.stringify({ownerId,endpoint:subscription.endpoint}));return 'Notifications activées sur cet appareil.';
}

export async function reconcileWebPushOwner(ownerId,{navigator=globalThis.navigator,storage=globalThis.localStorage}={}){try{if(!ownerId)return;const saved=JSON.parse(storage?.getItem('piste-v2-push-owner')||'null');if(!saved||saved.ownerId===ownerId||!navigator?.serviceWorker)return;const registration=await navigator.serviceWorker.getRegistration('/');const subscription=await registration?.pushManager.getSubscription();if(subscription?.endpoint===saved.endpoint)await subscription.unsubscribe();if(storage.getItem('piste-v2-push-owner')===JSON.stringify(saved))storage.removeItem('piste-v2-push-owner');}catch{}}

export async function hasWebPushSubscription(ownerId,{navigator=globalThis.navigator,storage=globalThis.localStorage,Notification=globalThis.Notification}={}){
 try{
  if(!ownerId||Notification?.permission!=='granted')return false;
  const saved=JSON.parse(storage?.getItem('piste-v2-push-owner')||'null');
  if(saved?.ownerId!==ownerId)return false;
  const registration=await navigator?.serviceWorker?.getRegistration('/');
  const subscription=await registration?.pushManager.getSubscription();
  return !!subscription&&subscription.endpoint===saved.endpoint;
 }catch{return false;}
}
