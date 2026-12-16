import {defaults,settings} from './coaching-assistance.mjs';

export const advice='Une oreillette est recommandée pour éviter que le chien associe le signal sonore à une sortie de piste.';
export const testButton='<button type="button" class="button button-dark" data-assist-test>Tester l’alerte</button>';
export function assistPanel(input,ready=true){
 const c=settings(input||defaults);
 const toggle=(key,label,on)=>`<label style="display:flex;align-items:center;gap:12px;padding:12px 0"><input type="checkbox" role="switch" data-assist="${key}" style="width:22px;height:22px;accent-color:#b78a37" ${on?'checked':''}>${label}</label>`;
 const slider=(key,label,min,max,unit)=>`<label style="display:block;margin:16px 0">${label} <strong style="float:right"><output>${c[key]}</output> ${unit}</strong><input style="display:block;width:100%;height:34px;accent-color:#b78a37" type="range" min="${min}" max="${max}" step="1" value="${c[key]}" data-assist="${key}"></label>`;
 return `<section class="card" data-assist-panel style="margin:14px 0;padding:16px">
 ${toggle('enabled','<strong>Double aveugle assisté</strong>',!!input)}
 <p>Une alerte signale un écart au tracé GPS du traceur, sans indiquer la direction.</p>
 <div data-assist-body ${input?'':'hidden'}>
 ${ready?'':'<p role="status">Aperçu des réglages. La création assistée sera disponible après activation du serveur Coaching.</p>'}
 ${slider('radius','Distance de chaque côté',5,100,'m')}
 ${slider('delay','Délai avant alerte',0,60,'s')}
 <label>Signal sonore <select style="width:100%;padding:12px;font-size:16px" data-assist="sound"><option value="beep">Deux bips graves</option><option value="voice" ${c.sound==='voice'?'selected':''}>Voix « Hors zone »</option></select></label>
 ${toggle('repeat','Répéter l’alerte',c.repeat)}
 <div data-assist-interval ${c.repeat?'':'hidden'}>${slider('interval','Répétition toutes les',5,120,'s')}</div>
 ${toggle('returnSignal','Signaler le retour dans la zone',c.returnSignal)}
 ${testButton}<p data-assist-feedback role="status"></p><p>🎧 ${advice}</p>
 <small>Protection GPS automatique. Les alertes nécessitent une connexion et une position fiable.</small>
 </div></section>`;
}
export function editAssist(el){
 const panel=el.closest('[data-assist-panel]'), values={};
 for(const item of panel.querySelectorAll('[data-assist]')){
  values[item.dataset.assist]=item.type==='checkbox'?item.checked:item.type==='range'?item.valueAsNumber:item.value;
  if(item.type==='range')item.parentElement.querySelector('output').value=item.value;
 }
 panel.querySelector('[data-assist-body]').hidden=!values.enabled;
 panel.querySelector('[data-assist-interval]').hidden=!values.repeat;
 return values.enabled?settings(values):null;
}
export function createAssistAudio(){
 let ctx,latest='',voice;
 function arm(){
  try{
   const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
   if(!Audio)return;
   if(!ctx||ctx.state==='closed')ctx=new Audio();
   if(ctx.state!=='running')void ctx.resume().catch(()=>{});
  }catch{}
 }
 function play(c,type='out',feedback){
  const report=msg=>{if(feedback)feedback.textContent=msg;};
  const back=type==='back';
  arm();
  function beep(){
   if(!ctx){report('Son indisponible sur cet appareil.');return;}
   for(const offset of back?[0]:[0,.28]){
    const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+offset;
    osc.frequency.value=back?880:330;
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.32,t+.015);
    gain.gain.linearRampToValueAtTime(0,t+.2);
    osc.connect(gain);gain.connect(ctx.destination);osc.start(t);osc.stop(t+.21);
   }
  }
  report('Vérifiez le volume et la sortie audio.');
  if(c.sound==='voice'&&globalThis.speechSynthesis&&globalThis.SpeechSynthesisUtterance){
   const msg=new SpeechSynthesisUtterance(back?'Retour dans la zone':'Hors zone');
   msg.lang='fr-FR';voice=msg;
   msg.onerror=()=>{if(voice===msg){report('Voix indisponible. Bips de secours.');beep();}};
   speechSynthesis.speak(msg);
  }else{
   if(c.sound==='voice')report('Voix indisponible. Bips de secours.');
   beep();
  }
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
 return {arm,play,update,close(){voice=null;void ctx?.close().catch(()=>{});}};
}
