-- Only the server-side quota dashboard needs these four columns.
grant select (provider, quota_day, used, quota_limit)
  on table public.v2_routing_daily_quotas to service_role;

CREATE OR REPLACE FUNCTION public.ops_live_guard_identity_and_closure()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.id is distinct from old.id or new.owner_id is distinct from old.owner_id
    then
  raise exception 'immutable_identity' using errcode = '22023';
 end if;
 if new.local_mission_id='deleted:'||old.id::text and new.purged_at is not null and not new.sharing and new.projection_metadata='{}'::jsonb and new.projection_options='{}'::jsonb and new.last_position_at is null and new.distance_m=0 and new.closed_at is not distinct from old.closed_at and new.generation=old.generation and new.last_sequence=old.last_sequence then return new; end if;
 if new.local_mission_id is distinct from old.local_mission_id then raise exception 'immutable_identity' using errcode='22023'; end if;
 if old.closed_at is not null and (new.closed_at is distinct from old.closed_at
    or new.generation is distinct from old.generation
    or (new.sharing and not old.sharing)
    or new.last_sequence is distinct from old.last_sequence
    or new.distance_m is distinct from old.distance_m
    or (new.projection_metadata is distinct from old.projection_metadata and not coalesce((
      -- The owner-only finish RPC can finalize seconds after the last GPS frame.
      -- Nothing else in the closed projection can change.
      new.mission_finished and old.purged_at is null and new.purged_at is null
      and new.sharing is not distinct from old.sharing
      and new.version = old.version + 1
      and new.projection_metadata - 'trackingSeconds' = old.projection_metadata - 'trackingSeconds'
      and jsonb_typeof(new.projection_metadata->'trackingSeconds') = 'number'
      and (case when new.projection_metadata->>'trackingSeconds' ~ '^[0-9]{1,19}$'
        then (new.projection_metadata->>'trackingSeconds')::numeric between
          coalesce((old.projection_metadata->>'trackingSeconds')::numeric,0) and 9223372036854775807
        else false end)
    ),false))
    or new.last_position_at is distinct from old.last_position_at) then
  raise exception 'publication_closed' using errcode = '22023';
 end if;
 return new;
end $function$
;
