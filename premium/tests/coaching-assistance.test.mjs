import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,settings,sampleAssist,resetAssist} from '../src/coaching-assistance.mjs';
import {createAssistAudio} from '../src/coaching-assistance-ui.mjs';
const fix=(m,sec,accuracy=2)=>({latitude:m/111195,longitude:0,accuracy,timestamp:sec*1000});
const track=[[{...fix(0,0),longitude:-.001},{...fix(0,1),longitude:.001}]];
const sample=(a,...args)=>sampleAssist(a,track,fix(...args));
test('Distance au segment, délai, annulation et retour',()=>{
 const a={config:{...defaults,returnSignal:true}};
 sample(a,25,0);sample(a,0,9);sample(a,25,10);sample(a,25,19);assert.ok(!a.signal);
 sample(a,25,20);assert.equal(a.signal.type,'out');sample(a,5,21);assert.equal(a.signal.type,'back');
});
test('Répétition et alerte unique',()=>{
 for(const repeat of [true,false]){
 const a={config:{...defaults,repeat,delay:0}};
 for(const t of [0,10,20,29])sample(a,32,t);
 assert.equal(a.signal.time,0);sample(a,32,30);assert.equal(a.signal.time,repeat?30000:0);
 sample(a,0,31);assert.equal(a.signal,null);sample(a,32,32);assert.equal(a.signal.time,32000);
 }
});
test('Précision insuffisante des deux côtés et reprise GPS',()=>{
 const a={config:defaults};
 sample(a,30,0);sample(a,30,8,22);sample(a,30,9,22);
 assert.equal(a.periods,1);sample(a,30,10);sample(a,30,15);assert.ok(!a.signal);
 sample(a,30,20);assert.equal(a.signal.type,'out');
 sampleAssist(a,[[fix(0,0,25)]],fix(35,21));assert.equal(a.periods,2);assert.ok(!a.signal);
 resetAssist(a);sample(a,30,25);sample(a,30,45);assert.ok(!a.signal);
});
test('Aucune ligne imaginaire entre segments disjoints',()=>{
 const a={config:{...defaults,delay:0}};
 sampleAssist(a,[[fix(-50,0)],[fix(50,1)]],fix(0,2));assert.equal(a.signal.type,'out');
});
test('Limites et validation des réglages',()=>{
 for(const bad of [{radius:4},{radius:101},{delay:61},{delay:-1},{repeat:1},{sound:'test'},{interval:4},{interval:121},{delay:1.2}])assert.throws(()=>settings({...defaults,...bad}));
});
test('Pas de relecture des anciennes alertes ni de doublon',()=>{
 const heard=[];globalThis.Audio=class {pause(){} play(){heard.push(this.src)}};
 const audio=createAssistAudio(),p={id:'a',phase:'SEARCH_RUNNING',role:'driver',trackingState:'active',assistance:{...defaults,sound:'voice'},assistSignal:{time:Date.now()-40000,type:'out'}};
 try{audio.update(p);p.assistSignal.time+=40000;audio.update(p);audio.update(p);assert.equal(heard.length,1);}
 finally{audio.close();delete globalThis.Audio;}
});
import {createRemoteSession,joinRemoteSession,reduceRemoteSession,projectRemoteSession} from '../src/server/coaching-service.mjs';

