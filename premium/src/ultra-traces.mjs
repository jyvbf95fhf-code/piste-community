// Decorations only. The Leaflet path remains the sole interactive geometry.
const key='piste-v2-trace-style';
let selection;
export function normalizeTraceStyle(value){
 return ['classic','hd','ultra'].includes(value)?value:'hd';
}
export function traceStyle(){
 if(selection===undefined){
  try{selection=normalizeTraceStyle(globalThis.localStorage?.getItem(key));}catch{selection='hd';}
 }
 return selection;
}
function applyStyle(){
 const classes=document.documentElement.classList;
 classes.toggle('piste-ultra',traceStyle()==='ultra');
 classes.toggle('piste-hd',traceStyle()==='hd');
}
export function chooseTraceStyle(value){
 selection=normalizeTraceStyle(value);
 applyStyle();
 try{localStorage.setItem(key,selection);return true;}catch{return false;}
}
const vivid={'#87e7d7':'#00e5ff','#62c6e5':'#00e5ff','#38bdf8':'#00e5ff','#36c9f4':'#00e5ff','#ff922b':'#ff960e','#ff405d':'#ff3359','#ef635c':'#ff475f','#63ff70':'#50ff83'};
function svg(name,attrs){
 const node=document.createElementNS('http://www.w3.org/2000/svg',name);
 for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
 return node;
}
// Use only already clipped, projected pixels. Do not join distinct GPS segments.
export function chevrons(parts){
 let d='',count=0;
 for(const part of parts||[]){
  let next=92;
  for(let i=1;i<part.length;i++){
   const a=part[i-1],b=part[i],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
   if(!len)continue;
   const u=dx/len,v=dy/len;
   while(next<=len){
    const x=a.x+next*u,y=a.y+next*v;
    const pt=(s,t)=>Math.round(x+u*s-v*t)+' '+Math.round(y+v*s+u*t);
    d+='M'+pt(-4,-5)+'L'+pt(2,0)+'L'+pt(-4,5);
    if(++count===10)return d;
    next+=175;
   }
   next-=len;
  }
 }
 return d;
}
function decorate(line,style){
 const ultra=style==='ultra';
 const path=line.getElement?.();
 if(!path?.parentNode||path.tagName!=='path')return;
 const {color,weight,dashArray,pisteTrace}=line.options;
 const tiny=pisteTrace==='mini',ink=vivid[color]||color;
 const width=tiny?3.5:Math.max(5,weight+1);
 const group=svg('g',{'pointer-events':'none','aria-hidden':'true','class':style+'-ribbon',fill:'none','stroke-linejoin':'round','stroke-linecap':'round'});
 const stroke=(c,w,opacity)=>svg('path',{stroke:c,'stroke-width':w,opacity,...(dashArray?{'stroke-dasharray':dashArray}:{})});
 const paths=[stroke(ink,width+(ultra?(tiny?4:10):4),ultra ? .19:.12),stroke('#03131e',width+(ultra?2.6:2),.88),stroke(ink,width,1)];
 const core=stroke('#fff',tiny||!ultra?1:1.75,ultra ? .85:.45);
 const arrows=ultra&&!tiny&&!dashArray?stroke('#fff',2.6,1):null;
 group.append(...paths);
 // Keep the original stroke for hit testing, beneath the non-interactive highlight.
 const top=svg('g',{'pointer-events':'none','aria-hidden':'true',fill:'none','stroke-linejoin':'round','stroke-linecap':'round'});
 top.append(core);if(arrows)top.append(arrows);
 const paint=()=>{
  const d=path.getAttribute('d')||'';
  for(const node of [...paths,core])node.setAttribute('d',d);
  if(arrows)arrows.setAttribute('d',chevrons(line._parts));
 };
 paint();
 path.before(group);path.after(top);
 path.classList.add('ultra-ink');
 path.style.setProperty('--trace-color',ink);
 const observer=new MutationObserver(paint);
 observer.observe(path,{attributes:true,attributeFilter:['d']});
 line.once('remove',()=>{
  observer.disconnect();group.remove();top.remove();
  path.classList.remove('ultra-ink');path.style.removeProperty('--trace-color');
 });
}
const installed=new WeakSet();
export function installUltra(L){
 if(!L?.Map?.addInitHook||installed.has(L.Map))return;
 installed.add(L.Map);
 applyStyle();
 L.Map.addInitHook(function(){
  this.on('layeradd',({layer})=>{
   const style=traceStyle();
   if(style==='classic')return;
   if(layer.options?.pisteTrace)decorate(layer,style);
   if(layer instanceof L.TileLayer&&/ORTHOIMAGERY|World_Imagery/i.test(layer._url||''))layer.getContainer()?.classList.add('ultra-aerial');
  });
 });
}
