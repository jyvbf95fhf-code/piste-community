import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';

const id='12345678-1000-4000-8000-000000000001';
const root=new URL('../',import.meta.url);
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="/src/styles.css"><link rel="stylesheet" href="/src/coaching-gps.css">
<link rel="stylesheet" href="/src/coaching-remote.css"><link rel="stylesheet" href="/src/ops-observer-fullscreen.css">
<main></main><script type="module">
import {mountOpsTeamChat,OpsTeamChatSlot} from '/src/ops-team-chat.mjs';
import {LiveDetailScreen} from '/src/live-screen.mjs';
const query=new URLSearchParams(location.search);
const projection={sessionType:'ops',sessionId:'${id}',state:'En cours',dogName:'Aegon',isOwner:false,distance:22,trackingSeconds:49};
document.querySelector('main').innerHTML=LiveDetailScreen(projection,{
 wide:query.get('ecran')!=='0',teamChat:query.has('public')?'':OpsTeamChatSlot(projection.sessionId)
});
document.querySelector('[data-coaching-video=viewer]').innerHTML='<button type="button" class="button button-dark">Ouvrir la vidéo</button>';
document.querySelector('[data-coaching-video=viewer] button').addEventListener('click',()=>{window.videoOpened=true;});
const calls=[];
window.calls=calls;
const message=(id,text,outgoing=false)=>({id,text,sender:'Camille',time:'2026-12-11T08:46:31.422Z',outgoing,read:outgoing});
const messages=[message('received','Bien reçu'),message('own','Mon message',true)];
if(!query.has('public'))window.chat=mountOpsTeamChat({id:'${id}',autoOpen:new URLSearchParams(location.search).has('messages'),call:async command=>{
 calls.push(command);
 if(query.has('delayed'))await new Promise(resolve=>setTimeout(resolve,2000));
 if(query.has('readOnly'))throw Object.assign(Error('Accès refusé.'),{status:403});
 if(command.action==='send')messages.push(message(command.messageId,command.text,true));
 if(command.action==='read')for(const entry of messages)if(command.ids.includes(entry.id))entry.read=true;
 return {messages:structuredClone(messages),canSend:true};
}});
</script>`;
const server=createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 try{
  const body=pathname==='/'?html:await readFile(new URL('.'+pathname,root));
  res.setHeader('content-type',pathname.endsWith('.mjs')?'text/javascript':pathname.endsWith('.css')?'text/css':'text/html');
  res.end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:320,height:680},isMobile:true,hasTouch:true,timezoneId:'Europe/Paris'});
const cdp=await page.context().newCDPSession(page);
await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:59,bottom:34}});
const url='http://127.0.0.1:'+server.address().port;
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
 await page.goto(url);
 const badge=page.locator('[data-coaching-message-badge]');
 await expect(badge).toHaveText('1');
 const observerButton=page.locator('.ops-observer-actions [data-ops-chat]');
 await expect(observerButton).toBeVisible();
 assert.equal(await page.locator('[data-ops-chat-slot]').count(),1);
 const closeMap=await page.getByRole('link',{name:'Fermer la carte'}).boundingBox();
 const chatButton=await observerButton.boundingBox();
 assert.ok(chatButton.y>=closeMap.y+closeMap.height);
 assert.ok(closeMap.x+closeMap.width<=320);
 const status=await page.locator('.live-observer-status').boundingBox();
 const video=await page.getByRole('button',{name:'Ouvrir la vidéo'}).boundingBox();
 const metrics=await page.locator('.live-observer-metrics').boundingBox();
 assert.ok(video.y>=status.y+status.height&&video.y+video.height<=metrics.y);
 assert.ok(video.x+video.width<=chatButton.x&&Math.abs(video.y-chatButton.y)<=1);
 assert.ok(chatButton.x+chatButton.width<=320&&metrics.y+metrics.height<=646);
 assert.equal(await page.locator('.live-map-overlay-top [data-ops-chat]').count(),0);
 await page.getByRole('button',{name:'Ouvrir la vidéo'}).tap();
 assert.equal(await page.evaluate(()=>window.videoOpened),true);
 const icon=await page.locator('[data-ops-chat] svg').boundingBox(),counter=await badge.boundingBox();
 assert.ok(Math.abs(icon.x+icon.width-counter.x-counter.width/2)<=14);
 await page.locator('[data-ops-chat]').tap();
 const dialog=page.getByRole('dialog',{name:'Messages de la mission'});
 const close=dialog.getByRole('button',{name:'Fermer la messagerie'});
 await expect(dialog.getByText('Bien reçu')).toBeVisible();
 assert.ok((await close.boundingBox()).y>=69);
 await expect(dialog.locator('time').first()).toHaveText('09:46');
 const composer=dialog.getByRole('textbox');
 await composer.fill('Sur place');
 const send=dialog.getByRole('button',{name:'Envoyer le message'});
 assert.ok((await send.boundingBox()).y+(await send.boundingBox()).height<=646);
 await send.tap();
 await expect(dialog.getByText('Sur place')).toBeVisible();
 await close.tap();
 await expect(dialog).toBeHidden();
 await expect(badge).toBeHidden();
 assert.deepEqual((await page.evaluate(()=>window.calls)).filter(call=>call.action==='read').flatMap(call=>call.ids),['received']);
 await page.goto(url+'/?messages=1');
 await expect(dialog.getByText('Bien reçu')).toBeVisible();
 await page.goto(url+'/?ecran=0');
 await expect(page.locator('.live-observer-navigation [data-ops-chat]')).toBeVisible();
 await page.goto(url+'/?public=1');
 await expect(page.locator('[data-ops-chat-slot]')).toHaveCount(0);
 await page.goto(url+'/?readOnly=1');
 await expect.poll(()=>page.evaluate(()=>window.calls?.length||0)).toBeGreaterThan(0);
 await page.locator('[data-ops-chat]').tap();
 await expect(dialog.getByText('Votre accès à la messagerie de cette mission a été refusé.')).toBeVisible();
 await expect(dialog.getByRole('textbox')).toHaveCount(0);
 await page.goto(url+'/?delayed=1');
 await page.locator('[data-ops-chat]').tap();
 await expect(dialog.getByText('Chargement des messages…')).toBeVisible();
 await expect(dialog.getByText('Bien reçu')).toBeVisible();
 assert.deepEqual(errors,[]);
 console.log('PASS: OPS badge, composer, safe areas, unread receipt and notification deep link.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
