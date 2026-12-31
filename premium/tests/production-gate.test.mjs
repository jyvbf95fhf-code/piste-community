import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateRuns,verify} from '../scripts/verify-production.mjs';
const sha='a'.repeat(40),branch='release/v2-production';
const good=[396165882,415813438].map(workflow_id=>({workflow_id,head_repository:{id:1335748719},event:'push',head_branch:branch,head_sha:sha,run_number:10,status:'completed',conclusion:'success'}));
test('both exact GitHub push runs are required',()=>{
 assert.deepEqual(evaluateRuns(good,sha,branch),[]);
 for(const change of [{head_repository:{id:123}},{event:'pull_request'},{head_sha:'b'.repeat(40)},{head_branch:'main'},{status:'queued'}])
  assert.equal(evaluateRuns([{...good[0],...change},good[1]],sha,branch).length,1);
 assert.equal(evaluateRuns([],sha,branch).length,2);
 for(const conclusion of ['cancelled','failure','skipped','neutral',null])
  assert.throws(()=>evaluateRuns([...good,{...good[1],run_number:11,conclusion}],sha,branch));
});
test('production cannot proceed without Git metadata or GitHub availability',async()=>{
 const read=async()=>({ok:false,status:403});
 await assert.rejects(verify({branch,read}),/metadata/);
 await assert.rejects(verify({branch:'main',sha,read}),/metadata/);
 await assert.rejects(verify({sha,branch,read}),/HTTP 403/);
});
