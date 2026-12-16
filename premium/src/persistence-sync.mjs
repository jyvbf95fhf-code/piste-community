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
export function closedOps(payload){
 return payload?.trackingState==='stopped'&&['À compléter','Terminée','Archivée'].includes(payload.status);
}
export function matchesOpsCopy(sent,received){
 if(!sent?.id||sent.id!==received?.id||received.kind!=='operational')return false;
 const fields=['gpsTrack','gpsOwnerId','trackingState','status','journal','events','pauseObservations','retrospective'];
 if(closedOps(sent))fields.push('trackingStartedAt','trackingStoppedAt','trackingElapsedMs','trackingPausedMs','fieldClosedAt','completedAt','archivedAt','dogId','result','finalization');
 return fields.every(key=>sameData(sent[key]??null,received[key]??null));
}
function confirmOps(command,record){
 if(command.operation==='remove')return record.deletedAt!==null;
 return record.deletedAt===null&&matchesOpsCopy(command.payload,record.payload);

}
// A legacy session can have two identical outcomes with different save times.
// Never silently select between different dog, training or outcome data.
export function distinctLinks(rows,known={}){
 const groups=new Map(),output=[],ambiguous=[];
 for(const r of rows){
  const key=r.payload?.sessionId;
  if(r.deletedAt||!key){output.push(r);continue;}
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 for(const [key,links] of groups){
  if(links.length===1){output.push(links[0]);continue;}
  const values=links.map(r=>{
   const payload=structuredClone(r.payload);
   if(payload.searchOutcome)delete payload.searchOutcome.updatedAt;
   return canonical(payload);
  });
  if(new Set(values).size>1){ambiguous.push(key);continue;}
  const existing=known[JSON.stringify(['session-dog-link',key])]?.id;
  output.push(links.find(r=>r.id===existing)||links.sort((a,b)=>
   (Date.parse(b.payload.searchOutcome?.updatedAt)-Date.parse(a.payload.searchOutcome?.updatedAt))||
   Date.parse(b.updatedAt)-Date.parse(a.updatedAt)||a.id.localeCompare(b.id))[0]);
 }
 return {output,ambiguous};
}
export function createPersistenceSync({ownerId,journal,repository,onStatus=()=>{}}={}){
 if(!ownerId||!journal||!repository)throw Error('Compte et dépôt de sauvegarde requis.');
 let disposed=false,inflight=null;
 const active=()=>{if(disposed)throw Error('Synchronisation fermée.');};
  async function list(kind){active();if(!PERSISTENCE_KINDS.includes(kind))throw Error('Domaine invalide.');const records=[],seen=new Set();let cursor=null;
   do{const page=await repository.list({kind,cursor});active();if(!Array.isArray(page?.records)||page.cursor!==null&&typeof page.cursor!=='string')throw Error('Page invalide.');for(const value of page.records){const row=validatePersistenceRecord(value);if(row.kind!==kind)throw Error('Domaine incompatible.');records.push(row);}cursor=page.cursor;if(cursor){if(seen.has(cursor))throw Error('Pagination circulaire.');seen.add(cursor);}}while(cursor);return records;
  }
 return {
  flush(){active();if(inflight)return inflight;
   inflight=(async()=>{try{
    const unconfirmed=new Set();let links;
    for(;;){
    if(disposed)return;const command=(await journal.pending()).find(c=>!unconfirmed.has(c.kind+':'+c.id));
    if(!command){
     if(unconfirmed.size)throw Error('Sauvegarde OPS incomplète. Les originaux et les envois restent sur cet appareil.');
     return;
    }
    if(disposed)return;
    try{
     if(command.kind==='session-dog-link'&&command.expectedRevision===0&&command.operation==='put'&&command.payload.sessionId){
      links??=distinctLinks(await list(command.kind));active();
      if(links.ambiguous.includes(command.payload.sessionId))throw Error('Bilans divergents : copies conservées.');
      const previous=links.output.find(r=>!r.deletedAt&&r.payload.sessionId===command.payload.sessionId);
      if(previous){await journal.reconcileLink(command,previous);continue;}
     }
     const record=validatePersistenceRecord(await repository[command.operation](command));if(disposed)return;
     if(record.id!==command.id||record.kind!==command.kind||record.revision<=command.expectedRevision)throw Error('Accusé de sauvegarde incompatible.');
     if(command.kind==='ops'&&!confirmOps(command,record)){
      // Preserve ordering within this mission, but allow other dossiers to finish.
      unconfirmed.add(command.kind+':'+command.id);continue;
     }
     if(command.payload?.trainingMemory&&canonical(command.payload.trainingMemory)!==canonical(record.payload.trainingMemory))throw Error('Sauvegarde pédagogique incomplète : préparation locale conservée.');
     await journal.acknowledge({commandId:command.commandId,record});if(!disposed)onStatus({state:'acknowledged',id:record.id,kind:record.kind,closed:record.kind==='ops'&&!record.deletedAt&&closedOps(record.payload)});
    }catch(error){if(disposed)return;if(error.status===409){
     if(command.kind==='session-dog-link'&&command.expectedRevision===0&&command.operation==='put'){
      const existing=await repository.read({kind:command.kind,id:command.id});active();
      if(existing&&!existing.deletedAt&&existing.id===command.id&&canonical(existing.payload)===canonical(command.payload)){
       await journal.reconcileLink(command,existing);continue;
      }
     }
     await journal.markConflict(command);if(!disposed)onStatus({state:'conflict',id:command.id});}else throw error;}
   }}catch(error){if(!disposed)onStatus({state:'error',message:error.message});throw error;}finally{inflight=null;}})();return inflight;
  },
  list,
  dispose(){disposed=true;}
 };
}
