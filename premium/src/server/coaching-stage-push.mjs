const stages={
 'start-pose':'pose-started',
 'in-place':'traceur-ready'
};

export function createCoachingStagePush({admin,push,delivery}){
 if(!delivery)return null;
 return async ({id,actor,commandId,command})=>{
  const stage=stages[command];
  if(!stage)return;
  const {data:recipients,error}=await admin.rpc('claim_coaching_stage_push',{
   p_id:id,p_actor:actor,p_command:commandId,p_stage:stage
  });
  if(error)throw Error('Notifications d’étape Coaching indisponibles.');
  const payload={
   tag:'piste-coaching-'+stage,
   body:stage==='pose-started'?'La pose de la piste vient de commencer.':'La piste est prête. Le conducteur peut démarrer.',
   url:'/coaching/session?session='+encodeURIComponent(id),
   ttl:300
  };
  for(let offset=0;offset<(recipients||[]).length;offset+=10){
   await Promise.allSettled(recipients.slice(offset,offset+10).map(recipient=>push.notify(recipient,payload)));
  }
 };
}