import {createSharedCoachingWizard} from '../src/coaching-shared-wizard.mjs';
test('Création, pose et recherche partagée sans transmission du tracé',()=>{
const profile={id:'driver',name:'Dog',assisted_blind_version:1}, w=createSharedCoachingWizard({profile,dogs:[{id:'d',name:'Max'}]});
w.dispatch({field:'mode',value:'full_blind'});assert.match(w.render(),/data-assist-panel/);w.setAssistance(defaults);
w.dispatch({action:'next'});assert.doesNotMatch(w.render(),/data-assist-panel/);
w.dispatch({action:'next'});assert.match(w.render(),/data-assist-summary/);
const input=w.dispatch({action:'create'}).payload;
let now=Date.now(),s=createRemoteSession({...input,id:'test',owner:profile,now});
s=joinRemoteSession(s,{id:'tracer',name:'T'},'traceur');
function fix(m=0){return {timestamp:now,coords:{latitude:48+m/111195,longitude:7,accuracy:2}};}
for(const type of ['start-pose','gps-batch','finish-pose','in-place','start-search','gps-batch']){
 now+=12000;
 const driver=['SEARCH_READY','SEARCH_RUNNING'].includes(s.search.phase);
 const userId=driver?'driver':'tracer';
 const payload=type==='gps-batch'?{kind:driver?'search':'pose',points:[{...fix(driver?35:10),sequence:1,segmentId:'start'}]}:{fix:fix(driver?35:0)};
 s=reduceRemoteSession(s,{userId,type,payload,now});
 const p=projectRemoteSession(s,'driver',now);assert.equal(p.pose,null);
}
const p=projectRemoteSession(s,'driver',now);
assert.equal(p.assistSignal.type,'out');
assert.equal(projectRemoteSession(s,'tracer',now).assistSignal,undefined);
assert.throws(()=>createRemoteSession({...input,id:'other',mode:'normal',owner:profile,now}));
assert.throws(()=>reduceRemoteSession(s,{userId:'tracer',type:'set-assistance',payload:{},now}));
});
test('Assistance absente dans les autres modes et serveur non compatible',()=>{
 for(const mode of ['normal','simple_blind','full_blind']){
  const w=createSharedCoachingWizard({profile:{id:'u',name:'Test'},dogs:[{id:'d',name:'Max'}]});
  w.dispatch({field:'mode',value:mode});w.dispatch({field:'traceType',value:'direct'});w.dispatch({action:'next'});
  if(mode==='full_blind'){w.setAssistance(defaults);assert.throws(()=>w.dispatch({action:'create'}),/Serveur Coaching/);}
  else assert.doesNotMatch(w.render(),/data-assist-panel/);
 }
});
test('Clips WAV mono : carillons distincts, sans coupure entre les notes',async()=>{
 const {alertClip}=await import('../src/coaching-assistance-ui.mjs');
 for(const back of [false,true]){
  const clip=alertClip(back),buf=await clip.arrayBuffer(),v=new DataView(buf);
  assert.equal(clip.type,'audio/wav');assert.equal(v.getUint32(40,true),buf.byteLength-44);
  const samples=new Int16Array(buf,44);
  const loud=(start,end)=>samples.slice(start*22050,end*22050).some(x=>Math.abs(x)>10000);
  assert.ok(loud(.05,.2));assert.ok(loud(.26,.36));assert.ok(!loud(.95,1.3));
  const waves=samples.slice(1200,4800).filter((x,i,a)=>i&&x>0&&a[i-1]<=0).length;
  assert.ok(back?waves<80:waves>85);
 }
});
test('Lecture refusée signalée et nouvelle tentative possible',async()=>{
 let blocked=true;
 globalThis.Audio=class {pause(){} async play(){if(blocked)throw Error('blocked')}};
 const audio=createAssistAudio(),feedback={};
 try{
  audio.play(defaults,'out',feedback);await Promise.resolve();assert.match(feedback.textContent,/bloquée/);
  blocked=false;audio.play(defaults,'out',feedback);await Promise.resolve();assert.match(feedback.textContent,/lancée/);
 }finally{audio.close();delete globalThis.Audio;}
});
test('Réglages en étape 1 uniquement, résumé modifiable en étape 3',()=>{
 const w=createSharedCoachingWizard({profile:{id:'u',name:'Test'},dogs:[{id:'d',name:'Max'}]});
 const noPanel=()=>assert.doesNotMatch(w.render(),/jumolf|data-assist-panel|data-assist-test/i);
 noPanel();
 w.dispatch({field:'mode',value:'full_blind'});
 assert.match(w.render(),/Étape 1 \/ 3/);
 assert.equal(w.render().split('data-assist-panel').length,2);
 w.setAssistance({...defaults,radius:36,sound:'voice'});
 w.dispatch({action:'next'});noPanel();
 assert.match(w.render(),/Étape 2 \/ 3/);
 assert.doesNotMatch(w.render(),/data-assist-summary/);
 w.dispatch({action:'next'});noPanel();
 assert.match(w.render(),/data-assist-summary.*data-step="mode".*36 m.*Voix française/);
 w.dispatch({action:'edit',step:'mode'});
 assert.match(w.render(),/value="36" data-assist="radius"/);
 w.setAssistance(null);w.dispatch({action:'next'});noPanel();
 assert.match(w.render(),/Étape 3 \/ 3/);
 assert.doesNotMatch(w.render(),/data-assist-summary/);
 w.dispatch({action:'edit',step:'mode'});w.setAssistance({...defaults});
 w.dispatch({field:'mode',value:'normal'});
 noPanel();assert.ok(!w.snapshot().draft.assistance);
});
test('Réglages préservés pendant le choix du chien et de l’équipe',()=>{
 const w=createSharedCoachingWizard({profile:{id:'u',name:'Test'},dogs:[{id:'d',name:'Max'},{id:'a',name:'Ada'}]});
 w.dispatch({field:'mode',value:'full_blind'});w.setAssistance({...defaults,radius:27});
 w.dispatch({action:'next'});
 assert.doesNotMatch(w.render(),/data-assist-panel/);
 w.dispatch({field:'dogId',value:'d'});w.dispatch({action:'next'});
 assert.doesNotMatch(w.render(),/data-assist-panel/);
 w.dispatch({action:'next'});assert.match(w.render(),/data-assist-summary.*27 m/);
});
test('Traceur externe : aide visible sans activer les alertes',()=>{
 const w=createSharedCoachingWizard({profile:{id:'u',name:'Test'},dogs:[]});
 w.dispatch({field:'mode',value:'full_blind'});
 w.dispatch({field:'trackingScenario',value:'external_traceur'});
 assert.match(w.render(),/data-assist-requires-tracer/);
 assert.doesNotMatch(w.render(),/data-assist-panel/);
});
test('Deux annonces MP3 intégrées, même lecteur et retour prioritaire',async()=>{
 const urls=[],feedback={};let count=0;
 globalThis.Audio=class {constructor(){count++}pause(){}play(){urls.push(this.src)}};
 const audio=createAssistAudio();
 try{
  for(const type of ['out','back','back'])audio.play({...defaults,sound:'voice'},type,feedback);
  await Promise.resolve();
  assert.match(feedback.textContent,/Retour dans la zone/);
  assert.equal(count,1);assert.equal(urls[1],urls[2]);
  const clips=await Promise.all(urls.slice(0,2).map(async url=>{
   const clip=await (await fetch(url)).blob();
   assert.equal(clip.type,'audio/mpeg');assert.ok(clip.size>9000);
   return Buffer.from(await clip.arrayBuffer());
  }));
  assert.ok(clips.every(b=>b.toString('ascii',0,3)==='ID3'));
  assert.notDeepEqual(...clips);
 }finally{audio.close();delete globalThis.Audio;}
});
test('Carillon de secours en cas de format vocal refusé',async()=>{
 let calls=0;
 globalThis.Audio=class {pause(){}play(){if(++calls===1)throw Error('decode')}};
 const audio=createAssistAudio(),feedback={};
 try{
  audio.play({sound:'voice'},'out',feedback);await Promise.resolve();
  assert.equal(calls,2);assert.match(feedback.textContent,/Carillon de secours/);
 }finally{audio.close();delete globalThis.Audio;}
});
test('Réglages sans styles intégrés, sélection vocale et carillon',async()=>{
 const {assistPanel}=await import('../src/coaching-assistance-ui.mjs');
 const html=assistPanel({...defaults,sound:'voice'});
 assert.doesNotMatch(html,/style=|<select|bips/i);
 assert.match(html,/value="voice" data-assist="sound" checked/);
 assert.match(html,/Carillon/);
});

