import {pathToFileURL} from 'node:url';
const workflows=new Map([[396165882,'V2 consolidated non-regression gate'],[415813438,'V2 retry safety']]);
const prod='release/v2-production';
export function evaluateRuns(runs,sha,branch){
 const waiting=[];
 for(const [id,name] of workflows){
  const run=runs.filter(r=>r.workflow_id===id&&r.event==='push'&&r.head_branch===branch&&r.head_sha===sha&&r.head_repository?.id===1335748719)
   .sort((a,b)=>b.run_number-a.run_number)[0];
  if(!run||run.status!=='completed'){waiting.push(name);continue;}
  if(run.conclusion!=='success')throw Error(name+' #'+run.run_number+' '+run.conclusion);
  if(process.env.VERCEL_ENV&&!process.env.NODE_TEST_CONTEXT)console.log('Validated',name,run.run_number);
 }
 return waiting;
}
export async function verify({sha,branch,preview=false,read=fetch}){
 if(!/^[a-f0-9]{40}$/.test(sha||'')||!branch||(!preview&&branch!==prod))throw Error('Missing or invalid production Git metadata');
 const url='https://api.github.com/repos/jyvbf95fhf-code/piste-community/actions/runs?event=push&head_sha='+sha+'&per_page=50';
 for(let i=0;i<16;i++){
  const res=await read(url,{headers:{Accept:'application/vnd.github+json','User-Agent':'piste-v2-release-check'},signal:AbortSignal.timeout(12000),redirect:'error'});
  if(!res.ok)throw Error('GitHub Actions unavailable: HTTP '+res.status);
  const {workflow_runs:runs}=await res.json();
  const waiting=evaluateRuns(runs,sha,branch);
  if(!waiting.length){console.log('PISTE verified GitHub Actions for',sha);return;}
  console.log('Waiting for',waiting.join(', '),sha);
  if(i<15)await new Promise(resolve=>setTimeout(resolve,30000));
 }
 throw Error('Timed out waiting for required GitHub Actions checks');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {VERCEL_GIT_COMMIT_SHA:sha,VERCEL_GIT_COMMIT_REF:branch,VERCEL_ENV:env}=process.env;
 await verify({sha,branch,preview:env==='preview'});
}
