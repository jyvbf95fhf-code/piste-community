// Local display experiment only. No account data or permissions are written.
// Match the single invited account without shipping its email or raw UUID.
const invited='0d0adba9090a18e5540d891e69ddb2132c201a8ca01b114dad4db3c15edf0aa6';
export function createTrial(fingerprint=invited){
 let identity=null,readSession=()=>null,store,enabled=false;
 const key='piste.v2.satellite.trial.'+fingerprint;
 function bind(getSession,storage){
  readSession=getSession;store=storage;identity=null;enabled=false;
 }
 async function verify(profile){
  if(profile?.admin_role!=='owner_admin'||!profile.id)return;
  try{
   const bytes=new TextEncoder().encode('retina-v1:'+profile.id);
   const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes);
   if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==fingerprint)return;
   identity=profile.id;
   enabled=store?.getItem(key)==='on';
  }catch{/* Leave the standard basemap available. */}
 }
 function allowed(){
  if(!identity)return false;
  const session=readSession(),u=session?.user;
  return session?.authenticated===true&&session.access==='enabled'&&u?.user_id===identity&&u.assurance==='supabase-auth'&&u.admin_role==='owner_admin';
 }
 function active(){return enabled&&allowed()}
 function set(value){
  if(!allowed())return false;
  enabled=value===true;
  try{store.setItem(key,enabled?'on':'off');return true;}catch{return false;}
 }
 function panel(){
  if(!allowed())return '';
  return '<section class="profile-panel" data-retina-lab><span class="eyebrow">Laboratoire · essai privé</span><h2>Satellite HD Retina</h2>'+
   '<p>Sur cet appareil, pour tes pistes et les Live que tu observes. Les images plus détaillées consomment davantage de données mobiles.</p>'+
   '<button type="button" class="button '+(enabled?'button-dark':'button-gold')+'" data-retina-toggle aria-pressed="'+enabled+'">'+(enabled?'HD activée · Revenir au fond actuel':'Activer le satellite HD')+'</button>'+
   '<a class="button button-dark" href="/live">Ouvrir le Live</a></section>';
 }
 function options(){
  // Half-size tiles request the next IGN matrix. At z19 Leaflet scales
  // z18+1, keeping the original maximum and never requesting matrix 20.
  return active()?{tileSize:128,zoomOffset:1,maxNativeZoom:18,keepBuffer:1,updateWhenIdle:true}:{};
 }
 return {bind,verify,allowed,active,set,panel,options};
}
export const retinaTrial=createTrial();
