const {chromium}=require('@playwright/test'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
const live=process.argv.includes('--live');
const {default:binary}=await import('@sparticuz/chromium');
const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args});
try{
const p=await browser.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true});
p.on('pageerror',e=>console.error(e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
await p.route('**/*',r=>{
let u=new URL(r.request().url());
if(u.hostname==='tiles.openfreemap.org')return live?r.continue():r.fulfill({json:{tiles:['https://test.local/test/{z}/{x}/{y}'],maxzoom:14,minzoom:0}});
if(u.hostname!=='test.local')return r.abort();
if(u.pathname.startsWith('/test/'))return r.fulfill({status:204});
if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/src/vendor/leaflet.css"><script src="/src/vendor/leaflet.js"></script><script src="/src/vendor/leaflet-rotate.js"></script><style>body{margin:0}.leaflet-rotate-pane,.leaflet-norotate-pane{position:absolute;top:0;left:0}</style><div id="map" style="height:840px"></div>'});
return r.fulfill({path:'.'+u.pathname})});
p.setDefaultTimeout(5000);
await p.goto('https://test.local/');
await p.route('**/carto/gl.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('carto/gl.js','utf8')+'\n;maplibregl.Map=class extends maplibregl.Map{constructor(o){super(o);window.g=this;}}'}));
await p.evaluate(async()=>{
const {navOptions,navigation}=await import('/src/creator-atlas.mjs');
window.m=L.map('map',navOptions()).setView([48.272,7.463],15);
window.names=navigation(m,L,'test');names(true);
});
await p.waitForSelector('canvas',{timeout:9000});
if(live){await p.waitForFunction(()=>window.g&&g.queryRenderedFeatures().length>0,null,{timeout:12000});
console.log('labels',await p.evaluate(()=>g.queryRenderedFeatures().slice(0,8).map(f=>f.properties.name).join(', ')));
}
let c=await p.context().newCDPSession(p);
async function touch(type,a,r=75){let touchPoints=type==='touchEnd'?[]:[-1,1].map((s,i)=>({x:190+s*r*Math.cos(a),y:420+s*r*Math.sin(a),id:i+1}));await c.send('Input.dispatchTouchEvent',{type,touchPoints});await p.waitForTimeout(36)}
await touch('touchStart',0);
for(let i=1;i<=16;i++)await touch('touchMove',i/11,75+4*i);
await touch('touchEnd',0);await p.waitForTimeout(700);
let state=await p.evaluate(()=>[m.getBearing(),m.getZoom(),document.querySelectorAll('canvas').length,document.querySelector('[aria-label="Remettre le nord en haut"]').firstChild.style.transform]);
console.log(state);
const error=await p.evaluate(()=>{let a=m.latLngToContainerPoint([48.273,7.464]),b=g.project([7.464,48.273]);return Math.hypot(a.x-b.x,a.y-b.y)});
console.log('offset px',error);assert(error<3);assert(state[0]>25);assert(state[1]>15);assert(state[2]===1);
await p.locator('[aria-label="Remettre le nord en haut"]').tap();assert.equal(await p.evaluate(()=>m.getBearing()),0);
await p.locator('[role="switch"]').tap();await p.waitForTimeout(200);
assert.equal(await p.locator('canvas').count(),0);
console.log(await p.evaluate(()=>{m.setBearing(122);m.panTo([48.32,7.42],{animate:false});let b=m.getBearing();m.remove();return [b,localStorage.getItem('piste.satellite.names.v1')]}));
}finally{await browser.close()}
})()
