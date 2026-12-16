import {defaults,settings} from './coaching-assistance.mjs';

export const advice='Une oreillette est recommandée pour éviter que le chien associe le signal sonore à une sortie de piste.';
export const testButton='<button type="button" class="button button-dark" data-assist-test>Tester l’alerte</button>';
export function assistPanel(input,ready=true){
 const c=settings(input||defaults);
 const toggle=(key,label,on)=>`<label style="display:flex;align-items:center;gap:12px;padding:12px 0"><input type="checkbox" role="switch" data-assist="${key}" style="appearance:auto;display:inline-block;opacity:1;position:static;flex:0 0 24px;width:24px;height:24px;accent-color:#d6a649" ${on?'checked':''}>${label}</label>`;
 const slider=(key,label,min,max,unit)=>`<label style="display:block;margin:16px 0">${label} <strong style="float:right"><output>${c[key]}</output> ${unit}</strong><input style="display:block;width:100%;height:34px;accent-color:#b78a37" type="range" min="${min}" max="${max}" step="1" value="${c[key]}" data-assist="${key}"></label>`;
 return `<section class="card" data-assist-panel style="display:block;position:relative;margin:14px 0;padding:14px;border:2px solid #e6b960;border-radius:18px;background:#10292e;color:#f8faf8;scroll-margin-top:94px">
 ${toggle('enabled','<strong style="color:#ffda90;font-size:17px">Double aveugle assisté</strong>',!!input)}
 <p>Une alerte signale un écart au tracé GPS du traceur, sans indiquer la direction.</p>
 <div data-assist-body ${input?'':'hidden'}>
 ${ready?'':'<p role="status">Aperçu des réglages. La création assistée sera disponible après activation du serveur Coaching.</p>'}
 ${slider('radius','Distance de chaque côté',5,100,'m')}
 ${slider('delay','Délai avant alerte',0,60,'s')}
 <label>Signal sonore <select style="width:100%;padding:12px;font-size:16px" data-assist="sound"><option value="beep">Deux bips graves</option><option value="voice" ${c.sound==='voice'?'selected':''}>Voix « Hors zone »</option></select></label>
 ${toggle('repeat','Répéter l’alerte',c.repeat)}
 <div data-assist-interval ${c.repeat?'':'hidden'}>${slider('interval','Répétition toutes les',5,120,'s')}</div>
 ${toggle('returnSignal','Signaler le retour dans la zone',c.returnSignal)}
 <div style="display:flex;flex-wrap:wrap;gap:8px">${testButton}<button type="button" class="button button-dark" data-assist-test="back" ${c.returnSignal?'':'hidden'}>Tester le retour</button></div><p data-assist-feedback role="status"></p><p>🎧 ${advice}</p>
 <small>Protection GPS automatique. Les alertes nécessitent une connexion et une position fiable.</small>
 </div></section>`;
}
export function editAssist(el){
 const panel=el.closest('[data-assist-panel]'), values={};
 for(const item of panel.querySelectorAll('[data-assist]')){
  values[item.dataset.assist]=item.type==='checkbox'?item.checked:item.type==='range'?item.valueAsNumber:item.value;
  if(item.type==='range')item.parentElement.querySelector('output').value=item.value;
 }
 panel.querySelector('[data-assist-test=back]').hidden=!values.returnSignal;
 panel.querySelector('[data-assist-body]').hidden=!values.enabled;
 panel.querySelector('[data-assist-interval]').hidden=!values.repeat;
 return values.enabled?settings(values):null;
}
// Short in-memory PCM clips, playable directly by the phone's media player.
export function alertClip(back=false){
 const rate=22050, n=Math.round(rate*(back ? .42 : .96));
 const bytes=new Uint8Array(44+n*2),view=new DataView(bytes.buffer);
 const u16=(i,v)=>view.setUint16(i,v,true),u32=(i,v)=>view.setUint32(i,v,true);
 const tag=(i,s)=>bytes.set(Array.from(s,c=>c.charCodeAt(0)),i);
 tag(0,'RIFF');u32(4,bytes.length-8);tag(8,'WAVEfmt ');u32(16,16);
 u16(20,1);u16(22,1);u32(24,rate);u32(28,rate*2);u16(32,2);u16(34,16);
 tag(36,'data');u32(40,2*n);
 for(let i=0;i<n;i++){
  const t=i/rate-.04, local=t>=.48?t-.48:t;
  const envelope=Math.max(0,Math.min(1,local/.015,(.32-local)/.03));
  view.setInt16(44+2*i,16000*envelope*Math.sin(2*Math.PI*(back?880:392)*local),true);
 }
 return new Blob([bytes],{type:'audio/wav'});
}
export function createAssistAudio(){
 let ctx,latest='',voice,player,serial=0,watchdog;
 const urls=new Map();
 function arm(){
  try{
   const AudioEngine=globalThis.AudioContext||globalThis.webkitAudioContext;
   if(!AudioEngine)return;
   if(!ctx||ctx.state==='closed')ctx=new AudioEngine();
   if(ctx.state!=='running')void ctx.resume().catch(()=>{});
  }catch{}
 }
 function play(c,type='out',feedback){
  const id=++serial,back=type==='back';
  const report=msg=>{if(feedback&&serial===id)feedback.textContent=msg;};
  const failed=()=>report('Lecture bloquée. Ouvre la page dans Safari et touche à nouveau Tester l’alerte.');
  const hint='Si tu n’entends rien, vérifie le volume multimédia et la sortie Bluetooth.';
  clearTimeout(watchdog);
  if(voice&&globalThis.speechSynthesis?.speaking)globalThis.speechSynthesis.cancel();
  voice=null;
  player?.pause();
  arm();
  function fallback(){
   if(id!==serial)return;
   clearTimeout(watchdog);
   player?.pause();
   if(ctx?.state!=='running'){failed();return;}
   try{
    for(const offset of back?[0]:[0,.48]){
     const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+offset;
     osc.frequency.value=back?880:392;
     gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.45,t+.015);
     gain.gain.linearRampToValueAtTime(0,t+.32);
     osc.connect(gain);gain.connect(ctx.destination);osc.start(t);osc.stop(t+.33);
    }
    report('Bips de secours. '+hint);
   }catch{failed();}
  }
  function beep(){
   if(id!==serial)return;
   clearTimeout(watchdog);
   try{
    if(!player){player=new Audio();player.preload='auto';}
    if(!urls.has(back))urls.set(back,URL.createObjectURL(alertClip(back)));
    if(player.src!==urls.get(back))player.src=urls.get(back);
    player.currentTime=0;
    watchdog=setTimeout(fallback,2200);
    Promise.resolve(player.play()).then(()=>{
     if(id!==serial)return;
     clearTimeout(watchdog);
     report((c.sound==='voice'?'Voix indisponible, bips de secours. ':'Lecture lancée. ')+hint);
    },fallback);
   }catch{fallback();}
  }
  report('Démarrage du son…');
  if(c.sound!=='voice'||!globalThis.speechSynthesis||!globalThis.SpeechSynthesisUtterance){beep();return;}
  try{
   const msg=new SpeechSynthesisUtterance(back?'Retour dans la zone':'Hors zone');
   msg.lang='fr-FR';voice=msg;
   msg.onstart=()=>{if(serial===id){clearTimeout(watchdog);report('Voix lancée. '+hint);}};
   msg.onerror=()=>{if(voice===msg){voice=null;beep();}};
   if(typeof speechSynthesis.cancel==='function')watchdog=setTimeout(()=>{
    if(serial!==id)return;
    voice=null;speechSynthesis.cancel();beep();
   },2500);
   speechSynthesis.speak(msg);
  }catch{beep();}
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
  serial++;clearTimeout(watchdog);player?.pause();
  if(voice&&globalThis.speechSynthesis?.speaking)speechSynthesis.cancel();
  voice=null;for(const url of urls.values())URL.revokeObjectURL(url);
  urls.clear();player=null;void ctx?.close().catch(()=>{});
 }};
}
