import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {isV2CiBranch} from '../scripts/v2-ci-policy.mjs';
test('current V2 branches and legacy consolidation branches can run CI; V1 and unrelated branches cannot',()=>{
 for(const branch of ['develop/v2-premium','release/v2-production','fix/v2-audit-offline-ci-20261111','feature/v2-premium-stabilisation-20261025','feature/v2-consolidation-ops-20261212'])assert.equal(isV2CiBranch(branch),true,branch);
 for(const branch of ['main','develop','release/v1-production','fix/v1-bug','','fix/v2-','feature/unrelated','feature/v2-consolidation-ops-20261212-other','feature/v2-consolidation-ops-20261213'])assert.equal(isV2CiBranch(branch),false,branch);
});
test('both CI triggers include current V2 branches and all Premium assets',()=>{
 const workflow=readFileSync(new URL('../../.github/workflows/v2-stabilisation.yml',import.meta.url),'utf8');
 for(const branch of ['develop/v2-premium','release/v2-production','fix/v2-*','feature/v2-consolidation-ops-20261212'])assert.equal(workflow.split("'"+branch+"'").length-1,2,branch);
 assert.equal(workflow.split("'premium/**'").length-1,2);assert.doesNotMatch(workflow,/branches:.*['"]main['"]/);
});
test('OPS consolidation is limited to the exact branch for pushes and PR targets',()=>{
 const workflow=readFileSync(new URL('../../.github/workflows/v2-stabilisation.yml',import.meta.url),'utf8');
 for(const trigger of ['push','pull_request']){
  const block=workflow.split('  '+trigger+':\n')[1].split(/\n  \S/)[0];
  assert.ok(block.includes("'feature/v2-consolidation-ops-20261212'"));
  assert.doesNotMatch(block,/feature\/v2-consolidation[^'"]*\*/);
 }
});
