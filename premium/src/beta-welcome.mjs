import {escapeHTML as e} from './components.mjs';
export const BETA_WELCOME_VERSION='terrain-1';
export function BetaNotice(){return '<aside class="beta-notice" data-beta-notice aria-label="Information bêta"><strong>Bêta terrain</strong><p>Des erreurs ou interruptions restent possibles.</p></aside>';}
const features=[
 ['Mes chiens','Ajoutez votre chien et choisissez votre binôme.'],
 ['Créateur de tracé','Dessinez une piste ou importez un GPX. Les suggestions sont réservées à Premium.'],
 ['Pistage OPS','Enregistrez la piste GPS et vos observations.'],
 ['Coaching','Créez ou rejoignez un entraînement.'],
 ['Live','Seuls les observateurs autorisés accèdent au direct. Le mode aveugle limite les informations visibles.'],
 ['Mes pistes','Retrouvez vos bilans, replays et exports.'],
 ['Communauté','Gérez vos contacts, invitations et autorisations.'],
 ['JUMOLF','En cours de développement.'],
 ['Science','Accès sur autorisation. Vous choisissez les données à partager.']
];
export function BetaGuide({page=false,ownerId=null}={}){
 const tag=page?'h1':'h2';
 const guide=`<ul class="beta-feature-grid">${features.map(([title,text])=>`<li><h3>${e(title)}</h3><p>${e(text)}</p></li>`).join('')}</ul>
 <p>Sans réseau, les données enregistrées sur l’appareil attendent la reconnexion. Vérifiez la sauvegarde dans Profil → Mon compte en ligne.</p>
 <p>Un problème ? Indiquez la version, la page et l’action effectuée.</p>`;
 return `${page?'<a class="back-link" href="/profile">← Profil</a>'+BetaNotice():''}<section class="beta-guide card" data-beta-guide>
 <${tag}>Votre première piste</${tag}>
 <section class="beta-field-check"><ol><li>Ajoutez votre chien.</li><li>Lancez un essai dans Coaching.</li><li>Retrouvez le bilan dans Mes pistes.</li></ol>
 <p>Autorisez le GPS au départ. Après une interruption ou un verrouillage, vérifiez le suivi et reprenez le GPS si demandé.</p></section>
 ${page?guide+'<a class="button button-dark" href="/">Retour à l’accueil</a>':`<button type="button" class="button button-gold" data-beta-dismiss data-beta-owner="${e(ownerId||'')}">Commencer</button>
 <details><summary style="padding:12px 0;cursor:pointer">Voir le guide</summary>${guide}<p>Profil → Découvrir l’application</p></details>`}</section>`;
}
export function createBetaWelcome({storage=null,getOwnerId,version=BETA_WELCOME_VERSION}={}){const seen=new Set(),key=id=>'piste-v2-beta-welcome:'+encodeURIComponent(id);return {
 visible(){const id=getOwnerId();if(!id||seen.has(id))return false;try{return JSON.parse(storage?.getItem(key(id))||'null')?.version!==version;}catch{return true;}},
 dismiss(id){if(!id||getOwnerId()!==id)return false;seen.add(id);try{storage?.setItem(key(id),JSON.stringify({version}));}catch{}return true;}
};}
