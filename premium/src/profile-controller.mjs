export async function encodeProfilePhoto(file,doc){
 if(file.size>25*1024*1024)throw Error('Choisis une photo de 25 Mo maximum.');
 const image=new Image();
 await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  image.onload=resolve;
  image.onerror=()=>reject(Error('Photo illisible. Essaie une photo JPEG ou PNG.'));
  reader.onerror=reader.onabort=()=>reject(Error('Lecture impossible. Sélectionne à nouveau la photo.'));
  reader.onload=()=>{image.src=reader.result;};
  reader.readAsDataURL(file);
 });
 const crop=Math.min(image.naturalWidth,image.naturalHeight);
 if(!crop)throw Error('Cette image est vide.');
 const canvas=doc.createElement('canvas');
 try{
  for(const size of [480,360,256]){
   const w=Math.min(size,crop);
   canvas.width=canvas.height=w;
   const ctx=canvas.getContext('2d');
   if(!ctx)throw Error('Mémoire insuffisante. Essaie une image plus petite.');
   ctx.fillStyle='#132538';ctx.fillRect(0,0,w,w);
   ctx.drawImage(image,(image.naturalWidth-crop)/2,(image.naturalHeight-crop)/2,crop,crop,0,0,w,w);
   for(const q of [.87,.75,.6]){
    const result=canvas.toDataURL('image/jpeg',q);
    if(result.length<=120000&&result.startsWith('data:image/jpeg;base64,/9j/'))return result;
   }
  }
  throw Error('Image trop volumineuse. Essaie une autre photo.');
 }finally{canvas.width=canvas.height=0;}
}

