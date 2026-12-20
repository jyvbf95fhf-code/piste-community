import {escapeHTML as e} from './components.mjs';
import {rankTitle,levels,progress} from './field-ranks.mjs';

export const safePhoto=s=>typeof s==='string'&&s.length<=120000&&/^data:image\/jpeg;base64,\/9j\/[a-z0-9+/]+=*$/i.test(s);
const letters=name=>String(name||'?').trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('').toLocaleUpperCase('fr');
const inside=(name,photo)=>safePhoto(photo)?`<img alt="" loading="lazy" decoding="async" src="${e(photo)}">`:e(letters(name));
export function portrait(id,name,photo,size='sm'){
 if(!name||/masqu[ée]|anonyme|non affich/i.test(name))return '';
 return `<span class="pc-face pc-${size}" data-pc-id="${e(id||'')}" data-pc-name="${e(name)}"><span class="pc-photo">${inside(name,photo)}</span></span>`;
}
export function friend(id,name){
 return `<span class="pc-person">${portrait(id,name)}<span>${e(name||'Membre')}</span></span>`;
}
export const tier=id=>`<span class="pc-rank" data-pc-tier="${e(id||'')}" hidden></span>`;
export function rankProgress(p){
 const next=progress(p.count);
 const subtitle=next?`Encore ${next.left} piste${next.left>1?'s':''} avant ${next.next}`:'Dernier palier atteint';
 return `<details class="card pc-progress"><summary><span>Mon expérience terrain</span><b>${e(rankTitle(p.rank,p.premium))}</b></summary>
 <p>${p.count} piste${p.count===1?'':'s'} en tant que conducteur</p>
 ${p.preview?'<p>Insigne de test · compteur réel inchangé</p>':''}
 <progress max="${next?.goal||500}" value="${Math.min(p.count,next?.goal||500)}"></progress><p>${subtitle}</p>
 <div class="pc-levels">${levels.map((l,i)=>`<div><span class="pc-swatch pc-r${i}"></span>${l.name}<small>${i===0?'Gratuit':i===1?'Abonnement':l.min+' pistes'}</small></div>`).join('')}</div>
 <p>Coaching et OPS terminées avec GPS synchronisé. Chaque session compte une fois. Le rang ne modifie aucun droit Premium.</p></details>`;
}

