import {detectTerrain} from './corridor-auto-terrain.mjs';
import {covers,surfaces,terrainProfile,terrainLength} from './corridor-terrain.mjs';

const choices=items=>Array.from(items,([key,label])=>`<option value="${key}">${label}</option>`).join('');
// Ephemeral UI only. Profile never enters the GPS, weather or publication records.
export function terrainPanel(root,repaint,canDetect){
 const host=root.querySelector?.('.gps-corridor-info')||(root.dataset.gpsCorridorReview==='true'&&root.querySelector?.('.remote-scent-controls'));
 if(!host?.ownerDocument?.createElement)return null;
 const panel=host.ownerDocument.createElement('details');
 panel.className='corridor-terrain';
 panel.hidden=true;
 panel.innerHTML=`<summary>Simuler le terrain</summary>
 <p>Essai local, effacé en quittant la vue. Seul le milieu ajuste la dérive. Hypothèses avant lissage : forêt −30 %, bâti −20 %, mixte −10 %, ouvert ou inconnu inchangé.</p>
 <div data-detection>
 <small>En lançant la détection, tu transmets à l’IGN une zone arrondie autour de la piste. Le tracé détaillé reste sur cet appareil.</small>
 <button type="button" data-detect>Détecter le terrain</button>
 <small>Sources IGN · BD TOPO® et Registre parcellaire graphique. Estimation à vérifier.</small>
 </div>
 <p data-result></p><button type="button" data-clear>Effacer la détection</button>
 <ol></ol><button type="button" data-more hidden>Afficher la suite</button><p data-range></p>
 <div data-entry>
 <label>Fin de portion depuis le départ (m)<input name="terrainEnd" min="1" type="number" step="1" inputmode="numeric"></label>
 <label>Milieu<select name="terrainCover">${choices(covers)}</select></label>
 <label>Sol observé<select name="terrainSurface">${choices(surfaces)}</select></label>
 <label>Dénivelé net (m, facultatif)<input type="number" name="terrainRise" step="any" placeholder="Ex. −12"></label>
 <button type="button" data-add>Ajouter la portion</button></div>
 <p role="status"></p><button type="button" data-compare></button>
 <button type="button" data-undo>Retirer la dernière portion</button>`;
 host.append(panel);
 const get=s=>panel.querySelector(s),end=get('[name=terrainEnd]'),rise=get('[name=terrainRise]');
 const list=get('ol'),message=get('[role=status]'),compare=get('[data-compare]'),undo=get('[data-undo]');
 let rows=[],total=0,active=false;
 const detect=get('[data-detect]'),clear=get('[data-clear]'),result=get('[data-result]');
 let request=null,pose=null,automatic=false;
 function cancel(){
  request?.abort();
  request=null;
  detect.disabled=false;
  get('[data-add]').disabled=false;
  message.textContent='';
 }
 function refresh(){
  get('[data-detection]').hidden=!!rows.length;
  clear.hidden=!automatic;
  const start=rows.at(-1)?.end??0;
  end.min=start+1;
  end.max=total;
  end.placeholder=String(total);
  get('[data-entry]').hidden=start>=total||rows.length>=256;
  get('[data-range]').textContent=start>total?'Simulation suspendue pendant la relecture.':
   start===total?'Piste entièrement décrite.':`Prochaine portion à partir de ${start} m sur ${total} m. Laisse la fin vide pour aller au bout.`;
  compare.hidden=undo.hidden=!rows.length;
  compare.textContent=active?'Voir le calcul initial':'Voir la simulation';
  compare.disabled=start>total;
 }
 let shown=12;
 const more=get('[data-more]');
 function changed(next){
  rows=next;
  if(!rows.length){automatic=false;result.textContent='';}
  active=rows.length>0;
  message.textContent='';
  shown=12;
  drawRows();
  end.value=rise.value='';
  refresh();
  repaint();
 }
 function drawRows(){
  more.hidden=rows.length<=shown;
  more.textContent='Afficher la suite ('+Math.max(0,rows.length-shown)+' restantes)';
  list.replaceChildren(...rows.slice(0,shown).map((row,index)=>{
   const li=host.ownerDocument.createElement('li');
   li.textContent=`${row.start}–${row.end} m · ${covers.get(row.cover)}`+
    (row.surface==='unknown'?'':' · '+surfaces.get(row.surface))+
    (row.grade===null?'':` · ${row.rise} m (${row.grade.toLocaleString('fr-FR',{maximumFractionDigits:1})} %)`);
   if(automatic){
    const select=host.ownerDocument.createElement('select');
    select.innerHTML=choices(covers);
    select.value=row.cover;
    select.setAttribute('aria-label',`Corriger la portion de ${row.start} à ${row.end} mètres`);
    li.textContent=`${row.start}–${row.end} m`;
    select.onchange=()=>{
     if(!covers.has(select.value))return;
     rows[index]={...rows[index],cover:select.value};
     active=true;
     refresh();
     repaint();
    };
    li.append(select);
   }
   return li;
  }));
 }
 more.onclick=()=>{shown+=12;drawRows();};
 clear.onclick=()=>changed([]);
 detect.onclick=async()=>{
  if(request||rows.length||!pose||panel.hidden||!canDetect())return;
  const task=new AbortController();
  request=task;
  detect.disabled=true;
  get('[data-add]').disabled=true;
  message.textContent='Lecture des cartes IGN…';
  const timer=setTimeout(()=>task.abort(),12000);
  try{
   const scan=await detectTerrain(pose,{signal:task.signal});
   if(request!==task||!canDetect()||panel.hidden)return;
   if(!scan.rows.length){message.textContent='Aucun milieu reconnu. Le calcul initial est conservé.';return;}
   if(scan.rows.at(-1).end>total){message.textContent='La piste a changé. Relance la détection.';return;}
   automatic=true;
   changed(scan.rows);
   result.textContent=(scan.partial?'Cartographie partielle. ':'')+'Vérifie les portions proposées. Les zones inconnues gardent le calcul initial.';
  }catch(error){
   if(request===task)message.textContent=task.signal.aborted?'Délai dépassé. La saisie manuelle reste disponible.':error.message;
  }finally{
   clearTimeout(timer);
   if(request===task){request=null;detect.disabled=false;get('[data-add]').disabled=false;}
  }
 };
 get('[data-add]').onclick=()=>{
  if(request)return;
  try{
   if(!end.validity.valid||!rise.validity.valid)throw Error('Vérifie les distances et le dénivelé.');
   changed(terrainProfile([...rows,{end:end.value===''?total:end.valueAsNumber,cover:get('select[name=terrainCover]').value,
    surface:get('select[name=terrainSurface]').value,rise:rise.value===''?null:rise.valueAsNumber}],total));
  }catch(error){message.textContent=error.message;}
 };
 undo.onclick=()=>changed(rows.slice(0,-1));
 compare.onclick=()=>{active=!active;refresh();repaint();};
 return {
  profile:()=>active?rows:null,
  update(current,visible){
   pose=visible?current:null;
   panel.hidden=!visible;
   if(!visible){cancel();return;}
   const length=Math.round(terrainLength(pose));
   panel.hidden=!Number.isFinite(length)||length<1;
   if(length!==total){total=length;refresh();}
  },
  remove(){cancel();pose=null;panel.remove();}
 };
}
