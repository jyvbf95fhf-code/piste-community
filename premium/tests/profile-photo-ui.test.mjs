import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfileController,encodeProfilePhoto} from '../src/profile-controller.mjs';
import {syncIdentities,updateProfilePortrait} from '../src/field-identity.mjs';

const jpeg='data:image/jpeg;base64,/9j/AAAA';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function mock(t,name,value){
 const old=globalThis[name];globalThis[name]=value;
 t.after(()=>{if(old===undefined)delete globalThis[name];else globalThis[name]=old;});
}
test('Compression adaptative et recadrage centré sur une photo verticale',async t=>{
 mock(t,'FileReader',class{readAsDataURL(){this.onload()}});
 mock(t,'Image',class{set src(value){this.naturalWidth=1000;this.naturalHeight=2000;this.onload()}});
 let draws=0,tries=0;
 const canvas={getContext:()=>({fillRect(){},drawImage(img,x,y,w,h){draws++;assert.deepEqual([x,y,w,h],[0,500,1000,1000]);}}),toDataURL:()=>++tries===4?jpeg:jpeg+'A'.repeat(120000)};
 assert.equal(await encodeProfilePhoto({size:1200},{createElement:()=>canvas}),jpeg);
 assert.equal(draws,2);
 await assert.rejects(encodeProfilePhoto({size:26*1024*1024}),/25 Mo/);
});
test('Prévisualisation, panne réseau, nouvel essai et retrait explicite',async t=>{
 const status={},button={},face={dataset:{},innerHTML:'original',replaceChildren(img){this.src=img.src}};
 const form={dataset:{profileForm:'account',photoSync:'true'},isConnected:true,ownerDocument:{createElement:()=>({})},querySelector:q=>q.startsWith('button')?button:q.includes('status')?status:q==='.pc-photo'?face:q.includes('remove')?remove:null};
 const photo={name:'profilePhoto',files:[{size:15}],form},remove={name:'removeProfilePhoto',checked:false,form};
 form.elements=Object.assign([photo,remove,button],{profilePhoto:photo,displayName:{defaultValue:'Jean',value:'Jean'}});
 mock(t,'FormData',class extends Map{constructor(){super([['displayName','Jean'],['avatar','terrain']]);if(remove.checked)this.set('removeProfilePhoto','on')}});
 const writes=[];let renders=0;
 const c=createProfileController({ownerId:'account',store:{snapshot:()=>({avatar:'terrain'})},communityStore:{},encode:async()=>jpeg,savePhoto:async(p,id)=>{writes.push([p,id]);if(writes.length===1)throw Error('Hors connexion')},render:()=>renders++});
 const submit=async()=>{c.handleSubmit({preventDefault(){},target:{closest:()=>form}});await tick()};
 c.handleChange({target:photo});await tick();assert.equal(face.src,jpeg);assert.equal(writes.length,0);
 await submit();assert.match(status.textContent,/Hors connexion/);assert.equal(button.disabled,false);
 await submit();assert.equal(renders,1);assert.deepEqual(writes[1],[jpeg,'account']);
 remove.checked=true;c.handleChange({target:remove});await submit();assert.deepEqual(writes[2],[null,'account']);
});
test('Une ancienne réponse du serveur ne remplace pas la nouvelle photo',async t=>{
 let finish;
 const node={dataset:{pcId:'self'},classList:{add(){},remove(){},*[Symbol.iterator](){}},querySelector:q=>q==='.pc-photo'?face:null,closest:()=>null,setAttribute(){}};
 const face={querySelector:()=>null,innerHTML:''};
 mock(t,'document',{body:{},querySelectorAll:()=>[node]});
 mock(t,'MutationObserver',class{observe(){} disconnect(){}});
 mock(t,'fetch',()=>new Promise(resolve=>finish=resolve));
 syncIdentities({auth:{getSession:async()=>({data:{session:{user:{id:'one'}}}})}},'one');
 await tick();updateProfilePortrait('one',jpeg);updateProfilePortrait('other',null);
 finish(Response.json({items:[{id:'one',name:'Jean',photo:jpeg+'OLD',rank:0}]}));
 await tick();assert.ok(face.innerHTML.includes(jpeg));assert.ok(!face.innerHTML.includes('OLD'));
});

