import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdminController} from '../src/admin-controller.mjs';
import {createRemoteAdminStore} from '../src/admin-remote-store.mjs';
import {resolveAdminRoute} from '../src/admin-routes.mjs';
const actor=()=>({user_id:'owner',assurance:'supabase-auth',permissions:{admin:true},admin_role:'owner_admin'});
const who={user_id:'one',display_name:'Élodie <test>',email:'friend@example.invalid',account_status:'active',premium_entitlement:{expires_at:new Date(Date.now()+86400000).toISOString()}};
const data={member_management_version:2,gift_codes_version:1,account_deletion_version:1,members:[actor(),who],codes:[],audit:[],summary:{members:1,premium:1}};
async function setup(){
 const calls=[];
 const store=createRemoteAdminStore({actor,call:async b=>{calls.push(b);return b.operation==='admin-snapshot'?data:{revealed_code:'SAMPLE-ONLY'};}});
 await store.refresh('/admin');
 return {calls,store,admin:createAdminController({store,actor})};
}
test('Real console shows expiry, member search and protected owner',async()=>{
 const {admin}=await setup();
 assert.match(admin.screen('/admin'),/Fin de l’accès Premium/);
 assert.match(admin.screen('/admin/members?query=friend'),/Élodie &lt;test&gt;/);
 assert.doesNotMatch(admin.screen('/admin/members?filter=free'),/Élodie/);
 assert.doesNotMatch(admin.screen('/admin/member/owner'),/data-admin-form/);
 const sheet=admin.screen('/admin/member/one');
 for(const action of ['gift-premium','assign-scientific-role','set-admin-role','delete-account'])assert.match(sheet,new RegExp('data-admin-form="'+action+'"'));
 assert.match(sheet,/name="giftDuration"/);
 assert.ok(sheet.indexOf('gift-premium')<sheet.indexOf('suspend-account'));
});
test('Code history pagination, single reveal and simulated copy',async()=>{
 const {admin,calls,store}=await setup();
 const route=resolveAdminRoute('/admin/codes?page=2&historyPage=1');
 admin.screen(route);await store.refresh('/admin/codes?page=2&historyPage=1');
 assert.equal(calls.findLast(c=>c.operation==="admin-snapshot").codesPage,2);assert.equal(calls.findLast(c=>c.operation==="admin-snapshot").codesHistoryPage,1);
 assert.match(admin.screen(route),/name="duration"/);
 await admin.perform('create-code',{requestId:'test',duration:'1_month',confirmed:true,max_uses:1});
 assert.match(admin.screen(route),/SAMPLE-ONLY/);
 let selected=false;
 const input={focus(){},select(){selected=true;},value:'SAMPLE-ONLY'};
 admin.handleClick({preventDefault(){},target:{closest:()=>({parentElement:{querySelector:()=>input}})}});
 assert.equal(selected,true);
 assert.doesNotMatch(admin.screen('/admin'),/SAMPLE-ONLY/);
});
test('Member without owner rights cannot open console or create a gift',()=>{
 const unauth=()=>({...actor(),admin_role:'admin'});
 const store=createRemoteAdminStore({actor:unauth,call:async()=>assert.fail()});
 const admin=createAdminController({store,actor:unauth});
 assert.match(admin.screen('/admin'),/Accès restreint/);
 assert.throws(()=>admin.perform('create-code',{}),/forbidden/);
});