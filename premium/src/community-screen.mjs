import {portrait,friend,tier} from './field-identity.mjs';
import {formatTrackAge} from './coaching-time.mjs';
import {escapeHTML as e,StatusBadge,EmptyState} from './components.mjs';
import {DogPhotoMarkup} from './dogs-screen.mjs';
import {dogDisciplines} from './dogs.mjs';
import {COMMUNITY_PHOTO_FIXTURES} from './community-fixtures.mjs';
import {COMMUNITY_SHARE_FIELDS,searchCommunity} from './community-model.mjs';

const fieldLabels=Object.freeze({title:'Titre',dog:'Chien',distance:'Distance',trackAge:'Âge de piste',environment:'Environnement',difficulty:'Difficulté',result:'Résultat',map:'Carte / tracé',points:'Points du tracé',provenance:'Provenance'});
const typeLabels=Object.freeze({training:'Entraînement',session:'Session terminée',track:'Piste partagée',photo:'Photo terrain',technical:'Contenu technique','field-note':'Retour terrain'});
const visibilityLabels=Object.freeze({private:'Privé',contacts:'Contacts',community:'Communauté'});
const dogUrl=id=>`/dogs/${encodeURIComponent(id)}`;
const htmlButton=(action,label,attrs='')=>`<button type="button" class="button button-subtle" data-community-action="${e(action)}" ${attrs}>${e(label)}</button>`;

