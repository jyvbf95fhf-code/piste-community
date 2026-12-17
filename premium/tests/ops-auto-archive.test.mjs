import {createOperationalMissionStore} from '../src/operational-missions.mjs';
import {operationalMissionView} from '../src/operational-views.mjs';
function setup(){
 let now=Date.now();
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const open=()=>createOperationalMissionStore({idFactory:()=> 'm',clock:()=>now,storage,ownerId:'u'});
 const store=open();
 store.createDraft({dog:{id:'d',name:'Aegon'},handler:{id:'u',name:'Test'}});
 store.enableGps('m','u');store.startTracking('m');
 const get=()=>store.get('m');
 const fix=(m,lag=0)=>store.appendGpsPoint('m',{timestamp:now-lag,coords:{latitude:48+m/111195,longitude:7,accuracy:4}});
 const advance=ms=>now+=ms;
 return {store,open,advance,get,fix,storage};
}
function two(){
 const x=setup(),{fix,store,advance}=x;
 fix(0);advance(5000);fix(30);store.pauseTracking('m');
 advance(60000);fix(0);store.newDeparture('m');fix(400,2000);
 advance(1000);fix(500);advance(5000);fix(520);return x;
}
import test from 'node:test';
import assert from 'node:assert/strict';
test('Terminer archive en une écriture et conserve les deux départs et le bilan',()=>{
 const {store,get,open,storage}=two();
 assert.throws(()=>store.complete('m',{archiveNow:true}));
 store.stopTracking('m');
 assert.equal(get().status,'À compléter');
 store.saveEvaluation('m',{dog:{motivation:4}});
 const before=get(),write=storage.setItem;
 let writes=0;
 storage.setItem=(...args)=>{writes++;write(...args)};
 store.complete('m',{archiveNow:true});
 assert.equal(writes,1);
 const saved=open().get('m');
 assert.equal(saved.status,'Archivée');
 assert.deepEqual(saved.gpsTrack,before.gpsTrack);
 assert.equal(saved.dogEvaluation.motivation,4);
 assert.deepEqual(saved.journal.slice(-2).map(j=>j.kind),['mission_completed','mission_archived']);
 assert.throws(()=>store.complete('m',{archiveNow:true}));
});
test('Stockage indisponible : la fiche reste ouverte puis une nouvelle tentative réussit',()=>{
 const {store,get,open,storage}=two();
 store.stopTracking('m');
 const before=get(),write=storage.setItem;
 storage.setItem=()=>{throw Error('quota')};
 assert.throws(()=>store.complete('m',{archiveNow:true}));
 assert.deepEqual(get(),before);
 assert.equal(open().get('m').status,'À compléter');
 storage.setItem=write;
 store.complete('m',{archiveNow:true});
 assert.equal(open().get('m').status,'Archivée');
});
