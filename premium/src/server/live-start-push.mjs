import {createWebPushService} from './web-push-service.mjs';

export function createLiveStartPush({admin,delivery,enabled=false}){
 if(!enabled||!delivery)return null;
 const push=createWebPushService(admin,delivery);
 return async ({kind,id,actor,commandId,excludeRecipientIds=[]})=>{
  const {data:recipients,error}=await admin.rpc('claim_live_start_push',{
   p_kind:kind,p_id:id,p_actor:actor,p_command:commandId
  });
  if(error)throw Error('Notifications Live indisponibles.');
  const payload={
   body:kind==='ops'?'Un Live OPS vient de démarrer.':'Un Live Coaching vient de démarrer.',
   tag:kind==='ops'?'piste-live-ops':'piste-live-coaching',
   ttl:300
  };
  const excluded=new Set(excludeRecipientIds);
  const targets=(recipients||[]).filter(recipient=>!excluded.has(recipient));
  for(let offset=0;offset<targets.length;offset+=10){
   await Promise.allSettled(targets.slice(offset,offset+10).map(recipient=>push.notify(recipient,payload)));
  }
 };
}
