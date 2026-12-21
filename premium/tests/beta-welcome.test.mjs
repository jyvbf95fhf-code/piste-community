import test from 'node:test';import assert from 'node:assert/strict';
const api=await import('../src/beta-welcome.mjs').catch(()=>({}));
test('beta notice clearly discloses possible errors and the guide covers existing features without granting access',()=>{assert.equal(typeof api.BetaNotice,'function');assert.match(api.BetaNotice(),/Bêta terrain/);assert.match(api.BetaNotice(),/erreurs|interruptions/);const html=api.BetaGuide();for(const name of ['chiens','tracé','OPS','Coaching','Live','pistes','Communauté','JUMOLF','Science'])assert.ok(html.includes(name),name);assert.match(html,/Premium/);assert.match(html,/GPS/);assert.match(html,/autorisation/);assert.doesNotMatch(html,/iframe|autoplay|geolocation|data-admin/);});
test('only eligible accounts see welcome, dismissal follows account across devices',async()=>{
 let owner='old';
 const pending=new Set(['new']);
 const device=()=>api.createBetaWelcome({getOwnerId:()=>owner,request:async(id,close)=>{
  if(close)pending.delete(id);
  return pending.has(id);
 }});
 const first=device();
 assert.equal(first.visible(),false);
 await Promise.resolve();
 assert.equal(first.visible(),false);
 owner='new';
 await first.refresh();
 assert.equal(first.visible(),true);
 assert.equal(first.dismiss('old'),false);
 assert.equal(first.dismiss(owner),true);
 assert.equal(first.visible(),false);
 const second=device();
 await second.refresh();
 assert.equal(second.visible(),false);
 assert.match(api.BetaGuide({page:true}),/Votre première piste/);
});
test('failed check stays hidden and offline dismissal retries on next visit',async()=>{
 const saved=new Map(),storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
 let online=false,closed=false;
 const device=()=>api.createBetaWelcome({storage,getOwnerId:()=> 'a',request:async(id,close)=>{
  if(!online)throw Error('offline');
  if(close)closed=true;
  return !closed;
 }});
 const c=device();
 assert.equal(c.visible(),false);
 await Promise.resolve();
 online=true;
 await c.refresh();
 online=false;
 assert.equal(c.dismiss('a'),true);
 await Promise.resolve();
 online=true;
 const next=device();
 await next.refresh();
 assert.equal(closed,true);
 assert.equal(next.visible(),false);
});
test('late response after account switch cannot display guide for other user',async()=>{
 let owner='a',shows=0;
 const c=api.createBetaWelcome({storage:{getItem(){throw Error();},setItem(){throw Error();}},getOwnerId:()=>owner,request:async id=>id==='a',onShow:()=>shows++});
 const check=c.refresh();
 owner='b';
 await check;
 assert.equal(shows,0);
 assert.equal(c.visible(),false);
 owner='a';
 assert.equal(c.visible(),true);
 assert.equal(c.dismiss('a'),true);
});
