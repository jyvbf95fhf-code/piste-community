import {escapeHTML as e} from './components.mjs';
import {canUseSmartTracks} from './track-smart-controller.mjs';
import {CanineProposalBrief} from './track-canine-screen.mjs';
import {SMART_OBJECTIVES,SMART_LENGTHS} from './track-smart-options.mjs';
import {surfaceLabel} from './track-smart-engine.mjs';
const select=(name,chosen,options)=>`<select name="${name}" data-smart-option="${name}">${options.map(([value,label])=>`<option value="${e(value)}" ${value===chosen?'selected':''}>${e(label)}</option>`).join('')}</select>`;
function miniature(coordinates){if(!coordinates?.length)return '';const minX=Math.min(...coordinates.map(p=>p[0])),minY=Math.min(...coordinates.map(p=>p[1])),sx=Math.max(.00001,Math.max(...coordinates.map(p=>p[0]))-minX),sy=Math.max(.00001,Math.max(...coordinates.map(p=>p[1]))-minY);const xy=p=>[10+(p[0]-minX)/sx*180,70-(p[1]-minY)/sy*60];const stride=Math.max(1,Math.ceil(coordinates.length/150)),samples=coordinates.filter((_,i)=>i%stride===0);samples.push(coordinates.at(-1));const d=samples.map((p,i)=>(i?'L':'M')+xy(p).join(' ')).join(' '),start=xy(coordinates[0]),end=xy(coordinates.at(-1));return `<svg class="smart-miniature" viewBox="0 0 200 80" aria-hidden="true"><path d="${d}"/><circle cx="${start[0]}" cy="${start[1]}" r="4"/><circle cx="${end[0]}" cy="${end[1]}" r="4"/></svg>`;}
function trainingControls(state){
 const objective=state.objective||'free';
 const distance=`<label>Distance souhaitée (km)<input type="number" name="distanceKm" data-smart-option="distanceKm" min="0.05" max="10" step="0.05" inputmode="decimal" value="${e(String(state.distanceKm??2))}" required></label>`;
 const length=`<label>Longueur${select('length',state.length||'medium',SMART_LENGTHS)}</label>`;
 const paths=`<label>Chemins et sentiers${select('pathPreference',state.pathPreference||'any',[['any','Sans préférence'],['prefer','Privilégier les sentiers']])}</label>`;
 const advanced=`<details class="smart-advanced"><summary>Options avancées</summary><div class="smart-criteria">
 <label>Terrain${select('terrain',state.terrain||'mixed',[['any','Tous terrains'],['urban','Urbain'],['nature','Nature'],['mixed','Mixte']])}</label>
 <label>Transitions de surface souhaitées${select('transitions',state.transitions||'any',[['any','Indifférent'],['few','Peu'],['several','Plusieurs']])}</label>
 <label>Maximum de changements de direction<input name="maxTurns" data-smart-option="maxTurns" type="number" min="0" max="30" step="1" value="${e(String(state.maxTurns??30))}" required></label>
 <label>Déviation minimale comptée (°)<input name="minAngle" data-smart-option="minAngle" type="number" min="30" max="150" step="1" value="${e(String(state.minAngle??45))}" required></label>
 </div></details>`;
 return `<div class="smart-essential"><label>Objectif du tracé${select('objective',objective,SMART_OBJECTIVES)}</label>${objective==='free'?distance:length}</div>${paths}${objective==='free'?advanced:''}`;
}
export function smartCommuneSuggestions({communes=[],suggesting=false,error='',retryAction='',notice=''}={}, {map=false}={}){
 if(suggesting)return '<small role="status">Recherche de communes…</small>';
 if(retryAction==='suggest')return `<small role="status">${e(error)} Modifiez la saisie ou appuyez sur Entrée pour réessayer.</small>`;
 if(!communes.length)return notice==='Aucune commune trouvée.'?`<small role="status">${e(notice)}</small>`:'';
 return `<small class="sr-only" role="status">${communes.length} commune${communes.length>1?'s':''} trouvée${communes.length>1?'s':''}</small>${communes.map(c=>`<button type="button" ${map?'data-editor-commune':'data-smart-commune'}="${e(c.code)}"><strong>${e(c.name)}</strong><small>${e(c.department||c.code)} · ${e(c.code)}</small></button>`).join('')}`;
}
export function smartProposalCriteria(proposal,state={}){
 const requested=proposal.requested||state,ratio=proposal.knownSurfaceRatio;
 const status=(label,value,detail)=>({label,status:value===null?'Non vérifiable':value?'Respecté':'Partiel',detail});
 const mappedPaths=Number.isFinite(proposal.countryRatio)
  ?{label:'Chemins et sentiers',detail:`${Math.round(proposal.countryRatio*100)} % de chemins et sentiers`}
  :null;
 const terrain=requested.terrain||'mixed',urban=proposal.urbanRatio,nature=proposal.natureRatio;
 const terrainKnown=Number.isFinite(urban)&&Number.isFinite(nature);
 const terrainSatisfied=terrain==='any'||(terrain==='urban'?urban>=.75:terrain==='nature'?nature>=.75:urban>=.15&&nature>=.15);
 if(requested.objective){
  const rows=[status('Distance',true,`${Math.round(proposal.distanceM)} m sur les chemins cartographiés`)];
  const metrics={angles:['Angles',`${proposal.geometry?.turns||0} changements de direction aux carrefours`],
   surfaces:['Transitions',`${proposal.transitions||0} changements de revêtement renseignés`],
   urban:['Urbain',`${Math.round(proposal.urbanRatio*100)} % de rues dans la commune`],
   forest:['Forêt',`${Math.round(proposal.forestRatio*100)} % en zone boisée cartographiée`]};
  const metric=metrics[requested.objective];
  if(metric)rows.push({label:metric[0],detail:metric[1]});
  if(mappedPaths)rows.push(mappedPaths);
  return rows;
 }
 const target=Number(requested.distanceKm)*1000;
 const rows=[status('Distance',Number.isFinite(target)&&target>0&&Number.isFinite(proposal.distanceM)?Math.abs(proposal.distanceM-target)<=Math.max(1,target*.02):null,`${Math.round(proposal.distanceM||0)} m sur les chemins cartographiés`),status('Terrain',terrainKnown?terrainSatisfied:null,terrainKnown?`${Math.round(urban*100)} % rues / ${Math.round(nature*100)} % chemins`:'Types de chemins inconnus')];
 if(mappedPaths)rows.push(mappedPaths);
 if(requested.transitions&&requested.transitions!=='any')rows.push(status('Transitions',!Number.isFinite(ratio)||ratio<1?null:typeof proposal.transitionsSatisfied==='boolean'?proposal.transitionsSatisfied:null,`${proposal.transitions||0} renseignées${proposal.transitionsSatisfied===false?' · transitions demandées non confirmées':''}`));
 if(state.level||requested.geometry)rows.push(status('Angles',typeof proposal.geometry?.satisfied==='boolean'?proposal.geometry.satisfied:null,proposal.geometry?`${proposal.geometry.turns} changements de direction calculés`:'Géométrie non calculée'));
 rows.push(status('Accès et conditions',null,'Autorisations, surfaces et sécurité à vérifier sur le terrain'));
 return rows;
}
function proposalCard(p,state,index){
 const unknown=Number.isFinite(p.knownSurfaceRatio)?Math.round((1-p.knownSurfaceRatio)*100):100;
 return `<article class="smart-proposal" aria-label="Proposition ${index+1}">${miniature(p.coordinates)}<h3>${e(p.title)} <span>${(p.distanceM/1000).toFixed(2).replace('.',',')} km</span></h3><ul class="smart-criterion-list">${smartProposalCriteria(p,state).map(c=>`<li><span>${e(c.label)}</span>${c.status?`<strong class="smart-criterion-status" data-criterion-status="${e(c.status)}">${e(c.status)}</strong>`:''}<small>${e(c.detail)}</small></li>`).join('')}</ul><small>${unknown} % de surfaces inconnues · à vérifier sur le terrain. ${Object.keys(p.surfaceDistances||{}).map(surfaceLabel).map(e).join(', ')||'Surfaces non renseignées'}.</small>${CanineProposalBrief(p,state)}<div class="smart-proposal-actions"><button type="button" class="button button-gold" data-smart-preview="${e(p.id)}" aria-label="Voir la proposition ${index+1} sur la carte">Voir sur la carte</button><button type="button" class="button button-dark" data-smart-proposal="${e(p.id)}">Choisir ce tracé</button></div></article>`;
}
export function SmartTrackSection(state={},access={},{open=false}={}){
 const allowed=canUseSmartTracks(access),{busy=false,suggesting=false,query='',commune=null,proposals=[],notice='',error='',retryAction=''}=state;
 return `<details class="creator-menu-section creator-smart" data-creator-section="smart" ${open?'open':''}><summary><span>Tracé intelligent <b class="smart-premium-badge">PREMIUM</b></span><small>Préparer un parcours</small></summary><div class="creator-menu-content">${allowed?`<form id="smart-commune-form" data-smart-commune-form><label>Commune<input name="communeQuery" data-smart-query value="${e(query)}" maxlength="80" minlength="2" required autocomplete="off" placeholder="Ex. Meyenheim" aria-controls="smart-commune-results"></label></form><div id="smart-commune-results" class="smart-communes" aria-label="Suggestions de communes">${smartCommuneSuggestions(state)}</div>${commune?`<p class="smart-selected">Commune sélectionnée : ${e(commune.name)} · ${e(commune.department||commune.code)}</p>`:''}<form id="smart-generate-form" data-smart-generate-form>${trainingControls(state)}<button type="submit" class="button button-gold" ${busy||!commune?'disabled':''}>${busy&&!suggesting?'Recherche des parcours…':'Générer'}</button>${!commune?'<small>Placez un départ D sur la carte pour détecter sa commune, ou recherchez-la manuellement.</small>':''}</form>${busy&&!suggesting?'<p role="status" aria-live="polite">Recherche en cours…</p><button type="button" class="button button-dark" data-smart-cancel>Annuler la recherche</button>':''}${(error||notice)&&retryAction!=='suggest'&&notice!=='Aucune commune trouvée.'?`<div class="smart-feedback" role="${error?'alert':'status'}"><p>${e(error||notice)}</p>${error&&['search','generate'].includes(retryAction)?`<button type="submit" form="smart-${retryAction==='search'?'commune':'generate'}-form" class="button button-dark" data-smart-retry>Réessayer ${retryAction==='search'?'la recherche':'la génération'}</button>`:''}</div>`:''}<div class="smart-proposals" aria-label="Propositions de tracés">${proposals.slice(0,3).map((p,i)=>proposalCard(p,state,i)).join('')}</div><details class="smart-map-notice"><summary>Données cartographiques et accès</summary><p class="smart-note">Rues et chemins © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · départ D et arrivée A distincts. Les accès privés ou interdits renseignés sont exclus. L’accessibilité et les revêtements restent à vérifier sur le terrain. La carte peut être incomplète.</p><small>La commune et sa zone sont transmises aux services cartographiques lors de votre recherche, sans identité ni position GPS.</small></details>`:`<p>Inclus dans le même abonnement Premium que JUMOLF. Génération de pistes par commune, distance, terrain et transitions de surface.</p><a class="button button-gold" href="/jumolf/premium?from=smart-track">Découvrir Premium</a><small>La création manuelle et l’import GPX restent disponibles.</small>`}</div></details>`;
}

export function SmartTrackPanel(state={},access={}){
 const allowed=canUseSmartTracks(access);
 const title=allowed?'Tracé intelligent <b class="smart-premium-badge">PREMIUM</b>':'Fonctionnalité Premium';
 const content=allowed?SmartTrackSection(state,access,{open:true}):`<section class="creator-menu-section creator-smart"><div class="creator-menu-content"><p>Le Tracé intelligent est réservé aux membres Premium. Débloquez la génération de parcours selon vos distances, terrains et préférences.</p><a class="button button-gold" data-smart-discover href="/jumolf/premium?from=smart-track">Découvrir Premium</a></div></section>`;
 return `<dialog class="creator-smart-dialog" data-smart-panel aria-labelledby="smart-panel-title"><div class="creator-menu-sheet"><header class="creator-menu-heading"><div><small>VOTRE PARCOURS PREMIUM</small><h2 id="smart-panel-title">${title}</h2></div><button type="button" class="creator-icon" data-editor-action="close-smart" aria-label="Fermer le tracé intelligent">✕</button></header>${content}</div></dialog>`;
}