function driverSignal(){
 return {id:'assist-demo',phase:'SEARCH_RUNNING',role:'driver',trackingState:'active',assistance:{...defaults,sound:'voice'},assistSignal:{time:Date.now(),type:'out'}};
}
test('Refus audio en piste, reprise explicite et absence de doublon',async()=>{
 const p=driverSignal(),heard=[];
 globalThis.Audio=class {pause(){} async play(){heard.push(this.src);if(heard.length===1)throw new DOMException('refus','NotAllowedError')}};
 const a=createAssistAudio();
 try{
  a.update(p);await Promise.resolve();
  assert.match(a.status().message,/Son bloqué · Hors zone/);
  a.update(p);assert.equal(heard.length,1);
  a.retry();a.update(p);await Promise.resolve();
  assert.equal(heard.length,2);assert.equal(heard[0],heard[1]);assert.equal(a.status(),null);
  a.update(p);assert.equal(heard.length,2);
 }finally{a.close();delete globalThis.Audio;}
});
test('Une annonce expirée est remplacée par un test neutre, même sans répétition',async()=>{
 const p=driverSignal();p.assistance.repeat=false;
 const urls=[];globalThis.Audio=class{pause(){}async play(){urls.push(this.src);if(urls.length===1)throw new DOMException('refus','NotAllowedError')}};
 const a=createAssistAudio();
 try{
  a.update(p);await Promise.resolve();p.assistSignal.time-=11000;a.update(p);
  assert.equal(a.status().button,'Tester et réactiver');assert.doesNotMatch(a.status().message,/Hors zone/);
  a.retry();await Promise.resolve();assert.equal(a.status(),null);
  assert.equal((await fetch(urls[1])).headers.get('content-type'),'audio/wav');
  assert.equal(urls.length,2);
 }finally{a.close();delete globalThis.Audio;}
});
test('Le conducteur seul voit la suspension, le changement de séance annule la lecture',async()=>{
 const p=driverSignal();let reject;
 globalThis.Audio=class{pause(){}play(){return new Promise((_,no)=>{reject=no})}};
 const a=createAssistAudio();
 try{
  a.update({...p,assistUncertain:true});assert.match(a.status().message,/GPS imprécis/);
  a.update(p);a.update({...p,role:'coach'});reject(new Error('late'));await Promise.resolve();
  assert.equal(a.status(),null);a.retry();
 }finally{a.close();delete globalThis.Audio;}
});
test('Préparation silencieuse avant le départ, même lecteur pour la première alerte',async()=>{
 const p=driverSignal(),urls=[];let count=0;
 globalThis.Audio=class{constructor(){count++}pause(){}async play(){urls.push(this.src)}};
 const a=createAssistAudio();
 try{
  a.update({...p,phase:'SEARCH_READY'});a.prepare();await Promise.resolve();
  const bytes=new Uint8Array(await (await fetch(urls[0])).arrayBuffer());assert.ok(bytes.slice(44).every(v=>v===0));
  a.update(p);await Promise.resolve();assert.equal(count,1);assert.equal(urls.length,2);assert.notEqual(urls[0],urls[1]);
 }finally{a.close();delete globalThis.Audio;}
});

