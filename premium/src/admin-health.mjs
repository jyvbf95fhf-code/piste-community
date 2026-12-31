import {eventLabel} from './ops-diagnostics.mjs';
import {escapeHTML as e} from './components.mjs';

const titles={ok:'Opérationnel',past:'Incident passé',warn:'À surveiller',bad:'Intervention nécessaire',unknown:'Bilan incomplet'};
const word={ok:'Normal',past:'Incident passé',warn:'À surveiller',bad:'Incident',unknown:'Non vérifié'};
const clock=t=>new Date(t).toLocaleString('fr-FR',{timeZone:'Europe/Paris',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const providers=['Supabase','Vercel','GitHub','LiveKit'];
const functions={ops_live_read:'Lecture OPS',ops_live_commit:'Sauvegarde OPS',coaching_commit:'Sauvegarde Coaching',community_friendship_command:'Contacts',community_social_command:'Communauté',community_feed_command:'Publications',community_feed_command_window_v2:'Publications',v2_history_action:'Historique'};
const number=Number.isFinite;
export function report(h,now=Date.now()){
 const fresh=h&&number(h.at)&&Math.abs(now-h.at)<120000&&Math.abs(now-Date.parse(h.sampled))<120000;
 if(!fresh)return {level:'unknown',at:now,head:'Vérification indisponible',body:'Le contrôle n’a pas abouti ou la mesure est trop ancienne. Vérifiez la connexion et relancez le contrôle.',rows:[],notes:[]};
 const rows=[],notes=[],alerts=[];
 const add=(name,level,value,tip)=>{rows.push({name,level,value});if(tip)alerts.push({level,tip});};
 const speed=(name,v)=>!number(v)?add(name,'unknown','Mesure absente'):add(name,v>2000?'warn':'ok',v+' ms',v>2000?name+' répond lentement. Relancez le contrôle dans une minute.':null);
 if(!h.home||h.home.status>=300&&h.home.status<500)add('Accueil PISTE','unknown','Test non concluant');
 else if(h.home.status>=500)add('Accueil PISTE','bad','HTTP '+h.home.status,'L’accueil renvoie une erreur. Vérifiez Vercel avant de démarrer une séance.');
 else speed('Accueil PISTE',h.home.ms);
 speed('Connexion',h.authMs);speed('Base de données',h.dbMs);
 const c=h.conflicts&&Math.abs(h.conflicts.at-now)<180000?h.conflicts:null;
 if(c){
  const high=c.loop||c.internal>0||c.recent>=100;
  const source=functions[c.fn]||'Synchronisation';
  add('Conflits sur 10 min',high?'bad':'ok',String(c.recent),high?`${source} · ${c.recent} conflits en 10 minutes. Des sauvegardes peuvent être retardées. Conservez les données locales et vérifiez les journaux Supabase.`:null);
  notes.push(`${c.total} conflits sur 24 h, dont ${c.recent} sur 10 min. Pic identifié de ${c.peak} par minute pour une même opération. Mesure au ${clock(c.at)}.`);
  if(c.last)notes.push(`Dernier conflit récent le ${clock(c.last)} · ${c.fn}.`);
  if(c.loop)notes.push('Répétition détectée sur deux minutes consécutives.');
  if(c.internal)notes.push('Conflit métier avec code SQL interne à examiner.');
 }else {
  const reason=h.conflicts?.reason;
  add('Conflits sur 10 min','unknown',reason==='missing'?'Accès aux journaux à configurer':reason==='denied'?'Accès aux journaux refusé':'Journaux indisponibles');
  if(reason==='missing'||reason==='denied')notes.push('Configurer PISTE_HEALTH_LOGS_READ côté serveur avec un accès en lecture aux journaux du projet.');
 }
 notes.push(number(h.errors)?`Service Coaching · ${h.errors} réponses serveur en erreur sur 24 h. Ce cumul ne confirme pas une panne actuelle.`:'Erreurs sur 24 h non mesurées.');
 for(const name of providers){
  const item=h.providers?.[name];
  const code=item&&Math.abs(now-item.at)<360000?item.code:null;
  add(name,code==='none'?'ok':code?'warn':'unknown',({none:'Aucun incident signalé',minor:'Incident partiel',major:'Incident majeur',critical:'Incident critique',maintenance:'Maintenance'})[code]||'État indisponible',
   code&&code!=='none'?`${name} signale une perturbation. Vérifiez son impact sur PISTE.`:null);
  if(code)notes.push(name+' · état fournisseur relevé le '+clock(item.at)+'.');
 }
 if(h.limitDefault)notes.push('Seuil configuré pour le forfait Free. À modifier si le forfait change.');
 if(number(h.bytes)){
  const mb=h.bytes/1e6,ratio=h.limit>0?mb/h.limit:null;
  add('Base Supabase',ratio>=1?'bad':ratio>=.8?'warn':ratio===null?'unknown':'ok',mb.toFixed(1)+' Mo'+(ratio!==null?' / '+h.limit+' Mo':' · plafond inconnu'),ratio>=.8?'Vérifiez la capacité de la base avant de nouvelles importations.':null);
  if(number(h.days))notes.push('Au rythme mesuré sur cet appareil, plafond estimé dans '+h.days+' jour(s).');
 }
 notes.push('Itinéraires · crédits réservés par PISTE depuis minuit UTC. Les autres usages des clés ne sont pas inclus.');
 for(const [key,name] of [['geoapify','Geoapify'],['ors','OpenRouteService']]){
  const row=h.quotas?.find(q=>q.provider===key);
  if(!row||!number(row.used)||!(row.quota_limit>0)){add(name,'unknown','Quota non mesuré');continue;}
  const ratio=row.used/row.quota_limit;
  add(name,ratio>=1?'bad':ratio>=.8?'warn':'ok',`${row.used} / ${row.quota_limit}`,ratio>=.8?name+' · '+Math.floor(100*ratio)+' % du quota de routage utilisé. Vérifiez les itinéraires automatiques.':null);
 }
 const gps=[],history=[];
 if(Array.isArray(h.gps)){
  if(number(h.gpsCollectedAt))notes.push('Relevé GPS collecté à '+clock(h.gpsCollectedAt)+' · heure de Paris.');
  for(const g of h.gps){
   const age=number(g.at)&&g.at<=now+5000?Math.max(0,now-g.at):Infinity;
   const fresh=age<=60000;
   const current=g.active===true&&fresh&&number(g.lastLag);
   const serious=g.lastLag>=30000||g.pending>=30;
   const late=age>=30000||g.lastLag>=10000||g.pending>=10;
   const level=!g.active?'past':!current?'unknown':serious?'bad':late?'warn':'ok';
   const seconds=ms=>(ms/1000).toFixed(1).replace('.',',')+' s';
   const name=g.kind+' · '+g.ref;
   if(number(g.p95)){
    notes.push(name+' · '+g.count+' points, capture → serveur · moyenne '+seconds(g.avg)+' · 95 % en '+seconds(g.p95)+' ou moins · maximum '+seconds(g.max)+' · '+g.late+' au-delà de 15 s.');
    notes.push(name+(g.samples>0?' · '+g.samples+' réceptions Live échantillonnées, dernière à '+clock(g.seen)+' · moyennes sur ces mêmes points · téléphone → serveur '+seconds(g.upstream)+' · serveur → observateur '+seconds(g.downstream)+' · total '+seconds(g.total):' · Réception observateur non mesurée.'));
   }
   if(g.active){
    const when=number(age)?'Dernier point il y a '+seconds(age):'Aucun relevé récent';
    gps.push({name,level,value:current?when+' · délai '+seconds(g.lastLag)+' · file '+(g.pending??'—'):when+' · transmission à vérifier'});
    if(!current)alerts.push({level,tip:name+' · Vérifiez la pause, le réseau et la dernière position reçue.'});
    if(level==='bad'||level==='warn')alerts.push({level,tip:name+' · Dernier point à '+clock(g.at)+'. Vérifiez la synchronisation en cours.'});
   }
   const incident=g.max>=10000||g.errors>0||g.pending>=10;
   if(!g.active||incident&&level!=='warn'&&level!=='bad'){
    history.push({name:name+' · '+clock(g.at),level:incident?'past':'ok',value:g.count+' pts · moyenne '+seconds(g.avg)+' · max '+seconds(g.max)+' · échecs '+(g.errors??'—')});
   }else if(g.active){
    gps.push({name:clock(g.at),level,value:'Moyenne '+seconds(g.avg)+' · max '+seconds(g.max)+' · échecs '+(g.errors??'—')});
   }
  }
 }else if('gps' in h)gps.push({name:'Coaching',level:'unknown',value:'Relevé indisponible'});
 const level=['bad','warn','unknown'].find(l=>[...rows,...gps].some(r=>r.level===l))||'ok';
 const head=titles[level];
 const body=alerts.find(a=>a.level===level)?.tip||(level==='unknown'?'Aucune anomalie détectée sur les contrôles disponibles. Les lignes grises restent à vérifier.':'Aucune intervention nécessaire sur les services vérifiés.');
 if(h.gps?.some(g=>number(g.p95)))notes.push('Live Coaching · réception par l’application des observateurs, hors temps de dessin de la carte. Échantillon de points distincts, dépend des horloges des téléphones. Échecs = compteur de synchronisation maximal, sans indication de perte.');
 notes.push('Les états des fournisseurs ne confirment pas la réception des notifications, le GPS sur téléphone ni la diffusion vidéo de bout en bout.');
 return {level,head,body,rows,gps,history,notes,at:h.at};
}
export function diagnosis(r){
 return ['PISTE · '+r.head,clock(r.at)+' (Paris)',r.body,...[...r.rows,...(r.gps||[]),...(r.history||[])].map(x=>`${x.name} · ${word[x.level]} · ${x.value}`),...r.notes].join('\n');
}
function card(r,compact=false){
 const title=`<span class="ph-dot ${r.level}"></span>${e(r.head)}`;
 if(compact)return `<a class="ph-short" data-admin-nav href="/admin?tool=health">${title} ›<small>${e(r.body)}</small></a>`;
 const line=x=>`<div class="ph-line"><span><i class="ph-dot ${x.level==='past'?'warn':x.level}"></i>${x.level==='past'?'Incident passé · ':''}${e(x.name)}</span><b>${e(x.value)}</b></div>`;
 return `<section class="am-box ph-result"><h3>${title}</h3><small>Contrôle du ${clock(r.at)} · Paris</small><p>${e(r.body)}</p>
 ${r.rows.length?['Contrôles PISTE','Fournisseurs','Ressources'].map((l,i)=>`<h4>${l}</h4>`+[r.rows.slice(0,4),r.rows.slice(4,8),r.rows.slice(8)][i].map(line).join('')).join(''):''}
 ${r.gps?.length?'<h4>GPS en cours</h4>'+r.gps.map(line).join(''):''}
 ${r.history?.length?'<h4>Historique GPS · 24 h</h4>'+r.history.map(line).join('')+'<small>Ces relevés ne déclenchent pas d’alerte en cours.</small>':''}
 ${r.history?.length||r.gps?.length?'<p><small>5 séances récemment modifiées · Tous les points horodatés valides des séances sélectionnées. File avant la dernière capture transmise. — indique une mesure absente.</small></p>':''}
 <div class="am-actions"><button type="button" data-ph-refresh>Revérifier</button><button type="button" data-ph-copy>Copier le diagnostic</button></div>
 <output aria-live="polite"></output><details><summary>Détails techniques</summary>${r.notes.map(s=>`<p>${e(s)}</p>`).join('')}<small>Contrôles de l’application toutes les 60 s au premier plan. État fournisseur conservé jusqu’à 5 min.</small></details></section>`;
}
export function example(mode){
 const at=Date.now();
 if(mode==='missing')return null;
 const h={at,sampled:new Date(at).toISOString(),home:{status:200,ms:190},authMs:110,dbMs:245,bytes:180e6,limit:500,errors:2,providers:Object.fromEntries(providers.map(k=>[k,{at,code:'none'}])),conflicts:{recent:0,total:4,peak:0,at},quotas:[{provider:'geoapify',used:42,quota_limit:3000},{provider:'ors',used:39,quota_limit:2000}]};
 if(mode==='ok')h.gps=[{ref:'EXEMPLE',kind:'Pose',active:false,count:980,at:at-5400000,max:164123,lastLag:3206,avg:24941}];
 if(mode==='bad')h.conflicts={recent:124,total:130,loop:true,peak:25,last:at-30000,fn:'ops_live_commit',at};
 if(mode==='warn')h.quotas[0].used=2550;
 return h;
}
export function trend(h,history){
 if(!number(h?.bytes))return [];
 const points=history.filter(v=>Array.isArray(v)&&number(v[0])&&number(v[1])&&v[0]>=h.at-30*86400000&&v[0]<h.at);
 if(points.length>=2&&h.limit>0){
  const age=(h.at-points[0][0])/86400000,growth=(h.bytes-points[0][1])/age;
  if(age>=2&&growth>0&&h.bytes<h.limit*1e6)h.days=Math.ceil((h.limit*1e6-h.bytes)/growth);
 }
 if(!points.length||h.at-points.at(-1)[0]>=86400000)points.push([h.at,h.bytes]);
 return points;
}



export function bindHealth({read,owner,inbox,demo=false}){
 let last=null,id=null,flight=null,mode='ok',nextAt=0,previous=null,root=null;
 const app=document.getElementById('app');
 function draw(){
  const target=app.querySelector('[data-ph-page]'),mini=app.querySelector('[data-ph-summary]'),link=app.querySelector('a[href="/admin"].list-item strong');
  if(target&&last){
   const open=target.querySelector('details')?.open;
   target.innerHTML=(demo?`<label>Simulation · scénario<select data-ph-mode>${[['ok','Normal'],['warn','Quota élevé'],['bad','Incident OPS'],['missing','Indisponible']].map(([key,title])=>`<option value="${key}" ${mode===key?'selected':''}>${title}</option>`).join('')}</select></label>`:'')+card(last);
   if(!demo&&inbox&&!target.parentElement.querySelector('[data-ops-inbox]')){
    const box=document.createElement('section');box.className='am-box';box.dataset.opsInbox='';
    box.innerHTML='<h3>Diagnostics OPS</h3><p>Envois volontaires des 7 derniers jours · sans positions GPS</p><button class="button" type="button">Consulter les envois</button><div aria-live="polite"></div>';
    const button=box.querySelector('button'),list=box.querySelector('div');
    button.onclick=async()=>{
     const who=owner();button.disabled=true;list.textContent='Chargement…';
     try{
      const data=await inbox(who);
      if(!box.isConnected||who!==owner())return;
      list.textContent=data.length?'30 derniers envois au maximum':'Aucun diagnostic reçu.';
      for(const row of data){
       const entry=document.createElement('details'),head=document.createElement('summary'),body=document.createElement('p');
       head.textContent=(row.name||'Membre')+' · '+new Date(row.sent).toLocaleString('fr-FR',{timeZone:'Europe/Paris'});
       body.style.whiteSpace='pre-wrap';
       body.textContent=row.events.map(([seconds,code])=>'+'+seconds+' s · '+eventLabel(code)).join('\n');
       entry.append(head,body);list.append(entry);
      }
      button.textContent='Actualiser';
     }catch{list.textContent='Lecture impossible. Réessayez.';}finally{button.disabled=false;}
    };
    target.after(box);
   }
   if(open)target.querySelector('details').open=true;
  }
  if(mini&&last)mini.innerHTML=card(last,true);
  if(link){
   let dot=link.querySelector('[data-ph-home]');
   if(!dot){dot=document.createElement('span');dot.dataset.phHome='';link.prepend(dot);}
   dot.className='ph-dot '+(last?.level||'unknown');dot.setAttribute('role','img');
   dot.setAttribute('aria-label',last?.head||'État en attente');
  }
 }
 function update(force=false){
  const who=owner();
  if(who!==id){id=who;previous=null;last=null;flight=null;nextAt=0;}
  const mount=app.querySelector('[data-ph-page],[data-ph-summary],a[href="/admin"].list-item strong');
  if(!who||!mount||document.hidden){root=null;return;}
  if(root!==mount){root=mount;draw();}
  if(flight||(!force&&Date.now()<nextAt))return;
  const run=Symbol();flight=run;
  const btn=app.querySelector('[data-ph-refresh]');
  if(btn){btn.disabled=true;btn.textContent='Contrôle…';}
  (async()=>{
   let h=null;
   try{h=demo?example(mode):await read(who);}catch{}
   if(flight!==run||owner()!==who)return;
   if(!demo&&h)try{
    const key='piste.health.sizes.v1';
    const days=trend(h,JSON.parse(localStorage.getItem(key)||'[]'));
    localStorage.setItem(key,JSON.stringify(days));
   }catch{}
   last=report(h);flight=null;nextAt=Date.now()+60000;draw();
   if(previous!==last.level&&(last.level==='bad'||(previous==='bad'&&last.level==='ok'))){
    const note=document.createElement('div');note.className='ph-toast';note.setAttribute('role','alert');
    note.textContent=(demo?'Simulation · ':'')+(last.level==='bad'?last.body:'Retour à la normale sur les contrôles vérifiés.');
    document.body.append(note);setTimeout(()=>note.remove(),7000);
   }
   if(last.level!=='unknown')previous=last.level;
  })();
 }
 app.addEventListener('change',ev=>{if(demo&&ev.target.matches('[data-ph-mode]')){mode=ev.target.value;update(true);}});
 app.addEventListener('click',async ev=>{
  if(ev.target.closest('[data-ph-refresh]')){update(true);return;}
  if(!ev.target.closest('[data-ph-copy]')||!last||id!==owner())return;
  const output=ev.target.closest('section').querySelector('output');
  const text=(demo?'SIMULATION · ':'')+diagnosis(last);
  try{await navigator.clipboard.writeText(text);output.textContent='Diagnostic copié, sans nom ni trace GPS.';}
  catch{const area=document.createElement('textarea');area.value=text;area.readOnly=true;output.replaceChildren(area);area.focus();area.select();}
 });
 new MutationObserver(()=>update()).observe(app,{childList:true,subtree:true});
 document.addEventListener('visibilitychange',()=>update(true));
 setInterval(()=>update(),5000);update();
}

