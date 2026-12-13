import {packOps,unpackOpsRecord} from '../ops-gps-storage.mjs';
const columns='id,kind,schema_version,revision,payload,updated_at,deleted_at';
const record=r=>({schemaVersion:r.schema_version,kind:r.kind,id:r.id,revision:r.revision,payload:r.payload,updatedAt:r.updated_at,deletedAt:r.deleted_at});
const unwrap=result=>{if(result.error)throw Object.assign(Error('Sauvegarde refusée.'),{status:['40001','PT409','P0001'].includes(result.error.code)?409:result.error.code==='42501'?403:503});return result.data;};
export function createPersonalDataRepository(admin,ownerId){
 const write=async(operation,c)=>{
  // Older open clients must not silently strip a newer personal result.
  // Reject rather than merge: the transactional command fingerprint stays exact.
  if(operation==='put'&&(c.kind==='session-dog-link'&&!Object.hasOwn(c.payload||{},'searchOutcome')||c.kind==='ops'&&c.legacyOps)){
   const prior=unwrap(await admin.from('v2_personal_records').select('payload').eq('owner_id',ownerId).eq('kind',c.kind).eq('id',c.id).maybeSingle());
   if(c.kind==='ops'&&prior?.payload?.retrospective)throw Object.assign(Error('Mettez à jour l’application pour conserver l’archive après intervention.'),{status:409});
   if(c.kind==='session-dog-link'&&prior?.payload?.searchOutcome)throw Object.assign(Error('Mettez à jour l’application pour conserver le résultat de recherche.'),{status:409});
  }
  return admin.rpc('v2_personal_commit',{p_owner:ownerId,p_kind:c.kind,p_id:c.id,p_expected:c.expectedRevision,p_command:c.commandId,p_operation:operation,p_payload:c.kind==='ops'?packOps(c.payload||{}):c.payload||{}}).then(unwrap);
 };
 return {
  async list({kind,cursor=null,stored=false}){let query=admin.from('v2_personal_records').select(columns).eq('owner_id',ownerId).eq('kind',kind).order('id',{ascending:true});if(cursor)query=query.gt('id',cursor);const rows=unwrap(await query.limit(51));return {records:rows.slice(0,50).map(row=>stored?record(row):unpackOpsRecord(record(row))),cursor:rows.length>50?rows[49].id:null};},
  async read({kind,id}){const row=unwrap(await admin.from('v2_personal_records').select(columns).eq('owner_id',ownerId).eq('kind',kind).eq('id',id).maybeSingle());return row?record(row):null;},
  put:c=>write('put',c),remove:c=>write('remove',c)
 };
}