test('Conducteur invité, choix libre ou imposé, verrouillage et débrief',()=>{

let clock=Date.now(),session;
function command(userId,type,extra={}){
 clock+=12000;
 const fix={timestamp:clock,coords:{latitude:48+(type==='gps-batch'?0.0001:0),longitude:7,accuracy:2}};
 const payload=type==='gps-batch'?{kind:userId==='driver'?'search':'pose',points:[{...fix,sequence:1,segmentId:'start'}]}:{fix,...extra};
 session=reduceRemoteSession(session,{userId,type,payload,now:clock});
 return projectRemoteSession(session,'driver',clock);
}
function prepare(assistance){
 session=createRemoteSession({id:'trial',role:'traceur',mode:'full_blind',dogName:'Bobby',owner:{id:'tracer',name:'Traceur'},assistance,now:clock});
 session=joinRemoteSession(session,{id:'driver',name:'Conducteur'},'driver');
 for(const action of ['start-pose','gps-batch','finish-pose','in-place'])command('tracer',action);
 return projectRemoteSession(session,'driver',clock);
}

 const choice={...defaults,radius:36,delay:5};
 const p=prepare({...defaults,driverChoice:true});
 assert.equal(p.driverChoice,true);assert.equal(p.pose,null);
 assert.throws(()=>command('tracer','start-search',{assistance:choice}));
 assert.throws(()=>command('driver','start-search'));
 assert.throws(()=>command('driver','start-search',{assistance:{...choice,radius:151}}));
 const active=command('driver','start-search',{assistance:choice});
 assert.deepEqual(active.assistance,choice);assert.equal(active.pose,null);assert.ok(!active.driverChoice);
 assert.throws(()=>command('driver','pause-search',{assistance:defaults}));
 command('driver','gps-batch');
 assert.deepEqual(command('driver','finish-search').assistSummary,choice);
 assert.ok(!prepare(defaults).driverChoice);
 assert.throws(()=>command('driver','start-search',{assistance:choice}));
 assert.deepEqual(command('driver','start-search').assistance,defaults);
});

test('Un nouvel appui au départ réarme le lecteur après un refus',async()=>{
 const p=driverSignal();let calls=0;
 globalThis.Audio=class {pause(){}async play(){if(++calls===1)throw new DOMException('refus','NotAllowedError')}};
 const a=createAssistAudio();
 try{
  a.update({...p,phase:'SEARCH_READY'});a.prepare();await Promise.resolve();
  assert.match(a.status().message,/bloqué/);
  a.prepare();await Promise.resolve();assert.equal(a.status(),null);
  a.update(p);await Promise.resolve();assert.equal(calls,3);
 }finally{a.close();delete globalThis.Audio}
});
test('Message visuel conducteur seulement, sans rediffuser un signal périmé',async()=>{
 const p=driverSignal();let count=0;
 globalThis.Audio=class {pause(){}async play(){count++}};
 const a=createAssistAudio();
 try{
  a.update(p);await Promise.resolve();assert.equal(a.visual().message,'Hors zone');
  a.update({...p,role:'coach'});assert.equal(a.visual(),null);
  a.update({...p,assistSignal:{type:'back',time:Date.now()-20000}});assert.equal(a.visual(),null);
  a.update({...p,trackingState:'paused'});assert.equal(a.visual(),null);
  assert.equal(count,1);
 }finally{a.close();delete globalThis.Audio}
});
test('Une position en retard suspend le retour visuel sans fausse sortie',()=>{
 const p=driverSignal();p.assistSignal=null;
 const a=createAssistAudio();
 try{
  a.update({...p,search:{segments:[[{timestamp:Date.now()-15000}]]}});
  assert.match(a.visual().message,/en retard/);
  a.update({...p,search:{segments:[[{timestamp:Date.now()}]]}});
  assert.equal(a.visual(),null);
 }finally{a.close()}
});
