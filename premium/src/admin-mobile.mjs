import {invitePanel} from './admin-invite.mjs';
import {cameraPanel} from './admin-camera.mjs';
import {memberVideo} from './admin-economics.mjs';
import {face,watch,tools} from './admin-tools.mjs';
import {escapeHTML as e} from './components.mjs';
import {AccountDeletionForm} from './admin-account-deletion.mjs';
import {MemberPremiumGrants} from './admin-member-gifts.mjs';
import {RealPremiumCodesPage,DurationChoices} from './admin-premium-codes.mjs';

const path=m=>'/admin/member/'+encodeURIComponent(m.user_id);
const link=(url,label)=>`<a data-admin-nav href="${e(url)}">${e(label)}</a>`;
const date=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleDateString('fr-FR'):'—';
const role={researcher:'Chercheur',scientific_reader:'Lecteur scientifique',admin:'Admin',support_admin:'Support',readonly_admin:'Lecture seule',owner_admin:'Propriétaire'};
const state={active:'Actif',pending:'En attente',suspended:'Suspendu'};
const premium=m=>m.admin_role==='owner_admin'||Boolean(m.premium_entitlement);
function badges(m){
 const items=[m.qa?'Test':'',role[m.admin_role],premium(m)?'Premium':'Gratuit',role[m.scientific_role],m.account_status!=='active'?state[m.account_status]:''];
 return '<div class="am-tags">'+items.filter(Boolean).map(s=>`<span>${e(s)}</span>`).join('')+'</div>';
}
const search=q=>`<form class="am-find" action="/admin/members" method="get"><input type="search" name="query" placeholder="Nom ou e-mail" aria-label="Rechercher un membre" value="${e(q||'')}"><button>Rechercher</button></form>`;
function row(m,hint=''){
 return `<a class="am-row" data-admin-nav href="${path(m)}"><div>${face(m)}<strong>${e(m.display_name)}</strong><small>${e(m.email||'E-mail indisponible')}</small>${badges(m)}<small>Inscrit le ${date(m.joined_at)} · Dernière sauvegarde ${date(m.last_data_activity_at)}</small>${hint?'<small>'+e(hint)+'</small>':''}</div><span aria-hidden="true">›</span></a>`;
}
function dashboard(d){
 const s=d.summary||{},now=Date.now();
 const soon=d.members.filter(m=>!m.qa&&m.account_status==='active'&&m.admin_role!=='owner_admin'&&m.premium_entitlement)
  .map(m=>[m,Date.parse(m.premium_entitlement.expires_at)]).filter(([,t])=>t>now&&t<=now+7*86400000).sort((a,b)=>a[1]-b[1]);
 const pending=d.members.filter(m=>m.account_status==='pending'&&!m.qa);
 const rows=d.routingQuotas?.rows||[];
 const alerts=rows.filter(r=>r.quota_day===new Date().toISOString().slice(0,10)&&r.quota_limit>0&&r.used>=.8*r.quota_limit);
 return `<section class="am-box"><h2>Gérer les accès</h2>${search()}
 <div class="am-actions">${link('/admin/codes',d.permissions.manageCodes?'＋ Créer un code':'Voir les codes')}${link('/admin/members','Membres et droits')}</div></section>
 ${invitePanel()}
 ${watch(d)}<div class="am-stats">${[['Membres',s.members],['Premium¹',s.premium],['Actifs sur 30 j',s.active_users_30d],['Sessions',s.sessions]].map(([k,v])=>`<div><strong>${e(v??'—')}</strong><small>${k}</small></div>`).join('')}</div>
 <small>Hors comptes de test. ¹ Hors propriétaire. Activité mesurée par les sauvegardes.</small>
 <section class="am-box"><h2>À surveiller</h2>
 ${alerts.map(r=>link('/admin/services',r.provider+' · '+r.used+' / '+r.quota_limit+' crédits')).join('')}
 ${pending.map(m=>row(m,'Compte à vérifier')).join('')}
 ${soon.map(([m,t])=>row(m,'Fin de l’accès Premium le '+date(new Date(t).toISOString()))).join('')}
 ${!pending.length&&!soon.length?'<p>Aucun compte en attente ni accès Premium arrivant à échéance sous 7 jours.</p>':''}
 ${link('/admin/services','Consulter les quotas GPS →')}</section>
 <details><summary>Autres outils</summary>${d.navigation.filter(item=>!['/admin','/admin/members','/admin/codes'].includes(item.path)).map(item=>link(item.path,item.label)).join('')}</details>`;
}
function members(d,route){
 const filter=route.query?.filter;
 const list=d.members.filter(m=>filter==='premium'?premium(m):filter==='free'?!premium(m):filter==='science'?m.scientific_role:filter==='suspended'?m.account_status==='suspended':filter==='idle'?m.account_status==='active'&&Date.parse(m.last_data_activity_at||m.joined_at)<Date.now()-30*86400000:true);
 return `${invitePanel()}<section class="am-box"><h2>Membres et droits</h2>${search(d.query)}
 <div class="am-tags">${[['','Tous'],['premium','Premium'],['free','Gratuit'],['science','Science'],['suspended','Suspendus'],['idle','Sans sauvegarde depuis 30 j']].map(([key,title])=>link('/admin/members?filter='+key+'&query='+encodeURIComponent(d.query||''),title)).join('')}</div>
 <p>${list.length} résultat${list.length===1?'':'s'}</p>${list.map(m=>row(m)).join('')||link('/admin/members','Réinitialiser la recherche')}</section>`;
}
function member(d){
 const m=d.member,p=d.permissions;
 if(!m)return link('/admin/members','Membre introuvable · Retour');
 const head=`${link('/admin/members','← Membres')}<section class="am-box">${face(m)}<h2>${e(m.display_name)}</h2><p>${e(m.email||'')}</p>${badges(m)}
 <p>Compte ${e(state[m.account_status]||'—')} · ${e(m.session_count??0)} sessions</p>
 ${m.premium_entitlement?.expires_at?'<p>Premium jusqu’au '+date(m.premium_entitlement.expires_at)+'</p>':''}</section>`;
 const locked=m.admin_role==='owner_admin'||m.user_id===d.currentActorId;
 function action(name,title,fields='',reason=true,warning=title){
  return `<form class="admin-action-form" data-admin-form="${name}" data-target-id="${e(m.user_id)}">${fields}
  ${reason?'<label>Motif<input name="reason" minlength="2" maxlength="180" required placeholder="Motif pour le journal"></label>':''}
  <label class="admin-confirm"><input type="checkbox" name="confirm" required> Je confirme · ${e(warning)} pour ${e(m.display_name)}</label>
  <button type="submit">${e(title)}</button></form>`;
 }
 const group=(title,body)=>`<details><summary>${title}</summary>${body}</details>`;
 const select=(title,options,current)=>`<label>${title}<select name="role">${options.map(k=>`<option value="${k}" ${k===current?'selected':''}>${role[k]||'Aucun'}</option>`).join('')}</select></label>`;
 const gift=m.premium_grants?.some(g=>g.source==='gift'&&g.status==='Actif');
 const history=d.audit.filter(a=>a.target_id===m.user_id).map(a=>`<p>${date(a.timestamp)} · ${e(a.action)}<small>${e(a.reason||'')} · ${e(a.actor_id)}</small></p>`).join('');
 let rights='';
 if(!locked){
  if(p.manageEntitlements&&d.member_management_version>=2){
   rights+=`<section class="am-box"><h3>Premium et JUMOLF</h3><p>Activation immédiate. Un cadeau actif est prolongé. Le membre garde la main sur JUMOLF.</p>
   ${action('gift-premium',gift?'Prolonger le cadeau':'Offrir Premium',DurationChoices('giftDuration'))}</section>`;
   if(gift||premium(m))rights+=group('Retirer un accès Premium',
    (gift?action('revoke-gift-premium','Retirer le cadeau uniquement','<p>Le Premium payé est conservé.</p>'):'')+
    action('revoke-premium','Retirer tous les droits Premium','<p>Cadeaux compris. Aucun paiement ne sera modifié.</p>'));
  }
  if(p.manageScientificRoles)rights+=group('Science · '+(role[m.scientific_role]||'Aucun accès'),
   '<p>Cette autorisation ne modifie pas le consentement au partage.</p>'+action('assign-scientific-role','Enregistrer le rôle',select('Rôle scientifique',['scientific_reader','researcher'],m.scientific_role))+
   (m.scientific_role?action('revoke-scientific-role','Retirer l’accès scientifique'):''));
  if(p.manageAdminRoles)rights+=group('Rôle administratif',action('set-admin-role','Modifier le rôle','<p>La console reste réservée au propriétaire.</p>'+select('Rôle',['','readonly_admin','support_admin','admin'],m.admin_role)));
 }
 return head+(d.real&&!locked?cameraPanel(m,premium(m)):'')+memberVideo(d,m,locked)+(locked?'<p>Compte protégé · droits non modifiables.</p>':rights)+
 group('Compte et activité',`<p>Inscription · ${date(m.joined_at)}<br>Dernière connexion · ${date(m.last_access_at)}<br>Dernière sauvegarde · ${date(m.last_data_activity_at)}</p><p>JUMOLF · ${m.jumolf_entitlement?.source?'Accès accordé':'Aucun accès'}</p><p>${e(m.dog_count)} chiens · ${e(m.track_count)} tracés · ${e(m.profile_count)} profils</p><small>${e(m.user_id)}</small>`+MemberPremiumGrants(m))+
 group('Historique des droits',history||'<p>Aucune action pour ce membre parmi les 200 dernières.</p>')+
 (!locked&&(p.manageAccount||p.deleteAccount)?group('Suspension et suppression',
 (p.manageAccount?(m.account_status==='active'?action('suspend-account','Suspendre le compte'):action('reactivate-account','Activer le compte','',false)):'')+AccountDeletionForm(m,{allowed:p.deleteAccount,actorId:d.currentActorId})):'');
}
export function MobileAdmin(route,d,extra){
 const pages={dashboard:()=>dashboard(d),members:()=>members(d,route),member:()=>member(d),codes:()=>link('/admin?tool=campaign','Lots, codes personnalisés et activations →')+RealPremiumCodesPage(d)};
 const content=tools(route.query?.tool,d)||(Object.hasOwn(pages,route.type)?pages[route.type]():extra);
 return `<section data-admin-shell="true" class="am-console"><header><small>PISTE COMMUNITY</small><h1>Administration</h1></header>
 <nav aria-label="Administration">${[['','Accueil'],['members','Membres'],['codes','Codes'],['audit','Journal']].map(([k,label])=>`<a data-admin-nav href="/admin${k?'/'+k:''}" ${route.path==='/admin'+(k?'/'+k:'')||k==='members'&&route.type==='member'?'aria-current="page"':''}>${label}</a>`).join('')}</nav>
 <div data-hub-out role="status"></div>${content}</section>`;
}