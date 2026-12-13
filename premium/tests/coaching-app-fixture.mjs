import {readFileSync} from 'node:fs';
import {runInContext} from 'node:vm';
import {createCoachingSessionForms} from '../src/coaching-session-forms.mjs';
import {createCoachingExitActions} from '../src/coaching-exit-actions.mjs';

const source = readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');

export function mountForms(c) {
  Object.assign(c, {createCoachingSessionForms});
  c.location ??= {pathname:'/coaching/session'};
  c.document ??= {querySelector:()=>null};
  c.render ??= ()=>{};
  c.ConfirmationDialog ??= ()=>{throw Error('Unexpected confirmation')};
  for (const key of ['preparationUI','tracerUI','debriefUI','searchUI']) c[key] ??= {};
  for (const key of ['searchState','tracerState','preparationState']) c[key] ??= null;
  const start = source.indexOf('let coachingReferenceAssignment=');
  const end = source.indexOf('let tracerState=',start);
  if(start<0 || end<=start) throw Error('Coaching form setup missing');
  runInContext(source.slice(start,end),c);
  c.forms = runInContext('coachingForms',c);
  c.submitNote = (form,role='driver') => c.forms.submitSession({
    preventDefault(){},target:{...form,matches:s=>s==='[data-'+role+'-debrief-note]'}
  });
}

export function exitFixture() {
  return {createCoachingExitActions,document:{},sessionGestures:{cancelSearch(){},reset(){}},
    mapGestures:{cancel(){}},coachingAgeInterval:null};
}
