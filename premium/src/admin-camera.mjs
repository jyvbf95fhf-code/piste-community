import {escapeHTML as e} from './components.mjs';

export function cameraPanel(m,premium){
 if(!m||m.qa||m.admin_role==='owner_admin'||!/^[-a-f0-9]{36}$/i.test(m.user_id))return '';
 const eligible=premium&&m.account_status==='active';
 const note=m.account_status!=='active'?'Compte inactif.':!premium?'Offrez Premium pour autoriser la diffusion.':'Coaching et OPS · Le visionnage reste inchangé.';
 return `<section class="am-box" data-camera-member="${e(m.user_id)}" data-eligible="${eligible}" data-name="${e(m.display_name)}"><h3>Diffusion vidéo Live</h3><p>${note}</p><div role="status">Vérification…</div></section>`;
}
export async function mountCameraPanel(root,client,owner,current){
 const panel=root.querySelector('[data-camera-member]');
 if(!panel||!owner||panel.dataset.bound)return;
 panel.dataset.bound='1';
 const slot=panel.querySelector('[role=status]'),id=panel.dataset.cameraMember;
 const valid=()=>panel.isConnected&&current()===owner;
 function button(label,run){
  const b=document.createElement('button');b.type='button';b.className='button button-dark';b.textContent=label;b.onclick=run;slot.append(b);
 }
 async function refresh(next=null){
  if(!valid())return;
  slot.textContent=next===null?'Vérification…':'Enregistrement…';
  try{
   const {data,error}=await client.rpc('v2_video_pilot_access',{p_member:id,p_enabled:next});
   if(!valid())return;
   if(error||typeof data!=='boolean'||(next!==null&&next!==data))throw Error();
   slot.textContent=data?'Autorisation accordée. ':'Diffusion non autorisée. ';
   if(data||panel.dataset.eligible==='true'){
    const action=data?'Retirer la diffusion':'Autoriser la diffusion';
    button(action,()=>{
     if(valid()&&window.confirm(action+' pour '+panel.dataset.name+' en Coaching et OPS ?'))void refresh(!data);
    });
   }
  }catch{
   if(valid()){slot.textContent='État non confirmé. ';button('Vérifier à nouveau',()=>refresh());}
  }
 }
 await refresh();
}
