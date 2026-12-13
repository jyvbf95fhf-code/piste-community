// Keep the original URL. No access to mission storage until authentication succeeds.
export async function verifyOpsEntry(auth,root,host=window){
 const online=()=>host.navigator.onLine!==false;
 function waitForNetwork(){
  root.innerHTML='<section class="card" data-ops-wait><h1>Reprise OPS</h1><p role="status"></p><button type="button">Réessayer</button> <a href="/auth/login">Se connecter</a></section>';
  const button=root.querySelector('button');
  const update=()=>{
   button.disabled=!online();
   root.querySelector('[role=status]').textContent=(online()?'Vérification du compte indisponible. Réessayez dès que la connexion est stable.':'Hors connexion. La vérification du compte reprendra au retour du réseau.')+' Le GPS est arrêté.';
  };
  return new Promise(resolve=>{
   function resume(){
    if(!online()){update();return;}
    host.removeEventListener('online',resume);
    host.removeEventListener('offline',update);
    host.document.removeEventListener('visibilitychange',visible);
    button.removeEventListener('click',resume);
    root.textContent='Vérification de votre connexion PISTE…';
    resolve();
   }
   function visible(){if(button.disabled&&host.document.visibilityState==='visible')resume();}
   button.addEventListener('click',resume);
   host.addEventListener('online',resume);
   host.addEventListener('offline',update);
   host.document.addEventListener('visibilitychange',visible);
   update();
  });
 }
 if(!online())await waitForNetwork();
 for(;;){
  try{
   return await auth.initialize({reportUnavailable:true});
  }catch(error){
   if(!error?.unavailable)throw error;
   await waitForNetwork();
  }
 }
}

// Several reconnect/foreground events during a request need only one follow-up.
export function createOpsRefreshGate(){
 let busy=false,requested=false;
 return {
  enter(force){
   if(busy){if(force)requested=true;return false;}
   busy=true;
   return true;
  },
  leave(){
   busy=false;
   const again=requested;
   requested=false;
   return again;
  }
 };
}
