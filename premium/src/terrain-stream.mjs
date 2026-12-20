export function removeSplit(state){
 if(!state.pane)return;
 state.pane.remove();
 state.pane=null;
 document.body.classList.remove('terrain-video');
 document.body.style.removeProperty('--terrain-video-size');
 window.dispatchEvent(new Event('resize'));
}

export function splitVideo(state,onClose){
 if(state.pane)return;
 const pane=document.createElement('section');
 pane.className='terrain-stream';
 pane.setAttribute('aria-label','Vidéo en direct');
 const control=(name,action)=>{
  const b=document.createElement('button');
  b.type='button'; b.textContent=name; b.addEventListener('click',action);
  pane.append(b);return b;
 };
 const toggle=()=>{
  const full=pane.classList.toggle('stream-large');
  expand.textContent=full?'Voir la carte':'Agrandir';
 };
 const expand=control('Agrandir',toggle);
 control('Fermer la vidéo',onClose);
 const handle=document.createElement('input');
 handle.type='range';handle.min='30';handle.max='70';handle.value='50';
 handle.setAttribute('aria-label','Part de la vidéo en pourcentage');
 handle.oninput=()=>document.body.style.setProperty('--terrain-video-size',handle.value+'%');
 let last=0;
 state.media.addEventListener('click',()=>{
  const now=Date.now();
  if(now-last<350){toggle();last=0;}else last=now;
 });
 pane.append(state.media,handle);
 document.body.append(pane);
 state.pane=pane;
 document.body.classList.add('terrain-video');
 window.dispatchEvent(new Event('resize'));
}

