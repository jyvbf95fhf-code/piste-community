import {OutcomeBadge} from './search-outcome.mjs';
import {SessionRemovalMenu} from './session-removal.mjs';
import {CoachingClosureScreen} from './coaching-closure-screen.mjs';
import {escapeHTML as e,StatusBadge,EmptyState,SessionResumeGroup,SessionResumeCard} from './components.mjs';
import {isSessionDraft,sessionResumePriority,sessionsToResume} from './session-views.mjs';
import {Icon} from './icons.mjs';

const filters=['Toutes','En cours','Terminées','Archivées'];
const missingMetric=/^(?:indisponible|aucune donnée disponible|distance indisponible|durée indisponible)$/i;

function card(row){
 const operational=row.kind==='operational';
 const metrics=[row.distance,row.duration].filter(value=>value&&!missingMetric.test(value));
 return `<a class="card session-history-card ${operational?'operational-session-row':''}" href="${e(row.href)}" data-session-id="${e(row.id)}" data-session-kind="${e(row.kind)}"${row.provenance?` data-session-provenance="${e(row.provenance)}"`:''}>
  <span class="session-history-mark" aria-hidden="true">${Icon(operational?'navLive':'navSessions')}</span>
  <span class="session-history-copy">
   <span class="session-history-badges">${StatusBadge(row.status,row.status==='En cours'?'cyan':row.status==='Archivée'?'neutral':'gold')}<small>${e(row.provenance||row.modeLabel)}</small></span>
   <strong>${e(row.title)}</strong>
   <span class="session-history-meta"><span>${e(row.dogName)} · ${e(row.roleLabel)}</span><span>${e(row.date)}</span></span>
   ${row.trackingLabel?`<small class="operational-tracking-substate">${e(row.trackingLabel)}</small>`:''}
   ${operational||row.trackAgeLabel?`<small>Âge de piste au départ · ${e((operational?row.trackAge:row.trackAgeLabel)||'non renseigné')}</small>`:''}
   ${metrics.length?`<span class="session-history-metrics">${metrics.map(value=>`<span class="session-metric">${e(value)}</span>`).join('')}</span>`:''}
   ${!row.canResume?OutcomeBadge(row.searchOutcome):''}
  </span>
  <span class="session-history-arrow" aria-hidden="true">${row.canResume?'Reprendre':'Consulter'} ${Icon('arrow')}</span>
 </a>`;
}

const item=row=>row.removal?`<div class="session-history-item">${card(row)}${SessionRemovalMenu(row.removal)}</div>`:card(row);

export function SessionListResume(rows){
 return SessionResumeGroup(sessionsToResume(rows),{renderCard:row=>{
  const resume=SessionResumeCard(row);
  return row.removal?.canRemoveLocal||row.removal?.canRemoveCloud
   ?`<div class="session-history-item">${resume}${SessionRemovalMenu(row.removal)}</div>`:resume;
 }});
}

export function SessionListResults(rows,{historyOnly=false,activeOnly=false,filtered=false}={}){
 if(activeOnly&&!rows.length)return filtered?EmptyState('Aucun résultat','Essaie un autre chien ou une autre recherche.','route'):EmptyState('Aucune activité en cours','Les séances terminées et les parcours préparés sont dans Mes pistes.','route');
 if(!rows.length)return EmptyState('Aucune session','Aucune session ne correspond à ces filtres.','route');
 const drafts=rows.filter(isSessionDraft);
 const remaining=rows.filter(row=>!sessionResumePriority(row)&&!isSessionDraft(row));
 const collections=[{id:'coaching',title:'Coaching',icon:'navSessions',rows:remaining.filter(r=>r.kind!=='operational')},{id:'ops',title:'Opérationnel',icon:'navLive',rows:remaining.filter(r=>r.kind==='operational')}].filter(g=>g.rows.length).map(g=>`<section class="sessions-collection" data-session-collection="${g.id}" aria-label="${g.title}"><header class="sessions-collection-heading"><span class="sessions-collection-icon" aria-hidden="true">${Icon(g.icon)}</span><h2>${g.title}</h2><span class="sessions-collection-count" aria-label="${g.rows.length} session(s) affichée(s)">${g.rows.length}</span></header><div class="sessions-collection-list">${g.rows.map(item).join('')}</div></section>`).join('');
 const draftList=drafts.length?`<details class="card sessions-drafts"${drafts.length===rows.length?' open':''}><summary>Brouillons (${drafts.length})</summary><div class="sessions-collection-list">${drafts.map(item).join('')}</div></details>`:'';
 return (historyOnly?'':SessionListResume(rows))+collections+draftList;
}

