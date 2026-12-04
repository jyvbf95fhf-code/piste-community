import {matchesLiveViewer} from './coaching-video-pilot.mjs';

const owners=new WeakMap();
const mapData=['data-gps-pose','data-gps-events','data-gps-planned','data-gps-reference'];

function syncAttributes(current,next,preservedName){
 for(const name of current.getAttributeNames())if(name!==preservedName&&!next.hasAttribute(name))current.removeAttribute(name);
 for(const {name,value} of next.attributes)if(name!==preservedName&&current.getAttribute(name)!==value)current.setAttribute(name,value);
}

function syncMap(current,next){
 syncAttributes(current,next,'data-gps-base');
 const element=current.querySelector('[data-gps-map]');
 const nextElement=next.querySelector('[data-gps-map]');
 for(const name of mapData){
  const value=nextElement.getAttribute(name);
  if(value===null)element.removeAttribute(name);
  else if(element.getAttribute(name)!==value)element.setAttribute(name,value);
 }
}

export function retainLiveScreen(root,markup,ownerId){
 const sameOwner=owners.get(root)===ownerId;
 owners.set(root,ownerId);
 if(!ownerId||!sameOwner||!markup.includes('data-live-view-session='))return false;
 const currentView=root.querySelector('[data-live-view-session]');
 if(!currentView?.dataset.liveViewSession)return false;
 const template=root.ownerDocument.createElement('template');
 template.innerHTML=markup;
 const nextRoot=template.content;
 const nextView=nextRoot.querySelector('[data-live-view-session]');
 if(currentView.dataset.liveViewSession!==nextView?.dataset.liveViewSession||currentView.dataset.liveRole!==nextView.dataset.liveRole)return false;

 const currentMap=currentView.querySelector('[data-real-map-reader][data-map-has-geometry]');
 const nextMap=nextView.querySelector('[data-real-map-reader][data-map-has-geometry]');
 const currentVideo=currentView.querySelector('[data-coaching-video="viewer"]');
 const nextVideo=nextView.querySelector('[data-coaching-video="viewer"]');
 const anchors=[];
 if(currentMap?.querySelector('[data-gps-map]')&&nextMap?.querySelector('[data-gps-map]')&&
  ['gpsKind','gpsFollowSession','gpsCorridorAllowed'].every(key=>currentMap.dataset[key]===nextMap.dataset[key])){
  anchors.push([currentMap,nextMap,syncMap]);
 }
 if(currentVideo&&nextVideo&&matchesLiveViewer(currentVideo,nextVideo,ownerId))anchors.push([currentVideo,nextVideo,()=>{}]);
 if(!anchors.length)return false;

 // Match both paths before touching the DOM. Moving an ancestor would detach its map or video.
 const retained=new Map([[nextRoot,{current:root}]]);
 for(const [anchor,nextAnchor,update] of anchors){
  retained.set(nextAnchor,{current:anchor,update});
  let current=anchor.parentNode,next=nextAnchor.parentNode;
  while(current!==root&&next!==nextRoot){
   if(current.tagName!==next.tagName||retained.has(next)&&retained.get(next).current!==current)return false;
   retained.set(next,{current});
   current=current.parentNode;
   next=next.parentNode;
  }
  if(current!==root||next!==nextRoot)return false;
 }
 for(const [next,{current,update}] of retained){
  if(update)continue;
  const children=Array.from(next.childNodes).flatMap(node=>retained.has(node)?[retained.get(node).current]:[]);
  if(children.some(node=>node.parentNode!==current)||new Set(children).size!==children.length)return false;
  const existing=Array.from(current.childNodes).filter(node=>children.includes(node));
  if(children.some((node,index)=>node!==existing[index]))return false;
 }

 for(const [next,{current,update}] of retained){
  if(update){update(current,next);continue;}
  const incoming=Array.from(next.childNodes);
  const keep=new Set(incoming.flatMap(node=>retained.has(node)?[retained.get(node).current]:[]));
  for(const node of Array.from(current.childNodes))if(!keep.has(node))node.remove();
  let cursor=current.firstChild;
  for(const node of incoming){
   if(retained.has(node))cursor=retained.get(node).current.nextSibling;
   else current.insertBefore(node,cursor);
  }
  if(current!==root)syncAttributes(current,next);
 }
 return true;
}
