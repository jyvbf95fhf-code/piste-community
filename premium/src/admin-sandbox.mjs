import {bindHealth} from './admin-health.mjs';
import {createAdminController} from './admin-controller.mjs';
import {createRemoteAdminStore} from './admin-remote-store.mjs';
import {bindHub} from './admin-hub-ui.mjs';

const actor=()=>({user_id:'demo0',permissions:{admin:true},admin_role:'owner_admin',assurance:'supabase-auth'});
const days=n=>new Date(Date.now()+n*86400000).toISOString();
const members=['Créateur','Alice Meyer','Thomas Simon','Camille Benoît','Lou Martin','Luc Dubois','Inès Aubry','Alex Robin'].map((display_name,i)=>({display_name,user_id:'demo'+i,email:`test${i}@example.invalid`,admin_role:i===0?'owner_admin':null,account_status:i===6?'suspended':'active',joined_at:days(i===7?-70:-i*3-1),last_data_activity_at:days(i===7?-50:-i),session_count:i*14,dog_count:1,profile_count:1,track_count:2,premium_entitlement:i<4?{expires_at:i?days(4*i):null}:null,scientific_role:i===2?'researcher':null}));
const db={members,gift_codes_version:1,member_management_version:2,codes:[],code_history:[],audit:[],summary:{members:8,active_users_30d:7,sessions:392,premium:3}};
const info={sampled:days(0),online:5,ops:1,coaching:2,video:1,errors:2,bytes:102400000,counts:Object.fromEntries(members.map((m,i)=>[m.user_id,[10*i,4*i]])),campaigns:[{id:'sample',label:'Stage découverte',suffix:'4521',max_uses:10,ids:['demo1','demo2']}],groups:[{id:'club',name:'Club de démonstration',seats:30,ids:['demo1','demo3']}],notices:[],budget:[{provider:'LiveKit',spend:44,ceiling:50,updated:days(0)}]};
info.videoWeek={demo1:{weekly:52,bonus:0},demo2:{weekly:18,bonus:0}};
info.videoMonth={demo1:{sent:249,watched:30,peak:4,audience:650,bonus:0},demo2:{sent:18,watched:96,peak:2,audience:27,bonus:0}};
info.budget=[{provider:'Supabase',spend:27,fixed:25,ceiling:30},{provider:'Vercel',spend:20,fixed:20,ceiling:35},{provider:'LiveKit',spend:0,fixed:0,ceiling:50}].map(r=>({...r,updated:days(0)}));
const code=()=>`DEMO-${crypto.randomUUID().slice(0,8).toUpperCase()}`;
function gift(m,duration){
 const end=new Date(Math.max(Date.now(),Date.parse(m.premium_entitlement?.expires_at)||0));
 if(duration==='7_days')end.setUTCDate(end.getUTCDate()+7);
 else end.setUTCMonth(end.getUTCMonth()+({'1_month':1,'3_months':3,'6_months':6,'1_year':12}[duration]||0));
 m.premium_entitlement={expires_at:duration==='permanent'?null:end.toISOString()};
 m.premium_grants=[{source:'gift',status:'Actif',expires_at:m.premium_entitlement.expires_at}];
}
async function call({operation,op,payload:p={},action,targetId}){
 if(operation==='admin-snapshot'){
  db.summary.premium=members.filter(m=>m.premium_entitlement&&!m.admin_role).length;
  return structuredClone(db);
 }
 if(op==='overview'||op==='live')return structuredClone({...info,sampled:days(0)});
 if(op==='photos')return {};
 const m=members.find(x=>x.user_id===targetId);
 const selected=members.filter(m=>p.ids?.includes(m.user_id));
 if(op==='group'){
  if(p.ids.length>Number(p.seats))throw Error('Capacité dépassée');
  const g={id:p.group||crypto.randomUUID(),ids:p.ids,name:p.name,seats:Number(p.seats)};
  info.groups=[g,...info.groups.filter(x=>x.id!==g.id)];
 }else if(op==='bulk'||op==='renew'){
  for(const x of selected)if(p.right==='science')x.scientific_role=p.role;else gift(x,p.giftDuration);
  return {count:selected.length};
 }else if(op==='videoAllowance'){
  info.videoWeek[p.target]={...info.videoWeek[p.target],bonus:Number(p.bonus),unlimited:p.unlimited};
 }else if(op==='budget'){
  info.budget=[{...p,spend:Number(p.spend),ceiling:Number(p.ceiling),updated:days(0)},...info.budget.filter(x=>x.provider!==p.provider)];
 }else if(op==='announce'){
  const recipients=members.filter(x=>x.account_status==='active'&&(p.audience==='all'||(p.audience==='one'?x.user_id===p.target:x.premium_entitlement))).length;
  info.notices.unshift({id:p.requestId,due:p.due||days(0),sent:p.due?null:days(0),preview:p.body,recipients});
 }else if(op==='cancel')info.notices=info.notices.filter(x=>x.id!==p.notice);
 else if(op==='campaign'||action==='create-code'){
  const codes=Array.from({length:op?Number(p.count):1},()=>p.custom?'DEMO-'+p.custom:code());
  for(const raw of codes){
   const item={id:crypto.randomUUID(),label:p.label,duration:p.duration,suffix:raw.slice(-4),max_uses:codes.length===1?Number(p.max_uses):1,enabled:true,status:'active',uses_count:0,expires_at:p.expiresAt,ids:[]};
   item.remaining_uses=item.max_uses;info.campaigns.unshift(item);db.codes.unshift(item);
  }
  return op?{codes}:{revealed_code:codes[0]};
 }else if(action==='activate-code'||action==='deactivate-code'){
  const item=db.codes.find(x=>x.id===targetId);item.enabled=action==='activate-code';item.status=item.enabled?'active':'inactive';
 }else if(m){
  if(action==='gift-premium')gift(m,p.giftDuration);
  if(['revoke-premium','revoke-gift-premium'].includes(action)){m.premium_entitlement=null;m.premium_grants=[];}
  if(action==='assign-scientific-role')m.scientific_role=p.role;
  if(action==='revoke-scientific-role')m.scientific_role=null;
  if(action==='set-admin-role')m.admin_role=p.role;
  if(action==='suspend-account'||action==='reactivate-account')m.account_status=action==='suspend-account'?'suspended':'active';
  db.audit.push({action,target_id:m.user_id,timestamp:days(0),actor_id:'demo0',reason:p.reason});
 }
 return {ok:true};
}
const root=document.getElementById('app');
const render=()=>{root.innerHTML=admin.screen(location.hash.slice(1)||'/admin');};
const store=createRemoteAdminStore({actor,call,onChange:render});
const navigate=path=>{location.hash=path;window.scrollTo(0,0);};
let timer;
const toast=t=>{const el=document.getElementById('feedback');el.textContent='Simulation · '+t;clearTimeout(timer);timer=setTimeout(()=>el.textContent='',3000);};
const admin=createAdminController({store,actor,navigate,render,toast});
bindHub(store,{demo:true});
if(typeof root.querySelector==='function')bindHealth({demo:true,owner:()=>actor().user_id});
document.addEventListener('click',event=>{
 if(admin.handleClick(event))return;
 const a=event.target.closest('a[href^="/admin"]');if(a){event.preventDefault();navigate(a.getAttribute('href'));}
});
document.addEventListener('submit',event=>{admin.handleSubmit(event);event.preventDefault();});
window.addEventListener('hashchange',render);render();

