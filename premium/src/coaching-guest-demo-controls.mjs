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
  if(!context.inline)panel.append(heading);
  const text=document.createElement('p');
  const status=data?.status;
  const attachedHere=status==='attached'&&(
   data.sessionId&&data.sessionId===context.id||kind==='ops'&&data.localMissionId&&data.localMissionId===context.localMissionId
  );
  const ownToken=attachedHere?(window.sessionStorage.getItem(tokenKey+':'+key)||
   (context.id&&window.sessionStorage.getItem(tokenKey+':'+context.ownerId+':'+context.id))):null;
  text.textContent=error||(busy?'Chargement…':{
   waiting:'Un lien préparé attend une séance.',
   attached:attachedHere?(ownToken?(data.pending?'Lien prêt à partager. Les invités attendront le démarrage du Live OPS.':'Lien actif pour cette séance.'):'Lien actif sur cette séance. Pour retrouver une adresse à partager, ferme le partage puis crée un nouveau lien.'):'Un lien est en cours sur une autre séance.',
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
  if(['inactive','closed'].includes(status)&&!(kind==='ops'&&context.ended)){
   const prepare=kind==='ops'&&!context.id&&context.localMissionId;
   button(context.inline?'Créer le lien de partage':prepare?'Préparer le lien invité':'Créer le lien invité',()=>void run(prepare?'prepare':'create'));
  }
  if(status==='waiting'){
   button('Associer le lien préparé',()=>void run('attach'));
   button('Créer un nouveau lien invité',()=>{
    if(window.confirm('Remplacer le lien invité préparé ?'))void run('create',{replaceWaiting:true});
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
   if(kind==='ops'){
    if(typeof navigator.share==='function')button('Partager…',()=>{
     void navigator.share({title:'Suivi Live OPS · PISTE Community',url:url.href}).catch(cause=>{
      if(cause.name!=='AbortError')text.textContent='Utilise « Copier le lien invité » pour le partager.';
     });
    });
    else{
     const whatsapp=document.createElement('a');
     whatsapp.className='button button-dark';whatsapp.href='https://wa.me/?text='+encodeURIComponent(url.href);
     whatsapp.target='_blank';whatsapp.rel='noopener noreferrer';whatsapp.textContent='Partager sur WhatsApp';
     panel.append(whatsapp);
    }
   }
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
  const target=key,{id:sessionId,localMissionId}=context;
  busy=true;error='';draw();
  try{
   const result=await call(action,{sessionId,...(kind==='ops'&&localMissionId?{localMissionId}:{}),...details});
   if(action==='create'||action==='prepare')window.sessionStorage.setItem(tokenKey+':'+target,result.token);
   if(target!==key)return;
   if(action==='create'||action==='prepare'){
    data={status:'attached',sessionId,localMissionId,pending:result.pending===true,expiresAt:result.expiresAt};
   }else if(action==='status')data=result;
   else{
    if(action==='revoke')window.sessionStorage.removeItem(tokenKey+':'+target);
    data={...data,status:result.status,sessionId};
   }
  }catch(cause){if(target===key)error=cause.message;}
  finally{if(target===key){busy=false;draw();}}
 }
 function mount(sheet,profile,projection,{deferStatus=false}={}){
  const accountWideAccess=profile?.id===OPS_GUEST_DEMO_OWNER_ID;
  const eligible=projection&&accountWideAccess&&(kind==='ops'
   ?projection.ownerId===profile.id
   :profile.admin_role==='owner_admin'&&['coach','traceur','driver','observer'].includes(projection.role)&&
     ['normal','simple_blind'].includes(projection.mode));
  const next=eligible?profile.id+':'+(projection.localMissionId||projection.id):null;
  if(next&&key===next&&sheet&&panel?.parentElement===sheet&&context?.ended===projection.ended&&context?.id===projection.id&&context?.inline===projection.inline){
   if(!deferStatus&&!data&&!busy&&!error)void run('status');
   return;
  }
  panel?.remove();
  panel=null;
  if(!eligible){
   key=null;context=null;return;
  }
  if(key!==next){key=next;data=null;busy=false;error='';}
  context=projection;
  if(!sheet)return;
  panel=sheet.ownerDocument.createElement('section');
  panel.className=projection.inline?'ops-cockpit-guest-controls':'card coaching-guest-demo-controls';
  const heading=sheet.querySelector('.session-panel-heading');
  if(heading)heading.after(panel);
  else sheet.prepend(panel);
  draw();
  if(!deferStatus&&!data&&!busy&&!error)void run('status');
 }
 return {mount};
}
