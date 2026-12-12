function indexedStorage(indexedDB=globalThis.indexedDB){let db;
 const open=()=>db||=new Promise((resolve,reject)=>{if(!indexedDB){reject(Error('Stockage local indisponible.'));return;}const r=indexedDB.open('piste-coaching-remote-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('queues');r.onerror=()=>reject(r.error);r.onsuccess=()=>{
  const connection=r.result;
  connection.onversionchange=()=>{db=null;connection.close();};
  connection.onclose=()=>{db=null;};
  resolve(connection);
 };}).catch(error=>{db=null;throw error;});
 return {async update(key,mutate){const database=await open();return new Promise((resolve,reject)=>{const tx=database.transaction('queues','readwrite'),store=tx.objectStore('queues'),r=store.get(key);let value;r.onsuccess=()=>{try{value=mutate(r.result||[]);store.put(value,key);}catch(e){reject(e);tx.abort();}};tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Sauvegarde locale interrompue.'));});}};
}
export function createCoachingRemoteQueue({storage=indexedStorage(),userId,sessionId}={}){if(!userId||!sessionId)throw Error('Identité et session requises pour la file.');const key=JSON.stringify([userId,sessionId]);let serial=Promise.resolve();
 const change=fn=>{const op=serial.then(()=>storage.update(key,fn));serial=op.catch(()=>{});return op;};
 return {get ownerId(){return userId;},get sessionId(){return sessionId;},appendPoint(kind,point){return change(list=>{if(!['pose','search'].includes(kind))throw Error('Enregistrement invalide.');const next=structuredClone(list),last=next.at(-1);if(last&&last.kind===kind&&!last.sealed&&last.points.length<60)last.points.push(structuredClone(point));else next.push({batchId:crypto.randomUUID(),kind,points:[structuredClone(point)],sealed:false});return next;});},sealPending(){return change(list=>list.map(batch=>({...batch,sealed:true}))).then(value=>structuredClone(value));},enqueue(batch){return change(list=>{if(typeof batch?.batchId!=='string'||!['pose','search'].includes(batch.kind)||!Array.isArray(batch.points)||!batch.points.length||batch.points.length>60)throw Error('Lot GPS invalide.');const prior=list.find(x=>x.batchId===batch.batchId);if(prior&&JSON.stringify(prior)!==JSON.stringify(batch))throw Error('Identifiant de lot réutilisé.');return prior?list:[...list,structuredClone(batch)];});},listPending(){return change(list=>list).then(value=>structuredClone(value));},acknowledge(batchId){return change(list=>list.filter(b=>b.batchId!==batchId));},clear(){return change(()=>[]);}};
}
