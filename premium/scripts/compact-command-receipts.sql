-- Optional, after migration and verified backup. Run repeatedly until both counts
-- reach zero. Keep original IDs and response metadata. Never rewrite OPS deletes.
-- A receipt cannot be expanded without its matching request. Do not downgrade
-- the database functions after compacting. The legacy HTTP API remains supported.
begin;
set local lock_timeout='500ms';
set local statement_timeout='5s';
do $$begin
 if to_regprocedure('public.community_feed_command_window_v2(uuid,jsonb,integer)') is null then
  raise exception 'Install v2 receipts before compacting';
 end if;
end$$;
with candidates as materialized (
 select actor_id,command_id from public.community_feed_commands
 where fingerprint ? 'action' and fingerprint->>'commandId'=command_id::text
 order by actor_id,command_id limit 50 for update skip locked
), changed as (
 update public.community_feed_commands c set fingerprint=private.feed_receipt_v2(c.fingerprint)
 from candidates b where c.actor_id=b.actor_id and c.command_id=b.command_id returning 1
)
select count(*) as feed_compacted from changed;
with candidates as materialized (
 select owner_id,command_id,accepted_record as r,fingerprint from public.v2_personal_commands
 where accepted_record->>'kind'='ops' and accepted_record ? 'payload'
 and accepted_record->'deletedAt'='null'::jsonb
 and not (accepted_record ? 'receipt')
 order by owner_id,command_id limit 25 for update skip locked
), changed as (
 update public.v2_personal_commands c
 set accepted_record=(b.r-'payload')||jsonb_build_object('receipt','ops-put-v1')
 from candidates b where c.owner_id=b.owner_id and c.command_id=b.command_id
 and b.fingerprint=encode(sha256(convert_to(jsonb_build_object(
 'kind','ops','id',b.r->>'id','expected',(b.r->>'revision')::bigint-1,
 'operation','put','payload',b.r->'payload')::text,'UTF8')),'hex')
 returning 1
)
select count(*) as ops_compacted from changed;
commit;
