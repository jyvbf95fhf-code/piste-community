import {normalizePremiumCode} from './premium-code-service.mjs';

const reject=()=>{throw Object.assign(Error('Vérifiez le code, la durée et les bénéficiaires.'),{status:400});};
export async function makeCampaign(p){
 const count=Number(p.count),max=Number(p.max_uses),custom=normalizePremiumCode(p.custom||'');
 if(![1,10,25,50].includes(count)||!Number.isSafeInteger(max)||max<1||max>100000||!['7_days','1_month','3_months','6_months','1_year','permanent'].includes(p.duration)||(custom&&(count!==1||!/^[A-Z0-9]{8,40}$/.test(custom)))||!p.label?.trim()||p.label.length>80||p.confirmed!==true||(p.expiresAt&&!(Date.parse(p.expiresAt)>Date.now())))reject();
 const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
 const secrets=[],items=[];
 for(let i=0;i<count;i++){
  const raw=custom||'PC-'+hex(crypto.getRandomValues(new Uint8Array(16))).toUpperCase().match(/.{8}/g).join('-');
  const bytes=new TextEncoder().encode(normalizePremiumCode(raw));
  items.push({request_id:crypto.randomUUID(),code_hash:hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))),suffix:raw.slice(-4),confirmed:true,label:p.label.trim(),duration:p.duration,max_uses:count===1?max:1,expires_at:p.expiresAt||null});
  secrets.push(raw);
 }
 return {secrets,items};
}
export async function adminHub(admin,uid,body,push,background){
 const op=body.op,p=body.payload||{};
 if(!['overview','photos','live','bulk','group','renew','campaign','budget','videoAllowance','announce','cancel'].includes(op))reject();
 const batch=op==='campaign'?await makeCampaign(p):null;
 const result=await admin.rpc('v2_admin_hub',{p_actor:uid,p_op:op,p:batch?{items:batch.items,confirmed:true,requestId:p.requestId}:p});
 if(result.error)throw Object.assign(Error(result.error.code==='23505'?'Ce nom ou ce code existe déjà.':'Opération refusée. Vérifiez la sélection et actualisez la page.'),{status:result.error.code==='42501'?403:409});
 if(result.data?.duplicate)return {duplicate:true};
 if(batch)return {codes:batch.secrets};
 if(op==='announce'&&p.audience==='one'&&result.data.count===1&&p.push===true){
  background(push.notify(p.target,{title:'PISTE Community',body:'Un message de l’administration vous attend.',tag:'admin-'+p.requestId,url:'/notifications'}));
 }
 return result.data;
}

