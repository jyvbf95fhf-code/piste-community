import {releaseId} from './release-notice.mjs';
let installedNotice=null;
export function mountInstalledNotice(doc=globalThis.document){
 if(!installedNotice||installedNotice.doc!==doc)return;
 const home=doc.querySelector('.home-shell #main');
 if(!home||doc.querySelector('[data-offline-shell-update]'))return;
 const {notice,key,win}=installedNotice;
 home.prepend(notice);
 try{win.localStorage.setItem(key,'1');}catch{}
}
function releaseNotes(worker,window){
 if(!worker||!window.MessageChannel)return Promise.resolve(null);
 return new Promise(resolve=>{
  const channel=new window.MessageChannel();
  const finish=notes=>{window.clearTimeout(timer);channel.port1.close();resolve(notes);};
  const timer=window.setTimeout(()=>finish(null),1500);
  channel.port1.onmessage=({data})=>finish(typeof data?.id==='string'&&Array.isArray(data.items)
   &&data.items.every(item=>typeof item==='string')?data:null);
  try{worker.postMessage({type:'PISTE_RELEASE_NOTES'},[channel.port2]);}catch{finish(null);}
 });
}

export function registerOfflineShell({navigator=globalThis.navigator,window=globalThis.window}={}){
 const serviceWorker=navigator?.serviceWorker,doc=window?.document;
 if(!serviceWorker||!window.isSecureContext||!doc)return;
 let reloading=false;
 serviceWorker.addEventListener('controllerchange',()=>{if(reloading)window.location.reload();});

 function showNotice(registration,notes=null){
  const waiting=Boolean(registration?.waiting);
  if(waiting&&installedNotice){installedNotice.notice.remove();installedNotice=null;}
  if(doc.querySelector('[data-offline-shell-update]'))return;
  const notice=doc.createElement('aside');
  notice.className=waiting?'offline-shell-update':'terrain-release';
  notice.dataset.offlineShellUpdate='';
  notice.setAttribute('aria-label','Mise à jour de PISTE');
  const heading=doc.createElement('strong');
  heading.textContent=waiting?'Nouvelle version disponible':'Nouveautés de PISTE';
  notice.append(heading);
  if(notes?.items.length){
   const list=doc.createElement('ul');
   for(const item of notes.items){const row=doc.createElement('li');row.textContent=item;list.append(row);}
   const details=doc.createElement('details');
   const summary=doc.createElement('summary');
   summary.textContent='Voir les nouveautés';
   details.append(summary,list);
   notice.append(details);
  }
  if(waiting){
   const hint=doc.createElement('p');
   hint.textContent='Rechargez après votre session.';
   const reload=doc.createElement('button');
   reload.type='button';
   reload.className='button button-gold';
   reload.textContent='Mettre PISTE à jour';
   reload.addEventListener('click',()=>{
    if(!registration.waiting){window.location.reload();return;}
    reloading=true;
    reload.disabled=true;
    registration.waiting.postMessage({type:'PISTE_ACTIVATE_UPDATE'});
   });
   notice.append(hint,reload);
  }
  if(!waiting&&notes?.action==='notifications'){
   const settings=doc.createElement('a');
   settings.className='button button-gold';
   settings.href='/profile/notifications';
   settings.textContent='Ouvrir les réglages';
   notice.append(settings);
  }
  const close=doc.createElement('button');
  close.type='button';
  close.className='button button-dark';
  close.textContent=waiting?'Plus tard':'Fermer';
  close.addEventListener('click',()=>{
   if(installedNotice?.notice===notice)installedNotice=null;
   notice.remove();
  });
  notice.append(close);
  if(waiting)doc.body.append(notice);
  else{
   installedNotice={doc,notice,key:'piste-release-notes:'+notes.id,win:window};
   mountInstalledNotice(doc);
  }
 }
 const showUpdate=async registration=>{
  if(!serviceWorker.controller||!registration.waiting)return;
  const worker=registration.waiting;
  const notes=await releaseNotes(worker,window);
  if(registration.waiting===worker)showNotice(registration,notes);
 };
 const register=async()=>{
  try{
   const registration=await serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});
   registration.addEventListener('updatefound',()=>{
    registration.installing?.addEventListener('statechange',()=>void showUpdate(registration));
   });
   if(registration.waiting)await showUpdate(registration);
   else if(serviceWorker.controller){
    const notes=await releaseNotes(serviceWorker.controller,window);
    if(notes&&notes.id!==releaseId&&!registration.waiting){
     const key='piste-release-notes:'+notes.id;
     if(!window.localStorage.getItem(key)){
      showNotice(null,notes);
     }
    }
   }
  }catch{}
 };
 if(doc.readyState==='complete')void register();else window.addEventListener('load',register,{once:true});
}
