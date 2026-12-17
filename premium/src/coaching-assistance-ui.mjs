import {defaults,settings} from './coaching-assistance.mjs';

export const advice='Utilise une oreillette pour éviter que le chien associe le son à une sortie de piste.';
export const testButton='<button type="button" class="button button-dark" data-assist-test>Tester l’alerte</button>';
export function assistPanel(input,ready=true){
 const c=settings(input||defaults);
 const toggle=(key,label,on)=>`<label class="da-switch"><span>${label}</span><input type="checkbox" role="switch" data-assist="${key}" ${on?'checked':''}></label>`;
 const slider=(key,label,min,max,unit)=>`<label class="da-range"><span>${label}</span><strong><output>${c[key]}</output> ${unit}</strong><input type="range" min="${min}" max="${max}" step="1" value="${c[key]}" data-assist="${key}" aria-label="${label} (${unit})"></label>`;
 const sound=(value,label)=>`<label><input type="radio" name="assist-sound" value="${value}" data-assist="sound" ${value===c.sound?'checked':''}><span>${label}</span></label>`;
 return `<section class="da-panel" data-assist-panel>
 ${toggle('enabled','Double aveugle assisté',!!input)}
 <p>Alerte en cas d’écart, sans montrer la piste ni la direction.</p>
 <div data-assist-body ${input?'':'hidden'}>
 ${ready?'':'<p class="da-preview">Mode essai · Réglages et sons disponibles. Sessions assistées en attente d’activation.</p>'}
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
 <p class="da-advice">🎧 ${advice}</p>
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
 return values.enabled?settings(values):null;
}

// Two overlapping marimba tones with rounded attacks and decaying harmonics.
export function alertClip(back=false){
 const rate=24000,n=Math.round(rate*1.35);
 const bytes=new Uint8Array(44+n*2),view=new DataView(bytes.buffer);
 const u16=(i,v)=>view.setUint16(i,v,true),u32=(i,v)=>view.setUint32(i,v,true);
 const tag=(i,s)=>bytes.set(Array.from(s,c=>c.charCodeAt(0)),i);
 tag(0,'RIFF');u32(4,bytes.length-8);tag(8,'WAVEfmt ');u32(16,16);
 u16(20,1);u16(22,1);u32(24,rate);u32(28,rate*2);u16(32,2);u16(34,16);
 tag(36,'data');u32(40,2*n);
 function tone(f,t){
  if(t<=0)return 0;
  const phase=2*Math.PI*f*t;
  return (1-Math.exp(-90*t))*Math.exp(-4.3*t)*(Math.sin(phase)+.22*Math.sin(2*phase)+.095*Math.exp(-6*t)*Math.sin(4.01*phase));
 }
 for(let i=0;i<n;i++){
  const t=i/rate-.025;
  const sample=tone(back?440:659.25,t)+.92*tone(back?659.25:440,t-.23);
  view.setInt16(44+2*i,17000*sample*Math.min(1,(n-i)/1200),true);
 }
 return new Blob([bytes],{type:'audio/wav'});
}
export function createAssistAudio(){
 let latest='',voice,player,serial=0,watchdog,previousSession;
 const urls=new Map(),synth=globalThis.speechSynthesis;
 function frenchVoice(){
  const voices=(synth?.getVoices?.()||[]).filter(v=>/^fr([-_]|$)/i.test(v.lang));
  return voices.sort((a,b)=>score(b)-score(a))[0];
 }
 function score(v){return (v.localService?4:0)+(/^fr[-_]FR$/i.test(v.lang)?2:0)+(v.default?1:0);}
 function arm(){
  try{
   const session=globalThis.navigator?.audioSession;
   if(session&&session.type==='auto'){previousSession=session.type;session.type='playback';}
  }catch{}
  try{frenchVoice();}catch{}
 }
 try{synth?.getVoices?.();}catch{}
 function stop(){
  ++serial;clearTimeout(watchdog);
  if(voice){voice=null;synth?.cancel?.();}
  player?.pause();
 }
 function play(c,type='out',feedback){
  stop();
  const id=serial,back=type==='back';
  const report=msg=>{if(feedback&&serial===id)feedback.textContent=msg;};
  const failed=()=>report('Lecture bloquée. Ouvre la page dans Safari et relance le test.');
  arm();
  function chime(){
   if(id!==serial)return;
   clearTimeout(watchdog);
   try{
    if(!player){player=new Audio();player.preload='auto';}
    if(!urls.has(back))urls.set(back,URL.createObjectURL(alertClip(back)));
    if(player.src!==urls.get(back))player.src=urls.get(back);
    player.currentTime=0;
    watchdog=setTimeout(()=>{if(serial===id){player.pause();failed();}},3000);
    Promise.resolve(player.play()).then(()=>{
     if(id!==serial)return;
     clearTimeout(watchdog);
     report(c.sound==='voice'?'Voix indisponible sur cet appareil. Carillon de secours.':'Lecture lancée · '+(back?'Retour':'Sortie'));
    },()=>{if(serial===id){clearTimeout(watchdog);failed();}});
   }catch{clearTimeout(watchdog);failed();}
  }
  report('Préparation du son…');
  if(c.sound!=='voice'||!synth||!globalThis.SpeechSynthesisUtterance){chime();return;}
  // Keep the speech request synchronous with the tap. Opening a second audio
  // context here can interrupt the selected output on mobile.
  try{
   if(synth.paused)synth.resume();
   const msg=new SpeechSynthesisUtterance(back?'Retour dans la zone':'Hors zone');
   const selected=frenchVoice();
   if(selected)msg.voice=selected;
   msg.lang=selected?.lang||'fr-FR';msg.rate=.93;msg.volume=1;msg.pitch=1;voice=msg;
   const fallback=()=>{
    if(voice!==msg||serial!==id)return;
    voice=null;clearTimeout(watchdog);synth.cancel?.();chime();
   };
   msg.onstart=()=>{if(voice===msg){clearTimeout(watchdog);report('Voix · « '+msg.text+' »');}};
   msg.onend=ev=>{
    if(voice!==msg)return;
    if(ev?.elapsedTime===0&&!ev.charIndex){fallback();return;}
    clearTimeout(watchdog);voice=null;
    report('Si tu n’entends rien, vérifie le mode silencieux, le volume et la sortie audio.');
   };
   msg.onerror=fallback;
   if(typeof synth.cancel==='function')watchdog=setTimeout(fallback,4000);
   synth.speak(msg);
  }catch{voice=null;chime();}
 }
 function update(p){
  const s=p?.assistSignal;
  if(!s||p.role!=='driver'||!p.assistance||p.phase!=='SEARCH_RUNNING'||p.trackingState!=='active'||p.assistUncertain)return;
  const key=p.id+'/'+s.time;
  if(latest===key)return;
  latest=key;
  if(Math.abs(Date.now()-s.time)<=10000&&globalThis.navigator?.onLine!==false){
   try{play(p.assistance,s.type);}catch{/* Audio must never interrupt GPS or session sync. */}
  }
 }
 return {arm,play,update,close(){
  stop();
  for(const url of urls.values())URL.revokeObjectURL(url);
  urls.clear();player=null;
  try{
   const session=globalThis.navigator?.audioSession;
   if(previousSession&&session?.type==='playback')session.type=previousSession;
  }catch{}
 }};
}
