create table private.coaching_stage_push_claims (
  session_id uuid not null references public.coaching_remote_sessions(id) on delete cascade,
  stage text not null check (stage in ('pose-started','traceur-ready')),
  primary key (session_id, stage)
);
revoke all on private.coaching_stage_push_claims from public, anon, authenticated;
grant insert on private.coaching_stage_push_claims to service_role;

create function public.claim_coaching_stage_push(p_id uuid, p_actor uuid, p_command uuid, p_stage text)
returns uuid[] language plpgsql security invoker set search_path = '' as $$
declare
  session_state jsonb;
  recipients uuid[];
begin
  if p_stage is null or p_stage not in ('pose-started','traceur-ready') then return array[]::uuid[]; end if;
  select s.state into session_state
  from public.coaching_remote_sessions s
  join public.coaching_remote_commands c
    on c.session_id = s.id and c.command_id = p_command and c.actor_id = p_actor
  where s.id = p_id
    and s.state #>> '{session,scenario}' = 'connected_traceur'
    and s.state #>> '{session,roles,traceur}' = p_actor::text
    and s.state #>> '{search,phase}' = case p_stage when 'pose-started' then 'LAYING' else 'SEARCH_READY' end
    and s.updated_at > statement_timestamp() - interval '2 minutes'
    and s.state #> '{session,control,closure}' is null
    and s.state->>'liveEndedAt' is null;
  if not found then return array[]::uuid[]; end if;

  insert into private.coaching_stage_push_claims(session_id,stage)
  values (p_id,p_stage) on conflict do nothing;
  if not found then return array[]::uuid[]; end if;

  select array_agg(distinct u.id) into recipients
  from jsonb_array_elements(session_state->'members') member
  join public.coaching_remote_users u on u.id::text = member->>'id' and u.enabled
  where u.id <> p_actor and member->>'role' in ('driver','coach','observer')
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(nullif(session_state #> '{session,control,departures}', 'null'::jsonb), '[]'::jsonb)) departure
      where departure->>'participantId'=u.id::text
    )
    and exists (select 1 from public.v2_push_subscriptions d where d.owner_id=u.id);
  return coalesce(recipients,array[]::uuid[]);
end;
$$;
revoke all on function public.claim_coaching_stage_push(uuid,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.claim_coaching_stage_push(uuid,uuid,uuid,text) to service_role;
