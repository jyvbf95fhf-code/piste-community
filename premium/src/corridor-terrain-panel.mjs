import {covers,surfaces,terrainProfile,terrainLength} from './corridor-terrain.mjs';

const choices=items=>Array.from(items,([key,label])=>`<option value="${key}">${label}</option>`).join('');
// Ephemeral UI only. Profile never enters the GPS, weather or publication records.
export function terrainPanel(root,repaint){
 const host=root.querySelector?.('.gps-corridor-info')||(root.dataset.gpsCorridorReview==='true'&&root.querySelector?.('.remote-scent-controls'));
 if(!host?.ownerDocument?.createElement)return null;
 const panel=host.ownerDocument.createElement('details');
 panel.className='corridor-terrain';
 panel.hidden=true;
 panel.innerHTML=`<summary>Simuler le terrain</summary>
 <p>Essai local, effacé en quittant la vue. Seul le milieu ajuste la dérive. Hypothèses avant lissage : forêt −30 %, bâti −20 %, mixte −10 %, ouvert ou inconnu inchangé.</p>
 <ol></ol><p data-range></p>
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
 function refresh(){
  const start=rows.at(-1)?.end??0;
  end.min=start+1;
  end.max=total;
  end.placeholder=String(total);
  get('[data-entry]').hidden=start>=total||rows.length>=64;
  get('[data-range]').textContent=start>total?'Simulation suspendue pendant la relecture.':
   start===total?'Piste entièrement décrite.':`Prochaine portion à partir de ${start} m sur ${total} m. Laisse la fin vide pour aller au bout.`;
  compare.hidden=undo.hidden=!rows.length;
  compare.textContent=active?'Voir le calcul initial':'Voir la simulation';
  compare.disabled=start>total;
 }
 function changed(next){
  rows=next;
  active=rows.length>0;
  message.textContent='';
  list.replaceChildren(...rows.map(row=>{
   const li=host.ownerDocument.createElement('li');
   li.textContent=`${row.start}–${row.end} m · ${covers.get(row.cover)}`+
    (row.surface==='unknown'?'':' · '+surfaces.get(row.surface))+
    (row.grade===null?'':` · ${row.rise} m (${row.grade.toLocaleString('fr-FR',{maximumFractionDigits:1})} %)`);
   return li;
  }));
  end.value=rise.value='';
  refresh();
  repaint();
 }
 get('[data-add]').onclick=()=>{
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
  update(pose,visible){
   panel.hidden=!visible;
   if(!visible)return;
   const length=Math.round(terrainLength(pose));
   panel.hidden=!Number.isFinite(length)||length<1;
   if(length!==total){total=length;refresh();}
  },
  remove:()=>panel.remove()
 };
}
