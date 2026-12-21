import {bindEconomics} from './admin-economics.mjs';
import {livePane} from './admin-tools.mjs';
import {safePhoto} from './field-identity.mjs';

export function collect(form){
 const data=new FormData(form),p=Object.fromEntries(data),op=form.dataset.hub;
 p.ids=data.getAll('ids');p.confirmed=data.has('confirmed');p.push=data.has('push');
 if(op==='videoAllowance')p.unlimited=data.has('unlimited');
 if(op==='budget'&&Number(p.fixed)>Number(p.spend))throw Error('Le forfait fixe ne peut pas dépasser le cumul.');
 if(!p.confirmed)throw Error('Confirmation requise.');
 if(['bulk','group','renew'].includes(op)&&!p.ids.length)throw Error('Sélectionnez au moins un membre.');
 if(op==='group'&&p.ids.length>Number(p.seats))throw Error('Le nombre de membres dépasse les places prévues.');
 if(op==='campaign'&&p.count!=='1'){p.max_uses=1;p.custom='';}
 if(p.due){
  if(!(Date.parse(p.due)>Date.now()))throw Error('Choisissez une date future.');
  p.due=new Date(p.due).toISOString();p.push=false;
 }
 if(op==='announce'&&p.audience==='one'&&!p.target)throw Error('Sélectionnez le destinataire.');
 if(p.expires_at){
  if(!(Date.parse(p.expires_at)>Date.now()))throw Error('Date limite dépassée.');
  p.expiresAt=new Date(p.expires_at).toISOString();
 }
 p.requestId=form.dataset.requestId||=crypto.randomUUID();
 return p;
}
function reveal(codes){
 const dialog=document.createElement('dialog');
 dialog.className='am-console am-share';
 dialog.innerHTML='<h2>Codes à conserver</h2><p>Affichage unique. Copiez les codes avant de fermer.</p><textarea readonly rows="6" aria-label="Codes créés"></textarea><button data-copy>Copier</button><button data-share>Partager</button><button data-close>Fermer et effacer</button>';
 const area=dialog.querySelector('textarea');area.value=codes.join('\n');
 dialog.querySelector('[data-copy]').onclick=async()=>{area.select();try{await navigator.clipboard.writeText(area.value);dialog.querySelector('[data-copy]').textContent='Copié';}catch{area.focus();area.select();}};
 const share=dialog.querySelector('[data-share]');
 share.hidden=!navigator.share;
 share.onclick=()=>navigator.share({title:'PISTE Premium',text:area.value}).catch(()=>{});
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();
 dialog.onclose=()=>{area.value='';dialog.remove();};
 document.body.append(dialog);dialog.showModal();
}
export function bindHub(store,{demo=false}={}){
 bindEconomics();
 let root=null,busy=false,photos;
 const send=(op,p)=>store.hub(op,p);
 const message=t=>{const output=document.querySelector('[data-hub-out]');if(output){output.textContent=t;output.scrollIntoView({block:'center'});}};
 document.addEventListener('input',event=>{
  const field=event.target,form=field.closest?.('form[data-hub]');
  if(!form)return;
  if(field.matches('[data-pick-search]')){
   for(const label of form.querySelectorAll('.am-pick label'))label.hidden=!label.textContent.toLowerCase().includes(field.value.trim().toLowerCase());
   return;
  }
  if(field.name!=='confirmed'){form.elements.namedItem('confirmed').checked=false;delete form.dataset.requestId;}
  const output=form.querySelector('output');if(output)output.textContent=form.querySelectorAll('[name=ids]:checked').length+' sélectionné(s)';
  for(const [selector,visible] of [['[data-single]',form.elements.namedItem('count')?.value==='1'],['[data-one]',form.elements.namedItem('audience')?.value==='one']]){
   const block=form.querySelector(selector);
   if(block){block.hidden=!visible;for(const x of block.querySelectorAll('input,select'))x.disabled=!visible;}
  }
  for(const el of form.querySelectorAll('[data-for]'))el.hidden=el.dataset.for!==form.elements.namedItem('right')?.value;
  if(form.elements.namedItem('due')?.value){const push=form.elements.namedItem('push');if(push){push.checked=false;push.disabled=true;}}
  else if(field.name==='due'&&form.elements.namedItem('audience')?.value==='one')form.elements.namedItem('push').disabled=false;
 });
 document.addEventListener('submit',async event=>{
  const f=event.target.closest?.('[data-hub]');if(!f)return;
  event.preventDefault();event.stopImmediatePropagation();
  if(busy)return;
  const op=f.dataset.hub,button=f.querySelector('button');
  try{
   const p=collect(f);
   if(op==='announce'){
    const audience=p.audience==='one'?f.elements.namedItem('target').selectedOptions[0].textContent:p.audience==='premium'?'Tous les Premium hors tests':'Tous les comptes actifs hors tests';
    if(!confirm((demo?'SIMULATION · ':'')+audience+'\n'+p.body+'\n'+(p.due?new Date(p.due).toLocaleString('fr-FR'):'Maintenant')))return;
   }
   if((op==='bulk'||op==='renew')&&!confirm((demo?'Simulation · ':'')+'Confirmer cette attribution pour '+p.ids.length+' membre(s) ?'))return;
   busy=true;button.disabled=true;
   const result=await send(op,p);
   if(result.codes)reveal(result.codes);
   const stillHere=f.isConnected;
   await store.reload();
   if(stillHere)message((demo?'Simulation · ':'')+(result.duplicate?'Déjà traité, aucune nouvelle opération.':result.count!=null?'Opération enregistrée · '+result.count+' compte(s).':'Opération enregistrée.'));
  }catch(err){message(err.message);}finally{busy=false;button.disabled=false;}
 },true);
 const attach=()=>{
  const next=document.querySelector('.am-console[data-admin-shell]');
  if(next===root)return;
  root=next;photos?.disconnect();if(!root)return;
  const queue=new Set();
  let fetching=false;
  async function fill(){
   if(fetching)return;
   fetching=true;
   while(queue.size&&next.isConnected){
    const nodes=[...queue].slice(0,16);nodes.forEach(n=>queue.delete(n));
    try{const items=await send('photos',{ids:nodes.map(n=>n.dataset.adminPhoto)});
     for(const el of nodes){const photo=items[el.dataset.adminPhoto];if(el.isConnected&&safePhoto(photo)){const img=new Image();img.alt='';img.src=photo;el.replaceChildren(img);}}
    }catch{break;}
   }
   fetching=false;
  }
  if(typeof IntersectionObserver!=='undefined'){
   photos=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){queue.add(entry.target);photos.unobserve(entry.target);}void fill();});
   for(const el of root.querySelectorAll('[data-admin-photo]'))photos.observe(el);
  }
 };
 new MutationObserver(attach).observe(document.getElementById('app'),{childList:true,subtree:true});attach();
 let checking=false;
 setInterval(async()=>{
  const pane=root?.querySelector('[data-admin-live]');
  if(!pane||document.hidden||checking)return;
  checking=true;
  try{const h=await send('live');if(pane.isConnected)pane.innerHTML=livePane(h);}
  catch{pane.textContent='Mesure indisponible. Nouvelle tentative dans 30 s.';}
  finally{checking=false;}
 },30000);
}

