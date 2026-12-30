import {voiceClips} from './coaching-voice-clips.mjs';
import {defaults,settings} from './coaching-assistance.mjs';

export const advice='Utilise une oreillette pour éviter que le chien associe le son à une sortie de piste.';
export const testButton='<button type="button" class="button button-dark" data-assist-test>Tester l’alerte</button>';
export function assistPanel(input,ready=true,mode="legacy"){
 const c=settings(input||{...defaults,sound:'voice'});
 const toggle=(key,label,on)=>`<label class="da-switch"><span>${label}</span><input type="checkbox" role="switch" data-assist="${key}" ${on?'checked':''}></label>`;
 const slider=(key,label,min,max,unit)=>`<label class="da-range"><span>${label}</span><strong><output>${c[key]}</output> ${unit}</strong><input type="range" min="${min}" max="${max}" step="1" value="${c[key]}" data-assist="${key}" aria-label="${label} (${unit})"></label>`;
 const sound=(value,label)=>`<label><input type="radio" name="assist-sound" value="${value}" data-assist="sound" ${value===c.sound?'checked':''}><span>${label}</span></label>`;
 return `<section class="da-panel" data-assist-panel>
 ${mode==='driver'?'<input type="hidden" data-assist="enabled" value="1">':toggle('enabled','Double aveugle assisté',!!input)}
 <p>Alerte en cas d’écart, sans montrer la piste ni la direction.</p>
 <div data-assist-body ${input?'':'hidden'}>
 ${ready?'':'<p class="da-preview">Mode essai · Réglages et sons disponibles. Sessions assistées en attente d’activation.</p>'}
 ${mode==='creator'?toggle('driverChoice','Réglages libres par le conducteur',input?.driverChoice!==false)+'<p data-policy></p>':''}
 <div data-assist-fields ${mode==='creator'&&input?.driverChoice!==false?'hidden':''}>
 <div class="da-block">
 ${slider('radius','Distance de chaque côté',5,100,'m')}
 ${slider('delay','Délai avant alerte',0,60,'s')}
 </div>
 <div class="da-block"><h3>Signal sonore</h3>
 <div class="da-pair" role="radiogroup" aria-label="Signal sonore">${sound('voice','Voix française')}${sound('beep','Carillon')}</div>
 <p data-assist-description>${soundHint(c.sound)}</p>
 ${toggle('returnSignal','Signaler le retour',c.returnSignal)}
 <div class="da-pair"><button type="button" data-assist-test>▶ Tester la sortie</button><button type="button" data-assist-test="back" ${c.returnSignal?'':'hidden'}>▶ Tester le retour</button></div>
 <p data-assist-feedback role="status"></p></div>
 <div class="da-block">${toggle('repeat','Répéter l’alerte',c.repeat)}
 <div data-assist-interval ${c.repeat?'':'hidden'}>${slider('interval','Intervalle',5,120,'s')}</div></div>
 </div><p class="da-advice">🎧 ${advice}</p>
 <p>Protection GPS automatique · Connexion nécessaire en piste.</p>
 </div></section>`;
}
const soundHint=s=>s==='voice'?'« Hors zone » à la sortie, « Retour dans la zone » au retour.':'Accord doux descendant à la sortie, montant au retour.';
export function editAssist(el){
 const panel=el.closest('[data-assist-panel]'), values={};
 for(const item of panel.querySelectorAll('[data-assist]')){
  if(item.type==='radio'&&!item.checked)continue;
  values[item.dataset.assist]=item.type==='checkbox'?item.checked:item.type==='range'?item.valueAsNumber:item.value;
  if(item.type==='range')item.parentElement.querySelector('output').value=item.value;
 }
 panel.querySelector('[data-assist-description]').textContent=soundHint(values.sound);
 panel.querySelector('[data-assist-feedback]').textContent='';
 panel.querySelector('[data-assist-test=back]').hidden=!values.returnSignal;
 panel.querySelector('[data-assist-body]').hidden=!values.enabled;
 panel.querySelector('[data-assist-interval]').hidden=!values.repeat;
 if('driverChoice' in values){
  panel.querySelector('[data-assist-fields]').hidden=values.driverChoice;
  panel.querySelector('[data-policy]').textContent=values.driverChoice?'Le conducteur valide ses préférences avant le départ.':'Réglages imposés au conducteur.';
 }
 return values.enabled?{...settings(values),...('driverChoice' in values?{driverChoice:values.driverChoice}:{})}:null;
}

