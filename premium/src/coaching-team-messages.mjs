import {portrait,friend,tier} from './field-identity.mjs';
import {escapeHTML as e} from './components.mjs';
import {RETURN_LATER_MESSAGE} from './coaching-pose-handoff.mjs';
import {validIsoTimestamp} from './iso-timestamp.mjs';

export const isTeamStatus=message=>message.text===RETURN_LATER_MESSAGE;
export const unreadTeamMessages=projection=>(projection?.messages||[]).filter(message=>!message.outgoing&&!message.read&&!(projection.kind!=='ops'&&isTeamStatus(message)));
const localTime=new Intl.DateTimeFormat('fr-FR',{hour:'2-digit',minute:'2-digit'});
const readableTime=value=>validIsoTimestamp(value)?`<time datetime="${e(value)}">${localTime.format(new Date(value))}</time>`:e(value||'');

export const TeamMessageHeading=closeAttribute=>`<header class="team-message-heading"><h2>Messages de l’équipe</h2><button type="button" class="button button-dark" ${closeAttribute} aria-label="Fermer la messagerie">×</button></header>`;

export function TeamMessageCard(projection,{drafts={},busy=false,canSend=true,seen=new Set(),firstUnread=null}={}){
 const messages=projection.messages||[];
 const first=firstUnread??unreadTeamMessages(projection).find(message=>!seen.has(String(message.id)))?.id;
 const items=messages.map(message=>{
  const id=String(message.id),status=projection.kind!=='ops'&&isTeamStatus(message),own=message.outgoing===true;
  const unread=!status&&!own&&!message.read&&!seen.has(id);
  const marker=first!==undefined&&first!==null&&String(first)===id?'<p class="team-message-divider" data-team-new-messages>Nouveaux messages</p>':'';
  return marker+`<article class="remote-message ${status?'remote-message-status':own?'remote-message-own':'remote-message-received'}" ${unread?`data-team-unread="${e(id)}"`:''}><header><strong>${status?`Statut · ${e(message.sender)}`:own?'Vous':projection.mode==='full_blind'?e(message.sender):friend(message.participantId||message.senderId,message.sender)}</strong>${readableTime(message.time)}</header><p>${e(message.text)}</p></article>`;
 }).join('');
 const composer=canSend?`<form class="team-message-composer" data-remote-form="message"><textarea name="text" aria-label="Message à l’équipe" placeholder="Écrire à l’équipe…" required maxlength="120" rows="2">${e(drafts.message||'')}</textarea><button type="submit" class="button button-gold" aria-label="Envoyer le message" ${busy?'disabled':''}>Envoyer</button></form>`:'';
 return `<section class="card remote-message-card"><h2>Messages</h2><div class="team-message-list" data-remote-messages role="region" aria-label="Conversation" tabindex="0">${items||'<p class="team-message-empty">Aucun message pour le moment.</p>'}</div>${composer}</section>`;
}
