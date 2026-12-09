export function mountTrackAvoidZones({map,L,controls,zones,onChange}){
 const start=controls.querySelector('[data-editor-zone-start]');
 const remove=controls.querySelector('[data-editor-zone-remove]');
 const prompt=controls.parentElement.querySelector('[data-editor-zone-prompt]');
 if(!start||!remove||!prompt)return null;

 const cancel=prompt.querySelector('[data-editor-zone-cancel]');
 const status=prompt.querySelector('[role="status"]');
 const pane='pisteAvoidZones';
 const overlay=map.createPane(pane);
 overlay.style.zIndex='370';
 overlay.style.pointerEvents='none';
 const layer=L.layerGroup().addTo(map);
 const style={pane,interactive:false,color:'#9b4500',weight:2.5,dashArray:'6 4',fillColor:'#ffb53b',fillOpacity:.27};
 let drawing=false;
 let firstCorner=null;

 function draw(){
  layer.clearLayers();
  for(const bounds of zones)L.rectangle(bounds,style).addTo(layer);
  if(firstCorner)L.circleMarker(firstCorner,{...style,radius:5,dashArray:null,fillOpacity:1}).addTo(layer);
  remove.hidden=zones.length===0;
 }
 function stop(){
  drawing=false;
  firstCorner=null;
  prompt.hidden=true;
  draw();
 }
 start.onclick=()=>{
  drawing=true;
  firstCorner=null;
  start.closest('details').open=false;
  prompt.hidden=false;
  status.textContent='Zone à éviter · touchez le premier coin.';
  draw();
 };
 cancel.onclick=stop;
 remove.onclick=()=>{
  zones=zones.slice(0,-1);
  onChange(zones);
  draw();
 };
 draw();
 return {
  place(latlng){
   if(!drawing)return false;
   const corner=[latlng.lat,latlng.lng];
   if(!firstCorner){
    firstCorner=corner;
    status.textContent='Touchez le coin opposé.';
    draw();
   }else if(corner[0]!==firstCorner[0]&&corner[1]!==firstCorner[1]){
    zones=[...zones,[firstCorner,corner]];
    onChange(zones);
    stop();
   }
   return true;
  },
  dispose(){
   start.onclick=null;
   cancel.onclick=null;
   remove.onclick=null;
   prompt.hidden=true;
   layer.remove();
  }
 };
}
