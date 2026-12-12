import {escapeHTML as e} from './components.mjs';
import {GpsButton} from './coaching-gps-ui.mjs';
import {TeamMessageCard,TeamMessageHeading,unreadTeamMessages} from './coaching-team-messages.mjs';

export const OpsTeamChatSlot=id=>id?`<span data-ops-chat-slot="${e(id)}"></span>`:'';

export function mountOpsTeamChat({id,call,autoOpen=false,document=globalThis.document,window=globalThis.window}){
 let disposed=false,thread=null,pending=false,recheckAt=0,observer=null,work=null;
 let notice='',firstUnread=null,retry=null,renderedMessages=null,initialScroll=true;
 const dialog=document.createElement('dialog');
 dialog.className='shared-message-sheet remote-shell ops-team-chat';
 dialog.setAttribute('aria-label','Messages de la mission');
 dialog.innerHTML=TeamMessageHeading('data-ops-chat-close')+'<p class="team-message-feedback" role="status" hidden></p><div data-ops-chat-content></div>';
 document.body.append(dialog);
 const content=dialog.querySelector('[data-ops-chat-content]');
 const feedback=dialog.querySelector('[role=status]');
 const button=()=>document.querySelector('[data-ops-chat-slot="'+id+'"] [data-ops-chat]');
 function updateViewport(){
  const viewport=window.visualViewport;
  if(!viewport||!dialog.open)return;
  dialog.style.setProperty('--message-viewport-height',viewport.height+'px');
  dialog.style.setProperty('--message-viewport-top',viewport.offsetTop+'px');
 }
 function draw(){
  const slot=document.querySelector('[data-ops-chat-slot="'+id+'"]');
  if(slot){
   const count=unreadTeamMessages(thread).length;
   const html=GpsButton('ops-chat','open-messages','Messages','',count);
   if(slot.dataset.opsChatCount!==String(count)||!slot.firstElementChild){
    slot.innerHTML=html;slot.dataset.opsChatCount=String(count);
   }
  }
  if(!dialog.open)return;
  feedback.hidden=!notice&&!!thread;
  feedback.textContent=notice||(!thread?'Chargement des messages…':'');
  if(!thread)return;
  const list=content.querySelector('[data-remote-messages]');
  const state=JSON.stringify([thread.messages,thread.canSend,firstUnread]);
  if(state!==renderedMessages){
   observer?.disconnect();
   const follow=!list||list.scrollHeight-list.clientHeight-list.scrollTop<35;
   const top=list?.scrollTop||0;
   const scratch=document.createElement('div');
   scratch.innerHTML=TeamMessageCard(thread,{canSend:thread.canSend,firstUnread});
   const card=content.querySelector('.remote-message-card');
   if(card){
    list.replaceChildren(...scratch.querySelector('[data-remote-messages]').childNodes);
    const composer=card.querySelector('form');
    if(composer&&!thread.canSend)composer.remove();
    if(!composer&&thread.canSend)card.append(scratch.querySelector('form'));
   }else content.replaceChildren(scratch.firstElementChild);
   const next=content.querySelector('[data-remote-messages]');
   if(initialScroll&&firstUnread)next.querySelector('[data-team-new-messages]')?.scrollIntoView({block:'start'});
   else next.scrollTop=follow?next.scrollHeight:top;
   initialScroll=false;
   renderedMessages=state;
   watch();
  }
  const submit=content.querySelector('button[type=submit]');
  if(submit)submit.disabled=pending;
 }
 function watch(){
  observer?.disconnect();
  if(!dialog.open||document.visibilityState==='hidden')return;
  const list=content.querySelector('[data-remote-messages]');
  if(!list||!window.IntersectionObserver)return;
  observer=new window.IntersectionObserver(()=>{
   if(!dialog.open||document.visibilityState==='hidden'||work||pending)return;
   const bounds=list.getBoundingClientRect();
   const ids=[...list.querySelectorAll('[data-team-unread]')].filter(el=>{
    const row=el.getBoundingClientRect();
    return row.top>=bounds.top-1&&row.bottom<=bounds.bottom+1;
   }).map(el=>el.dataset.teamUnread);
   if(ids.length)void request('read',{ids});
  },{root:list,threshold:[0,0.9,1]});
  for(const item of list.querySelectorAll('[data-team-unread]'))observer.observe(item);
 }
 function open(){
  if(dialog.open)return;
  firstUnread=unreadTeamMessages(thread)[0]?.id??null;
  renderedMessages=null;initialScroll=true;
  dialog.showModal();updateViewport();draw();
  dialog.querySelector('[data-ops-chat-close]').focus();
  if(!thread){recheckAt=0;void request('list');}
 }
 function request(action,data={}){
  if(disposed||work||Date.now()<recheckAt)return work||Promise.resolve(false);
  work=(async()=>{
   try{
    const result=await call({operation:'team-chat',id,action,...data});
    if(!Array.isArray(result?.messages))throw Error('Réponse de la messagerie incomplète. Réessayez.');
    thread={...result,kind:'ops'};
    if(disposed)return false;
    if(action==='send'||action==='list')notice='';
    if(autoOpen){autoOpen=false;open();}
    return true;
   }catch(error){
    if(disposed)return false;
    if([401,403].includes(error.status)){
     recheckAt=Date.now()+30000;thread=null;renderedMessages=null;content.replaceChildren();
     notice=error.status===401?'Reconnectez-vous pour accéder aux messages.':'Votre accès à la messagerie de cette mission a été refusé.';
    }else if(action==='send')notice=error.message||'Envoi indisponible. Réessayez.';
    else if(action==='list')notice='Messagerie temporairement indisponible. Nouvel essai automatique.';
    return false;
   }finally{work=null;if(!disposed){draw();if(action==='list')watch();}}
  })();
  return work;
 }
 function refresh(){
  if(document.visibilityState!=='hidden'&&window.navigator?.onLine!==false)void request('list');
 }
 function onClick(event){if(event.target.closest('[data-ops-chat-slot="'+id+'"] [data-ops-chat]'))open();}
 function onSubmit(event){
  const form=event.target;
  if(!form.matches('[data-remote-form=message]'))return;
  event.preventDefault();
  const field=form.elements.text,text=field.value.trim();
  if(disposed||!text||pending||!thread?.canSend)return;
  if(work){void work.then(()=>{if(!disposed&&dialog.open&&field.isConnected&&field.value.trim()===text)onSubmit(event);});return;}
  if(retry?.text!==text)retry={text,messageId:crypto.randomUUID()};
  pending=true;draw();
  void request('send',retry).then(ok=>{
   if(ok){if(field.value.trim()===text)field.value='';retry=null;}
  }).finally(()=>{pending=false;if(!disposed){draw();watch();}});
 }
 const close=()=>{observer?.disconnect();button()?.focus({preventScroll:true});};
 dialog.querySelector('[data-ops-chat-close]').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',close);
 dialog.addEventListener('submit',onSubmit);
 document.addEventListener('click',onClick);
 document.addEventListener('visibilitychange',refresh);
 window.addEventListener?.('online',refresh);
 window.visualViewport?.addEventListener('resize',updateViewport);
 window.visualViewport?.addEventListener('scroll',updateViewport);
 const timer=window.setInterval(refresh,5000);
 draw();refresh();
 return {draw,dispose(){
  disposed=true;observer?.disconnect();window.clearInterval(timer);
  document.removeEventListener('click',onClick);
  document.removeEventListener('visibilitychange',refresh);
  window.removeEventListener?.('online',refresh);
  window.visualViewport?.removeEventListener('resize',updateViewport);
  window.visualViewport?.removeEventListener('scroll',updateViewport);
  dialog.remove();
 }};
}
