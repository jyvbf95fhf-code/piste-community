// Local-only integration: bundled SDK and complete app; synthetic Auth, no live e-mails.
import {createMemoryPersistenceServer} from './helpers/persistence-memory-repository.mjs';
import {createPersonalDataHandler} from '../src/server/personal-data-http.mjs';
import {chromium} from '@playwright/test';import chromiumBundle from '@sparticuz/chromium';
import {createRemoteSession,projectRemoteSession} from '../src/server/coaching-service.mjs';
import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH||await chromiumBundle.executablePath(),args:chromiumBundle.args,headless:true});
try{
 // Page routes cannot intercept a production worker's own fetches. Keep the
 // SDK test isolated. offline-shell.browser.mjs runs the real worker locally.
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}}),errors=[],calls=[];
 const saveAvatar=async value=>{const panel=page.locator('details').filter({has:page.locator('[name="avatar"]')});if(!await panel.evaluate(el=>el.open))await panel.locator('summary').click();await page.locator('[name="avatar"]').selectOption(value);await page.locator('[data-profile-form=account] button[type=submit]').click();};
 let enabled=true,cloudOnline=true;const accountServer=createMemoryPersistenceServer(); const sessionId='33333333-3333-4333-8333-333333333333'; let projection;
 const user={id:'11111111-1111-4111-8111-111111111111',email:'qa@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{role:'admin'}};
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');let token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,exp:Math.floor(Date.now()/1000)+3600})+'.'+encode('synthetic');
 projection=projectRemoteSession(createRemoteSession({id:sessionId,owner:{id:user.id,name:'QA'},role:'driver',mode:'normal',dogName:'Nox',scenario:'external_traceur',now:Date.now()}),user.id,Date.now());
 const headers={'access-control-allow-origin':'https://piste-community-v2-premium.vercel.app','access-control-allow-headers':'*','access-control-allow-methods':'GET,PUT,POST,OPTIONS'};
 page.setDefaultTimeout(12000);page.on('pageerror',e=>{errors.push(e.message);console.error('APP ERROR:',e.message);});
 await page.route('https://piste-community-v2-premium.vercel.app/**',async route=>{const path=new URL(route.request().url()).pathname;const source=path.endsWith('.mjs')||path.endsWith('.css')||path.endsWith('.js')||path.includes('/assets/')||path.endsWith('.html')?path:'/index.html';try{const body=await readFile(new URL('..'+source,import.meta.url));await route.fulfill({body,contentType:source.endsWith('.mjs')||source.endsWith('.js')?'text/javascript':source.endsWith('.css')?'text/css':source.endsWith('.html')?'text/html':'image/png'});}catch{await route.fulfill({status:404,body:''});}});
 await page.route('https://shnwqdkiapgcftbnhilh.supabase.co/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;calls.push([req.method(),path]);
  if(req.method()==='OPTIONS')return route.fulfill({status:200,headers,body:''});
  if(path==='/functions/v1/personal-data'){if(!cloudOnline)return route.abort();const handler=createPersonalDataHandler({authenticate:async()=>({id:user.id}),enabled:async()=>enabled,repositoryFor:()=>accountServer.client(user.id)}),response=await handler(new Request(req.url(),{method:'POST',headers:{authorization:'Bearer '+token,origin:'https://piste-community-v2-premium.vercel.app','content-type':'application/json'},body:req.postData()}));return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});}
  let json=user,status=200;
  if(path==='/auth/v1/token')json={access_token:token,refresh_token:'synthetic',expires_in:3600,token_type:'bearer',user};
  if(path==='/auth/v1/signup')json={...user,id:'22222222-2222-4222-8222-222222222222',identities:[]};
  if(path==='/auth/v1/recover'){status=429;json={code:'over_email_send_rate_limit',msg:'email rate limit exceeded'};}
  if(path==='/functions/v1/coaching'){const data=req.postDataJSON();if(!enabled){status=403;json={error:'Compte non autorisé pour ce pilote.'};}else json=data.operation==='profile'?{id:user.id,name:'Compte réel',qa:false}:data.operation==='list'?{sessions:[projection]}:{projection};}
  await route.fulfill({status,headers,json});
 });

 await page.goto('https://piste-community-v2-premium.vercel.app/auth/login');
 await page.getByLabel('Email',{exact:true}).fill('qa@example.invalid');await page.getByLabel('Mot de passe',{exact:true}).fill('synthetic-existing');
 await page.getByRole('button',{name:'Se connecter',exact:true}).click();
 await page.getByText('Prêts pour le terrain ?').waitFor();

 await page.goto('https://piste-community-v2-premium.vercel.app/profile/account');await page.locator('[data-account-sync-indicator=online]').waitFor();cloudOnline=false;
 await saveAvatar('terrain');
 await page.reload();assert.equal(await page.locator('[name="avatar"]').inputValue(),'terrain');
 await page.locator('[data-account-sync-status][data-sync-state=error]').waitFor();const firstOwner=user.id,firstPending=await page.evaluate(async owner=>{const {createPersistenceJournal}=await import('/src/persistence-journal.mjs');const j=createPersistenceJournal({ownerId:owner});try{return await j.pending();}finally{j.dispose();}},firstOwner);assert.ok(firstPending.length>0);
 await page.goto('https://piste-community-v2-premium.vercel.app/profile/account');await page.getByText('Informations du compte',{exact:true}).click();await page.getByRole('button',{name:'Se déconnecter',exact:true}).click();cloudOnline=true;await page.getByRole('button',{name:'Se connecter',exact:true}).waitFor();
 user.id='44444444-4444-4444-8444-444444444444';token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,exp:Math.floor(Date.now()/1000)+3600})+'.'+encode('synthetic');
 await page.getByLabel('Email',{exact:true}).fill('second@example.invalid');await page.getByLabel('Mot de passe',{exact:true}).fill('synthetic-existing');await page.getByRole('button',{name:'Se connecter',exact:true}).click();await page.getByText('Prêts pour le terrain ?').waitFor();
 await page.goto('https://piste-community-v2-premium.vercel.app/profile/account');assert.equal(await page.locator('[name="avatar"]').inputValue(),'initials');
 const retained=await page.evaluate(async owner=>{const {createPersistenceJournal}=await import('/src/persistence-journal.mjs');const j=createPersistenceJournal({ownerId:owner});try{return await j.pending();}finally{j.dispose();}},firstOwner);assert.equal(retained[0].commandId,firstPending[0].commandId);assert.equal((await accountServer.client(firstOwner).list({kind:'profile'})).records[0].payload.avatar,'initials');
 // Deliver a long installed release notice while editing the profile.
 await page.evaluate(async()=>{
  const {registerOfflineShell}=await import('/src/offline-shell.mjs');
  let done;
  const delivered=new Promise(resolve=>{done=resolve;});
  const controller={postMessage(_,ports){
   ports[0].postMessage({id:'synthetic-update',items:Array(15).fill('Nouveauté PISTE')});
   ports[0].close();
  }};
  const sw={addEventListener(){},controller,register:async()=>({addEventListener(){}})};
  const win={document,isSecureContext:true,MessageChannel,setTimeout:window.setTimeout.bind(window),
   clearTimeout:window.clearTimeout.bind(window),localStorage:{getItem(){done();return null;},setItem(){}}};
  registerOfflineShell({navigator:{serviceWorker:sw},window:win});
  await delivered;
 });
 assert.equal(await page.locator('[data-offline-shell-update]').count(),0);
 await saveAvatar('silhouette');await page.reload();assert.equal(await page.locator('[name="avatar"]').inputValue(),'silhouette');
 await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.startsWith('piste-v2-profile:'))throw Error('simulated quota');return original.call(this,key,value);};});
 await saveAvatar('terrain');await page.getByText('Profil non enregistré : stockage local indisponible.',{exact:true}).waitFor();assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem('piste-v2-profile:'+id)).profile.avatar,user.id),'silhouette');
 await page.reload();await page.goto('https://piste-community-v2-premium.vercel.app/profile/account');await page.getByText('Informations du compte',{exact:true}).click();await page.getByRole('button',{name:'Se déconnecter',exact:true}).click();await page.getByRole('button',{name:'Se connecter',exact:true}).waitFor();user.id=firstOwner;token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,exp:Math.floor(Date.now()/1000)+3600})+'.'+encode('synthetic');await page.getByLabel('Email',{exact:true}).fill('qa@example.invalid');await page.getByLabel('Mot de passe',{exact:true}).fill('synthetic-existing');await page.getByRole('button',{name:'Se connecter',exact:true}).click();await page.getByText('Prêts pour le terrain ?').waitFor();await page.goto('https://piste-community-v2-premium.vercel.app/profile/account');await page.locator('[data-account-sync-indicator=online]').waitFor();assert.equal(await page.locator('[name="avatar"]').inputValue(),'terrain');assert.equal((await accountServer.client(firstOwner).list({kind:'profile'})).records[0].payload.avatar,'terrain');
 assert.deepEqual(errors,[]);console.log('PASS full app synthetic SDK/HTTP: queued offline edit survives logout, second-account isolation, original-account reconnect flush, reload and local quota rejection.');
}finally{await browser.close();}
