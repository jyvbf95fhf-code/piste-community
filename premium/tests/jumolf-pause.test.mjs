import test from 'node:test';
import assert from 'node:assert/strict';
import {pausedJumolf} from '../src/jumolf-pause.mjs';
import {resolveJumolfRoute} from '../src/jumolf-routes.mjs';
import {BetaGuide} from '../src/beta-welcome.mjs';
import {readFileSync} from 'node:fs';
test('JUMOLF deep links do not open analysis or activation during the pause',()=>{
 for(const path of ['/jumolf','/jumolf/activate','/jumolf/dashboard','/jumolf/session/demo','/jumolf/train','/jumolf/rex']){
  assert.match(pausedJumolf(resolveJumolfRoute(path).type,{}),/En cours de développement/);
 }
 assert.match(pausedJumolf('settings',{settings:()=>'<fieldset>Choices</fieldset>'}),/Choices/);
 for(const type of ['premium','access-code','device-reset'])assert.match(pausedJumolf(type,{utility:()=>type}),new RegExp(type));
});
test('Home keeps JUMOLF artwork with no link and first steps fit in 50 words',()=>{
 const home=readFileSync(new URL('../src/screens.mjs',import.meta.url),'utf8').split('export function HomeScreen')[1].split('export function PlaceholderScreen')[0];
 assert.match(home,/data-jumolf-home-access="paused".*olfactory-dog-science/);
 assert.doesNotMatch(home,/href="\/jumolf"/);
 const first=BetaGuide().split('<details>')[0].replace(/<[^>]*>/g,' ').trim();
 assert.ok(first.split(/\s+/).length<=50);assert.match(first,/GPS/);assert.match(first,/Commencer/);
 assert.match(BetaGuide({page:true}),/sauvegarde/);
});
