import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldRank,progress,rankTitle} from '../src/field-ranks.mjs';
import {identityBadge,portrait,rankProgress,safePhoto} from '../src/field-identity.mjs';
import handler from '../api/field-ranks.mjs';

test('Progression indépendante des droits Premium',()=>{
 assert.deepEqual([0,19,20,49,50,99,100,249,250,499,500].map(n=>fieldRank(n,false)),[0,0,2,2,3,3,4,4,5,5,6]);
 assert.equal(fieldRank(0,true),1);
 assert.equal(rankTitle(2,true),'Premium Élite');
 assert.equal(rankTitle(2,false),'Élite');
 assert.equal(progress(37).left,13);
 assert.equal(progress(500),null);
 assert.match(rankProgress({rank:6,count:4,preview:true}),/compteur réel inchangé/);
});
test('Portrait masqué, repli sur les initiales et contrôle des images',()=>{
 assert.equal(portrait('id','Traceur — masqué'),'');
 assert.match(portrait(null,'Jean Martin'),/>JM</);
 assert.equal(safePhoto('javascript:alert(1)'),false);
 assert.doesNotMatch(portrait(null,'<script>'),/<script>/);
});
test('Seuls le compte et ses amis ont un profil, seul le compte reçoit un total',async t=>{
 const me='00000000-0000-4000-8000-000000000001',friend='00000000-0000-4000-8000-000000000002';
 const old=process.env.SUPABASE_V2_SERVICE_ROLE_KEY;
 t.after(()=>{if(old===undefined)delete process.env.SUPABASE_V2_SERVICE_ROLE_KEY;else process.env.SUPABASE_V2_SERVICE_ROLE_KEY=old});
 process.env.SUPABASE_V2_SERVICE_ROLE_KEY='fake';
 t.mock.method(globalThis,'fetch',async url=>{
  const u=new URL(url);
  if(u.pathname==='/auth/v1/user')return Response.json({id:me});
  if(u.pathname.includes('/admin/users/'))return Response.json({id:friend});
  if(u.pathname.endsWith('community_friendships'))return Response.json([{user_low:me,user_high:friend}]);
  if(u.pathname.endsWith('coaching_remote_users'))return Response.json([me,friend].map(id=>({id,enabled:true,display_name:'Test'})));
  if(u.pathname.endsWith('v2_premium_code_entitlement'))return Response.json(null);
  assert.match(u.searchParams.get('select'),/^id,driver:/);
  assert.ok(u.search.includes('finished'));
  return Response.json([{id:'one',driver:me,actor:me},{id:'one',driver:me,actor:me},{id:'two',driver:me,actor:friend}]);
 });
 const res={setHeader(){},status(s){this.code=s;return this},json(body){return body}};
 await handler({method:'POST',headers:{}},res);
 assert.equal(res.code,401);
 const data=await handler({method:'POST',headers:{authorization:'Bearer test'},body:{}},res);
 assert.equal(data.items.length,2);
 assert.equal(data.items.find(p=>p.id===me).count,2);
 assert.equal(data.items.find(p=>p.id===friend).count,undefined);
});

test('Créateur PISTE est distinct de Légende et exige un identifiant vérifié',()=>{
 const p={id:'account',rank:6,creator:true};
 const badge=identityBadge(p,p.id);
 assert.equal(badge.title,'Créateur PISTE');
 assert.match(badge.icon,/<svg /);
 assert.equal(identityBadge(p,'').title,'Légende');
 assert.equal(identityBadge(p,'other').title,'Légende');
 assert.equal(identityBadge({...p,creator:false},p.id).title,'Légende');
 assert.equal(fieldRank(10000,true),6);
 assert.equal(identityBadge({...p,rank:0},p.id).title,'Créateur PISTE');
});