const crown='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 6.5 8 11l4-8 4 8 6-4.5-2.7 10H4.7zM5 18h14v2.5H5z"/></svg>';
export function identityBadge(p,verifiedId){
 if(p.creator===true&&verifiedId===p.id&&p.id)return {title:'Créateur PISTE',style:'pc-creator',icon:crown};
 return {title:rankTitle(p.rank,p.premium),style:'pc-r'+p.rank,icon:['','P','É','Pt','◆','M','★'][p.rank]};
}
// Cosmetic only. Match the signed-in account using the same public badge
// fingerprint as the ranks endpoint. Never infer ownership from a name.
const creatorFingerprint='9034e4c4a4d8e03140e5ef2765dde5f3e8e349e62160124f20956567f6f42b6f';
let creatorId=null,revisionId=0;
let owner=null,byId=new Map(),byName=new Map(),watch,epoch=0,requestAt=0,pending=false;
let photoRevision=0,lastSavedPhoto;
export function updateProfilePortrait(id,photo){
 if(!id||owner!==id||photo!==null&&!safePhoto(photo))return;
 photoRevision++;
 lastSavedPhoto=photo;
 const item=byId.get(id);
 if(item){item.photo=photo;item.photoRev=null;}
}
function hydrate(host){
 const nodes=host.matches?.('[data-pc-id],[data-pc-tier],[data-pc-progress],[data-pc-header]')?[host]:host.querySelectorAll?.('[data-pc-id],[data-pc-tier],[data-pc-progress],[data-pc-header]')||[];
 for(const el of nodes){
  const d=el.dataset,id=d.pcId??d.pcTier??'self';
  const resolved=id==='self'?owner:id;
  let p=id?byId.get(resolved):byName.get(d.pcName);
  const early=!p&&creatorId&&resolved===creatorId;
  if(early){
   if(d.pcProgress!==undefined)continue;
   p={id:creatorId,creator:true,name:d.pcName||'Créateur PISTE',photo:lastSavedPhoto!==undefined?lastSavedPhoto:document.querySelector?.('[data-pc-id="self"] .pc-photo img')?.getAttribute('src')};
  }
  const stamp=early?'creator-'+epoch:String(revisionId);
  if(!p||d.pcDone===stamp)continue;
  d.pcDone=stamp;
  if(d.pcProgress!==undefined){if(p.id===owner)el.innerHTML=rankProgress(p);continue;}
  const {title,style,icon}=identityBadge(p,id==='self'?owner:id);
  if(d.pcHeader!==undefined){
   if(style==='pc-creator')el.innerHTML=portrait('self',p.name,p.photo,'header');
   continue;
  }
  if(d.pcTier!==undefined){el.classList.toggle('pc-creator-label',style==='pc-creator');el.textContent=title;el.hidden=false;continue;}
  for(const c of Array.from(el.classList))if(/^pc-(?:r[0-6]|creator)$/.test(c))el.classList.remove(c);
  el.querySelector('.pc-medal')?.remove();
  el.classList.add(style);
  el.title=title;el.setAttribute('role','img');el.setAttribute('aria-label',title);
  const photo=el.querySelector('.pc-photo');
  if(photo&&!early&&!el.closest('[data-photo-preview]')){
   if(safePhoto(p.photo)&&photo.querySelector('img')?.getAttribute('src')!==p.photo)photo.innerHTML=inside(p.name,p.photo);
   else if(p.photo===null&&photo.querySelector('img'))photo.innerHTML=inside(p.name,null);
  }
  if(icon)el.insertAdjacentHTML('beforeend','<span aria-hidden="true" class="pc-medal">'+icon+'</span>');
 }
}
export function syncIdentities(client,id,force=false){
 if(typeof document==='undefined'||typeof MutationObserver==='undefined')return;
 if(owner!==id){
  owner=id;creatorId=null;revisionId++;epoch++;photoRevision=0;lastSavedPhoto=undefined;watch?.disconnect();byId.clear();byName.clear();pending=false;requestAt=0;
 }
 if(!owner)return;
 if(pending)return force?pending:undefined;
 if(!force&&requestAt&&Date.now()-requestAt<300000)return;
 requestAt=Date.now();
 const gen=++epoch,revision=photoRevision;
 pending=(async()=>{
  const {data}=await client.auth.getSession();
  if(gen!==epoch||data?.session?.user?.id!==id)return;
  if(!watch||!byId.size){
  watch?.disconnect();
  watch=new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)if(n.nodeType===1)hydrate(n);});
  watch.observe(document.body,{childList:true,subtree:true});
  }
  if(!byId.has(id)&&globalThis.crypto?.subtle&&/^[a-f0-9-]{36}$/i.test(id)){
   void crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)).then(bytes=>{
    if(gen!==epoch||owner!==id||byId.has(id))return;
    if(Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')===creatorFingerprint){
     creatorId=id;
     hydrate(document);
    }
   }).catch(()=>{});
  }
  const items=[];
  const knownPhotos=Array.from(byId.values()).filter(p=>p.photoRev&&safePhoto(p.photo)).map(p=>[p.id,p.photoRev]);
  for(let offset=0;offset<1024;offset+=16){
   const r=await fetch('/api/field-ranks',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({offset,knownPhotos}),signal:AbortSignal.timeout(15000)});
   if(!r.ok)throw Error();
   const page=await r.json();
   if(gen!==epoch)return;
   for(const item of page.items){
    const cached=byId.get(item.id);
    if(item.photo===undefined&&item.photoRev&&item.photoRev===cached?.photoRev)item.photo=cached.photo;
    items.push(item);
   }
   if(!page.more)break;
  }
  if(gen!==epoch)return;
  if(revision!==photoRevision)for(const item of items)if(item.id===owner){item.photo=lastSavedPhoto;item.photoRev=null;}
  revisionId++;
  byId=new Map(items.map(p=>[p.id,p]));byName=new Map();
  for(const p of byId.values())byName.set(p.name,byName.has(p.name)?null:p);
  hydrate(document);
  return byId.get(owner);
 })().catch(err=>{if(gen===epoch)requestAt=Date.now()-240000;throw err;}).finally(()=>{if(gen===epoch)pending=false;});
 return force?pending:pending.catch(()=>{});
}
