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

let owner=null,byId=new Map(),byName=new Map(),watch,epoch=0,requestAt=0,pending=false;
function hydrate(host){
 const nodes=host.matches?.('[data-pc-id],[data-pc-tier],[data-pc-progress]')?[host]:host.querySelectorAll?.('[data-pc-id],[data-pc-tier],[data-pc-progress]')||[];
 for(const el of nodes){
  const d=el.dataset,id=d.pcId??d.pcTier??'self';
  const p=id?byId.get(id==='self'?owner:id):byName.get(d.pcName);
  if(!p||d.pcDone===String(epoch))continue;
  d.pcDone=String(epoch);
  if(d.pcProgress!==undefined){if(p.id===owner)el.innerHTML=rankProgress(p);continue;}
  const title=rankTitle(p.rank,p.premium);
  if(d.pcTier!==undefined){el.textContent=title;el.hidden=false;continue;}
  for(const c of Array.from(el.classList))if(/^pc-r[0-6]$/.test(c))el.classList.remove(c);
  el.querySelector('.pc-medal')?.remove();
  el.classList.add('pc-r'+p.rank);
  el.title=title;el.setAttribute('role','img');el.setAttribute('aria-label',title);
  const photo=el.querySelector('.pc-photo');
  if(photo&&safePhoto(p.photo)&&photo.querySelector('img')?.getAttribute('src')!==p.photo)photo.innerHTML=inside(p.name,p.photo);
  if(p.rank>0)el.insertAdjacentHTML('beforeend','<span aria-hidden="true" class="pc-medal">'+['','P','É','Pt','◆','M','★'][p.rank]+'</span>');
 }
}
export function syncIdentities(client,id){
 if(typeof document==='undefined'||typeof MutationObserver==='undefined')return;
 if(owner!==id){
  owner=id;epoch++;watch?.disconnect();byId.clear();byName.clear();pending=false;requestAt=0;
 }
 if(!owner||pending||requestAt&&Date.now()-requestAt<300000)return;
 pending=true;requestAt=Date.now();
 const gen=++epoch;
 (async()=>{
  const {data}=await client.auth.getSession();
  if(gen!==epoch||data?.session?.user?.id!==id)return;
  const items=[];
  for(let offset=0;offset<1024;offset+=16){
   const r=await fetch('/api/field-ranks',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({offset}),signal:AbortSignal.timeout(15000)});
   if(!r.ok)throw Error();
   const page=await r.json();
   if(gen!==epoch)return;
   items.push(...page.items);
   if(!page.more)break;
  }
  if(gen!==epoch)return;
  byId=new Map(items.map(p=>[p.id,p]));byName=new Map();
  for(const p of byId.values())byName.set(p.name,byName.has(p.name)?null:p);
  watch?.disconnect();
  hydrate(document);
  watch=new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)if(n.nodeType===1)hydrate(n);});
  watch.observe(document.body,{childList:true,subtree:true});
 })().catch(()=>{if(gen===epoch)requestAt=Date.now()-240000;}).finally(()=>{if(gen===epoch)pending=false;});
}
