// Only for view updates. GPS watches and durable sync have separate lifecycles.
export function createScreenTimer(doc=document,clock=globalThis){
 let task=null,handle=null;
 function pause(){
  if(handle!==null)clock.clearInterval(handle);
  handle=null;
 }
 function stop(){pause();task=null;}
 function tick(){
  if(!task?.node.isConnected){stop();return;}
  if(doc.hidden){pause();return;}
  task.update();
 }
 function resume(){
  if(!task||doc.hidden||handle!==null)return;
  handle=clock.setInterval(tick,task.interval);
  tick();
 }
 doc.addEventListener('visibilitychange',()=>doc.hidden?pause():resume());
 return {stop,start(node,update,interval=1000){
  stop();task={node,update,interval};resume();
 }};
}
