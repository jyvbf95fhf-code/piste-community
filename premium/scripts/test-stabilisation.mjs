// Reproducible, offline regression gate. Never calls real account services.
import {readdirSync,mkdtempSync,readFileSync,writeFileSync,openSync,closeSync,existsSync} from 'node:fs';
import {spawnSync,execFileSync} from 'node:child_process';import {tmpdir} from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {isV2CiBranch} from './v2-ci-policy.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));process.chdir(root);
const mode=process.argv[2]||'all';if(!['all','--unit','--browser'].includes(mode))throw Error('Usage: node scripts/test-stabilisation.mjs [--unit|--browser]');
if(process.env.GITHUB_ACTIONS){const branch=process.env.GITHUB_HEAD_REF||process.env.GITHUB_REF_NAME||'';if(!isV2CiBranch(branch))throw Error('La campagne CI est réservée aux branches V2 consolidées.');execFileSync('git',['merge-base','--is-ancestor','c06b3ebcf3e78484782a32f1a1c6fea20a60419b','HEAD']);}
const directory=mkdtempSync(path.join(tmpdir(),'piste-stabilisation-')),runs=[];
function run(name,args,env={}){const started=Date.now(),log=path.join(directory,name+'.log'),fd=openSync(log,'w');let result;try{result=spawnSync(process.execPath,args,{cwd:root,env:{...process.env,...env},stdio:['ignore',fd,fd],timeout:240000});}finally{closeSync(fd);}const output=readFileSync(log,'utf8');const row={name,exitCode:result.status??1,durationMs:Date.now()-started,log};for(const key of ['tests','pass','fail','skipped']){const match=output.match(new RegExp('ℹ '+key+' (\\d+)'));if(match)row[key]=Number(match[1]);}runs.push(row);writeFileSync(path.join(directory,'summary.json'),JSON.stringify({runs},null,2));process.stdout.write(row.exitCode===0?output.split('\n').slice(-12).join('\n')+'\n':output);console.log(JSON.stringify(row));if(result.error||row.exitCode!==0){console.error('Regression gate failed; full output: '+log);}}
execFileSync(process.execPath,['scripts/build-offline-assets.mjs','--check'],{stdio:'inherit'});
if(mode!=='--browser')run('unit-sql',['--test','--test-concurrency=2',...readdirSync('tests').filter(f=>f.endsWith('.test.mjs')).sort().map(f=>'tests/'+f)]);
// Let stdout drain on failure so CI retains all assertion details.
if(mode!=='--unit'&&!runs.some(run=>run.exitCode!==0)){
 let executable=process.env.PISTE_CHROMIUM_PATH;if(!executable){const {default:chromium}=await import('@sparticuz/chromium');executable=await chromium.executablePath();}if(!existsSync(executable))throw Error('Chromium unavailable: set PISTE_CHROMIUM_PATH.');
 const browserTests=['archive-thumbnail-cache','stabilisation-gps','mes-pistes','piste-bulk','jumolf-preferences','jumolf-app-home','ops-live-3bc','live-video-refresh','coaching-guest-demo','coaching-invitations','coaching-pose-handoff','social-live','tracer-iphone','account-test-data-reset','lobo-account','home-trail','report-editor','offline-shell','jumolf-real-learning','persistence-integration','account-auto-sync','search-outcome','operational-after','profile-persistence','piste-account-auth','audit-corrections','ops-rescue'];
 // A local run without a shard always covers the entire browser suite.
 const shard=process.env.PISTE_BROWSER_SHARD || '1/1';
 const [part,total]=shard.split('/').map(Number);
 if(!/^[1-9]\d*\/[1-9]\d*$/.test(shard)||part>total||total>browserTests.length)
   throw Error('Invalid browser shard: '+shard);
 const selected=index=>index%total===part-1;
 for(const [index,test] of browserTests.entries())if(selected(index))run(test,['tests/'+test+'.browser.mjs'],{PISTE_CHROMIUM_PATH:executable,QUICK:test==='tracer-iphone'?'':'1'});
 if(selected(browserTests.length))run('track-smart',['tests/track-smart.visual.mjs'],{CHROME_PATH:executable});
 if(selected(browserTests.length+1))run('track-preview-layout',['tests/track-preview-layout.check.mjs'],{PISTE_CHROMIUM_PATH:executable});
}
const failed=runs.filter(run=>run.exitCode!==0);
console.log(JSON.stringify({status:failed.length?'FAIL':'PASS',runs:runs.length,failed:failed.map(run=>run.name),report:path.join(directory,'summary.json')}));
if(failed.length)process.exitCode=1;

