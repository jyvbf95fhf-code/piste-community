import {buildCommunitySharePayload} from './community-model.mjs';

export function createCommunityController({store,sourceOptions=[],origin='',navigate=()=>{},render=()=>{},toast=()=>{},nativeShare=null,copyLink=null,confirmAction=null}={}){
 let pendingPost=null,publishing=false;
 const options=()=>typeof sourceOptions==='function'?sourceOptions():sourceOptions;
 const getSource=(type,id)=>{
  if(!['session','track'].includes(type))throw new Error('Les missions OPS sont exclues des partages Communauté.');
  const result=options().find(item=>item.type===type&&item.id===id);
  if(!result)throw new Error('Cette source n’est pas disponible pour le partage.');
  return structuredClone(result);
 };
 const closeConfirmation=()=>{if(typeof document==='undefined')return;const dialog=document.querySelector('[data-community-confirm-dialog]');if(dialog?.open)dialog.close();};
 const presentConfirmation=()=>{
  if(typeof document==='undefined')return;
  const dialog=document.querySelector('[data-community-confirm-dialog]');if(!dialog)return;
  const text=String(pendingPost?.text||'').trim();
  const visibility=pendingPost?.visibility||'contacts';
  const source=pendingPost?.source;
  const summary=source?.id?.startsWith('ops:')?source.fields.map(key=>source.data[key]).join(' · '):'';
  const labels={private:'Privé',contacts:'Contacts acceptés',community:'Communauté'};
  const description=dialog.querySelector('[data-community-confirm-description]');
  if(description)description.textContent=`${summary||text||'Contenu visuel ou piste sélectionnée'} · Visibilité : ${labels[visibility]||labels.private}. Vérifiez l’aperçu avant publication.`;
  if(!dialog.open)dialog.showModal();
 };
 const finish=(result,{refresh=true}={})=>{if(result?.then)return result.then(value=>{if(refresh)render();return value;});if(refresh)render();return result;};
 function dispatch(action,payload={}){
  const {userId,postId,commentId}=payload;
  if(action==='refresh-feed')return finish(store.refreshFeed());
  if(action==='refresh-contacts')return finish(store.refreshFriendships());
  if(action==='recover-contact'){if(!confirmAction&&!globalThis.confirm||!(confirmAction||globalThis.confirm)('Vérifier ce profil et préparer une nouvelle demande ? Le destinataire devra l’accepter.'))return false;return finish(store.resolveProfile(userId));}
  if(action==='follow')return finish(store.follow(userId));
  if(action==='unfollow')return finish(store.unfollow(userId));
  if(action==='contact-request')return finish(store.sendContactRequest(userId,payload.contactPreferences));
  if(action==='accept-contact'){
   const request=store.getContactRequests().received.find(item=>item.fromUserId===userId);
   return finish(request?store.acceptContactRequest(request.id,payload.contactPreferences):false);
  }
  if(action==='refuse-contact'){
   const request=store.getContactRequests().received.find(item=>item.fromUserId===userId);
   return finish(request?store.refuseContactRequest(request.id):false);
  }
  if(action==='cancel-contact'){
   const request=store.getContactRequests().sent.find(item=>item.toUserId===userId);
   return finish(request?store.cancelContactRequest(request.id):false);
  }
  if(action==='remove-contact')return finish(store.removeContact(userId));
  if(action==='set-contact-permission')return finish(store.setContactPermission(userId,payload.permission,payload.enabled));
  if(action==='search-contacts')return store.searchContacts(payload.query||'');
  if(action==='like')return finish(store.toggleLike(postId));
  if(action==='delete-comment')return finish(store.deleteOwnComment(postId,commentId));
  if(action==='report-post')return finish(store.reportPost(postId,'Contenu signalé'));
  if(action==='hide-post')return finish(store.hidePost(postId));
  if(action==='make-private')return finish(store.makeOwnPostPrivate(postId));
  if(action==='delete-post')return finish(store.deleteOwnPost(postId));
  if(action==='share-post'||action==='share-track'){
   const post=store.getVisiblePost(postId);if(!post)throw new Error('Cette publication n’est pas visible ou disponible.');
   return buildCommunitySharePayload(action==='share-track'?'track':'post',post,origin);
  }
  if(action==='cancel-post'){pendingPost=null;closeConfirmation();return true;}
  if(action==='confirm-post'){
   if(!pendingPost)throw new Error('Aucun brouillon à publier.');
   if(publishing)return false;
   const done=created=>{if(!created?.id)throw Error('Confirmation de publication indisponible.');pendingPost=null;closeConfirmation();navigate(`/community/post/${encodeURIComponent(created.id)}`);return created;};
   const created=store.createPost(pendingPost);if(!created?.then)return done(created);publishing=true;return created.then(done).finally(()=>{publishing=false;});
  }
  if(action==='mark-notification-read')return finish(store.markNotificationRead(payload.notificationId));
  throw new Error('Action Communauté indisponible.');
 }
 function submit(kind,payload={}){
  if(kind==='profile')return finish(store.updateOwnProfile({displayName:payload.displayName}));
  if(kind==='comment')return finish(store.addComment(payload.postId,payload.text));
  if(kind==='search'){
   const query=String(payload.query||'').trim();const path=query?`/community/search?q=${encodeURIComponent(query)}`:'/community/search';navigate(path);return path;
  }
  if(kind==='contact-search'){
   const query=String(payload.query||'').trim();const path=query?`/community/contacts?q=${encodeURIComponent(query)}`:'/community/contacts';navigate(path);if(store.findMembers&&query.length>=2)return finish(store.findMembers(query));if(store.resolveProfile&&/^[0-9a-f-]{36}$/i.test(query))return finish(store.resolveProfile(query));return path;
  }
  if(kind==='post-create'){
   let source=null;
   if(payload.sourceType||payload.sourceId){const selected=getSource(payload.sourceType,payload.sourceId);source={type:selected.type,id:selected.id,data:selected.data,fields:[...(payload.fields||[])]};}
   if(source?.id?.startsWith('ops:')){
    pendingPost=null;
    if(!source.fields.length||!source.fields.every(k=>['title','distance'].includes(k)&&Object.hasOwn(source.data,k)))throw Error('Choisissez au moins une information à partager.');
    pendingPost={text:'',visibility:payload.visibility==='contacts'?'contacts':'private',dogId:null,photo:null,source};
   }else pendingPost={text:payload.text||'',visibility:payload.visibility||(store.getFeedStatus?'contacts':'private'),dogId:payload.dogId||null,photo:payload.photo||null,source};
   presentConfirmation();return {pending:true,visibility:pendingPost.visibility,sourceType:source?.type||null};
  }
  throw new Error('Formulaire Communauté indisponible.');
 }
 function changeSource(type,id){
  pendingPost=null;closeConfirmation();
  if(!type&&!id){const path='/community/new';navigate(path);return path;}
  const source=getSource(type,id),params=new URLSearchParams({sourceType:source.type,sourceId:source.id});
  const path=`/community/new?${params}`;navigate(path);return path;
 }
 async function deliverShare(payload){
  const share=nativeShare||globalThis.navigator?.share?.bind(globalThis.navigator);
  if(share){try{await share(payload);return true;}catch(error){if(error?.name==='AbortError')return false;}}
  const copy=copyLink||globalThis.navigator?.clipboard?.writeText?.bind(globalThis.navigator.clipboard);
  if(copy){try{await copy(payload.url);toast('Lien copié.');return true;}catch{}}
  if(typeof document!=='undefined'){
   const dialog=document.createElement('dialog');dialog.className='community-share-fallback';
   const title=document.createElement('h2');title.textContent=payload.kind==='track'?'Partager la piste':'Partager la publication';
   const input=document.createElement('input');input.readOnly=true;input.value=payload.url;input.setAttribute('aria-label','Lien de partage');
   const close=document.createElement('button');close.type='button';close.className='button button-gold';close.textContent='Fermer';close.addEventListener('click',()=>dialog.close());
   const note=document.createElement('p');note.textContent='Aucun service externe n’a été appelé. Copiez ce lien pour le partager.';
   dialog.append(title,note,input,close);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();input.focus();input.select();
  }
  return false;
 }
 function confirmContact(action,userId){
  if(typeof document==='undefined')return;
  document.querySelector('[data-contact-confirm]')?.remove();
  const dialog=document.createElement('dialog');dialog.dataset.contactConfirm='';dialog.className='community-contact-confirm';
  const heading=document.createElement('h2');heading.textContent=action==='accept-contact'?'Accepter ce contact':'Ajouter cet ami';const name=document.createElement('p');name.textContent=store.getProfile(userId)?.displayName||'Membre PISTE COMMUNITY';
  const form=document.createElement('form');form.innerHTML='<fieldset><legend>Les accès que vous lui accordez</legend><label><input name="live" type="checkbox" checked><span>Accès à mes pistes partagées en Live</span></label><label><input name="coaching" type="checkbox" checked><span>Proposer cet ami dans mes invitations Coaching</span></label></fieldset><p data-contact-summary></p><p data-contact-error role="status"></p><div><button type="button" class="button button-dark" data-contact-cancel>Annuler</button><button type="submit" class="button button-gold">'+(action==='accept-contact'?'Confirmer et accepter':'Confirmer et envoyer la demande')+'</button></div>';
  const summary=()=>{form.querySelector('[data-contact-summary]').textContent=(form.elements.live.checked?'Après acceptation, cet ami pourra voir uniquement les pistes que vous choisissez de partager en Live. ':'Accès Live désactivé pour cet ami. ')+(form.elements.coaching.checked?'Il sera proposé dans vos invitations Coaching. ':'Il ne sera pas proposé dans vos invitations Coaching. ')+'Aucun rôle Coaching ne lui sera attribué automatiquement. Ces accès restent modifiables à tout moment.';};summary();form.addEventListener('change',summary);
  let sending=false;form.addEventListener('submit',async event=>{event.preventDefault();event.stopPropagation();if(sending)return;sending=true;const submit=form.querySelector('[type=submit]');submit.disabled=true;try{await dispatch(action,{userId,contactPreferences:{live:form.elements.live.checked,coaching:form.elements.coaching.checked}});dialog.close();toast(action==='accept-contact'?'Contact accepté. Vos accès sont enregistrés.':'Demande envoyée. Vos choix seront appliqués après acceptation.');}catch(error){form.querySelector('[data-contact-error]').textContent=error.message;}finally{sending=false;submit.disabled=false;}});
  form.querySelector('[data-contact-cancel]').addEventListener('click',()=>dialog.close());dialog.addEventListener('cancel',event=>{if(sending)event.preventDefault();});dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.append(heading,name,form);document.body.append(dialog);dialog.showModal();
 }
 function handleClick(event){
  const button=event.target.closest?.('[data-community-action]');if(!button)return false;
  event.preventDefault();const action=button.dataset.communityAction;
  try{
   if(['contact-request','accept-contact'].includes(action)){confirmContact(action,button.dataset.userId);return true;}
   if(action==='delete-post'){
    const confirm=confirmAction||globalThis.confirm;
    if(confirm&&!confirm('Supprimer votre publication ?'))return true;
   }
   const payload={userId:button.dataset.userId,postId:button.dataset.postId,commentId:button.dataset.commentId,notificationId:button.dataset.notificationId};
   const result=dispatch(action,payload);if(result?.then)void result.catch(error=>{toast(error.message);});
   if(action==='share-post'||action==='share-track')void deliverShare(result);
   return true;
  }catch(error){toast(error.message);return true;}
 }
 function handleSubmit(event){
  const form=event.target.closest?.('[data-community-form]');if(!form)return false;
  event.preventDefault();const data=new FormData(form),kind=form.dataset.communityForm;
  try{
   if(kind==='profile'){const task=submit('profile',{displayName:data.get('displayName')});if(task?.then)void task.catch(error=>toast(error.message));}
   else if(kind==='comment'){const task=submit('comment',{postId:form.dataset.postId,text:data.get('text')});if(task?.then)void task.then(()=>{form.reset();for(const current of document.querySelectorAll('[data-community-form="comment"]'))if(current.dataset.postId===form.dataset.postId)current.reset();}).catch(error=>toast(error.message));}
   else if(kind==='search')submit('search',{query:data.get('q')});
   else if(kind==='contact-search'){const result=submit('contact-search',{query:data.get('q')});if(result?.then)void result.catch(error=>toast(error.message));}
   else if(kind==='post-create')submit('post-create',{
    text:data.get('text'),visibility:data.get('visibility'),dogId:data.get('dogId'),photo:data.get('photo'),
    sourceType:form.dataset.sourceType,sourceId:form.dataset.sourceId,fields:data.getAll('shareFields')
   });
   return true;
  }catch(error){toast(error.message);return true;}
 }
 function handleChange(event){
  const field=event.target;
  if(field.matches?.('[data-community-permission]')){
   try{const result=dispatch('set-contact-permission',{userId:field.dataset.userId,permission:field.dataset.communityPermission,enabled:field.checked});if(result?.then)void result.catch(error=>{toast(error.message);render();});}catch(error){toast(error.message);render();}
   return true;
  }
  if(field.matches?.('[data-community-source-picker]')){
   try{
    if(!field.value){changeSource('','');return true;}
    const split=field.value.indexOf(':');if(split<0)throw new Error('Source indisponible.');
    changeSource(field.value.slice(0,split),field.value.slice(split+1));return true;
   }catch(error){toast(error.message);return true;}
  }
  if(field.name==='shareFields'||field.name==='visibility')updatePreview(field.closest('form')||document.querySelector('[data-community-form="post-create"]'));
  return false;
 }
 function updatePreview(form){
  if(!form)return;
  const text=form.dataset?.sourceId?.startsWith('ops:')?'Seuls les champs cochés seront publiés.':form.elements.text?.value?.trim()||'Seuls le texte, le chien, la photo et les champs cochés ci-dessus seront publiés.';
 if(typeof document==='undefined')return;
 const target=document.querySelector('[data-community-preview-text]');if(target)target.textContent=text;
  const output=document.querySelector('[data-community-preview-fields]');if(!output)return;
  const selected=[...document.querySelectorAll('[name="shareFields"]:checked')].map(field=>field.value);
  output.textContent=selected.length?selected.map(value=>({title:'Titre',dog:'Chien',distance:'Distance',trackAge:'Âge de piste',environment:'Environnement',difficulty:'Difficulté',result:'Résultat',map:'Carte / tracé',points:'Points du tracé',provenance:'Provenance'}[value]||value)).join(' · '):'Aucune donnée de session ou de piste sélectionnée.';
 }
 return Object.freeze({dispatch,submit,changeSource,handleClick,handleSubmit,handleChange,updatePreview,deliverShare,getSource,pendingPost:()=>pendingPost});
}
