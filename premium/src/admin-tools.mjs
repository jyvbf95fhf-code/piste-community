import {escapeHTML as e} from './components.mjs';
import {fieldRank,rankTitle} from './field-ranks.mjs';

const box=(title,body)=>`<section class="am-box"><h3>${e(title)}</h3>${body}</section>`;
const details=(title,body)=>`<details><summary>${e(title)}</summary>${body}</details>`;
const input=(title,key,props='')=>`<label>${title}<input name="${key}" ${props}></label>`;
const select=(title,key,options)=>`<label>${title}<select name="${key}">${options.map(([k,v])=>`<option value="${e(k)}">${e(v)}</option>`).join('')}</select></label>`;
const form=(op,body,button)=>`<form data-hub="${op}">${body}<label class="admin-confirm"><input type="checkbox" required name="confirmed"> Je confirme cette opération</label><button>${e(button)}</button></form>`;
const term=(k='giftDuration')=>select('Durée Premium',k,[['1_month','1 mois'],['7_days','7 jours'],['3_months','3 mois'],['6_months','6 mois'],['1_year','1 an'],['permanent','À vie']]);
const reason=input('Motif pour le journal','reason','required minlength="2" maxlength="180"');
const time=t=>new Date(t).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'});
const label=m=>m.display_name+' · '+(m.email||m.user_id);
const menu={bulk:'Droits groupés',campaign:'Campagnes',announce:'Annonces',groups:'Organismes',health:'Santé et coûts'};
export function face(m){
 const [c,o,archived,pending]=m.totals||[],rank=fieldRank((c||0)+(o||0),!!m.premium_entitlement),creator=m.admin_role==='owner_admin';
 return `<div class="am-person"><span class="pc-face pc-sm ${creator?'pc-creator':'pc-r'+rank}"><span class="pc-photo" data-admin-photo="${e(m.user_id)}">${e(m.display_name?.[0]||'?')}</span></span><small>${creator?'Propriétaire':c==null?'':e(rankTitle(rank,!!m.premium_entitlement))}${c==null?'':` · ${c} Coaching · ${e(o)} OPS réalisée${o===1?'':'s'}${archived==null?'':`<br>${e(archived)} archivée${archived===1?'':'s'} · ${e(pending)} à compléter`}`}</small></div>`;
}
export function livePane(h){
 if(!h?.sampled)return '<p>Mesures directes indisponibles.</p>';
 return `<div class="am-stats">${[['Actifs · 2 min',h.online],['Coaching',h.coaching],['OPS Live',h.ops],['Caméras',h.video]].map(([k,v])=>`<div><strong>${e(v??'—')}</strong><small>${k}</small></div>`).join('')}</div><small>${time(h.sampled)} · Comptes et caméras au premier plan sur 2 min. Coaching en recherche actif sous 2 h. OPS diffusées uniquement.</small>`;
}
export function watch(d){
 const recent=d.members.filter(m=>!m.qa&&Date.parse(m.joined_at)>=Date.now()-604800000).length;
 return `<div class="am-actions">${Object.entries(menu).map(([k,v])=>`<a data-admin-nav href="/admin?tool=${k}">${v}</a>`).join('')}</div><div data-admin-live>${livePane(d.hub)}</div><p>${recent} inscription(s) sur 7 jours hors tests</p>`;
}
function picker(d,ids=[]){
 const options=d.members.filter(m=>m.account_status==='active'&&m.admin_role!=='owner_admin'&&m.user_id!==d.currentActorId);
 return `<fieldset><legend>Sélection des membres</legend><input type="search" data-pick-search aria-label="Filtrer" placeholder="Nom ou e-mail"><div class="am-pick">${options.map(m=>`<label class="admin-confirm"><input name="ids" type="checkbox" value="${e(m.user_id)}" ${ids.includes(m.user_id)?'checked':''}>${e(label(m))}</label>`).join('')}</div><output>${ids.length} sélectionné(s)</output></fieldset>`;
}
function bulk(d){
 return form('bulk',picker(d)+select('Accès','right',[['premium','Premium'],['science','Science']])+`<div data-for="premium">${term()}</div><div data-for="science" hidden>${select('Rôle','role',[['scientific_reader','Lecteur scientifique'],['researcher','Chercheur']])}</div>`+reason,'Attribuer les droits');
}
function campaign(d){
 const members=new Map(d.members.map(m=>[m.user_id,label(m)])),summary=new Map();
 for(const c of d.hub.campaigns||[]){
  const k=c.label||'Sans nom';
  if(!summary.has(k))summary.set(k,{used:0,max:0,lines:[]});
  const s=summary.get(k);s.used+=c.ids.length;s.max+=c.max_uses;
  s.lines.push(`<p>•••• ${e(c.suffix)} · ${c.ids.length}/${c.max_uses}</p><small>${c.ids.map(id=>e(members.get(id)||'Compte indisponible')).join(', ')||'Aucune activation'}</small>`);
 }
 return form('campaign',input('Campagne','label','maxlength="80" required placeholder="Stage de formation"')+term('duration')+select('Format','count',[['1','Code unique ou partagé'],['10','10 codes individuels'],['25','25 codes individuels'],['50','50 codes individuels']])+`<div data-single>${input('Code personnalisé facultatif','custom','minlength="8" maxlength="40" pattern="[a-zA-Z0-9]{8,40}" placeholder="GRAMAT2027" autocomplete="off"')}<small>8 à 40 lettres ou chiffres. Laissez vide pour un code aléatoire.</small>${input('Nombre d’activations','max_uses','type="number" min="1" max="100000" required value="1"')}</div>`+input('Utilisable jusqu’au (facultatif)','expires_at','type="datetime-local"')+'<p>Un code par personne pour les lots. Affichage unique des codes complets.</p>','Créer les codes')+'<h3>Activations par libellé</h3>'+([...summary].map(([k,s])=>details(`${k} · ${s.used}/${s.max} activations`,s.lines.join(''))).join('')||'<p>Aucune campagne.</p>');
}
function groups(d){
 const edit=g=>form('group',`<input type="hidden" name="group" value="${e(g.id||'')}">`+input('Nom','name',`required minlength="2" maxlength="80" value="${e(g.name||'')}"`)+input('Places','seats',`type="number" min="1" max="500" required value="${g.seats||30}"`)+picker(d,g.ids),'Enregistrer le groupe');
 return '<p>Le groupe définit qui recevra le prochain cadeau. Un retrait ne révoque pas un cadeau déjà accordé.</p>'+details('＋ Nouvel organisme',edit({}))+(d.hub.groups||[]).map(g=>box(g.name,`<p>${g.ids.length} / ${g.seats} places</p>`+details('Modifier les membres',edit(g))+details('Attribuer ou prolonger Premium',form('renew',`<input type="hidden" name="group" value="${e(g.id)}">${g.ids.map(id=>`<input type="hidden" name="ids" value="${e(id)}">`).join('')}`+term()+reason,`Offrir à ${g.ids.length} membres`)))).join('');
}
function announce(d){
 const people=d.members.filter(m=>m.account_status==='active');
 return form('announce',select('Destinataires','audience',[['one','Un membre'],['premium','Premium hors tests'],['all','Tous les membres actifs hors tests']])+`<div data-one>${select('Membre','target',[['','Choisir…'],...people.map(m=>[m.user_id,label(m)])])}<label class="admin-confirm"><input type="checkbox" name="push"> Alerte sur appareil autorisé pour un envoi individuel immédiat</label></div><label>Annonce ou note de mise à jour<textarea name="body" required maxlength="600" rows="5" placeholder="Nouveautés de PISTE…"></textarea></label>`+input('Planifier en heure locale (facultatif)','due','type="datetime-local"')+'<small>Les annonces collectives ou programmées arrivent dans le centre de notifications. Public calculé à l’envoi.</small>','Valider le message')+(d.hub.notices||[]).map(n=>details(`${n.sent?'Distribué · '+n.recipients+' compte(s)':'Prévu'} · ${time(n.due)}`,`<p>${e(n.preview)}</p>`+(n.sent?'':form('cancel',`<input type="hidden" name="notice" value="${e(n.id)}">`,'Annuler cet envoi')))).join('');
}
function health(d){
 const h=d.hub,month=new Date().toISOString().slice(0,7),providers=['Supabase','Vercel','LiveKit'];
 const rows=(h.budget||[]).filter(r=>r.updated.slice(0,7)===month);
 const total=rows.reduce((n,r)=>n+Number(r.spend),0),today=new Date();
 const elapsed=today.getUTCDate(),days=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()+1,0)).getUTCDate();
 return box('Serveur PISTE',`<p>Base et API joignables au ${time(h.sampled)}</p><p>${(h.bytes/1e6).toFixed(1)} Mo en base · ${h.errors} réponses 5xx du service Coaching en 24 h</p><small>Mesure depuis l’activation du suivi. Les pannes avant réponse ne sont pas comptées.</small><a data-admin-nav href="/admin/services">Quotas de routage et fournisseurs →</a>`)+box('Dépenses du mois · USD',`<p>${rows.length}/3 relevés · ${total.toFixed(2)} $ saisis</p><p>${rows.length?'Projection linéaire au rythme du mois · '+(total*days/elapsed).toFixed(2)+' $':'En attente des relevés'}</p><small>Saisie manuelle des cumuls du mois, hors taxes. Les forfaits fixes saisis en début de mois peuvent surestimer la projection.</small>`+providers.map(provider=>{const r=rows.find(x=>x.provider===provider);return `<p>${provider} · ${r?`${r.spend} / ${r.ceiling} $ · ${r.spend>=r.ceiling?'Plafond atteint':r.spend>=r.ceiling*.8?'Alerte 80 %':'Sous le seuil'} · ${time(r.updated)}`:'Non renseigné'}</p>`;}).join(''))+details('Mettre à jour un relevé',form('budget',select('Service','provider',providers.map(k=>[k,k]))+input('Cumul du mois ($)','spend','type="number" step="0.01" min="0" required')+input('Seuil mensuel ($)','ceiling','type="number" step="0.01" min="1" required'),'Enregistrer'));
}
export function tools(k,d){
 const view={groups,bulk,campaign,announce,health};
 if(!Object.hasOwn(view,k))return '';
 return `<h2>${menu[k]}</h2>${d.hub?.sampled?view[k](d):'<p>Module serveur indisponible. Aucune opération effectuée.</p>'}`;
}

