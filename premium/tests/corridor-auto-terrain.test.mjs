import test from 'node:test';
import assert from 'node:assert/strict';
import {detectTerrain} from '../src/corridor-auto-terrain.mjs';

const pt=m=>({latitude:48.001234+m/111195,longitude:7.005678,timestamp:1760000000000+m*1000});
const pose={segments:[Array.from({length:401},(_,i)=>pt(i))]};
function ring(a,b,x=0){
 const {longitude:l,latitude:y}=pt(a),h=pt(b).latitude;
 return [[l+x-.00005,y],[l+x+.00005,y],[l+x+.00005,h],[l+x-.00005,h],[l+x-.00005,y]];
}
const poly=(coordinates,properties={})=>({geometry:{type:'Polygon',coordinates},properties});
const forest=poly([ring(0,200),ring(100,150)],{nature:'Forêt fermée de feuillus'});
const fields=[poly([ring(200,300)],{code_group:'18'})];
const buildings=[.00015,.00025,.00035].map(x=>poly([ring(335,365,x)]));
const reply=(features,more={})=>Response.json({type:'FeatureCollection',features,...more});
function load(vegetation=[forest],built=buildings,land=fields){
 return async url=>url.includes('vegetation')?reply(vegetation):url.includes('batiment')?reply(built):reply(land);
}
test('Détection par zone arrondie, sans coordonnées du tracé ni identifiants',async()=>{
 const requests=[];
 const r=await detectTerrain(pose,{fetcher:async(url,opts)=>{
  requests.push(url);
  const u=new URL(url);
  assert.equal(u.origin,'https://data.geopf.fr');
  assert.equal(opts.credentials,'omit');
  assert.equal(opts.referrerPolicy,'no-referrer');
  assert.doesNotMatch(url,/005678|001234|1760000000/);
  assert.match(u.searchParams.get('BBOX'),/^7\.00,48\.00,7\.01,48\.01,/);
  return load()(url);
 }});
 assert.equal(requests.length,3);
 assert.deepEqual(r.rows.slice(0,4).map(x=>[x.cover,x.end]),[['forest',100],['unknown',150],['forest',200],['open',300]]);
 assert.ok(r.rows.some(x=>x.cover==='urban'));
 assert.equal(r.rows.at(-1).end,400);
});
test('Aucune preuve, immeuble isolé ou cultures non identifiées : terrain inconnu',async()=>{
 const r=await detectTerrain(pose,{fetcher:load([],[buildings[0]],[poly([ring(0,400)],{code_group:'99'})])});
 assert.equal(r.rows.length,0);
});
test('MultiPolygone, couverture partielle, lot tronqué et coupure GPS',async()=>{
 const multi={geometry:{type:'MultiPolygon',coordinates:[[ring(-10,110)],[ring(290,410)]]},properties:{nature:'Lande ligneuse'}};
 const r=await detectTerrain({segments:[[pt(0),pt(100)],[pt(300),pt(400)]]},{fetcher:async url=>{
  if(url.includes('batiment'))throw Error();
  if(url.includes('vegetation'))return reply([multi]);
  return reply(fields,{numberMatched:2000});
 }});
 assert.equal(r.partial,true);
 assert.deepEqual(r.rows.map(x=>[x.cover,x.end]),[['mixed',200]]);
});
test('Pas de requête si la zone est excessive ou la détection annulée',async()=>{
 let calls=0;
 const fetcher=()=>{calls++;return reply([]);};
 await assert.rejects(detectTerrain({segments:[[pt(0),pt(15000)]]},{fetcher}));
 await assert.rejects(detectTerrain(pose,{fetcher,signal:AbortSignal.abort()}));
 assert.equal(calls,0);
});

