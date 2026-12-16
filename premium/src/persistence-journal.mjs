import {PERSISTENCE_KINDS,validatePersistenceRecord} from './persistence-contract.mjs';
export const persistenceFingerprint=value=>JSON.stringify(value,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
export function mappedPersistencePayload(kind,input,records,ownerId){
 const payload=structuredClone(input),field=kind==='profile'?'primary_dog_id':['track','ops','session-dog-link'].includes(kind)?'dogId':null;
 if(field&&payload[field]){const source=payload[field];if(payload.trainingMemory&&(payload.trainingMemory.ownerId!==ownerId||payload.trainingMemory.dogId!==source))throw Error('Préparation pédagogique incompatible.');const dog=records[JSON.stringify(['dog',source])]||Object.values(records).find(r=>r.kind==='dog'&&r.id===source);if(!dog||dog.deletedAt)throw Error('Associez le chien personnel avant la synchronisation ; il est absent ou supprimé.');payload[field]=dog.id;if(payload.trainingMemory)payload.trainingMemory.dogId=dog.id;if(kind==='ops'&&payload.dog)payload.dog={...payload.dog,id:dog.id};}
 return payload;
}
export function indexedPersistenceStorage(indexedDB=globalThis.indexedDB){
 let opened,closed=false;
 const open=()=>{if(opened)return opened;const attempt=new Promise((resolve,reject)=>{if(!indexedDB||closed)return reject(Error('Stockage local indisponible.'));let settled=false;const req=indexedDB.open('piste-v2-persistence-v1',1),fail=error=>{settled=true;reject(error);};req.onupgradeneeded=()=>{for(const name of ['records','commands','identities'])req.result.createObjectStore(name);};req.onerror=()=>fail(req.error||Error('Stockage local indisponible.'));req.onblocked=()=>fail(Error('Stockage local occupé : fermez les autres onglets PISTE puis réessayez.'));req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();if(settled||closed){db.close();if(!settled)fail(Error('Journal fermé.'));}else {settled=true;resolve(db);}};});opened=attempt;void attempt.catch(()=>{if(opened===attempt)opened=null;});return attempt;};
 return {async update(key,mutate){const db=await open();if(closed)throw Error('Journal fermé.');return new Promise((resolve,reject)=>{
  const tx=db.transaction(['records','commands','identities'],'readwrite'),state={},names=['records','commands','identities'];let remaining=3,value,cause;
  for(const name of names){const req=tx.objectStore(name).get(key);req.onsuccess=()=>{state[name]=req.result;if(--remaining===0)try{value=mutate(state.identities===undefined?undefined:state);for(const n of names)tx.objectStore(n).put(value[n],key);}catch(error){cause=error;tx.abort();}};}
  tx.oncomplete=()=>resolve(structuredClone(value));tx.onerror=()=>reject(cause||tx.error);tx.onabort=()=>reject(cause||tx.error||Error('Sauvegarde interrompue.'));
 });},close(){closed=true;if(opened)void opened.then(db=>db.close(),()=>{});}};
}
export async function profileIdentity(ownerId){
 const namespace=Uint8Array.from([0x6b,0xa7,0xb8,0x10,0x9d,0xad,0x11,0xd1,0x80,0xb4,0x00,0xc0,0x4f,0xd4,0x30,0xc8]),name=new TextEncoder().encode('piste-v2-private-profile:'+ownerId),input=new Uint8Array(namespace.length+name.length);input.set(namespace);input.set(name,namespace.length);
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-1',input)).slice(0,16);bytes[6]=(bytes[6]&15)|80;bytes[8]=(bytes[8]&63)|128;const hex=[...bytes].map(v=>v.toString(16).padStart(2,'0')).join('');return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
// A GPS continuation may only extend the final segment or append new ones.
// Keep separate checkpoints for any field edit, pause, clock reset or correction.
function continuesOpsTrack(previous,next){
 const {gpsTrack:a,trackingElapsedMs:t,...before}=previous;
 const {gpsTrack:b,trackingElapsedMs:u,...after}=next;
 if(!a||!b||!Array.isArray(a.segments)||!Array.isArray(b.segments)||
    !a.segments.length||b.segments.length<a.segments.length)return false;
 if(t!==u&&!(Number.isFinite(t)&&Number.isFinite(u)&&u>=t))return false;
 const {segments:old,elapsedMs:ms,distanceM:meters,...from}=a;
 const {segments:now,elapsedMs:elapsed,distanceM:distance,...to}=b;
 if(!(elapsed>=ms&&distance>=meters)||JSON.stringify(from)!==JSON.stringify(to)||
    JSON.stringify(before)!==JSON.stringify(after))return false;
 for(let i=0;i<old.length;i++){
  const segment=old[i],current=now[i];
  if(!Array.isArray(segment)||!Array.isArray(current)||current.length<segment.length||
     (i<old.length-1&&current.length!==segment.length))return false;
  for(let j=0;j<segment.length;j++){
   if(JSON.stringify(segment[j])!==JSON.stringify(current[j]))return false;
  }
 }
 return true;
}
function stageOpsCheckpoint(commands,row,command,automatic,ownerId){
 // Local marker only: legacy, manual and conflict-resolution commands are immutable.
 const prior=row.gpsDraftId;
 delete row.gpsDraftId;
 const p=command.payload;
 if(!automatic||command.operation!=='put'||p.kind!=='operational'||p.status!=='En cours'||
    p.trackingState!=='active'||p.gpsOwnerId!==ownerId||p.gpsTrack?.actorId!==ownerId||
    p.gpsTrack.phase!=='active'||p.gpsTrack.sessionId!=='ops:'+p.id)return;
 const queue=commands.filter(c=>c.kind==='ops'&&c.id===row.id);
 if(!queue.length)return;
 const tail=queue.at(-1);
 // Sync always sends the first pending command per mission. Once a draft
 // reaches the front, even a lost reply must replay the original UUID/body.
 if(queue.length>1&&prior&&prior===tail.commandId&&tail.operation==='put'&&
    tail.expectedRevision===row.revision&&continuesOpsTrack(tail.payload,p)){
  commands.splice(commands.indexOf(tail),1);
 }
 row.gpsDraftId=command.commandId;
}
export function createPersistenceJournal({ownerId,indexedDB=globalThis.indexedDB,storage=indexedPersistenceStorage(indexedDB),locks=globalThis.navigator?.locks}={}){
 if(typeof ownerId!=='string'||!ownerId)throw Error('Compte requis.');const key=JSON.stringify(['owner',ownerId]);let disposed=false;const lockName='piste-v2-personal:'+ownerId;
 const locked=work=>locks?.request?locks.request(lockName,{mode:'exclusive'},work):work();
 const active=()=>{if(disposed)throw Error('Journal fermé.');};
 const change=async fn=>{active();const state=await storage.update(key,s=>{active();s??={records:{},commands:[],identities:{ownerId,installationId:crypto.randomUUID()}};if(s.identities?.ownerId!==ownerId||!s.records||typeof s.records!=='object'||!Array.isArray(s.commands))throw Error('Journal incompatible : données conservées.');fn(s);return s;});active();return state;};
 async function stage({kind,localId,payload,operation='put'},changedOnly=false){return locked(async()=>{if(!PERSISTENCE_KINDS.includes(kind)||typeof localId!=='string'||!localId||!['put','remove'].includes(operation)||!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('Commande de sauvegarde invalide.');
   const canonicalId=kind==='profile'?await profileIdentity(ownerId):kind==='session-dog-link'?await profileIdentity(JSON.stringify(['session-dog-link',ownerId,localId])):null;let command=null;await change(s=>{payload=structuredClone(payload);
    payload=mappedPersistencePayload(kind,payload,s.records,ownerId);
    const key=JSON.stringify([kind,localId]),old=s.records[key];if(changedOnly&&(old?.deletedAt||s.commands.some(c=>c.kind===kind&&c.id===old?.id&&c.conflict)||old&&!old.deletedAt&&persistenceFingerprint(old.payload)===persistenceFingerprint(payload)))return;const row={...old,kind,id:old?.id||canonicalId||crypto.randomUUID(),revision:old?.revision||0,payload:structuredClone(payload)};s.records[key]=row;command={kind,id:row.id,expectedRevision:row.revision,commandId:crypto.randomUUID(),payload:row.payload,operation};
    if(kind==='ops')stageOpsCheckpoint(s.commands,row,command,changedOnly,ownerId);
    s.commands.push(command);
   });return structuredClone(command);
  });}
 return {
  stage:input=>stage(input),stageChanged:input=>stage(input,true),
  async snapshot(){const s=await change(()=>{});return {records:structuredClone(s.records),commands:structuredClone(s.commands),hidden:[...(s.identities.hidden||[])],recovery:structuredClone(s.identities.recovery||[])};},
  async mapPayload(input){const s=await change(()=>{});return mappedPersistencePayload(input.kind,input.payload,s.records,ownerId);},
  async hide({kind,id}){await change(s=>{s.identities.hidden=[...new Set([...(s.identities.hidden||[]),kind+':'+id])];});},
  async resolveLocal({record,kind,localId,payload,operation='put'}){const r=validatePersistenceRecord(record);return locked(async()=>{let result;await change(s=>{const old=s.records[JSON.stringify([kind,localId])];if(!old||old.id!==r.id||kind!==r.kind)throw Error('Conflit indisponible.');const commands=s.commands.filter(c=>c.kind===kind&&c.id===r.id);s.identities.recovery=[...(s.identities.recovery||[]),{at:new Date().toISOString(),kind,id:r.id,commands}].slice(-20);s.commands=s.commands.filter(c=>c.kind!==kind||c.id!==r.id);old.revision=r.revision;old.payload=structuredClone(payload);old.deletedAt=null;result={kind,id:r.id,payload:old.payload,operation,commandId:crypto.randomUUID(),expectedRevision:r.revision};s.commands.push(result);});return structuredClone(result);});},
  async resolveRemote({record,restore}){const r=validatePersistenceRecord(record);return locked(async()=>{const s=await change(()=>{}),key=Object.keys(s.records).find(k=>s.records[k].kind===r.kind&&s.records[k].id===r.id),known=key?JSON.parse(key)[1]:null;const localId=await restore(known);active();await change(next=>{const commands=next.commands.filter(c=>c.kind===r.kind&&c.id===r.id);next.identities.recovery=[...(next.identities.recovery||[]),{at:new Date().toISOString(),kind:r.kind,id:r.id,commands,...(r.kind==='ops'&&key&&next.records[key]?{previousRecord:structuredClone(next.records[key])}:{})}].slice(-20);next.commands=next.commands.filter(c=>c.kind!==r.kind||c.id!==r.id);if(!r.deletedAt)next.identities.hidden=(next.identities.hidden||[]).filter(k=>k!==r.kind+':'+r.id);next.records[JSON.stringify([r.kind,localId])]={kind:r.kind,id:r.id,revision:r.revision,payload:r.payload,deletedAt:r.deletedAt};});return localId;});},
  async restoreRecord({record,restore}){active();if(!locks?.request)throw Error('Restauration sécurisée indisponible dans ce navigateur.');const r=validatePersistenceRecord(record);return locked(async()=>{
   const s=await change(()=>{});if(s.commands.some(c=>c.kind===r.kind&&c.id===r.id))throw Error('Modification locale en attente : restauration refusée.');
   const oldKey=Object.keys(s.records).find(k=>s.records[k].kind===r.kind&&s.records[k].id===r.id),known=oldKey?JSON.parse(oldKey)[1]:null;
   active();const localId=await restore(known);active();await change(next=>{if(!r.deletedAt)next.identities.hidden=(next.identities.hidden||[]).filter(k=>k!==r.kind+':'+r.id);next.records[JSON.stringify([r.kind,localId])]={kind:r.kind,id:r.id,revision:r.revision,payload:r.payload,deletedAt:r.deletedAt};});return localId;
  });},
  async lookup({kind,localId}){const s=await change(()=>{});const row=s.records[JSON.stringify([kind,localId])];return row?structuredClone(row):null;},
  async localId({kind,id}){const s=await change(()=>{});const key=Object.keys(s.records).find(k=>s.records[k].kind===kind&&s.records[k].id===id);return key?JSON.parse(key)[1]:null;},
  async adopt({localId,record}){const r=validatePersistenceRecord(record);await change(s=>{if(s.commands.some(c=>c.kind===r.kind&&c.id===r.id))throw Error('Modification locale en attente : restauration refusée.');if(!r.deletedAt)s.identities.hidden=(s.identities.hidden||[]).filter(k=>k!==r.kind+':'+r.id);s.records[JSON.stringify([r.kind,localId])]={kind:r.kind,id:r.id,revision:r.revision,payload:r.payload,deletedAt:r.deletedAt};});},
  async pending(){const s=await change(()=>{}),blocked=new Set(s.commands.filter(c=>c.conflict).map(c=>c.kind+':'+c.id));return s.commands.filter(c=>!blocked.has(c.kind+':'+c.id));},
  async conflicts(){return (await change(()=>{})).commands.filter(c=>c.conflict);},
  // Reuse pre-existing random IDs without losing later edits queued offline.
  async reconcileLink(command,record){
   const r=validatePersistenceRecord(record),kind='session-dog-link';
   if(r.kind!==kind||r.deletedAt||r.payload.sessionId!==command.payload.sessionId)throw Error('Association incompatible.');
   await change(s=>{
    const row=s.records[JSON.stringify([kind,r.payload.sessionId])];
    const pending=s.commands.filter(c=>c.kind===kind&&c.id===command.id);
    if(!pending.some(c=>c.commandId===command.commandId))return;
    if(!row||row.id!==command.id||row.revision!==0)throw Error('Association modifiée pendant la synchronisation.');
    row.id=r.id;row.revision=r.revision;
    for(const c of pending){c.id=r.id;c.expectedRevision=r.revision;}
    if(persistenceFingerprint(command.payload)===persistenceFingerprint(r.payload)){
     s.commands=s.commands.filter(c=>c.commandId!==command.commandId);
    }else pending.find(c=>c.commandId===command.commandId).conflict=true;
   });
  },
  async markConflict(command){await change(s=>{const found=s.commands.find(c=>c.commandId===command.commandId);if(found)found.conflict=true;});},
  async acknowledge({commandId,record}){const checked=validatePersistenceRecord(record);await change(s=>{const command=s.commands.find(c=>c.commandId===commandId);if(!command)return;if(checked.id!==command.id||checked.kind!==command.kind||checked.revision<=command.expectedRevision)throw Error('Accusé incompatible.');s.commands=s.commands.filter(c=>c.commandId!==commandId);for(const c of s.commands)if(c.kind===checked.kind&&c.id===checked.id)c.expectedRevision=checked.revision;for(const row of Object.values(s.records))if(row.id===checked.id&&row.kind===checked.kind){if(row.gpsDraftId===commandId)delete row.gpsDraftId;row.revision=checked.revision;row.deletedAt=checked.deletedAt;}});},
  dispose(){disposed=true;storage.close?.();}
 };
}