// Two overlapping marimba tones with rounded attacks and decaying harmonics.
export function alertClip(back=false,test=false){
 const rate=24000,n=test==='silent'?1200:Math.round(rate*1.35);
 const bytes=new Uint8Array(44+n*2),view=new DataView(bytes.buffer);
 const u16=(i,v)=>view.setUint16(i,v,true),u32=(i,v)=>view.setUint32(i,v,true);
 const tag=(i,s)=>bytes.set(Array.from(s,c=>c.charCodeAt(0)),i);
 tag(0,'RIFF');u32(4,bytes.length-8);tag(8,'WAVEfmt ');u32(16,16);
 u16(20,1);u16(22,1);u32(24,rate);u32(28,rate*2);u16(32,2);u16(34,16);
 tag(36,'data');u32(40,2*n);
 if(test==='silent')return new Blob([bytes],{type:'audio/wav'});
 function tone(f,t){
  if(t<=0)return 0;
  const phase=2*Math.PI*f*t;
  return (1-Math.exp(-90*t))*Math.exp(-4.3*t)*(Math.sin(phase)+.22*Math.sin(2*phase)+.095*Math.exp(-6*t)*Math.sin(4.01*phase));
 }
 for(let i=0;i<n;i++){
  const t=i/rate-.025;
  const sample=test?tone(523.25,t):tone(back?440:659.25,t)+.92*tone(back?659.25:440,t-.23);
  view.setInt16(44+2*i,17000*sample*Math.min(1,(n-i)/1200),true);
 }
 return new Blob([bytes],{type:'audio/wav'});
}
export function createAssistAudio(onState=()=>{}){
 let owner='',pending='',blocked=false,fallback=false,current=null;
 function notify(){try{onState();}catch{}}
 function fresh(p){return p?.role==='driver'&&p.assistance&&p.phase==='SEARCH_RUNNING'&&p.trackingState==='active'&&!p.assistUncertain&&globalThis.navigator?.onLine!==false&&['out','back'].includes(p.assistSignal?.type)&&Math.abs(Date.now()-p.assistSignal.time)<=10000;}
 let latest='',player,serial=0,watchdog,previousSession;
 const urls=new Map();
 function source(voice,back){
  const key=(voice?'voice':'chime')+(back?'back':'out');
  if(!urls.has(key)){
   const clip=voice?new Blob([Uint8Array.from(atob(voiceClips[back?'back':'out']),c=>c.charCodeAt(0))],{type:'audio/mpeg'}):alertClip(back);
   urls.set(key,URL.createObjectURL(clip));
  }
  return urls.get(key);
 }
 function arm(){
  try{
   const session=globalThis.navigator?.audioSession;
   if(session&&session.type==='auto'){previousSession=session.type;session.type='playback';}
  }catch{}
 }
 // Start the same media element in the driver's tap, before any network call.
 function prepare(){
  arm();
  if(!current||player&&!blocked)return;
  stop();
  try{
   const url=urls.get('silence')||URL.createObjectURL(alertClip(false,'silent'));
   urls.set('silence',url);
   player??=new Audio();player.onerror=null;player.preload='auto';player.src=url;
   const id=++serial;
   const failed=()=>{if(serial===id){++serial;clearTimeout(watchdog);blocked=true;notify();}};
   watchdog=setTimeout(failed,4000);
   Promise.resolve(player.play()).then(()=>{
    if(serial!==id)return;
    clearTimeout(watchdog);blocked=false;notify();
    if(fresh(current))update(current);
   },failed);
  }catch{blocked=true;notify();}
 }
 function stop(){
  ++serial;clearTimeout(watchdog);
  pending='';
  if(player){player.onerror=null;player.pause();}
 }
 function play(c,type='out',feedback,key=''){
  stop();
  arm();
  pending=key;
  const back=type==='back',test=type==='test';
  function start(voice){
   const id=++serial;
   function fail(error){
    if(id!==serial)return;
    clearTimeout(watchdog);
    if(player){player.onerror=null;player.pause();}
    if(voice&&error?.name!=='NotAllowedError'){start(false);return;}
    ++serial;pending='';blocked=true;fallback=false;
    if(key===latest)latest='';
    notify();
    if(feedback)feedback.textContent='Lecture bloquée. Ouvre la page dans Safari et relance le test.';
   }
   try{
    if(!player){player=new Audio();player.preload='auto';}
    if(test&&!urls.has('test'))urls.set('test',URL.createObjectURL(alertClip(false,true)));
    const url=test?urls.get('test'):source(voice,back);
    player.onerror=()=>fail(player.error);
    if(player.src!==url)player.src=url;
    else player.currentTime=0;
    watchdog=setTimeout(fail,4000);
    // Keep play() in the original tap, without waiting for a fetch or a voice service.
    Promise.resolve(player.play()).then(()=>{
     if(id!==serial)return;
     clearTimeout(watchdog);
     if(key)latest=key;
     pending='';blocked=false;fallback=!test&&c.sound==='voice'&&!voice;notify();
     if(feedback)feedback.textContent=voice?'Lecture lancée · '+(back?'« Retour dans la zone »':'« Hors zone »'):
      c.sound==='voice'?'Voix indisponible. Carillon de secours.':'Lecture lancée · '+(back?'Retour':'Sortie');
    },fail);
   }catch(error){fail(error);}
  }
  if(feedback)feedback.textContent='Préparation du son…';
  start(!test&&c.sound==='voice');
 }
 function update(p){
  const next=p?.role==='driver'&&p.assistance&&['SEARCH_READY','SEARCH_RUNNING'].includes(p.phase)?p.id:'';
  if(next!==owner){
   stop();owner=next;latest='';blocked=false;fallback=false;
  }
  current=next?p:null;
  if(!fresh(current)){
   if(pending||current?.trackingState==='paused'&&player&&!player.paused)stop();
   return;
  }
  const key=p.id+'/'+p.assistSignal.time;
  if(blocked||key===latest||key===pending)return;
  play(p.assistance,p.assistSignal.type,null,key);
 }
 function retry(){
  if(!current||!blocked)return;
  if(fresh(current)){
   play(current.assistance,current.assistSignal.type,null,current.id+'/'+current.assistSignal.time);
  }else play(current.assistance,'test');
 }
 function status(){
  if(!current)return null;
  const suspended=current.phase==='SEARCH_RUNNING'&&current.trackingState==='active'&&
   (globalThis.navigator?.onLine===false?'Hors réseau':current.assistUncertain?'GPS imprécis':'');
  if(blocked){
   const live=fresh(current);
   const detail=live?(current.assistSignal.type==='back'?'Retour dans la zone':'Hors zone'):suspended;
   return {message:'Son bloqué'+(detail?' · '+detail:''),button:live?'Rejouer l’alerte':'Tester et réactiver'};
  }
  if(suspended)return {message:'Assistance suspendue · '+suspended};
  return fallback?{message:'Voix indisponible · Carillon de secours'}:null;
 }
 function visual(){
  const info=status();
  if(info?.button||!current||current.phase!=='SEARCH_RUNNING'||current.trackingState!=='active')return info;
  if(fresh(current)){
   const message=current.assistSignal.type==='back'?'Retour dans la zone':'Hors zone';
   return {message:message+(fallback?' · Carillon de secours':'')};
  }
  if(info)return info;
  const last=current.search?.segments?.at(-1)?.at(-1)?.timestamp;
  if(Number.isFinite(last)&&Date.now()-last>10000)return {message:'Assistance en retard · Position non confirmée'};
  return null;
 }
 return {arm,prepare,play,update,status,visual,retry,close(){
  current=null;owner='';blocked=false;latest='';
  stop();
  for(const url of urls.values())URL.revokeObjectURL(url);
  urls.clear();player=null;
  try{
   const session=globalThis.navigator?.audioSession;
   if(previousSession&&session?.type==='playback')session.type=previousSession;
  }catch{}
 }};
}

