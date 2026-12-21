import test from 'node:test';
import assert from 'node:assert/strict';
import {inviteMember,invitePanel,signupUrl} from '../src/admin-invite.mjs';
function setup(action){
 const status={},field={focus(){},select(){this.selected=true;}};
 const button={dataset:{signupLink:action},closest:()=>({querySelector:s=>s==='input'?field:status})};
 return {status,button,field};
}
test('admin invitation uses only public registration URL',async()=>{
 assert.equal(signupUrl,'https://piste-community-v2-premium.vercel.app/auth/signup');
 assert.ok(invitePanel().includes(signupUrl));
 const {button}=setup('share');
 let payload;
 await inviteMember(button,{share:async p=>{payload=p;}});
 assert.equal(payload.url,signupUrl);
 const copy=setup('copy');let copied;
 await inviteMember(copy.button,{clipboard:{writeText:async url=>{copied=url;}}});
 assert.equal(copied,signupUrl);
});
test('share cancellation respects clipboard and unsupported devices get manual copy',async()=>{
 const {button,field,status}=setup('share');
 await inviteMember(button,{share:async()=>{throw {name:'AbortError'};}});
 assert.equal(status.textContent,'');assert.equal(field.hidden,true);
 await inviteMember(button,{});
 assert.equal(field.selected,true);assert.equal(field.hidden,false);
});
