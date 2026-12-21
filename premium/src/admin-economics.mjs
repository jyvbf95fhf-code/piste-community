import {escapeHTML as e} from './components.mjs';
const money=(n,currency='EUR')=>n.toLocaleString('fr-FR',{style:'currency',currency});
const usd=n=>money(n,'USD');
const duration=n=>Math.floor(n/60)+' h '+String(n%60).padStart(2,'0');
const panel=(title,body)=>`<section class="am-box eco"><h3>${e(title)}</h3>${body}</section>`;
const link=(tool,label)=>`<a data-admin-nav href="/admin?tool=${tool}">${label} →</a>`;
const caption='<small>Estimation par minute au premier plan. Les passages courts ou en arrière-plan peuvent manquer. Aucun blocage vidéo.</small>';
const month=h=>new Date(h.sampled).toLocaleDateString('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'})+' UTC';
export function videoStats(v={}){
 const {weekly=0,sent=0,watched=0,peak=0,audience=0,bonus=0,unlimited=false}=v;
 const limit=60+bonus,remaining=Math.max(0,limit-weekly);
 const cost=(sent+audience)*.0005+audience*.004125*.12;
 return {weekly,sent,watched,peak,audience,limit,remaining,cost,bonus,unlimited,ratio:unlimited?0:weekly/limit};
}
const flag=r=>r>=1?'Seuil atteint':r>=.95?'Alerte 95 %':r>=.8?'Alerte 80 %':'';
const bar=(r,tag)=>`<progress value="${Math.min(1,r)}" max="1" aria-label="${e(tag)}" style="accent-color:${r>=.95?'#ff716c':r>=.7?'#ffc36b':'#9ae7ce'}"></progress>`;
export function memberVideo(d,m,locked){
 if(!d.hub?.videoMonth)return '';
 const v=videoStats({...d.hub.videoMonth[m.user_id],...d.hub.videoWeek?.[m.user_id]});
 return panel('Vidéo · '+month(d.hub),`<strong>${duration(v.weekly)} diffusées cette semaine</strong><small>Du lundi au dimanche · heure de Paris</small>
 ${v.unlimited?'Sans alerte':bar(v.ratio,'Diffusion')+'<p>'+duration(v.remaining)+' restantes sur '+duration(v.limit)+' · '+(flag(v.ratio)||'Suivi indicatif')+'</p>'}
 <p>Ce mois · diffusion ${duration(v.sent)}<br>Visionnage · ${duration(v.watched)}<br>Pic observé · ${v.peak} spectateur(s)<br>Coût théorique des diffusions · ${usd(v.cost)}</p>
 <small>Estimation Ship hors forfait, à 550 kbit/s. Le visionnage ne réduit pas le temps de diffusion.</small>${caption}
 ${locked||m.account_status!=='active'?'':`<details><summary>Ajuster le repère de la semaine</summary>
 <form data-hub="videoAllowance"><input type="hidden" name="target" value="${e(m.user_id)}">
 <label>Minutes offertes en plus de 1 h<input name="bonus" type="number" min="0" max="6000" step="1" required value="${v.bonus}"></label>
 <label class="admin-confirm"><input type="checkbox" name="unlimited" ${v.unlimited?'checked':''}> Sans alerte cette semaine</label>
 <small>Remplace le bonus précédent. Retour à 1 h lundi à minuit (Paris). Ne modifie pas les droits Premium.</small>
 <label class="admin-confirm"><input type="checkbox" required name="confirmed"> Je confirme pour ${e(m.display_name)}</label><button>Enregistrer</button></form></details>`}
 ${link('video','Toutes les diffusions')}`);
}
export function video(d){
 if(!d.hub.videoMonth)return panel('Suivi en attente','Le module de mesure doit être activé sur le serveur.');
 const rows=d.members.map(m=>({...videoStats({...d.hub.videoMonth[m.user_id],...d.hub.videoWeek?.[m.user_id]}),m})).sort((a,b)=>b.ratio-a.ratio||b.sent-a.sent||b.watched-a.watched);
 const sum=k=>rows.reduce((s,v)=>s+v[k],0);
 return panel('Observation · '+month(d.hub),`<strong>${duration(sum('sent'))} diffusées</strong><p>${duration(sum('watched'))} regardées · ${rows.filter(v=>v.ratio>=.8).length} membre(s) à 80 % ou plus du repère hebdomadaire</p>
 <p>${sum('sent')+sum('watched')} min de connexion estimées · ${(sum('watched')*.004125).toFixed(2).replace('.',',')} Go vidéo estimés</p>
 <small>Ship au tarif de dépassement · ${usd(sum('cost'))} pour les diffusions, hors forfait et avant déduction des volumes inclus. Débit de calcul 550 kbit/s. Pic de connexions distantes, sans liste de spectateurs.</small>${caption}
 ${link('economics','Simuler la rentabilité')}`)+
 '<p>Repère de 1 h par diffuseur, du lundi au dimanche (Paris). Une alerte à 100 %, aucune coupure.</p><label>Rechercher un membre<input type="search" data-video-filter placeholder="Nom du membre"></label>'+
 '<section class="am-box">'+rows.map(v=>`<a data-video-row="${e(v.m.display_name||'')}" data-admin-nav href="/admin/member/${encodeURIComponent(v.m.user_id)}">${e(v.m.display_name||'Membre')} · ${v.unlimited?'Sans alerte':flag(v.ratio)||duration(v.remaining)+' restantes'}<small>Semaine · ${duration(v.weekly)} diffusées<br>Mois · diffuse ${duration(v.sent)} · regarde ${duration(v.watched)} · pic ${v.peak}</small>${v.unlimited?'':bar(v.ratio,'Diffusion')}</a>`).join('')+'<p data-video-empty hidden>Aucun membre trouvé.</p></section>';
}
export function budgetSummary(h){
 const now=new Date(h.sampled),days=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,0)).getUTCDate();
 const rows=['Supabase','Vercel','LiveKit'].map(provider=>{
  const r=h.budget?.find(x=>x.provider===provider&&x.updated.slice(0,7)===h.sampled.slice(0,7));
  if(!r)return {provider};
  const fixed=Number(r.fixed||0),spent=Number(r.spend),ratio=spent/Number(r.ceiling);
  const projected=fixed+(spent-fixed)*days/new Date(r.updated).getUTCDate();
  const status=ratio>=1?'Plafond atteint':ratio>=.95?'Alerte 95 %':ratio>=.85?'Alerte 85 %':ratio>=.7?'Alerte 70 %':projected>Number(r.ceiling)?'Dépassement prévu':'Sous le seuil';
  return {provider,spent,ratio,projected,status,limit:Number(r.ceiling),updated:r.updated};
 });
 return {rows,alerts:rows.filter(r=>r.ratio>=.7||r.projected>r.limit).length,count:rows.filter(r=>r.status).length,total:rows.reduce((s,r)=>s+(r.projected||0),0)};
}
export function budgetCards(h){
 const b=budgetSummary(h);
 return panel('Prévision · '+month(h),`<strong>${b.count?usd(b.total):'À renseigner'}</strong><p>${b.count}/3 relevés manuels · ${b.alerts} alerte(s)</p><small>Projection des coûts variables à la fin du mois. Les forfaits fixes sont comptés une fois. Seuils de 70, 85 et 95 %.</small>`+b.rows.map(r=>r.status?`<div><b>${r.provider} · ${r.status}</b>${bar(r.ratio,r.provider)}<small>${usd(r.spent)} sur ${usd(r.limit)} · prévu ${usd(r.projected)} · relevé du ${new Date(r.updated).getUTCDate()}</small></div>`:`<p>${r.provider} · relevé manquant</p>`).join('')+link('economics','Calculer le seuil de rentabilité'));
}
export function simulate({price,paid,tax,fees,flat,cost,fx}){
 const unit=price/(1+tax/100)-price*fees/100-flat;
 const expenses=cost*fx;
 return {unit,expenses,minimum:unit>0?Math.ceil(expenses/unit):null,balance:paid*unit-expenses};
}
export function result(params){
 const r=simulate(params);
 return `<strong>${money(r.balance)} / mois</strong><p>${r.minimum==null?'Tarif insuffisant':r.minimum+' abonnés nécessaires · '+Math.max(0,r.minimum-params.paid)+' à trouver'}</p><small>${money(r.unit)} nets par abonnement · ${money(r.expenses)} de coûts techniques. ${params.active?money(r.expenses/params.active)+' par membre actif. ':''}Hors rémunération, impôts et autres charges.</small>`;
}
export function economics(d){
 const b=budgetSummary(d.hub);
 const data={active:d.members.filter(m=>m.account_status==='active'&&!m.qa).length,price:5.99,paid:0,tax:20,fees:2.2,flat:.25,cost:b.count===3?Number(b.total.toFixed(2)):95,fx:1};
 const fields={active:'Membres actifs',price:'Abonnement TTC (€)',paid:'Abonnés payants',cost:'Coûts mensuels ($)',fx:'Euros pour 1 $',tax:'TVA (%)',fees:'Frais (%)',flat:'Frais fixes (€ / vente)'};
 return panel('Simulateur mensuel',`<small>Scénario modifiable, sans encaissement. ${b.count===3?'Coûts préremplis avec la projection des trois relevés.':'Hypothèse de 95 $ en attendant les trois relevés.'} Les accès offerts ne sont pas des ventes.</small>
 <div data-simulator><output aria-live="polite">${result(data)}</output><div class="eco-grid">${Object.entries(fields).map(([k,label])=>`<label>${label}<input type="number" name="${k}" min="${k==='fx'?.0001:0}" max="${['tax','fees'].includes(k)?100:10000000}" step="${['active','paid'].includes(k)?1:k==='fx'?.0001:.01}" required value="${data[k]}"></label>`).join('')}</div></div>
 ${link('health','Mettre à jour les dépenses')}`);
}
export function bindEconomics(){
 document.addEventListener('input',ev=>{
  const field=ev.target,root=field.closest?.('[data-simulator]');
  if(root){
   const inputs=[...root.querySelectorAll('input')];
   root.querySelector('output').innerHTML=inputs.every(i=>i.validity.valid)?result(Object.fromEntries(inputs.map(i=>[i.name,i.valueAsNumber]))):'Vérifiez les valeurs saisies.';
  }
  if(field.matches?.('[data-video-filter]')){
   const list=field.closest('.am-console'),term=field.value.trim().toLocaleLowerCase();
   let count=0;
   for(const a of list.querySelectorAll('[data-video-row]')){a.hidden=!a.dataset.videoRow.toLocaleLowerCase().includes(term);if(!a.hidden)count++;}
   list.querySelector('[data-video-empty]').hidden=!!count;
  }
 });
}
