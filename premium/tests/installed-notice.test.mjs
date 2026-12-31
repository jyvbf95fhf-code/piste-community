import test from 'node:test';
import assert from 'node:assert/strict';
import {registerOfflineShell,mountInstalledNotice} from '../src/offline-shell.mjs';

test('installed notes stay out of Profile, follow home renders and can be dismissed',async()=>{
 let home=null,notice=null,loaded,stored;
 const doc={readyState:'complete',
  querySelector:q=>q==='.home-shell #main'?home:notice,
  createElement:()=>({dataset:{},children:[],setAttribute(){},addEventListener(_,fn){this.click=fn;},
   append(...nodes){this.children.push(...nodes)},remove(){notice=null;}}),
  body:{append(){assert.fail('Must not cover Profile');}}};
 const win={document:doc,isSecureContext:true,localStorage:{getItem(){},setItem(k){stored=k}},
  setTimeout,clearTimeout,MessageChannel};
 const ready=new Promise(r=>loaded=r);
 const serviceWorker={addEventListener(){},register:async()=>({addEventListener(){}}),
  controller:{postMessage(_,ports){ports[0].postMessage({id:'test-release',items:['Test']});ports[0].close();}}};
 win.localStorage.getItem=()=>{loaded();return null;};
 registerOfflineShell({navigator:{serviceWorker},window:win});
 await ready;
 assert.equal(notice,null);assert.equal(stored,undefined);
 home={prepend(n){notice=n;}};mountInstalledNotice(doc);
 assert.equal(stored,'piste-release-notes:test-release');
 const original=notice;
 assert.equal(original.children[0].textContent,'Nouveautés de PISTE');
 notice=null;mountInstalledNotice(doc);assert.equal(notice,original);
 original.children.at(-1).click();mountInstalledNotice(doc);assert.equal(notice,null);
});
