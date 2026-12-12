import {generateSmartTracks,validateSmartOptions} from './track-smart-engine.mjs';
import {SMART_LENGTH_TARGETS} from './track-smart-options.mjs';
import {canineOptions} from './track-canine.mjs';
export const canUseSmartTracks=access=>access?.entitlement_valid===true&&access.entitlement==='premium';
const initial=()=>({startPoint:null,lastMapStart:null,startCommuneCode:null,objective:'free',length:'medium',maxTurns:30,minAngle:45,query:'',communes:[],commune:null,distanceKm:2,terrain:'mixed',pathPreference:'any',transitions:'any',proposals:[],busy:false,error:'',notice:'',retryAction:''});
export function createSmartTrackController({service,getContext,onChange=()=>{},onSuggestions=onChange,suggestionDelay=300,generate:build=generateSmartTracks}={}){
 let state=initial(),request=null,scope=null,suggestionTimer=null;
 const scopeKey=c=>c?JSON.stringify([c.ownerId,c.key]):null;
 function stop(){clearTimeout(suggestionTimer);suggestionTimer=null;request?.abort.abort();request=null;state={...state,busy:false,suggesting:false};}
 function authorized(){const c=getContext();if(!c?.ownerId||!canUseSmartTracks(c.access))throw Error('Le tracé intelligent est inclus dans Premium. Activez Premium pour générer un parcours.');return c;}
 function begin(notify,action){const c=authorized();stop();scope=scopeKey(c);const r={scope,action,fingerprint:c.fingerprint,abort:new AbortController()};request=r;state={...state,busy:true,suggesting:action==='suggest',error:'',notice:'',retryAction:'',proposals:[]};notify();return r;}
 const valid=r=>{const c=getContext();return request===r&&scopeKey(c)===r.scope&&c?.fingerprint===r.fingerprint&&canUseSmartTracks(c?.access)&&!r.abort.signal.aborted;};
 async function run(action,task,notify=onChange){let r;try{r=begin(notify,action);await task(r);}catch(error){if(!r||valid(r))state={...state,error:error.message,retryAction:r?action:''};}finally{if(!r||request===r){request=null;state={...state,busy:false,suggesting:false};notify();}}}
 return {
  view:()=>structuredClone(state),
  cancel(){stop();state={...state,error:'',retryAction:'',notice:'Recherche annulée.'};onChange();},
  setQuery(query){stop();state={...state,query:String(query).slice(0,80),communes:[],commune:null,proposals:[],error:'',notice:'',retryAction:''};},
  suggest(query){this.setQuery(query);onSuggestions();if(state.query.trim().length<2)return;
   scope=scopeKey(getContext());
   suggestionTimer=setTimeout(()=>void this.search({suggestion:true}),suggestionDelay);
  },
  setOptions(patch){if(!suggestionTimer&&request?.action!=='suggest')stop();let defaults={};if(Object.hasOwn(patch,'level')){try{defaults=patch.level?canineOptions({level:patch.level}):{level:'',distanceKm:2,terrain:'mixed',transitions:'any',maxTurns:30,minAngle:45};}catch{defaults={level:patch.level};}}const values={};for(const key of ['level','skill','dogId','objective','length','maxTurns','minAngle','distanceKm','terrain','pathPreference','transitions'])if(Object.hasOwn(patch,key))values[key]=['maxTurns','minAngle','distanceKm'].includes(key)?Number(String(patch[key]).replace(',','.')):String(patch[key]);if(values.level&&!values.objective)values.objective='free';if(values.objective&&values.objective!=='free')values.level='';state={...state,...defaults,...values,proposals:[],error:'',notice:'',retryAction:''};},
  setStartPoint(point){stop();const startPoint=Array.isArray(point)&&point.length===2&&point.every(Number.isFinite)?[...point]:null;state={...state,startPoint,lastMapStart:startPoint,startCommuneCode:null,proposals:[],error:'',notice:startPoint?'Départ fixé sur la carte. Les parcours commenceront près de ce point.':''};onChange();},
  async detectCommune(point){if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))return;
   this.setStartPoint(point);
   await run('detect',async r=>{const commune=await service.communeAt(point,{signal:r.abort.signal});if(valid(r))state={...state,commune,startCommuneCode:commune.code,query:commune.name,communes:[],notice:'Commune détectée : '+commune.name+' · départ fixé sur la carte.',error:'',retryAction:''};});
  },
  async search({suggestion=false}={}){if(suggestion&&state.query.trim().length<2)return;await run(suggestion?'suggest':'search',async r=>{const communes=await service.searchCommunes(state.query,{signal:r.abort.signal});if(valid(r))state={...state,communes,commune:null,notice:communes.length?(suggestion?'':'Choisissez la commune dans les résultats.'):'Aucune commune trouvée.'};},suggestion?onSuggestions:onChange);},
  chooseCommune(code){authorized();const commune=state.communes.find(c=>c.code===code);if(!commune)throw Error('Commune indisponible.');stop();state={...state,commune,startPoint:state.startCommuneCode&&state.startCommuneCode!==commune.code?null:state.startPoint,query:commune.name,communes:[],proposals:[],error:'',notice:'',retryAction:''};onChange();},
  async generate(){let options;try{
   const targets=state.objective==='free'?null:SMART_LENGTH_TARGETS[state.length];
   if(state.objective!=='free'&&!targets)throw Error('Choisissez une longueur de piste.');
   options={commune:state.commune,startPoint:state.startPoint,pathPreference:state.pathPreference,allowOverlap:true,...(targets?{objective:state.objective,length:state.length,distanceKm:targets[0],terrain:'any',transitions:'any'}:state.level?canineOptions(state):{distanceKm:state.distanceKm,terrain:state.terrain,transitions:state.transitions,geometry:{maxTurns:state.maxTurns,minAngle:state.minAngle}})};
   validateSmartOptions(options);
  }catch(error){state={...state,error:error.message,retryAction:''};onChange();return;}
   await run('generate',async r=>{
    if(options.objective==='urban')options.boundary=await service.communeBoundary(options.commune.code,{signal:r.abort.signal});
    if(!valid(r))return;
    const maxDistance=Math.max(.5,options.distanceKm,...(SMART_LENGTH_TARGETS[options.length]||[]));
    const data=await service.loadNetwork(options.commune,maxDistance,{signal:r.abort.signal,center:options.startPoint,forest:options.objective==='forest'});
    if(!valid(r))return;
    const proposals=build(data,options).slice(0,3);
    if(valid(r))state={...state,proposals,notice:proposals.length?`${proposals.length} parcours trouvé${proposals.length>1?'s':''}. Choisissez-en un pour l’ajuster et l’enregistrer.`:'Aucun parcours trouvé avec ces critères. Essayez une autre longueur ou un autre objectif.'};
   });
  },
  proposal(id){authorized();const proposal=state.proposals.find(p=>p.id===id);if(!proposal)throw Error('Proposition indisponible. Relancez la recherche.');return {proposal:structuredClone(proposal),commune:structuredClone(state.commune),options:state.level?canineOptions(state):null,dogId:state.dogId||''};},
  reconcile(){const c=getContext();if(scope!==null&&scopeKey(c)!==scope){stop();state=initial();scope=scopeKey(c);}else if(request&&!valid(request)){stop();state={...state,proposals:[],notice:''};}if(c&&!canUseSmartTracks(c.access)){stop();state={...state,proposals:[],communes:[]};}},
  dispose({keepCriteria=false}={}){stop();scope=null;state=keepCriteria?{...state,proposals:[],busy:false,error:'',notice:'',retryAction:'',suggesting:false}:initial();}
 };
}
