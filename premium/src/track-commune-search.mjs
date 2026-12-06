import {smartCommuneSuggestions} from './track-smart-screen.mjs';
import {createSmartTrackService} from './track-smart-service.mjs';

export function TrackCommuneSearch() {
 return `<form class="creator-menu-section creator-commune-search" data-editor-commune-search>
  <label>Aller à une commune<input type="search" data-editor-commune-query autocomplete="off" maxlength="80"
   placeholder="Ex. Meyenheim" aria-controls="editor-commune-results"></label>
  <div id="editor-commune-results" class="smart-communes" aria-label="Suggestions de communes"></div>
 </form>`;
}

export function mountTrackCommuneSearch(panel, center, {
 service=createSmartTrackService({timeoutMs:10000}), delay=300
}={}) {
 const form=panel.querySelector('[data-editor-commune-search]');
 if(!form)return;
 const field=form.querySelector('[data-editor-commune-query]');
 const results=form.querySelector('#editor-commune-results');
 const listeners=new AbortController();
 const listen={signal:listeners.signal};
 let timer=null, request=null, communes=[];

 function stop() {
  clearTimeout(timer);
  request?.abort();
  request=null;
 }

 function display(state={}) {
  results.innerHTML=smartCommuneSuggestions(state,{map:true});
 }

 async function search() {
  stop();
  const query=field.value.trim();
  if(query.length<2||!panel.open)return;
  const controller=new AbortController();
  request=controller;
  display({suggesting:true});
  try {
   const matches=await service.searchCommunes(query,{signal:controller.signal});
   if(request!==controller||!panel.open||!panel.isConnected)return;
   communes=matches;
   display({communes,notice:communes.length?'':'Aucune commune trouvée.'});
  }catch(error){
   if(request===controller&&panel.open&&panel.isConnected)display({error:error.message,retryAction:'suggest'});
  }finally{
   if(request===controller)request=null;
  }
 }

 function choose(commune) {
  stop();
  const [longitude,latitude]=commune.center;
  center(latitude,longitude);
  field.value=commune.name;
  communes=[];
  display();
  panel.open=false;
  panel.querySelector('summary')?.focus({preventScroll:true});
 }

 field.addEventListener('input',()=>{
  stop();
  communes=[];
  display();
  if(field.value.trim().length>=2)timer=setTimeout(search,delay);
 },listen);
 form.addEventListener('submit',event=>{
  event.preventDefault();
  if(communes.length===1)choose(communes[0]);
  else if(communes.length)results.querySelector('button')?.focus();
  else void search();
 },listen);
 results.addEventListener('click',event=>{
  const code=event.target.closest('[data-editor-commune]')?.dataset.editorCommune;
  const commune=communes.find(item=>item.code===code);
  if(commune)choose(commune);
 },listen);
 panel.addEventListener('toggle',()=>{
  if(panel.open)return;
  stop();
  communes=[];
  display();
 },listen);

 return ()=>{
  stop();
  listeners.abort();
 };
}
