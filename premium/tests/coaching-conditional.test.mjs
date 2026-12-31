import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {coachingInboxFixture,gmail,icloud} from './fixtures/coaching-inbox-db.mjs';
import {createCoachingRemoteTransport} from '../src/coaching-remote-transport.mjs';
import {createAssistAudio} from '../src/coaching-assistance-ui.mjs';
import {defaults} from '../src/coaching-assistance.mjs';
import {example,report} from '../src/admin-health.mjs';

test('La liste et les lectures valident toujours les droits et la révision en base',async t=>{
 const f=await coachingInboxFixture({conditionalReads:true});
 t.after(()=>f.db.close());
 await f.db.exec(await readFile(new URL('../supabase/migrations/20261231010000_coaching_conditional_reads.sql',import.meta.url),'utf8'));
 const id=await f.create();
 let uid=gmail;
 const wire=[],client={auth:{getSession:async()=>({data:{session:{user:{id:uid},access_token:uid}}})}};
 const request=async(_,init)=>{
  const response=await f.handler(new Request('https://qa.invalid',init));
  wire.push(await response.clone().json());
  return response;
 };
 const transport=createCoachingRemoteTransport({client,sessionId:id,request});
 const first=await transport.getProjection();
 assert.equal(first.projection.id,id);
 assert.deepEqual((await transport.getProjection()).projection,first.projection);
 assert.equal(wire.at(-1).unchanged,true);
 const key=wire.at(-1).revisions[0].tag;
 await f.db.query("update coaching_remote_sessions set state=jsonb_set(state,'{search,phase}',to_jsonb('ARCHIVED'::text)) where id=$1",[id]);
 const list=()=>transport.call({operation:'list'});
 const rows=await list();
 assert.notEqual(wire.at(-1).revisions[0].tag,key);
 assert.equal(rows.sessions[0].phase,'ARCHIVED');
 const copy=structuredClone(rows);rows.sessions[0].phase='LEFT';
 assert.deepEqual(await list(),copy);
 assert.equal(wire.at(-1).sessions.length,0);
 assert.equal((await transport.getProjection()).projection.phase,'ARCHIVED');
 uid=icloud;
 assert.deepEqual((await list()).sessions,[]);
 await assert.rejects(transport.getProjection(),{status:403});
 uid=gmail;
 assert.deepEqual(await list(),copy);
 await f.db.query("update coaching_remote_sessions set state=jsonb_set(state,'{members}','[]'::jsonb) where id=$1",[id]);
 assert.deepEqual((await list()).sessions,[]);
 await assert.rejects(transport.getProjection(),{status:403});
 await f.db.exec('set role authenticated');
 await assert.rejects(f.db.query("select coaching_conditional_read_v1($1,null,'{}')",[gmail]),/permission denied/);
});
test('Le conducteur voit le retard sans entendre une consigne périmée',async t=>{
 const now=Date.now();t.mock.method(Date,'now',()=>now);
 const old=globalThis.Audio;let count=0;
 globalThis.Audio=class {play(){count++;return Promise.resolve()}pause(){}};
 const audio=createAssistAudio();
 t.after(()=>{audio.close();globalThis.Audio=old});
 const p={id:'a',role:'driver',assistance:defaults,phase:'SEARCH_RUNNING',trackingState:'active'};
 const update=age=>audio.update({...p,assistSignal:{time:now-age,type:'out'}});
 update(10001);assert.equal(count,0);assert.match(audio.status().message,/trop ancienne/);
 update(500);await Promise.resolve();assert.equal(count,1);assert.equal(audio.status(),null);
 audio.update({...p,trackingState:'paused'});assert.equal(audio.status(),null);
});
test('Administration · la dernière transmission rapide ne masque pas une position périmée',()=>{
 const h=example('ok'),now=h.at;
 const row={...h.gps[0],active:true,lastLag:1000,errors:0,avg:1000,max:1000,pending:0};
 for(const [age,level] of [[5,'ok'],[45,'warn'],[90,'unknown']]){
  h.gps=[{...row,at:now-age*1000}];
  const result=report(h,now);assert.equal(result.gps[0].level,level);assert.match(result.gps[0].value,/Dernier point/);
 }
});
test('Restriction 402 · aucune suppression du lot GPS et aucun accusé inventé',async()=>{
 const batch={kind:'search',batchId:'test',points:[{sequence:1}]};
 let ack=0,calls=0;
 const queue={sessionId:'s',ownerId:'u',listPending:async()=>[batch],acknowledge:async()=>ack++};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'u'},access_token:'test'}}})}};
 const request=async()=>++calls===1?Response.json({projection:{id:'s',phase:'SEARCH_RUNNING',version:1}}):new Response('quota',{status:402});
 const transport=createCoachingRemoteTransport({client,queue,sessionId:'s',request});
 await transport.getProjection();
 await assert.rejects(transport.flush(true),e=>e.status===402&&e.message.includes('restreint'));
 assert.equal(ack,0);assert.equal(calls,2);
});