function profileLink(person,role){
 return `<a class="community-author pc-author" href="/community/profile/${encodeURIComponent(person.id)}">${portrait(person.id,person.displayName,person.profilePhoto,'md')}<span><strong>${e(person.displayName||'Membre')}</strong><small>${tier(person.id)}${e(role||person.role||person.specialty||'')}</small></span></a>`;
}
function formatDate(value){const date=new Date(value);return Number.isFinite(date.getTime())?new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',year:'numeric'}).format(date):'Date indisponible';}
function selectedDog(dogs,id){return dogs.find(item=>item.id===id)||null;}
function dogCard(dog){
 const labels=dogDisciplines(dog).map(id=>({tracking:'Piste',defense:'Défense',search:'Recherche',narcotics:'Stupéfiants',other:'Autre'}[id]||id));
 return `<a class="community-dog-card" href="${dogUrl(dog.id)}">${DogPhotoMarkup(dog,'community-dog-photo')}<span><strong>${e(dog.name)}</strong><small>${e(labels.length?labels.join(' · '):'Discipline indisponible')}</small></span></a>`;
}
function visibilityBadge(value){return `<span class="community-visibility">${e(visibilityLabels[value]||'Visibilité indisponible')}</span>`;}
const meters=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2});
const distanceLabel=value=>value<1000?`${Math.round(value)} m`:`${meters.format(value/1000)} km`;
function coachingMetricMarkup(metrics){
 const values=[
  ['Distance prévue',metrics?.plannedDistanceM,distanceLabel],
  ['Distance réalisée',metrics?.completedDistanceM,distanceLabel],
  ['Temps de pause',metrics?.pauseMs,value=>{
   const seconds=Math.floor(value/1000);
   return seconds<60?`${seconds} s`:`${Math.floor(seconds/60)} min ${String(seconds%60).padStart(2,'0')} s`;
  }]
 ];
 return values.filter(([,value])=>Number.isFinite(value)&&value>=0).map(([label,value,format])=>
  `<span><b>${label}</b> · ${e(format(value))}</span>`).join('');
}
import {communityOverlay,comparisonLegend} from './coaching-planned-overlay.mjs';
function attachmentMarkup(attachment,metrics,sessionIndex,viewer){
 if(!attachment?.fields)return '';
 const fields=communityOverlay(attachment,sessionIndex,viewer),entries=[];
 for(const field of ['title',...COMMUNITY_SHARE_FIELDS]){const value=fields[field];if(field==='title'&&fields.dog?.name&&value==='Coaching · '+fields.dog.name){entries.push('<span><b>Coaching</b> · '+e(fields.dog.name)+'</span>');continue;}
  if(field==='dog'&&value?.name&&fields.title==='Coaching · '+value.name)continue;if(value===undefined||field==='distance'&&Number.isFinite(metrics?.completedDistanceM))continue;
  const legacyMinutes=field==='trackAge'&&typeof value==='string'?value.match(/^(\d+) min$/):null;
  if(legacyMinutes){entries.push(`<span><b>Âge de piste</b> · ${e(formatTrackAge(Number(legacyMinutes[1])*60))}</span>`);continue;}
  if(field==='dog')entries.push(`<span><b>Chien</b> · ${e(value.name||'Aucune donnée disponible')}</span>`);else if(field!=='map'&&field!=='points')entries.push(`<span><b>${e(fieldLabels[field]||field)}</b> · ${e(String(value))}</span>`);}
 let trace='';
 if(fields.map?.paths?.length){trace=fields.map.paths.map(path=>`<path d="${e(path.d)}"></path>`).join('');}
 else if(fields.points?.length>1){const groups=[];for(const point of fields.points){if(!groups.length||point.breakBefore)groups.push([]);groups.at(-1).push(point);}trace=groups.filter(group=>group.length>1).map(group=>`<path d="${group.map((point,index)=>`${index?'L':'M'} ${point.x} ${point.y}`).join(' ')}"></path>`).join('');}
 const realMap=fields.map?.coordinateSpace==='wgs84'&&(fields.map.segments?.length||fields.map.poseSegments?.length)?`<div class="community-real-map" data-community-map="${e(JSON.stringify(fields.map))}" role="region" aria-label="Carte de la piste partagée"></div><button type="button" class="community-map-expand" data-community-map-expand>Agrandir la carte</button>`:'';
 const map=realMap|| (trace?`<svg class="community-trace-map" viewBox="0 0 360 260" role="img" aria-label="Aperçu de tracé partagé en lecture seule"><path class="community-map-grid" d="M0 65h360M0 130h360M0 195h360M90 0v260M180 0v260M270 0v260"></path><g>${trace}</g></svg>`:'');
 const coachingMetrics=coachingMetricMarkup(metrics);
 if(!entries.length&&!map&&!coachingMetrics)return '';
 return `<section class="community-attachment" aria-label="Données choisies pour le partage"><div class="community-attachment-copy">${entries.join('')}${coachingMetrics}</div>${fields.map?.plannedSegments?.length?(fields.map.segments?.length?comparisonLegend:'<small>🟢 Parcours prévu</small>'):''}${map}<small>Lecture seule · données explicitement partagées</small></section>`;
}
const teamRoles={driver:'Conducteur',traceur:'Traceur',coach:'Coach',observer:'Observateur'};
export function sharedCoachingCards(posts){
 const sessions=new Map(),cards=[];
 for(const post of posts){
  const attachment=post.attachment;
  if(attachment?.type!=='session'||!attachment.sourceId?.startsWith('coaching:')||post.visibility==='private'){
   cards.push({post,team:[]});
   continue;
  }
  const key=JSON.stringify([attachment.sourceId,post.visibility]);
  if(!sessions.has(key)){
   const card={post,team:[]};
   sessions.set(key,card);
   cards.push(card);
  }
  sessions.get(key).team.push(post);
 }
 return cards.map(card=>{
  if(card.team.length<2)return card;
  const post=card.team.find(post=>post.attachment.role==='driver')||card.team.find(post=>post.attachment.fields?.map?.poseSegments?.length)||card.post;
  const fields={...post.attachment.fields};
  const metrics={...post.coachingTeam?.metrics};
  for(const entry of card.team){
   for(const [key,value] of Object.entries(entry.coachingTeam?.metrics||{}))metrics[key]??=value;
   const shared=entry.attachment.fields;
   if(!shared)continue;
   for(const field of ['title','dog','distance','trackAge'])fields[field]??=shared[field];
   if(shared.map?.coordinateSpace!=='wgs84')continue;
   if(fields.map?.coordinateSpace!=='wgs84'){fields.map=shared.map;continue;}
   fields.map={...fields.map,
    ...(!fields.map.segments?.length&&shared.map.departures?.length?{departures:shared.map.departures}:{}),
    segments:fields.map.segments?.length?fields.map.segments:shared.map.segments,
    poseSegments:fields.map.poseSegments?.length?fields.map.poseSegments:shared.map.poseSegments,
    corridor:fields.map.corridor?.polygons?.length?fields.map.corridor:shared.map.corridor
   };
  }
  return {...card,post:{...post,...(post.coachingTeam?{coachingTeam:{...post.coachingTeam,metrics}}:{}),attachment:{...post.attachment,fields}}};
 });
}
function coachingTeamMarkup(team,showReason){
 const participants=team.participants.map(member=>{
  const roles=member.roles.map(role=>teamRoles[role]).filter(Boolean);
  return `<li><strong>${friend(member.id,member.name)}</strong> · ${e(roles.join(' et '))}</li>`;
 }).join('');
 const friends=new Intl.ListFormat('fr',{style:'long',type:'conjunction'}).format(team.via);
 const reason=showReason&&friends?`<small>Visible dans ton fil grâce à ${e(friends)}.</small>`:'';
 if(!participants&&!reason)return '';
 return `<div class="community-coaching-team"><ul class="community-session-team" aria-label="Participants à la séance">${participants}</ul>${reason}</div>`;
}
function postCard(post,store,dogs,{detail=false,shareMode='post',team=[],sessionIndex}={}){
 const person=store.getProfile(post.authorId)||{id:post.authorId,displayName:'Membre'},dog=selectedDog(dogs,post.dogId),liked=post.likes.includes(store.viewerId);
 const comments=detail?post.comments.map(comment=>{const author=store.getProfile(comment.authorId)||{displayName:'Membre'};return `<li>${profileLink(author)}<p>${e(comment.text)}</p>${comment.authorId===store.viewerId?htmlButton('delete-comment','Supprimer',`data-post-id="${e(post.id)}" data-comment-id="${e(comment.id)}"`):''}</li>`;}).join(''):'';
 const photo=post.photo?`<img class="community-post-photo" src="${e(post.photo)}" alt="Photo terrain partagée" loading="lazy">`:'';
 const text=post.text?`<p class="community-post-text">${e(post.text)}</p>`:'';
 const coachingTeam=post.coachingTeam;
 const sameName=coachingTeam?.participants.filter(m=>m.name===person.displayName)||[];
 const author=sameName.length===1?sameName[0]:null;
 const ownRole=author?.roles.map(r=>teamRoles[r]).filter(Boolean).join(' et ');
 const distinct=coachingTeam?.initiator&&coachingTeam.initiator!==person.displayName;
 const authorLabel=distinct
  ?`<div class="community-coaching-credit"><div>Séance initiée par ${friend(null,coachingTeam.initiator)}</div><small>Partagée par</small>${profileLink(person,ownRole)}</div>`
  :profileLink(person,ownRole);
 const others=coachingTeam&&{...coachingTeam,participants:coachingTeam.participants.filter(m=>m!==author),via:coachingTeam.via.filter(n=>n!==person.displayName)};
 const legacyTeam=team.length>1?team:(teamRoles[post.attachment?.role]?[post]:[]);
 const teamLinks=coachingTeam?coachingTeamMarkup(others,post.visibility==='contacts'&&team.length>0&&post.authorId!==store.viewerId):legacyTeam.length?`<ul class="community-session-team" aria-label="Participants ayant partagé la piste">${legacyTeam.map(entry=>{
  const member=store.getProfile(entry.authorId),role=teamRoles[entry.attachment.role];
  return `<li><a href="/community/post/${encodeURIComponent(entry.id)}">${friend(entry.authorId,member?.displayName||'Membre')}${role?` · ${e(role)}`:''}</a></li>`;
 }).join('')}</ul>`:'';
 const body=`${photo}${text}${dog?dogCard(dog):''}${teamLinks}${attachmentMarkup(post.attachment,coachingTeam?.metrics,sessionIndex,store.viewerId)}`;
 const menu=`<details class="community-post-menu"><summary aria-label="Actions de modération">···</summary><div>${htmlButton('report-post','Signaler',`data-post-id="${e(post.id)}"`)}${htmlButton('hide-post','Masquer',`data-post-id="${e(post.id)}"`)}${post.authorId===store.viewerId&&post.attachment?.type==='session'&&post.visibility!=='private'&&store.makeOwnPostPrivate?htmlButton('make-private','Rendre privée',`data-post-id="${e(post.id)}"`):''}${post.authorId===store.viewerId?htmlButton('delete-post','Supprimer ma publication',`data-post-id="${e(post.id)}"`):''}</div></details>`;
 const actions=`<div class="community-post-actions">${htmlButton('like',liked?'Ne plus aimer':'J’aime',`data-post-id="${e(post.id)}" aria-pressed="${liked}"`)}<span class="community-like-count">${post.likes.length} J’aime</span><a class="community-comment-link" href="/community/post/${encodeURIComponent(post.id)}">${post.comments.length} commentaire${post.comments.length===1?'':'s'}</a><button type="button" class="button button-subtle" data-community-action="share-post" data-post-id="${e(post.id)}">Partager la publication</button>${post.attachment?.type==='track'?`<button type="button" class="button button-subtle" data-community-action="share-track" data-post-id="${e(post.id)}">Partager la piste</button>`:''}</div>`;
 const commentBlock=detail?`<section class="community-comments"><h2>Commentaires <span>${post.comments.length}</span></h2>${comments?`<ul>${comments}</ul>`:EmptyState('Pas encore de commentaire','Les retours publiés apparaîtront ici.','users')}<form data-community-form="comment" data-post-id="${e(post.id)}"><label for="community-comment-${e(post.id)}">Ajouter un commentaire</label><textarea id="community-comment-${e(post.id)}" name="text" maxlength="600" required></textarea><button class="button button-gold" type="submit">Publier le commentaire</button></form></section>`:'';
 return `<article class="community-post-card" data-community-post="${e(post.id)}" data-full-ids="${e(JSON.stringify((team.length?team:[post]).map(row=>row.id)))}" data-visibility="${e(post.visibility)}"><header>${authorLabel}<div class="community-post-meta"><span>${e(typeLabels[post.type]||'Publication')}</span>${visibilityBadge(post.visibility)}<time datetime="${e(post.createdAt||'')}">${e(formatDate(post.createdAt))}</time></div>${menu}</header><div class="community-post-body">${body}</div>${actions}${commentBlock}</article>`;
}
function relationActions(store,targetId){
 const relation=store.getRelation(targetId);if(relation.isSelf)return '';
 const contact=relation.contactStatus;
 const secondary=(label,content)=>`<details class="community-contact-menu"><summary aria-label="${e(label)}">Options</summary><div>${content}</div></details>`;
 let contactUI='';
 if(contact==='none')contactUI=htmlButton('contact-request','Ajouter aux contacts',`data-user-id="${e(targetId)}"`);
 else if(contact==='outgoing_pending')contactUI=`<span class="community-relation-state">Demande envoyée</span>${htmlButton('cancel-contact','Annuler la demande',`data-user-id="${e(targetId)}"` )}`;
 else if(contact==='incoming_pending')contactUI=`<span class="community-relation-state">Demande reçue</span>${htmlButton('accept-contact','Accepter',`data-user-id="${e(targetId)}"`)}${htmlButton('refuse-contact','Refuser',`data-user-id="${e(targetId)}"` )}`;
 else contactUI=`<span class="community-relation-state">Contact</span>${secondary('Options du contact',htmlButton('remove-contact','Retirer de mes contacts',`data-user-id="${e(targetId)}"`))}`;
 return `<div class="community-social-actions">${store.getFriendshipStatus?'':htmlButton(relation.following?'unfollow':'follow',relation.following?'Ne plus suivre':'Suivre',`data-user-id="${e(targetId)}" aria-pressed="${relation.following}"`)}<div class="community-contact-actions">${contactUI}</div></div>`;
}
function contactPermissionControls(store,targetId){
 const permissions=store.getContactPermissions(targetId);if(!permissions)return '';
 return `<fieldset class="community-contact-permissions"><legend>Accès accordés à ce contact</legend><label><input type="checkbox" data-community-permission="live_access_authorized" data-user-id="${e(targetId)}" ${permissions.live_access_authorized?'checked':''}><span><strong>Autoriser l’accès Live</strong><small>Ce contact pourra voir vos sessions que vous choisissez de partager en Live. Accès en lecture seule, selon les accès disponibles pour votre compte.</small></span></label><label><input type="checkbox" data-community-permission="quick_coaching_invite_authorized" data-user-id="${e(targetId)}" ${permissions.quick_coaching_invite_authorized?'checked':''}><span><strong>Retrouver dans Coaching</strong><small>Ce réglage facilite l’invitation; il ne donne aucun rôle Coaching.</small></span></label></fieldset>`;
}
function pageHeader(kicker,title,description,actions=''){
 return `<header class="community-heading"><span class="eyebrow">${e(kicker)}</span><div><h1>${e(title)}</h1>${actions}</div><p>${e(description)}</p></header>`;
}
function profileScreen(route,store,dogs,sessionIndex){
 const person=store.getProfile(route.id);if(!person)return `<section class="community-page community-profile-page">${EmptyState('Profil indisponible','Ce profil n’est pas disponible dans cette visite mock.','users')}<a class="button button-dark" href="/community">Retour au fil</a></section>`;
 const own=person.id===store.viewerId,ownDogs=(person.dogIds||[]).map(id=>selectedDog(dogs,id)).filter(Boolean),posts=store.getFeed().filter(post=>post.authorId===person.id);
 const actions=own?`<a class="button button-subtle" href="/community/contacts">Gérer mes contacts</a>`:relationActions(store,person.id);
 const permissions=own?'':contactPermissionControls(store,person.id);
 const edit=own?`<form class="community-profile-edit" data-community-form="profile"><label for="community-display-name">Nom visible</label><input id="community-display-name" name="displayName" maxlength="80" required value="${e(person.displayName)}"><button type="submit" class="button button-gold">Enregistrer mon nom visible</button></form>`:'';
 const details=[person.role,person.specialty,person.location].filter(Boolean).map(e).join(' · ');
 const friendDogs=!own&&store.getRelation(person.id).contactStatus==='accepted'?(person.dogs||[]):[];
 const dogsMarkup=ownDogs.length
  ? `<div class="community-dog-grid">${ownDogs.map(dogCard).join('')}</div>`
  : friendDogs.length?friendDogs.map(dog=>`<details class="community-dog-card">
   <summary>${DogPhotoMarkup(dog,'community-dog-photo')} <strong>${e(dog.name)}</strong></summary>
   ${Number.isFinite(dog.mileage?.meters)&&Number.isSafeInteger(dog.mileage?.sessions)?`<p><strong>${e(new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(dog.mileage.meters/1000))} km</strong> · ${dog.mileage.sessions} ${dog.mileage.sessions===1?'piste réalisée':'pistes réalisées'}</p>`:''}
   <p>${[dog.breed,dog.specialty,dog.dateOfBirth&&`Né le ${dog.dateOfBirth.split('-').reverse().join('/')}`].filter(Boolean).map(e).join(' · ')}</p>
  </details>`).join('')
  : '<p class="community-profile-empty">Aucun chien visible pour le moment.</p>';
 return `<section class="community-page community-profile-page" data-community-route="profile" data-profile-id="${e(person.id)}">
  <a class="back-link" href="/community">← Communauté</a>
  <article class="community-profile-card community-profile-hero">
   <div class="community-profile-identity">
    ${portrait(person.id,person.displayName,person.profilePhoto,'lg')}
    <div><h1>${e(person.displayName)}</h1>${tier(person.id)}${details?`<p>${details}</p>`:''}</div>
   </div>
   ${person.bio?`<p class="community-profile-bio">${e(person.bio)}</p>`:''}
   <div class="community-profile-actions">${actions}</div>
   ${permissions?`<details class="community-profile-settings"><summary>Réglages du contact</summary>${permissions}</details>`:''}
   ${edit}
  </article>
  <section class="community-section community-profile-dogs"><h2>Chiens</h2>${dogsMarkup}</section>
  <section class="community-section community-profile-publications"><h2>Publications <span>${posts.length}</span></h2>${posts.length?posts.map(post=>postCard(post,store,dogs,{sessionIndex})).join(''):EmptyState('Aucune publication visible','Les publications partagées par ce profil apparaîtront ici.','users')}</section>
 </section>`;
}
function contactsScreen(store,query=''){
 const requests=store.getContactRequests(),profiles=store.listProfiles(),person=id=>store.getProfile(id);
 const status=store.getFriendshipStatus?.();
 const remoteNotice=status?`<p role="status">${e(status.message||'Amitiés synchronisées avec votre compte.')}</p>`:'';
 const card=(profile,kind)=>{
  if(!profile)return '';
  const permissions=kind==='contact'?contactPermissionControls(store,profile.id):'';
  return `<article class="community-person-row" data-community-person="${e(profile.id)}">
   ${profileLink(profile)}
   <div class="community-person-actions">${relationActions(store,profile.id)}</div>
   ${permissions?`<details class="community-access-menu"><summary>Accès accordés à ce contact</summary>${permissions}</details>`:''}
  </article>`;
 };
 const contacts=requests.contacts.map(item=>card(item,'contact')).join('');
 const received=requests.received.map(item=>card(person(item.fromUserId),'received')).join('');
 const sent=requests.sent.map(item=>card(person(item.toUserId),'sent')).join('');
 const known=new Set([...requests.contacts.map(item=>item.id),...requests.received.map(item=>item.fromUserId),...requests.sent.map(item=>item.toUserId)]);
 const results=query?store.searchContacts(query):[],suggested=profiles.filter(item=>item.id!==store.viewerId&&!known.has(item.id)&&!results.some(r=>r.id===item.id));
 const suggestions=suggested.map(item=>card(item,'suggestion')).join('');
 const search=`<section class="community-section community-contact-search"><h2>Ajouter un ami</h2><form data-community-form="contact-search"><label for="community-contact-query">Nom ou adresse e-mail</label><input id="community-contact-query" type="search" name="q" value="${e(query)}" placeholder="${store.resolveProfile?'Nom ou adresse e-mail':'Nom, rôle ou spécialité'}"><button class="button community-contact-search-submit" type="submit">Rechercher</button></form>${query?`<div class="community-contact-results" aria-live="polite">${results.length?results.map(item=>card(item,'search')).join(''):EmptyState('Aucun membre correspondant','Essayez un nom ou une spécialité différente.','search')}</div>`:''}</section>`;
 return `<section class="community-page community-contacts-page" data-community-route="contacts"><a class="back-link" href="/community">← Communauté</a>${pageHeader('RELATIONS','Mes amis','Retrouvez vos amis et vos demandes en attente.')}${status?'':'<p class="community-prototype-note">Prototype · contacts de démonstration, conservés pour cette visite.</p>'}${search}${remoteNotice}<section class="community-section"><h2>Demandes reçues <span>${requests.received.length}</span></h2>${received||'<p class="community-empty-compact">Aucune demande reçue.</p>'}</section><section class="community-section"><h2>Demandes envoyées <span>${requests.sent.length}</span></h2>${sent||'<p class="community-empty-compact">Aucune demande en attente.</p>'}</section><section class="community-section community-friends-list"><h2>Mes contacts <span>${requests.contacts.length}</span></h2>${contacts||EmptyState('Aucun contact pour le moment','Acceptez une demande pour créer une relation réciproque.','users')}</section><section class="community-section"><h2>Suggestions <span>${suggested.length}</span></h2>${suggestions||'<p class="community-empty-compact">Aucune suggestion disponible.</p>'}</section></section>`;
}
 function sourceFields(source){
 const available=new Set(source?.availableFields||[]);
 return ['title',...COMMUNITY_SHARE_FIELDS].filter(field=>available.has(field)).map(field=>`<label class="community-field-choice"><input type="checkbox" form="community-post-create-form" name="shareFields" value="${e(field)}"><span><strong>${e(fieldLabels[field])}</strong><small>${e(field==='map'?'Tracé géographique en lecture seule':source.data?.[field]?.name||source.data?.[field]||'Ce champ sera inclus seulement si vous le cochez.')}</small></span></label>`).join('');
}
function newPostScreen({store,dogs,source,sourceOptions=[]}){
 const own=store.getProfile(store.viewerId),linkedDogs=(own?.dogIds||[]).map(id=>selectedDog(dogs,id)).filter(Boolean);
 const options=sourceOptions.map(item=>`<option value="${e(item.type)}:${e(item.id)}"${source?.type===item.type&&source.id===item.id?' selected':''}>${e(item.type==='session'?'Session · ':'Piste · ')}${e(item.label)}</option>`).join('');
 const sourceUI=source?.blocked?`<div class="community-source-blocked">${e(source.reason||'Cette source ne peut pas être partagée dans Communauté.')}</div>`:source?`<section class="community-source-picker"><label for="community-source-select">Élément à partager</label><select id="community-source-select" data-community-source-picker><option value="">Publication libre</option>${options}</select><p data-community-source-label>${e(source.label)}</p>${source.availableFields?.length?`<fieldset class="community-field-options"><legend>Choisir les informations exposées</legend>${sourceFields(source)}</fieldset>`:'<p>Aucune donnée partageable disponible pour cet élément.</p>'}</section>`:`<section class="community-source-picker"><label for="community-source-select">Élément à partager <span>facultatif</span></label><select id="community-source-select" data-community-source-picker><option value="">Publication libre</option>${options}</select><p>Choisissez une session terminée ou une piste ; aucun champ ne sera partagé par défaut.</p></section>`;
 const visibility=Object.entries(visibilityLabels).map(([value,label])=>`<label class="community-visibility-choice"><input type="radio" name="visibility" value="${value}"${value===(store.getFeedStatus?'contacts':'private')?' checked':''}><span><strong>${e(label)}</strong><small>${value==='private'?'Visible par vous uniquement.':value==='contacts'?'Visible uniquement par vos contacts acceptés.':'Visible dans le fil Communauté.'}</small></span></label>`).join('');
 return `<section class="community-page community-new-page" data-community-route="new"><a class="back-link" href="/community">← Communauté</a>${pageHeader('NOUVELLE PUBLICATION','Partager une expérience','Prévisualisez les informations et choisissez leur visibilité avant de publier.')}${sourceUI}<form id="community-post-create-form" class="community-composer" data-community-form="post-create" data-source-type="${e(source?.type||'')}" data-source-id="${e(source?.id||'')}"><label for="community-post-text">Votre retour terrain</label><textarea id="community-post-text" name="text" maxlength="1200" placeholder="Racontez ce que vous souhaitez partager."></textarea><label for="community-post-dog">Chien <span>facultatif</span></label><select id="community-post-dog" name="dogId"><option value="">Ne pas associer de chien</option>${linkedDogs.map(dog=>`<option value="${e(dog.id)}">${e(dog.name)}</option>`).join('')}</select>${store.getFeedStatus?'':`<label for="community-post-photo">Photo locale <span>facultatif</span></label><select id="community-post-photo" name="photo"><option value="">Aucune photo</option>${COMMUNITY_PHOTO_FIXTURES.map(photo=>`<option value="${e(photo.src)}">${e(photo.label)}</option>`).join('')}</select>`}<fieldset class="community-visibility-options"><legend>Qui peut voir cette publication ?</legend>${visibility}</fieldset><section class="community-post-preview" aria-live="polite"><span class="eyebrow">APERÇU</span><p data-community-preview-text>Seuls le texte, le chien, la photo et les champs cochés ci-dessus seront publiés.</p><div data-community-preview-fields>Aucune donnée de session ou de piste sélectionnée.</div></section><button class="button button-gold" type="submit">Prévisualiser et continuer</button><p class="community-local-note">La publication sera envoyée après votre confirmation.</p><dialog class="community-confirm-dialog" data-community-confirm-dialog><h2>Confirmer la publication</h2><p data-community-confirm-description>Vérifiez le contenu et sa visibilité avant de publier.</p><button class="button button-subtle" type="button" data-community-action="cancel-post">Retour à l’aperçu</button><button class="button button-gold" type="button" data-community-action="confirm-post">Publier maintenant</button></dialog></form></section>`;
}
function searchScreen({store,dogs,tracks,query}){
 const results=searchCommunity({state:store.getState(),viewerId:store.viewerId,query,dogs,tracks});
 const items=results.map(result=>{
  if(result.type==='profile'){const person=store.getProfile(result.id);return `<article class="community-search-result" data-community-result="profile">${profileLink(person)}${relationActions(store,result.id)}</article>`;}
  const href=result.type==='dog'?dogUrl(result.id):result.type==='track'?`/community/post/${encodeURIComponent(result.id)}?share=track`:result.type==='post'?`/community/post/${encodeURIComponent(result.id)}`:'#';
  return `<a class="community-search-result" data-community-result="${e(result.type)}" href="${href}"><strong>${e(result.title)}</strong><small>${e(result.subtitle)}</small></a>`;
 }).join('');
 return `<section class="community-page community-search-page" data-community-route="search"><a class="back-link" href="/community">← Communauté</a>${pageHeader('DÉCOUVERTE','Rechercher','Membres, chiens, disciplines, publications et pistes partagées.') }<form class="community-search-form" data-community-form="search"><label for="community-search-query">Rechercher dans Communauté</label><input id="community-search-query" type="search" name="q" value="${e(query)}" placeholder="Nom, chien, discipline, piste…"><button class="button community-contact-search-submit" type="submit">Rechercher</button></form><section class="community-search-results" aria-live="polite">${items||EmptyState(query?'Aucun résultat visible':'Lancez une recherche','Seuls les contenus visibles pour votre compte sont proposés.','search')}</section></section>`;
}
export function createFeedWindow(){
 let limit=5,more=null,observer=null,remote=null;
 function disconnect(){
  observer?.disconnect();
  observer=null;
  more=null;remote=null;
 }
 return {
  reset(){disconnect();limit=5;},
  start(cards,render,store){
   disconnect();
   if(store.getFeedStatus?.().more&&store.loadMore){
    remote=store.loadMore;
    return cards.map(render).join('');
   }
   if(store.getFeedStatus?.().paged)return cards.map(render).join('');
   let index=Math.min(limit,cards.length);
   if(index<cards.length)more=()=>{
    const batch=cards.slice(index,index+5).map(render).join('');
    index+=5;
    limit=Math.max(limit,index);
    if(index>=cards.length)more=null;
    return batch;
   };
   return cards.slice(0,index).map(render).join('');
  },
  mount(root,onAppend,Observer=globalThis.IntersectionObserver){
   if(!root||!root.lastElementChild||(!more&&!remote)){disconnect();return;}
   const append=()=>{
    root.insertAdjacentHTML('beforeend',more());
    onAppend(root);
   };
   if(!Observer){if(remote)remote();else while(more)append();return;}
   const watch=new Observer(entries=>{
    if(observer!==watch||!root.isConnected||(!more&&!remote))return;
    if(!entries.some(entry=>entry.isIntersecting&&entry.target===root.lastElementChild))return;
    watch.disconnect();
    if(remote){const run=remote;remote=null;run();return;}
    append();
    if(more)watch.observe(root.lastElementChild);
    else disconnect();
   },{rootMargin:'900px 0px'});
   observer=watch;
   watch.observe(root.lastElementChild);
  }
 };
}
function feedScreen(store,dogs,feedWindow,sessionIndex){
 const card=({post,team})=>postCard(post,store,dogs,{team,sessionIndex});
 const renderCards=cards=>feedWindow?feedWindow.start(cards,card,store):cards.map(card).join('');
 const posts=store.getFeed(),notifications=store.getNotifications(),isDemo=!store.getFriendshipStatus;
 if(!posts.length)feedWindow?.reset();
 const actions=`<nav class="community-header-actions" aria-label="Actions Communauté"><a class="button community-friends-entry" href="/community/contacts">${store.getFriendshipStatus?'Mes amis':'Contacts'} <span>${store.getContactRequests().contacts.length}</span></a><a class="button button-subtle" href="/community/profile/me">Mon profil</a><a class="button button-gold" href="/community/new">Publier une piste</a>${store.refreshFeed?htmlButton('refresh-feed','Actualiser'):''}</nav>`;
 const notificationItems=notifications.map(item=>`<li>${e(item.type==='contact_request'?'Nouvelle demande de contact':item.type==='contact_accepted'?'Demande de contact acceptée':item.type==='follow'?'Nouvel abonnement':item.type==='like'?'Nouveau J’aime':'Nouveau commentaire')}</li>`).join('');
 return `<section class="community-page community-feed-page" data-community-route="feed">${pageHeader('PISTAGE · CHIENS · TERRAIN','Communauté','Des retours de terrain, des chiens et des traces partagées avec maîtrise.',actions)}${!isDemo?'<p class="community-local-note">Vos prochaines pistes OPS et Coaching terminées apparaissent ici pour vos amis. Menu ··· : rendre privée ou supprimer.</p>':''}${isDemo?'<p class="community-prototype-note">Prototype · publications et profils de démonstration.</p>':''}<details class="community-notifications"><summary>Notifications <span>${notifications.length}</span></summary>${notificationItems?`<ul>${notificationItems}</ul>`:EmptyState('Aucune notification','Les nouvelles interactions apparaîtront ici.','users')}</details>${store.getFeedStatus?.().error?`<p role="status">${e(store.getFeedStatus().error)}</p>`:''}<section class="community-feed" aria-label="Fil communautaire">${posts.length?renderCards(sharedCoachingCards(posts)):store.getFeedStatus?.().loading?'<p role="status">Chargement des publications…</p>':EmptyState('Le fil est calme','Les publications visibles apparaîtront ici.','users')}</section></section>`;
}
function postScreen(route,store,dogs,shareMode,sessionIndex){
 const post=store.getVisiblePost(route.id);if(!post)return `<section class="community-page community-post-detail" data-community-route="post">${EmptyState('Publication indisponible','Elle est privée ou n’est pas disponible pour ce profil.','users')}<a class="button button-dark" href="/community">Retour au fil</a></section>`;
 return `<section class="community-page community-post-detail" data-community-route="post" data-share-mode="${shareMode==='track'?'track':'post'}"><a class="back-link" href="/community">← Communauté</a>${pageHeader(shareMode==='track'?'PISTE PARTAGÉE · LECTURE SEULE':'PUBLICATION COMMUNAUTÉ','Retour de terrain','Les données visibles sont celles choisies par l’auteur.')}${postCard(post,store,dogs,{detail:true,shareMode,sessionIndex})}</section>`;
}

export function CommunityScreen({route,store,feedWindow,sessionIndex,dogs=[],tracks=[],source=null,sourceOptions=[],query='',shareMode='post'}={}){
 if(!route||!store)return '<section class="community-page"><h1>Communauté indisponible</h1></section>';
 if(route.type==='feed')return feedScreen(store,dogs,feedWindow,sessionIndex);
 if(route.type==='profile')return profileScreen(route,store,dogs,sessionIndex);
 if(route.type==='contacts')return contactsScreen(store,query);
 if(route.type==='new')return newPostScreen({store,dogs,source,sourceOptions});
 if(route.type==='search')return searchScreen({store,dogs,tracks,query});
 if(route.type==='post')return postScreen(route,store,dogs,shareMode,sessionIndex);
 return `<section class="community-page">${EmptyState('Page Communauté indisponible','Cette route n’existe pas.','users')}<a class="button button-dark" href="/community">Retour au fil</a></section>`;
}
