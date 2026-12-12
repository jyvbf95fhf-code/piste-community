function indexedStorage(indexedDB=globalThis.indexedDB){let db;
 const open=()=>db||=new Promise((resolve,reject)=>{if(!indexedDB){reject(Error('Stockage local indisponible.'));return;}const r=indexedDB.open('piste-coaching-remote-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('queues');r.onerror=()=>reject(r.error);r.onsuccess=()=>{
  const connection=r.result;
  connection.onversionchange=()=>{db=null;connection.close();};
  connection.onclose=()=>{db=null;};
  resolve(connection);
 };}).catch(error=>{db=null;throw error;});
 return {async update(key,mutate){const database=await open();return new Promise((resolve,reject)=>{const tx=database.transaction('queues','readwrite'),store=tx.objectStore('queues'),r=store.get(key);let value;r.onsuccess=()=>{try{const initial=r.result===undefined?[]:r.result;
 if(!Array.isArray(initial))throw Error('File GPS illisible. Original conservé.');value=mutate(initial);if(value!==initial)store.put(value,key);}catch(e){reject(e);tx.abort();}};tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Sauvegarde locale interrompue.'));});}};
}
export function createCoachingRemoteQueue({storage=indexedStorage(),userId,sessionId}={}){if(!userId||!sessionId)throw Error('Identité et session requises pour la file.');const key=JSON.stringify([userId,sessionId]);let serial=Promise.resolve();
 // Keep failed writes scoped to this account and session. A transaction that
 // aborts must not let a subsequent close command silently skip those points.
 const waiting=[];
 function append(list,{kind,point,batchId}){
  const next=list.slice(),last=next.at(-1);
  if(last&&last.kind===kind&&!last.sealed&&last.points.length<60){
   next[next.length-1]={...last,points:[...last.points,point]};
  }else next.push({batchId,kind,points:[point],sealed:false});
  return next;
 }
 function change(fn,entry=null){
  const op=serial.then(async()=>{
   if(entry)waiting.push(entry);
   const value=await storage.update(key,list=>fn(waiting.reduce(append,list)));
   waiting.length=0;
   return value;
  });
  serial=op.catch(()=>{});return op;
 }
 return {get ownerId(){return userId;},get sessionId(){return sessionId;},
  appendPoint(kind,point){
   if(!['pose','search'].includes(kind))return Promise.reject(Error('Enregistrement invalide.'));
   return change(list=>list,{kind,point:structuredClone(point),batchId:crypto.randomUUID()});
  },
  async retryLocal(){await serial;if(waiting.length)await change(list=>list);},
  sealPending(){return change(list=>list.every(b=>b.sealed)?list:list.map(batch=>({...batch,sealed:true}))).then(value=>structuredClone(value));},enqueue(batch){return change(list=>{if(typeof batch?.batchId!=='string'||!['pose','search'].includes(batch.kind)||!Array.isArray(batch.points)||!batch.points.length||batch.points.length>60)throw Error('Lot GPS invalide.');const prior=list.find(x=>x.batchId===batch.batchId);if(prior&&JSON.stringify(prior)!==JSON.stringify(batch))throw Error('Identifiant de lot réutilisé.');return prior?list:[...list,structuredClone(batch)];});},listPending(){return change(list=>list).then(value=>structuredClone(value));},acknowledge(batchId){return change(list=>list.filter(b=>b.batchId!==batchId));},clear(){return change(()=>[]);}};
}
