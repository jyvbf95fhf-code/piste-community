import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {RETURN_LATER_MESSAGE} from '../src/coaching-pose-handoff.mjs';

const root=new URL('../',import.meta.url);
const time='2026-12-11T08:46:31.422Z';
const message=(id,text,outgoing=false)=>({id,text,outgoing,read:outgoing,sender:outgoing?'Sébastien':'Xavier',time});
const projection={id:'12345678-1000-4000-8000-000000000001',version:1,dog:'Valak',role:'coach',
 mode:'normal',phase:'TRACK_FINISHED',poseRecorder:'traceur',team:[],messages:[
  message(1,'Mon premier message',true),message(2,RETURN_LATER_MESSAGE)
 ]};
const sent=[];
const fixture=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="/src/styles.css"><link rel="stylesheet" href="/src/coaching-gps.css">
<link rel="stylesheet" href="/src/coaching-remote.css"><div class="app-shell" data-module-theme="coaching"><div id="mount"></div></div>
<script type="module" src="/fixture.mjs"></script>`;
const client=`
import {COACHING_REMOTE} from '/src/coaching-remote-config.mjs';
import {mountRemoteCoaching} from '/src/coaching-remote-app.mjs';
const request=window.fetch;
window.fetch=(url,options)=>url===COACHING_REMOTE.endpoint?request('/mock',options):request(url,options);
const user={id:'coach'};
const client={supabaseUrl:COACHING_REMOTE.url,auth:{
 getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{user,access_token:'test'}}}),
 onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})
 },channel:()=>({on(){return this},subscribe(){return this}}),removeChannel:async()=>{}};
window.ready=mountRemoteCoaching({root:document.querySelector('#mount'),client,embedded:true,sessionId:'${projection.id}'}).ready;
`;
const server=createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 if(pathname==='/mock'){
  let raw='';for await(const chunk of req)raw+=chunk;
  const command=JSON.parse(raw);
  if(command.operation==='command'){
   sent.push(command.type);
   if(command.type==='send-message')projection.messages.push(message(3,command.payload.text,true));
   if(command.type==='read-messages')for(const entry of projection.messages)entry.read=true;
   projection.version++;
  }
  res.setHeader('content-type','application/json');
  res.end(JSON.stringify(command.operation==='profile'?{id:'coach',name:'Sébastien'}:{projection}));
  return;
 }
 try{
  const body=pathname==='/fixture.mjs'?client:pathname==='/'?fixture:await readFile(new URL('.'+pathname,root));
  res.setHeader('content-type',pathname.endsWith('.mjs')?'text/javascript':pathname.endsWith('.css')?'text/css':'text/html');
  res.end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Europe/Paris'});
const cdp=await page.context().newCDPSession(page);
await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:59,bottom:34}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
 const url='http://127.0.0.1:'+server.address().port;
 const messages=page.locator('[data-remote="open-messages"]');
 const badge=messages.locator('[data-coaching-message-badge]');
 await page.goto(url);
 await messages.waitFor();
 await expect(badge).toBeHidden();
 await messages.tap();
 const close=page.getByRole('button',{name:'Fermer la messagerie'});
 const headingBox=await page.getByRole('heading',{name:'Messages de l’équipe'}).boundingBox();
 assert.ok(headingBox.y>=69,'the title must sit below the safe area');
 assert.ok((await close.boundingBox()).y>=69,'the close button must sit below the safe area');
 await expect(page.getByText('Statut · Xavier')).toBeVisible();
 await expect(page.locator('.remote-message-status time')).toHaveText('09:46');
 const composer=page.getByRole('textbox',{name:'Message à l’équipe'});
 await composer.fill('Mon deuxième message');
 await page.getByRole('button',{name:'Envoyer le message'}).tap();
 await expect(page.locator('.remote-message-own').filter({hasText:'Mon deuxième message'})).toBeVisible();
 await page.getByRole('button',{name:'Fermer la messagerie'}).tap();
 await expect(badge).toBeHidden();
 assert.deepEqual(sent,['send-message']);
 for(let i=4;i<22;i++)projection.messages.push(message(i,'Message de Xavier '+i));
 projection.version++;
 await page.reload();
 await expect(badge).toHaveText('18');
 assert.match(await badge.evaluate(node=>getComputedStyle(node).backgroundColor),/191, 23, 52/);
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  const icon=await messages.locator('svg').boundingBox(),counter=await badge.boundingBox();
  const badgeCenter=counter.x+counter.width/2;
  assert.ok(Math.abs(icon.x+icon.width-badgeCenter)<=14,'badge must stay at the right edge of the icon');
  assert.ok(Math.abs(icon.y-(counter.y+counter.height/2))<=14,'badge must stay at the top corner');
 }
 await page.setViewportSize({width:390,height:844});
 await messages.tap();
 await expect(page.getByText('Nouveaux messages')).toBeVisible();
 const list=page.locator('.shared-message-sheet [data-remote-messages]');
 await expect(badge).not.toHaveText('18');
 assert.ok(Number(await badge.textContent())>0);
 assert.deepEqual(sent,['send-message'],'unseen messages must not be acknowledged by the server');
 for(let i=4;i<22;i++){
  const entry=list.getByText('Message de Xavier '+i,{exact:true}).locator('..');
  await entry.evaluate(node=>node.scrollIntoView({block:'center'}));
  await expect(entry).not.toHaveAttribute('data-team-unread',String(i));
 }
 await expect(badge).toBeHidden();
 await expect.poll(()=>sent).toEqual(['send-message','read-messages']);
 await page.setViewportSize({width:390,height:460});
 await composer.focus();
 const box=await composer.boundingBox();
 assert.ok(box.y+box.height<=460-34);
 await page.getByRole('button',{name:'Fermer la messagerie'}).tap();
 await expect(messages).toBeFocused();
 assert.deepEqual(errors,[]);
 console.log('PASS: messages, badge, visible-only read receipts and compact composer.');
}finally{
 await browser.close();
 server.close();
}
