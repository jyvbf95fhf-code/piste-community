import {PERSISTENCE_KINDS,validatePersistenceRecord} from './persistence-contract.mjs';
const canonical=value=>JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
// Compare the serialized data by value, independently of JSONB object key order.
function sameData(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameData(v,b[i]));
 if(Array.isArray(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameData(a[k],b[k]));
}
function confirmOps(command,record){
 if(command.operation==='remove')return record.deletedAt!==null;
 const sent=command.payload,received=record.payload;
 if(record.deletedAt!==null||!sent?.id||sent.id!==received.id||received.kind!=='operational')return false;
 for(const key of ['gpsTrack','gpsOwnerId','trackingState','status','journal','events','pauseObservations','retrospective']){
  if(sent[key]!==undefined&&!sameData(sent[key],received[key]))return false;
 }
 return true;
}
export function createPersistenceSync({ownerId,journal,repository,onStatus=()=>{}}={}){
 if(!ownerId||!journal||!repository)throw Error('Compte et dépôt de sauvegarde requis.');
 let disposed=false,inflight=null;
 const active=()=>{if(disposed)throw Error('Synchronisation fermée.');};
 return {
  flush(){active();if(inflight)return inflight;
   inflight=(async()=>{try{
    const unconfirmed=new Set();
    for(;;){
    if(disposed)return;const command=(await journal.pending()).find(c=>!unconfirmed.has(c.kind+':'+c.id));
    if(!command){
     if(unconfirmed.size)throw Error('Sauvegarde OPS incomplète. Les originaux et les envois restent sur cet appareil.');
     return;
    }
    if(disposed)return;
    try{const record=validatePersistenceRecord(await repository[command.operation](command));if(disposed)return;
     if(record.id!==command.id||record.kind!==command.kind||record.revision<=command.expectedRevision)throw Error('Accusé de sauvegarde incompatible.');
     if(command.kind==='ops'&&!confirmOps(command,record)){
      // Preserve ordering within this mission, but allow other dossiers to finish.
      unconfirmed.add(command.kind+':'+command.id);continue;
     }
     if(command.payload?.trainingMemory&&canonical(command.payload.trainingMemory)!==canonical(record.payload.trainingMemory))throw Error('Sauvegarde pédagogique incomplète : préparation locale conservée.');
     await journal.acknowledge({commandId:command.commandId,record});if(!disposed)onStatus({state:'acknowledged',id:record.id});
    }catch(error){if(disposed)return;if(error.status===409){await journal.markConflict(command);if(!disposed)onStatus({state:'conflict',id:command.id});}else throw error;}
   }}catch(error){if(!disposed)onStatus({state:'error',message:error.message});throw error;}finally{inflight=null;}})();return inflight;
  },
  async list(kind){active();if(!PERSISTENCE_KINDS.includes(kind))throw Error('Domaine invalide.');const records=[],seen=new Set();let cursor=null;
   do{const page=await repository.list({kind,cursor});active();if(!Array.isArray(page?.records)||page.cursor!==null&&typeof page.cursor!=='string')throw Error('Page invalide.');for(const value of page.records){const row=validatePersistenceRecord(value);if(row.kind!==kind)throw Error('Domaine incompatible.');records.push(row);}cursor=page.cursor;if(cursor){if(seen.has(cursor))throw Error('Pagination circulaire.');seen.add(cursor);}}while(cursor);return records;
  },
  dispose(){disposed=true;}
 };
}
