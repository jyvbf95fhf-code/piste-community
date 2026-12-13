// Emergency storage is used only while a primary write is unconfirmed.
// Each record is bound to the exact primary snapshot it extends.
const database='piste-v2-ops-rescue-v1',table='copies';
function open(indexedDB){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(database,1);
  let expired=false;
  const timer=setTimeout(()=>{expired=true;reject(Error('Stockage de secours indisponible.'));},3000);
  request.onupgradeneeded=()=>request.result.createObjectStore(table);
  request.onerror=()=>{clearTimeout(timer);reject(request.error);};
  request.onsuccess=()=>{
   clearTimeout(timer);
   const db=request.result;
   if(expired){db.close();return;}
   db.onversionchange=()=>db.close();
   resolve(db);
  };
 });
}
function transact(db,key,action){
 return new Promise((resolve,reject)=>{
  let tx,result,problem;
  const mode=action?'readwrite':'readonly';
  try{tx=db.transaction(table,mode,{durability:'strict'});}
  catch{tx=db.transaction(table,mode);}
  const store=tx.objectStore(table),read=store.get(key);
  read.onsuccess=()=>{
   try{result=action?action(read.result,store):read.result;}
   catch(error){problem=error;tx.abort();}
  };
  tx.onabort=()=>reject(problem||tx.error||Error('Écriture de secours interrompue.'));
  tx.oncomplete=()=>resolve(result);
 });
}
export async function openOpsRescue(ownerId,indexedDB){
 if(!ownerId||!indexedDB)return null;
 let db;
 try{
  db=await open(indexedDB);
  let initial=await transact(db,ownerId);
  const writer=crypto.randomUUID();
  let active=!!initial,last=Promise.resolve(true),revision=initial?.revision;
  function change(record){
   // Start the transaction now, without waiting for a pagehide event.
   last=transact(db,ownerId,(current,store)=>{
    if(current?.revision!==revision)throw Error('Copie de secours modifiée dans un autre onglet.');
    if(record)store.put(record,ownerId);
    else store.delete(ownerId);
    return record?.revision;
   }).then(next=>{revision=next;return true;},()=>false);
   return last;
  }
  return {
   ownerId,take(){const value=initial;initial=null;return value;},
   save(base,json){
    active=true;
    return change({version:1,ownerId,base,json,revision:writer+'-'+crypto.randomUUID()});
   },
   clear(){
    if(!active)return last;
    active=false;
    const task=change(null);
    task.then(ok=>{if(!ok&&task===last)active=true;});
    return task;
   },
   settled:()=>last,
   close:()=>db.close()
  };
 }catch{db?.close();return null;}
}
