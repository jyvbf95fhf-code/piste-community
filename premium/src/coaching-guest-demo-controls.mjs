const tokenKey='piste.coaching-guest-demo.token';
const accessKey='piste.coaching-guest-demo.preview';
const intentKey='piste.coaching-guest-demo.next';
if(typeof window!=='undefined'){
 const search=new URLSearchParams(window.location.search);
 const access=search.get('demo_access');
 if(access&&/^[A-Za-z0-9_-]{12,100}$/.test(access))window.sessionStorage.setItem(accessKey,access);
 if(search.get('demo')==='1')window.sessionStorage.setItem(intentKey,'1');
}

export function createCoachingGuestDemoControls({getAccessToken}){
 let data=null,busy=false,error='',profileId=null,context=null,panel=null;

 function requested(){return window.sessionStorage.getItem(intentKey)==='1';}

 async function call(action,details={}){
  const token=await getAccessToken();
  if(!token)throw Error('Reconnecte-toi à ton compte PISTE.');
  const response=await fetch('/api/coaching-guest-demo',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({action,...details}),signal:AbortSignal.timeout(10000)});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Démo temporairement indisponible.');
  return result;
 }
 function draw(){
  if(!panel?.isConnected)return;
  panel.replaceChildren();
  const heading=document.createElement('h2');
  heading.textContent='Démo invités';
  panel.append(heading);
  const text=document.createElement('p');
  const status=data?.status;
  text.textContent=error||(busy?'Chargement…':{
   waiting:!context&&requested()?'Lien prêt. Crée la séance depuis cet écran pour ouvrir la démo aux invités.':'Lien prêt. Les invités attendent la séance.',
   attached:'Lien associé à une séance Coaching.',
   closed:'La dernière démonstration est terminée.',
   inactive:'Prépare un lien avant le début de la séance.'
  }[status]||'Prépare un lien pour les spectateurs.');
  text.setAttribute('role','status');
  panel.append(text);
  if(busy)return;
  const button=(label,action)=>{
   const control=document.createElement('button');
   control.type='button';control.className='button button-dark';control.textContent=label;
   control.addEventListener('click',action);panel.append(control);
  };
  if(!data){button('Actualiser',()=>void run('status'));return;}
  if(['inactive','closed'].includes(status))button('Créer un lien invité',()=>void run('create'));
  if(status==='waiting'&&context?.phase==='PREPARATION'){
   button('Associer cette session au lien invité',()=>void run('attach',{sessionId:context.id}));
  }
  if(status==='waiting'||status==='attached'){
   const saved=window.sessionStorage.getItem(tokenKey);
   if(saved){
    const url=new URL('/coaching-demo.html',window.location.origin);
    const access=window.sessionStorage.getItem(accessKey);
    if(access)url.searchParams.set('_vercel_share',access);
    url.hash=saved;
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
   button('Fermer le lien invité',()=>{
    if(window.confirm('Fermer l’accès à la démonstration pour tous les invités ?'))void run('revoke');
   });
  }
 }
 async function run(action,details){
  if(busy)return;
  const owner=profileId;
  busy=true;error='';draw();
  try{
   const result=await call(action,details);
   if(owner!==profileId)return;
   if(action==='create'){
    window.sessionStorage.setItem(tokenKey,result.token);
    // Keep the new key in the browser so the owner can copy it later.
    data={status:'waiting',expiresAt:result.expiresAt};
   }else if(action==='status')data=result;
   else{
    if(action==='revoke')window.sessionStorage.removeItem(tokenKey);
    if(action==='attach')window.sessionStorage.removeItem(intentKey);
    data={...data,status:result.status};
   }
  }catch(cause){if(owner===profileId)error=cause.message;}
  finally{if(owner===profileId){busy=false;draw();}}
 }
 async function linkOnCreate(sessionId){
  try{
   await call('attach',{sessionId});
   window.sessionStorage.removeItem(intentKey);
   data={...data,status:'attached',sessionId};
   error='';
   return true;
  }catch(cause){
   error=cause.message;
   return false;
  }finally{draw();}
 }
 function mount(root,profile,projection){
  panel?.remove();
  panel=null;
  if(profileId!==profile?.id){profileId=profile?.id;data=null;busy=false;error='';}
  if(profile?.admin_role!=='owner_admin'||window.location.hostname==='piste-community-v2-premium.vercel.app')return;
  if(projection&&(projection.ownerId!==profile.id||projection.role!=='coach'||projection.mode!=='normal'||
    !['prepared','gpx'].includes(projection.traceType)))return;
  context=projection;
  if(!projection&&requested()){
   const create=root.querySelector('[data-coaching="create"]');
   if(create){create.dataset.guestDemoCreate='true';create.textContent='Créer la session et ouvrir la démo';}
  }
  panel=root.ownerDocument.createElement('section');
  panel.className='card coaching-guest-demo-controls';
  if(!projection||projection.phase==='PREPARATION')root.prepend(panel);
  else root.append(panel);
  draw();
  if(!data&&!busy&&!error)void run('status');
 }
 return {mount,linkOnCreate};
}