export function createProfileController({store,ownerId,onSaved=()=>{},encode=encodeProfilePhoto,communityStore,savePhoto=photo=>store.setPhoto(photo),getDogs=()=>[],notificationStore=null,render=()=>{},navigate=()=>{}}={}){
 if(!store||!communityStore)throw new TypeError('Stores Profil et Communauté requis.');
 function dispatch(action,payload={}){
  if(action==='set-primary-dog'){
   const dogId=String(payload.dogId||'');if(!getDogs().some(dog=>dog.id===dogId))throw new Error('Choisissez un chien de votre liste.');
   store.setPrimaryDog(dogId);render();return dogId;
  }
  if(action==='clear-primary-dog'){store.setPrimaryDog(null);render();return null;}
  if(action==='set-avatar'){store.setAvatar(payload.value);render();return payload.value;}
  if(action==='set-notification'){
   if(!notificationStore)throw new Error('Préférences de notification indisponibles.');
   if(!['notify_live_in_app','notify_live_email','notify_live_push'].includes(payload.key))throw new Error('Préférence inconnue.');
   notificationStore.setPreferences(communityStore.viewerId,{[payload.key]:payload.value===true});render();return true;
  }
  if(action==='set-preference'){store.setPreferences({[payload.key]:payload.value});render();return true;}
  if(action==='open'){navigate(payload.href);return true;}
  throw new Error('Action Profil indisponible.');
 }
 function submit(kind,payload={}){
  if(kind!=='account')return false;
  communityStore.updateOwnProfile({displayName:payload.displayName});if(payload.avatar)store.setAvatar(payload.avatar);render();return true;
 }
 function handleClick(event){const node=event.target?.closest?.('[data-profile-action]');if(!node)return false;event.preventDefault();try{dispatch(node.dataset.profileAction,{dogId:node.dataset.dogId,key:node.dataset.key,value:node.dataset.value,href:node.dataset.href});}catch(error){node.dataset.error=error.message;render();}return true;}
 const drafts=new WeakMap();
 function selectPhoto(form,file){
  const button=form.querySelector('button[type="submit"]'),status=form.querySelector('[role="status"]');
  const box=form.querySelector('[name="removeProfilePhoto"]');
  if(file&&box)box.checked=false;
  const draft={file,remove:!!box?.checked};
  drafts.set(form,draft);
  form.dataset.syncDirty='true';
  const face=form.querySelector('.pc-photo');
  const hero=form.querySelector('[data-photo-hero]');
  if(hero)hero.toggleAttribute('data-photo-preview',!!file||draft.remove);
  if(face&&face.dataset.saved===undefined)face.dataset.saved=face.innerHTML;
  if(face)face.innerHTML=face.dataset.saved;
  if(!file){
   if(face&&draft.remove)face.textContent=form.elements.displayName.value.trim().slice(0,1).toUpperCase();
   if(button)button.disabled=false;
   status.textContent=draft.remove?'Photo retirée à l’enregistrement.':'';
   return;
  }
  if(button)button.disabled=true;
  status.textContent='Préparation de la photo…';
  draft.ready=Promise.resolve().then(()=>encode(file,form.ownerDocument)).then(photo=>{
   if(drafts.get(form)!==draft)return;
   draft.photo=photo;
   if(face){const img=form.ownerDocument.createElement('img');img.alt='Aperçu de la photo';img.src=photo;face.replaceChildren(img);}
   status.textContent='Aperçu prêt. Appuie sur Enregistrer pour confirmer.';
  }).catch(error=>{
   if(drafts.get(form)!==draft)return;
   form.elements.profilePhoto.value='';
   drafts.delete(form);
   status.textContent=error.message||'Photo impossible à ouvrir.';
  }).finally(()=>{if(button&&(!drafts.has(form)||drafts.get(form)===draft))button.disabled=false;});
 }
 function handleChange(event){const field=event.target;
  const form=field?.form;
  if(form?.dataset.profileForm==='account'){
   if(field.name==='profilePhoto'){if(field.files?.[0])selectPhoto(form,field.files[0]);return true;}
   if(field.name==='removeProfilePhoto'){form.elements.profilePhoto.value='';selectPhoto(form,null);return true;}
  }
if(field?.matches?.('[data-profile-preference]')){try{dispatch('set-preference',{key:field.dataset.profilePreference,value:field.value});}catch(error){field.dataset.error=error.message;render();}return true;}if(field?.matches?.('[data-profile-notification]')){try{dispatch('set-notification',{key:field.dataset.profileNotification,value:field.checked});}catch(error){field.checked=!field.checked;field.dataset.error=error.message;render();}return true;}if(field?.matches?.('[data-profile-primary-dog]')){try{dispatch(field.value?'set-primary-dog':'clear-primary-dog',{dogId:field.value});}catch(error){field.dataset.error=error.message;render();}return true;}return false;}
 async function saveAccountForm(form){
  const button=form.querySelector('button[type="submit"]'),status=form.querySelector('[role="status"]');
  if(button?.disabled||form.dataset.saving)return;
  const data=new FormData(form),draft=drafts.get(form),file=data.get('profilePhoto');
  const name=String(data.get('displayName')||'').trim();
  if(!name){status.textContent='Indique ton nom visible.';return;}
  const persist=form.dataset.photoSync==='true'?value=>savePhoto(value,ownerId):value=>store.setPhoto(value);
  form.dataset.saving='true';form.dataset.syncDirty='true';
  const inputs=[...form.elements].filter(el=>!el.disabled&&!el.readOnly);
  for(const el of inputs)el.disabled=true;
  status.textContent='Enregistrement…';
  try{
   const photo=draft?.photo??(file?.size?await encode(file,form.ownerDocument):data.has('removeProfilePhoto')?null:undefined);
   if(!form.isConnected)return;
   if(photo!==undefined)await persist(photo);
   if(!form.isConnected)return;
   if(name!==form.elements.displayName.defaultValue)await communityStore.updateOwnProfile({displayName:name});
   if(!form.isConnected)return;
   if(data.get('avatar')&&data.get('avatar')!==store.snapshot?.().avatar)store.setAvatar(data.get('avatar'));
   delete form.dataset.syncDirty;
   render();
   onSaved(photo===null?'Photo retirée.':photo?'Photo de profil enregistrée.':'Profil enregistré.');
  }catch(error){
   status.textContent=error.message||'Enregistrement impossible. Réessaie.';
  }finally{delete form.dataset.saving;for(const el of inputs)el.disabled=false;}
 }
 function handleSubmit(event){
  const form=event.target?.closest?.('[data-profile-form]');
  if(!form)return false;
  event.preventDefault();
  if(form.dataset.profileForm==='account')void saveAccountForm(form);
  return true;
 }
 return Object.freeze({dispatch,submit,handleClick,handleChange,handleSubmit});
}
