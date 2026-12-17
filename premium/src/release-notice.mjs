export const releaseId='v2-terrain-20261217';
const acknowledged=new Set();
const key=owner=>'piste-release-read:'+releaseId+':'+encodeURIComponent(owner);

export function releaseNotice(owner){
 if(!owner)return '';
 const id=key(owner);
 if(acknowledged.has(id))return '';
 try{if(globalThis.localStorage?.getItem(id)==='1')return '';}catch{}
 return `<aside class="terrain-release" aria-labelledby="terrain-release-title">
 <strong class="terrain-release-label">MISE À JOUR · 17 DÉCEMBRE 2026</strong>
 <h2 id="terrain-release-title">Plusieurs départs, une seule mission</h2>
 <p><b>En OPS</b>, mets en pause, reviens au départ puis touche <b>« Nouveau départ »</b>. Chaque tracé a sa couleur. La distance totale est conservée.</p>
 <p><b>En Coaching</b>, choisis « Double aveugle » dès l’étape 1 puis active l’assistance avec un traceur connecté. Le conducteur reçoit une alerte vocale ou un carillon en cas d’écart, sans indication de direction. Teste le son avec une oreillette avant le départ.</p>
 <button type="button" class="button button-gold" data-terrain-read="${id}">J’ai lu les nouveautés</button>
 </aside>`;
}
export function acknowledgeRelease(id){
 if(!id?.startsWith('piste-release-read:'+releaseId+':'))return false;
 acknowledged.add(id);
 try{globalThis.localStorage?.setItem(id,'1');}catch{}
 return true;
}
if(typeof document!=='undefined')document.addEventListener('click',event=>{
 const button=event.target.closest?.('[data-terrain-read]');
 if(button&&acknowledgeRelease(button.dataset.terrainRead)){
  button.closest('.terrain-release')?.remove();
  document.querySelector('main')?.focus();
 }
});
