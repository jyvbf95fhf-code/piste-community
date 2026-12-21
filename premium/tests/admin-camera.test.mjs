import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraPanel,mountCameraPanel} from '../src/admin-camera.mjs';
const m={user_id:'11111111-1234-1234-1234-123456789012',display_name:'Test',account_status:'active'};
test('camera access is per member and separate from Premium',()=>{
 assert.match(cameraPanel(m,true),/data-eligible="true"/);
 assert.match(cameraPanel(m,false),/Offrez Premium/);
 assert.equal(cameraPanel({...m,admin_role:'owner_admin'},true),'');
 assert.equal(cameraPanel({...m,qa:true},true),'');
 assert.match(cameraPanel({...m,account_status:'suspended'},true),/data-eligible="false"/);
});
test('the owner confirms a single member and can reverse the grant',async t=>{
 let approve=false,granted=false,button;
 const calls=[];
 const slot={append(b){button=b;}};
 const panel={isConnected:true,querySelector:()=>slot,dataset:{name:'Test',eligible:'true',cameraMember:m.user_id}};
 const client={rpc:async(name,p)=>{
  calls.push([name,p.p_member,p.p_enabled]);
  if(p.p_enabled!==null)granted=p.p_enabled;
  return {data:granted};
 }};
 const old=[globalThis.window,globalThis.document];
 t.after(()=>{[globalThis.window,globalThis.document]=old;});
 globalThis.document={createElement:()=>({})};
 globalThis.window={confirm:()=>approve};
 await mountCameraPanel({querySelector:()=>panel},client,'owner',()=> 'owner');
 assert.match(button.textContent,/Autoriser/);
 button.onclick();assert.equal(calls.length,1);
 approve=true;button.onclick();await Promise.resolve();
 assert.match(button.textContent,/Retirer/);
 button.onclick();await Promise.resolve();
 assert.deepEqual(calls,[null,true,false].map(v=>['v2_video_pilot_access',m.user_id,v]));
});
