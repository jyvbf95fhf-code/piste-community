import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
test('offline shell ignores APIs, mutations, tokens and external endpoints',async()=>{const events={},self={location:{origin:'https://app.test'},addEventListener:(name,fn)=>events[name]=fn};vm.runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{self,URL,Response});for(const request of [{method:'GET',mode:'navigate',url:'https://app.test/shared-track.html'},{method:'POST',url:'https://app.test/src/x.mjs'},{method:'GET',url:'https://app.test/api/route'},{method:'GET',url:'https://other.test/x'},{method:'GET',url:'https://app.test/?access_token=x'}]){let handled=false;events.fetch({request,respondWith(){handled=true}});assert.equal(handled,false);}assert.equal(typeof events.message,'function');});

test('precached photographs remain readable without network while API responses stay excluded',async()=>{
 const events={},origin='https://app.test',self={location:{origin},addEventListener:(name,fn)=>events[name]=fn};
 const source=readFileSync(new URL('../sw.js',import.meta.url),'utf8'),manifest=JSON.parse(readFileSync(new URL('../offline-assets.json',import.meta.url),'utf8'));
 const photos=manifest.files.filter(url=>/\.(webp|jpe?g)$/.test(url));assert.ok(photos.length>0);
 const cache={match:async request=>new Response('cached photograph')};
 vm.runInNewContext(source,{self,URL,Response,caches:{open:async()=>cache},fetch:async()=>{throw Error('offline');}});
 for(const pathname of [...photos,'/src/assets/test.jpeg']){let response;events.fetch({request:{method:'GET',mode:'cors',url:origin+pathname},respondWith(value){response=value;}});assert.ok(response,'must serve static photo '+pathname);assert.equal(await (await response).text(),'cached photograph');}
});

test('the waiting worker returns its own release notes without activating',()=>{
 const handlers={};
 const self={addEventListener(name,handler){handlers[name]=handler;}};
 vm.runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{self});
 let notes;
 handlers.message({data:{type:'PISTE_RELEASE_NOTES'},ports:[{postMessage(value){notes=value;}}],waitUntil(){assert.fail('reading notes must not activate the worker');}});
 assert.ok(notes.items.some(item=>item.includes('Mettez à jour tous vos appareils entre deux séances')));
 assert.match(notes.id,/^v2-[a-z0-9-]+$/);
 assert.ok(notes.items.some(item=>item.includes('Coaching')&&item.includes('coupure réseau')));
 assert.ok(notes.items.some(item=>item.includes('séances complètes')&&item.includes('réception des observateurs')));
 assert.equal(notes.action,undefined);
});

import {createHash,webcrypto} from 'node:crypto';
test('installation reuses unchanged assets and refuses a mixed release',async()=>{
 const source=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 const revision=source.match(/piste-v2-static-([a-f0-9]+)/)[1];
 const files=['/index.html','/src/app.mjs','/src/icon.png'];
 const digests=Object.fromEntries(files.map(url=>[url,createHash('sha256').update(url).digest('hex')]));
 const previous=new Map([[files[0],files[0]],[files[1],'old']]),target=new Map(),requests=[];
 const response=text=>({ok:true,type:'basic',clone:()=>new Response(text),text:async()=>text});
 const cache=map=>({match:async url=>map.has(url)?response(map.get(url)):undefined,put:async(url,res)=>map.set(url,await res.text())});
 const events={},self={addEventListener:(type,fn)=>events[type]=fn};
 let corrupt=false;
 vm.runInNewContext(source,{self,crypto:webcrypto,caches:{
  keys:async()=>['piste-v2-static-old'],open:async key=>cache(key.endsWith('-old')?previous:target)
 },fetch:async url=>{
  if(url==='/offline-assets.json')return {ok:true,json:async()=>({version:1,revision,files,digests})};
  requests.push(url);return response(corrupt?'wrong':url);
 }});
 const install=()=>{let job;events.install({waitUntil:p=>job=p});return job;};
 await install();
 assert.deepEqual(requests.sort(),files.slice(1));
 for(const url of files)assert.equal(target.get(url),url);
 requests.length=0;await install();assert.equal(requests.length,0);
 target.delete(files[1]);corrupt=true;
 await assert.rejects(install(),/mismatch/);
 assert.equal(previous.get(files[1]),'old');
 assert.equal(target.has(files[1]),false);
});
