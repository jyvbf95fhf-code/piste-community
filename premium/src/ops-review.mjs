import {SEARCH_OUTCOMES} from './search-outcome.mjs';

const forms='[data-operational-details-form],[data-operational-evaluation-form],[data-search-outcome-form],[data-ops-weather-form]';
const reveal=el=>{for(let node=el;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;};

// Keep edits only across redraws of the same user's open mission.
export function captureReview(root,owner){
 const page=root.querySelector('.ops-review');
 if(!page||!owner||page.dataset.owner!==owner)return;
 return {owner,id:page.dataset.operationalMissionId,
  open:[...page.querySelectorAll('details')].map(d=>d.open),
  edits:[...page.querySelectorAll(forms)].map(f=>[...f.elements].filter(el=>el.dataset.edited).map(el=>[el.name,el.value,el.checked]))};
}
function choices(select,score){
 const group=document.createElement('div');
 group.className=score?'ops-scores':'ops-results';
 group.setAttribute('role','group');
 group.setAttribute('aria-label',select.getAttribute('aria-label')||'Résultat déclaré');
 const label=select.closest('label');
 label.after(group);
 group.append(select);
 select.hidden=true;
 for(const option of select.options){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=score?(option.value||'—'):SEARCH_OUTCOMES.find(([code])=>code===option.value)[1];
  if(score&&!option.value)button.setAttribute('aria-label','Sans note');
  if(!score)button.title=option.textContent;
  button.setAttribute('aria-pressed',String(option.selected));
  button.onclick=()=>{
   select.value=option.value;
   for(const b of group.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===button));
   select.dispatchEvent(new Event('change',{bubbles:true}));
  };
  group.append(button);
 }
}
export function mountReview(root,owner,previous,toast){
 const page=root.querySelector('.ops-review');
 if(!page||page.dataset.owner)return;
 page.dataset.owner=owner;
 const saved=previous?.owner===owner&&previous?.id===page.dataset.operationalMissionId?previous:null;
 page.querySelectorAll(forms).forEach((form,i)=>{
  for(const [name,value,checked] of saved?.edits[i]||[]){
   const el=form.elements.namedItem(name);
   if(el){el.value=value;el.checked=checked;el.dataset.edited='1';form.dataset.syncDirty='true';}
  }
 });
 const mark=({target})=>{
  if(!target.name||!target.form?.matches(forms))return;
  target.dataset.edited='1';
  target.form.dataset.syncDirty='true';
  updateReport();
 };
 page.addEventListener('change',mark);
 page.addEventListener('input',mark);
 for(const field of page.querySelectorAll('[data-operational-evaluation-group]')){
  const fold=document.createElement('details');
  fold.className='ops-fold';
  const heading=document.createElement('summary');
  heading.textContent=field.dataset.operationalEvaluationGroup==='dog'?'Évaluation du chien':'Évaluation du terrain';
  field.before(fold);fold.append(heading,field);
  field.querySelectorAll('select').forEach(el=>choices(el,true));
 }
 const result=page.querySelector('[data-search-outcome-form]');
 if(result){
  choices(result.elements.namedItem('code'),false);
  result.closest('details').open=true;
 }
 const report=page.querySelector('[data-report-base]');
 function updateReport(){
  const context=result?.elements.namedItem('context')?.value;
  const code=result?.elements.namedItem('code')?.value;
  const entry=SEARCH_OUTCOMES.find(r=>r[0]===code);
  const issue=context==='interrupted'?'Recherche interrompue.':context==='no_target'?'Exercice sans personne à découvrir.':entry?.[2]||'';
  report.textContent=report.dataset.reportBase+' '+issue;
 }
 updateReport();
 page.querySelector('[data-copy-ops]').onclick=async()=>{
  try{await navigator.clipboard.writeText(report.textContent);toast('Compte rendu copié.');}
  catch{toast('Copie indisponible. Sélectionnez le texte du compte rendu.');}
 };
 if(saved)page.querySelectorAll('details').forEach((d,i)=>{if(i<saved.open.length)d.open=saved.open[i];});
}

export function saveLocalReview(form,store,weather){
 const id=form.dataset.operationalMissionId;
 const data=Object.fromEntries(new FormData(form));
 const edited=name=>form.elements.namedItem(name)?.dataset.edited;
 if(form.matches('[data-operational-details-form]')){
  const device={manufacturer:data.sourceManufacturer,deviceModel:data.sourceDeviceModel,sourceType:data.sourceDeviceType,importType:data.sourceImportType};
  const patch=Object.fromEntries(Object.entries(data).filter(([key])=>edited(key)&&!key.startsWith('source')));
  for(const key of ['disappearanceAt','lastContactAt'])if(patch[key])patch[key]=new Date(patch[key]).toISOString();
  if(Object.keys(patch).length)store.updateDetails(id,patch);
  if(Object.keys(data).some(k=>k.startsWith('source')&&edited(k)))store.setSourceDevice(id,device);
 }else if(form.matches('[data-operational-evaluation-form]')){
  const group=scope=>Object.fromEntries(Object.entries(data).filter(([k])=>edited(k)&&k.startsWith(scope+'.')).map(([k,v])=>[k.slice(scope.length+1),v]));
  store.saveEvaluation(id,{dog:group('dog'),field:group('field')});
 }else if(form.matches('[data-ops-weather-form]'))weather.correct(data);
 const warning=store.persistenceWarning?.();
 if(warning)throw Error(warning);
 delete form.dataset.syncDirty;
 for(const el of form.elements)delete el.dataset.edited;
}

export async function finishReview(page,store,weather,saveOutcome,complete,toast){
 if(page.inert)return;
 const pending=[...page.querySelectorAll(forms)].filter(f=>f.dataset.syncDirty);
 if(page.querySelector('[data-outcome-busy]'))return toast('Enregistrement du résultat en cours.');
 for(const form of pending)if(!form.checkValidity()){reveal(form.querySelector(':invalid')||form);form.reportValidity();return;}
 page.inert=true;
 try{
  for(const form of pending)if(!form.matches('[data-search-outcome-form]'))saveLocalReview(form,store,weather);
  const result=pending.find(f=>f.matches('[data-search-outcome-form]'));
  if(result&&!await saveOutcome(result))return;
  if(page.isConnected)complete();
  else toast('La fiche a changé. Vérifiez-la avant de terminer.');
 }catch(error){toast(error.message);}
 finally{page.inert=false;}
}
