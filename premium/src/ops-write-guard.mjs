// One primary envelope per account. Acquire before reading either storage tier.
export async function acquireOpsWriter(ownerId, locks) {
  const denied = {writable:false,exclusive:false,close(){}};
  const fallback = {writable:true, exclusive:false, close(){this.writable=false;}};
  if (!ownerId || !locks?.request) return fallback;
  return new Promise(resolve => {
    try {
      locks.request('piste-v2-ops-writer:'+ownerId, {mode:'exclusive',ifAvailable:true}, lock => {
        if (!lock) return resolve(denied);
        return new Promise(release => {
          const writer = {writable:true,exclusive:true,close(){
            writer.writable=false;
            release();
          }};
          resolve(writer);
        });
      }).catch(()=>resolve(denied));
    } catch { resolve(denied); }
  });
}

// Never evict user data. Release only this expendable padding on quota pressure.
const key='piste-v2-ops-padding-v1';
const padding='0'.repeat(65536);
export function createOpsReserve(storage){
  let low=false, checked=false;
  function check(){
    if(!storage?.removeItem)return;
    checked=true;
    try{
      if(storage.getItem(key)!==padding)storage.setItem(key,padding);
      low=storage.getItem(key)!==padding;
    }catch{low=true;}
  }
  return {
    prepare(){if(!checked)check();},
    check,
    low:()=>low,
    write(name,json){
      try{storage.setItem(name,json);}
      catch(error){
        if(!checked||storage.getItem(key)!==padding)throw error;
        low=true;
        storage.removeItem(key);
        storage.setItem(name,json);
      }
    }
  };
}