export function assistSummary(input){
 const c=settings(input);
 return [c.radius+' m de chaque côté',c.delay?'Alerte après '+c.delay+' s':'Alerte immédiate',c.sound==='voice'?'Voix française':'Carillon',c.repeat?'Rappel toutes les '+c.interval+' s':'Sans rappel',c.returnSignal?'Retour signalé':'Retour silencieux'].join(' · ');
}
export function driverPreferences(id,initial){
 try{return settings(JSON.parse(localStorage.getItem('piste.assistance.driver.'+id)))}catch{return settings(initial)}
}
export function driverDialog({id,value,audio,confirm}){
 const dialog=document.createElement('dialog');
 dialog.className='driver-assist';
 dialog.setAttribute('aria-label','Mon assistance');
 dialog.innerHTML='<small>DOUBLE AVEUGLE ASSISTÉ</small><h2>Mon assistance</h2><p>Réglages mémorisés sur cet appareil et verrouillés au départ.</p>'+assistPanel(value,true,'driver')+'<button type="button" class="da-confirm">Valider mes réglages</button>';
 document.body.append(dialog);
 dialog.oninput=event=>editAssist(event.target);
 dialog.onclick=event=>{
  const test=event.target.closest('[data-assist-test]');
  if(test)audio.play(editAssist(test),test.dataset.assistTest||'out',dialog.querySelector('[data-assist-feedback]'));
  if(event.target.closest('.da-confirm')){
   const c=editAssist(dialog.querySelector('[data-assist-panel]'));
   try{localStorage.setItem('piste.assistance.driver.'+id,JSON.stringify(c))}catch{}
   dialog.close();confirm(c);
  }
 };
 dialog.onclose=()=>dialog.remove();
 dialog.showModal();
 return dialog;
}
