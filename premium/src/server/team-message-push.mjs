export async function notifyTeamMessage(push,recipients,kind,id){
 const ops=kind==='ops';
 const url=ops?'/live/ops/'+encodeURIComponent(id)+'?messages=1':'/coaching/session?session='+encodeURIComponent(id)+'&messages=1';
 const payload={title:ops?'Nouveau message · OPS':'Nouveau message · Coaching',
  body:'Ouvrir la messagerie de la session.',tag:'piste-message-'+kind+'-'+id,url,ttl:300};
 for(let offset=0;offset<(recipients||[]).length;offset+=10){
  await Promise.allSettled(recipients.slice(offset,offset+10).map(recipient=>push.notify(recipient,payload)));
 }
}
