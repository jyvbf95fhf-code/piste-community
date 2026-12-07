import {OPS_GUEST_DEMO_OWNER_ID} from './ops-guest-demo-access.mjs';
const tokenKey='piste.coaching-guest-demo.token';
const accessKey='piste.coaching-guest-demo.preview';
const preview=typeof window!=='undefined'&&window.location.hostname.endsWith('-projects.vercel.app');
if(preview){
 const access=new URLSearchParams(window.location.search).get('demo_access');
 if(access&&/^[A-Za-z0-9_-]{12,100}$/.test(access))window.sessionStorage.setItem(accessKey,access);
}

export function createCoachingGuestDemoControls({getAccessToken,kind='coaching'}){
 let data=null,busy=false,error='',key=null,panel=null,context=null;

 async function call(action,details={}){
  const token=await getAccessToken();
  if(!token)throw Error('Reconnecte-toi à ton compte PISTE.');
  const response=await fetch('/api/coaching-guest-demo',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({action,...details,...(kind==='ops'?{kind}:{})}),signal:AbortSignal.timeout(10000)});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Démo temporairement indisponible.');
  return result;
 }
 function draw(){
  if(!panel?.isConnected)return;
  panel.replaceChildren();
  const heading=document.createElement('h3');
  heading.textContent=kind==='ops'?'Lien invité · Live OPS':'Lien invité · Démo Coaching';
  panel.append(heading);
  const text=document.createElement('p');
  const status=data?.status;
  const attachedHere=status==='attached'&&data.sessionId===context.id;
  const ownToken=attachedHere?window.sessionStorage.getItem(tokenKey+':'+key):null;
  text.textContent=error||(busy?'Chargement…':{
   waiting:'Un lien préparé attend une séance.',
   attached:attachedHere?(ownToken?'Lien actif pour cette séance.':'Lien actif sur cette séance. Pour retrouver une adresse à partager, ferme le partage puis crée un nouveau lien.'):'Un lien est en cours sur une autre séance.',
   closed:'Partage sur cette séance en lecture seule, sans compte.',
   inactive:'Partage sur cette séance en lecture seule, sans compte.'
  }[status]||'Vérification du partage…');
  text.setAttribute('role','status');
  panel.append(text);
  if(busy)return;
  const button=(label,action)=>{
   const control=document.createElement('button');
   control.type='button';control.className='button button-dark';control.textContent=label;
   control.addEventListener('click',action);panel.append(control);
  };
  if(!data||error){button('Actualiser le partage',()=>void run('status'));return;}
  const offerVideo=kind==='ops'||context.mode==='normal';
  const createLabel=document.createElement('label');
  const video=document.createElement('input');
  video.type='checkbox';
  createLabel.append(video,' Autoriser la vidéo en direct pour les invités');
  const canCreate=['inactive','closed'].includes(status)&&!(kind==='ops'&&context.ended);
  if(offerVideo&&(canCreate||status==='waiting'))panel.append(createLabel);
  if(canCreate)button('Créer le lien invité',()=>void run('create',{video:video.checked}));
  if(status==='waiting'){
   button('Associer le lien préparé',()=>void run('attach'));
   button('Créer un nouveau lien invité',()=>{
    if(window.confirm('Remplacer le lien invité préparé ?'))void run('create',{replaceWaiting:true,video:video.checked});
   });
  }
  if(ownToken){
   const url=new URL('/coaching-demo.html',window.location.origin);
   const access=preview&&window.sessionStorage.getItem(accessKey);
   if(access)url.searchParams.set('_vercel_share',access);
   if(kind==='ops')url.searchParams.set('kind','ops');
   url.hash=ownToken;
   const link=document.createElement('a');
   link.className='button button-dark';link.href=url.href;
   link.target='_blank';link.rel='noopener noreferrer';link.textContent='Ouvrir le lien invité';
   panel.append(link);
   if(navigator.clipboard?.writeText)button('Copier le lien invité',()=>{
    void navigator.clipboard.writeText(url.href).then(()=>{
     text.textContent='Lien invité copié.';
    }).catch(()=>{text.textContent='Ouvre le lien pour copier son adresse.';});
   });
  }
  if(attachedHere)button('Fermer le lien invité',()=>{
   if(window.confirm('Fermer l’accès à cette démonstration pour tous les invités ?'))void run('revoke');
  });
 }
 async function run(action,details={}){
  if(busy||!context)return;
  const target=key,sessionId=context.id;
  busy=true;error='';draw();
  try{
   const result=await call(action,{sessionId,...details});
   if(target!==key)return;
   if(action==='create'){
    window.sessionStorage.setItem(tokenKey+':'+target,result.token);
    data={status:'attached',sessionId,expiresAt:result.expiresAt};
   }else if(action==='status')data=result;
   else{
    if(action==='revoke')window.sessionStorage.removeItem(tokenKey+':'+target);
    data={...data,status:result.status,sessionId};
   }
  }catch(cause){if(target===key)error=cause.message;}
  finally{if(target===key){busy=false;draw();}}
 }
 function mount(sheet,profile,projection){
  const accountWideAccess=profile?.id===OPS_GUEST_DEMO_OWNER_ID;
  const eligible=projection&&accountWideAccess&&(kind==='ops'
   ?projection.ownerId===profile.id
   :profile.admin_role==='owner_admin'&&['coach','traceur','driver','observer'].includes(projection.role)&&
     ['normal','simple_blind'].includes(projection.mode));
  const next=eligible?profile.id+':'+projection.id:null;
  if(next&&key===next&&sheet&&panel?.parentElement===sheet&&context?.ended===projection.ended)return;
  panel?.remove();
  panel=null;
  if(!eligible){
   key=null;context=null;return;
  }
  if(key!==next){key=next;data=null;busy=false;error='';}
  context=projection;
  if(!sheet)return;
  panel=sheet.ownerDocument.createElement('section');
  panel.className='card coaching-guest-demo-controls';
  const heading=sheet.querySelector('.session-panel-heading');
  if(heading)heading.after(panel);
  else sheet.prepend(panel);
  draw();
  if(!data&&!busy&&!error)void run('status');
 }
 return {mount};
}
