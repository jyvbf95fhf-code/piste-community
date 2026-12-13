// Storage format only. Keep the application, journal and sync comparisons on GPS v1.
const gpsFields=['latitude','longitude','accuracy','timestamp','receivedAt'];
const stride=gpsFields.length*8, maxPoints=104000;
function checksum(sizes,bytes){
 // FNV-1a detects accidental corruption of both fixes and pause boundaries.
 let hash=2166136261;
 for(const n of sizes)hash=Math.imul(hash^n,16777619);
 for(let i=0;i<bytes.length;i++)hash=Math.imul(hash^bytes[i],16777619);
 return hash>>>0;
}
export function packOps(mission){
 const gps=mission?.gpsTrack;
 if(gps?.version!==1||!Array.isArray(gps.segments)||Object.hasOwn(gps,'packed'))return mission;
 const {segments,...metadata}=gps;
 const sizes=segments.map(s=>s.length),count=sizes.reduce((a,b)=>a+b,0);
 if(count<16000||count>maxPoints)return mission;
 const bytes=new Uint8Array(count*stride),view=new DataView(bytes.buffer);
 let offset=0;
 for(const segment of segments)for(const point of segment){
  // Never discard additional gpsFields from a different GPS source.
  if(Object.keys(point).length!==gpsFields.length)return mission;
  for(const field of gpsFields){
   if(!Object.hasOwn(point,field)||!Number.isFinite(point[field]))return mission;
   view.setFloat64(offset,point[field],true);offset+=8;
  }
 }
 const chunks=[];
 for(let i=0;i<bytes.length;i+=12288)chunks.push(String.fromCharCode(...bytes.subarray(i,i+12288)));
 const packed={sizes,data:btoa(chunks.join('')),checksum:checksum(sizes,bytes)};
 return {...mission,gpsTrack:{...metadata,version:2,packed}};
}
function invalid(){throw Error('Sauvegarde GPS OPS endommagée ou incompatible.');}
export function unpackOps(mission){
 const gps=mission?.gpsTrack;
 if(!gps||gps.version===1&&!Object.hasOwn(gps,'packed'))return mission;
 const {packed,...metadata}=gps;
 if(gps.version!==2||!packed||Object.hasOwn(gps,'segments'))invalid();
 const {sizes,data}=packed;
 if(!Array.isArray(sizes)||!sizes.length||sizes.length>maxPoints||typeof data!=='string')invalid();
 let count=0;
 for(const n of sizes)if(!Number.isSafeInteger(n)||n<1||(count+=n)>maxPoints)invalid();
 if(data.length!==4*Math.ceil(count*stride/3))invalid();
 let raw;
 try{raw=atob(data);}catch{invalid();}
 if(raw.length!==count*stride)invalid();
 const bytes=new Uint8Array(raw.length),view=new DataView(bytes.buffer);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 if(checksum(sizes,bytes)!==packed.checksum)invalid();
 let offset=0;
 const segments=sizes.map(length=>Array.from({length},()=>{
  const point={};
  for(const field of gpsFields){
   const value=view.getFloat64(offset,true);offset+=8;
   if(!Number.isFinite(value))invalid();
   point[field]=value;
  }
  return point;
 }));
 return {...mission,gpsTrack:{...metadata,version:1,segments}};
}
export function unpackOpsRecord(record){
 return record?.kind==='ops'?{...record,payload:unpackOps(record.payload)}:record;
}
