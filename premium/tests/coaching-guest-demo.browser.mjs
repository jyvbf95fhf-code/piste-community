import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const origin='https://demo.piste.test';
const token='a'.repeat(43);
const browser=await chromium.launch({executablePath:process.env.PISTE_CHROMIUM_PATH,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
let frame={status:'waiting'};
let watches=0;
try{
 await page.clock.install();
 await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({status:200,contentType:'image/png',
  body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0y8AAAAASUVORK5CYII=','base64')}));
 await page.route(`${origin}/**`,async route=>{
  const request=route.request(),pathname=new URL(request.url()).pathname;
  if(pathname==='/api/coaching-guest-demo'){
   assert.deepEqual(request.postDataJSON(),{action:'watch',token});
   assert.equal(request.headers().authorization,undefined);
   watches++;
   return route.fulfill({json:frame});
  }
  if(pathname!=='/coaching-demo.html'&&!pathname.startsWith('/src/'))return route.abort();
  const type=pathname.endsWith('.html')?'text/html':pathname.endsWith('.css')?'text/css':'text/javascript';
  return route.fulfill({contentType:type,body:await readFile(new URL('..'+pathname,import.meta.url))});
 });
 await page.goto(`${origin}/coaching-demo.html#${token}`);
 await page.getByText('En attente du début de la séance.',{exact:false}).waitFor();
 assert.equal(await page.locator('[data-demo-map-panel]').isVisible(),false);
 const first=[48.2,7.7],second=[48.201,7.701],third=[48.202,7.702];
 frame={status:'live',phase:'LAYING',reference:[[first,third]],pose:[[first,second]],search:[]};
 await page.clock.fastForward(5100);
 await page.getByText('Pose de la piste en cours',{exact:true}).waitFor();
 const map=await page.locator('[data-demo-map]').elementHandle();
 assert.ok(await page.locator('.leaflet-overlay-pane path').count()>=3);
 frame={...frame,phase:'SEARCH_RUNNING',search:[[first,second]]};
 await page.clock.fastForward(5100);
 await page.getByText('Piste relevée par le conducteur',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-demo-map]').evaluate((node,initial)=>node===initial,map),true);
 assert.equal(await page.locator('form,video').count(),0);
 frame={status:'closed'};
 await page.clock.fastForward(5100);
 await page.getByText('La démonstration est terminée ou ce lien est fermé.',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-demo-map-panel]').isVisible(),false);
 const requestsAtEnd=watches;
 await page.clock.fastForward(18000);
 assert.equal(watches,requestsAtEnd);
 console.log('The guest follows the exercise with no account, and the map closes at the end.');
}finally{
 await browser.close();
}
