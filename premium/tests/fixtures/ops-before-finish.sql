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
    or new.projection_metadata is distinct from old.projection_metadata
    or new.last_position_at is distinct from old.last_position_at) then
  raise exception 'publication_closed' using errcode = '22023';
 end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.ops_live_finish_observer(p_id uuid, p_actor uuid, p_seconds bigint, p_outcome text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_seconds<0 or (p_outcome is not null and p_outcome not in ('positive','assisted_positive','oriented_not_found','negative','interrupted','no_target')) then
  raise exception 'invalid_final_outcome' using errcode='22023';
 end if;
 perform 1 from public.ops_live_publications
 where id=p_id and owner_id=p_actor and closed_at is not null
 and public.ops_live_authorized(p_id,p_actor) for update;
 if not found then raise exception 'access_denied' using errcode='42501'; end if;
 update public.ops_live_publications
 set mission_finished=true,live_outcome=coalesce(p_outcome,live_outcome),
  projection_metadata=case when p_seconds is null then projection_metadata else
   jsonb_set(projection_metadata,'{trackingSeconds}',to_jsonb(greatest(p_seconds,coalesce((projection_metadata->>'trackingSeconds')::bigint,0)))) end,
  version=version+1,updated_at=statement_timestamp()
 where id=p_id and (not mission_finished or (p_outcome is not null and live_outcome is distinct from p_outcome)
  or p_seconds>coalesce((projection_metadata->>'trackingSeconds')::bigint,-1));
 return true;
end $function$
;