export function SessionListScreen(rows,{activeOnly=false,filter='Toutes',query='',dogId='',dogName='',invitationsMarkup='',loadError=''}={}){
 return `<section class="sessions-page" data-consultation-view="sessions"${activeOnly?' data-activity-hd':''}>
  <header class="sessions-heading"><h1>${activeOnly?'En cours':'Sessions'}</h1><button type="button" class="button button-dark sessions-refresh" aria-label="Actualiser les sessions" data-refresh-shared-sessions>Actualiser</button></header>
  <div id="session-resume" aria-live="polite">${SessionListResume(rows)}</div>
  <div class="sessions-controls">
   <label class="sessions-search">${Icon('search')}<input type="search" data-session-query value="${e(query)}" placeholder="Chien, date ou session" aria-label="Rechercher une session"></label>
   ${activeOnly?`<a class="button button-dark activity-library" href="/tracks${dogId?'?dogId='+encodeURIComponent(dogId):''}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"><path d="M3 19V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 9h18"/></svg><span><strong>Mes pistes</strong><small>Historique et préparations</small></span>${Icon('arrow')}</a>`:`<div class="sessions-filters" role="group" aria-label="Filtrer les sessions">${filters.map(value=>`<button type="button" data-session-filter="${value}" aria-controls="session-results" aria-pressed="${value===filter}">${value}</button>`).join('')}</div>`}
   ${dogId?`<p class="sessions-dog-filter" data-filter-dog="${e(dogId)}">Filtre chien · ${e(dogName||'Chien sélectionné')} <a href="/sessions">Effacer</a></p>`:''}
   ${loadError?`<p class="sessions-load-error" role="status">${e(loadError)}</p>`:''}
  </div>
  <div class="sessions-coaching-tools">
   <a class="sessions-join" href="/coaching/session?join=1" aria-label="Rejoindre ou retrouver une session Coaching">${Icon('users')}<span>Rejoindre un Coaching</span>${Icon('arrow')}</a>
   ${invitationsMarkup}
  </div>
  <div class="sessions-results" id="session-results" aria-live="polite">${SessionListResults(rows,{historyOnly:true,activeOnly,filtered:!!(query||dogId)})}</div>
 </section>`;
}

export function SessionDetailScreen(view){
 if(view?.partial)return CoachingClosureScreen(view)+(view.removal?SessionRemovalMenu(view.removal):'');
 if(!view)return `<section class="sessions-not-found">${EmptyState('Session introuvable','Elle n’est pas disponible dans les données mock de cette visite.','navSessions')}<a class="button button-dark" href="/sessions">Retour aux sessions</a></section>`;
 const participants=view.participants?.length?`<ul class="session-participant-list">${view.participants.map(person=>`<li><strong>${e(person.name||'Participant indisponible')}</strong><span>${e(person.role||'Fonction indisponible')} · ${e(person.status||'Statut indisponible')}</span></li>`).join('')}</ul>`:EmptyState('Participants indisponibles','Aucun participant n’est présent dans ce résumé.','users');
 const rows=[['Chien',view.dog?.name||'Aucune donnée disponible'],['Mode',view.mode||'Aucune donnée disponible'],['Créateur',view.creatorRole||'Aucune donnée disponible'],['Date',view.date||'Aucune donnée disponible'],['Durée',view.duration||'Aucune donnée disponible'],['Distance',view.distance||'Aucune donnée disponible'],...(view.trackAgeAtSearchStart!==undefined?[['Âge de piste au départ recherche',view.trackAgeLabel||'Indisponible']]:[])];
 return `<section class="session-detail-page" data-consultation-view="session-detail" data-session-phase="${e(view.phase||'SUMMARY_ONLY')}"><a class="back-link" href="/sessions">← Sessions</a><header class="sessions-heading"><span class="eyebrow">${view.status==='Archivée'?'ARCHIVES':'CONSULTATION'} · MOCK</span><h1>${e(view.title)}</h1><p>${StatusBadge(view.status||'Statut indisponible',view.status==='En cours'?'cyan':view.status==='Archivée'?'neutral':'gold')} <span>${view.readOnly?'Lecture seule':'Résumé de démonstration'}</span></p></header>${view.removal?SessionRemovalMenu(view.removal):''}${view.canResume?`<a class="button button-gold session-return-coaching" href="/coaching/session">Reprendre dans Coaching</a>`:''}<section class="card session-detail-card"><span class="eyebrow">SYNTHÈSE</span><dl>${rows.map(([label,value])=>`<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`).join('')}</dl><div class="session-detail-participants"><h2>Participants</h2>${participants}</div></section>${view.observations?.length?`<section class="card session-detail-card"><span class="eyebrow">OBSERVATIONS</span><ul class="session-observation-list">${view.observations.map(note=>`<li>${e(note)}</li>`).join('')}</ul></section>`:''}${view.status==='En cours'?`<aside class="sessions-readonly-note">La session active reste dans le parcours Coaching. Cette page ne présente aucun contrôle terrain.</aside>`:view.report?`<section class="session-post-actions"><a class="button button-dark" href="/sessions/${e(encodeURIComponent(view.id))}/debrief">Consulter le débrief</a><a class="button button-gold" href="/sessions/${e(encodeURIComponent(view.id))}/replay">Ouvrir le replay</a><a class="button button-gold" href="/community/new?sourceType=session&amp;sourceId=${encodeURIComponent(view.id)}">Partager dans la Communauté</a></section><p class="sessions-readonly-note">${view.poseAvailable?'Tracé de pose disponible':'Tracé de pose indisponible'} · ${view.searchAvailable?'Tracé de relève disponible':'Tracé de relève indisponible'}</p>`:''}</section>`;
}