import {terrainPanel} from '../src/corridor-terrain-panel.mjs';
function ui(){
 const fields=new Map();
 const createElement=()=>({setAttribute(){},append(child){this.child=child;},replaceChildren(...nodes){this.nodes=nodes;},
  remove(){},querySelector:field});
 function field(name){
  if(!fields.has(name))fields.set(name,createElement());
  return fields.get(name);
 }
 const host={ownerDocument:{createElement},append(panel){this.panel=panel;}};
 let allowed=true;
 const panel=terrainPanel({querySelector:()=>host},()=>{},()=>allowed);
 panel.update(pose,true);
 return {field,panel,revoke(){allowed=false;}};
}
test('Détection sur demande seulement, puis correction, comparaison et effacement',async t=>{
 const fetcher=t.mock.method(globalThis,'fetch',load());
 const {panel,field}=ui();
 assert.equal(fetcher.mock.callCount(),0);
 await field('[data-detect]').onclick();
 assert.equal(fetcher.mock.callCount(),3);
 assert.equal(panel.profile()[0].cover,'forest');
 const select=field('ol').nodes[0].child;
 select.value='open';select.onchange();
 assert.equal(panel.profile()[0].cover,'open');
 field('[data-compare]').onclick();assert.equal(panel.profile(),null);
 field('[data-compare]').onclick();assert.equal(panel.profile()[0].cover,'open');
 field('[data-clear]').onclick();assert.equal(panel.profile(),null);
 assert.equal(fetcher.mock.callCount(),3);
 panel.remove();
});
test('En cas de panne, aucun profil fabriqué et la saisie manuelle reste disponible',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('offline');});
 const {field,panel}=ui();
 await field('[data-detect]').onclick();
 assert.equal(panel.profile(),null);
 assert.match(field('[role=status]').textContent,/indisponible/);
 assert.equal(field('[data-add]').disabled,false);
});
test('Une réponse tardive ne traverse pas une fermeture ou une perte de droits',async t=>{
 let release;
 const pending=new Promise(resolve=>{release=resolve;});
 const fetcher=t.mock.method(globalThis,'fetch',async url=>{await pending;return load()(url);});
 const a=ui(),b=ui(),c=ui();
 c.revoke();
 await c.field('[data-detect]').onclick();
 assert.equal(fetcher.mock.callCount(),0);
 const jobs=[a,b].map(x=>x.field('[data-detect]').onclick());
 b.revoke();a.panel.remove();
 release();await Promise.all(jobs);
 assert.equal(a.panel.profile(),null);
 assert.equal(b.panel.profile(),null);
});
test('10 km rectilignes : deux zones maximum, bâtiments dédupliqués',async()=>{
 const long={segments:[Array.from({length:5001},(_,i)=>pt(i*2))]};
 const seen=[];
 const r=await detectTerrain(long,{fetcher:async url=>{
  seen.push(new URL(url).searchParams.get('BBOX'));
  return reply(url.includes('batiment')?buildings.slice(0,2).map((b,i)=>({...b,id:'b'+i})):[]);
 }});
 assert.equal(seen.length,6);
 assert.equal(new Set(seen).size,2);
 assert.deepEqual(r.rows,[]);
});
test('Boucle fragmentée : plus de 64 portions, longueurs conservées',async()=>{
 const path={segments:[Array.from({length:1001},(_,i)=>pt(i))]};
 const veg=Array.from({length:40},(_,i)=>poly([ring(i*20,i*20+10)],{nature:'Bois'}));
 const r=await detectTerrain(path,{fetcher:load(veg,[],[])});
 assert.equal(r.rows.length,80);
 assert.equal(r.rows.at(-1).end,1000);
});
test('Une couche bloquée ne fait pas perdre les deux autres',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const result=detectTerrain(pose,{fetcher:async (url,{signal})=>{
  if(url.includes('batiment'))return new Promise((ok,fail)=>signal.addEventListener('abort',()=>fail(Error('timeout'))));
  return load()(url);
 }});
 t.mock.timers.tick(8501);
 const r=await result;
 assert.equal(r.partial,true);
 assert.ok(r.rows.some(row=>row.cover==='forest'));
});
