// Fixed public URL so sharing never forwards an admin path, session or preview token.
export const signupUrl='https://piste-community-v2-premium.vercel.app/auth/signup';

export function invitePanel(){
 return `<section class="am-box" data-admin-invite><h2>Inviter un membre</h2>
 <div class="am-actions"><button type="button" data-signup-link="copy">Copier le lien</button>
 <button type="button" data-signup-link="share">Partager</button></div>
 <small role="status" aria-live="polite"></small>
 <input hidden readonly aria-label="Lien d’inscription" value="${signupUrl}"></section>`;
}

export async function inviteMember(button,device=navigator){
 const panel=button.closest('[data-admin-invite]');
 const status=panel.querySelector('[role=status]'),field=panel.querySelector('input');
 const share=button.dataset.signupLink==='share';
 status.textContent='';
 field.hidden=true;
 if(share&&typeof device.share==='function'){
  try{
   await device.share({title:'PISTE Community',text:'Rejoins-moi sur PISTE Community pour créer ton compte.',url:signupUrl});
   return;
  }catch(error){if(error?.name==='AbortError')return;}
 }
 try{
  await device.clipboard.writeText(signupUrl);
  status.textContent=share?'Partage indisponible. Lien copié, prêt à coller.':'Lien d’inscription copié.';
 }catch{
  field.hidden=false;
  field.focus();
  field.select();
  status.textContent='Maintenez le doigt sur le lien pour le copier.';
 }
}
