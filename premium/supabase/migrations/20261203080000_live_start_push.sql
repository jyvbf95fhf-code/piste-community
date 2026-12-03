begin;

create table private.live_start_push_claims (
  coaching_id uuid unique references public.coaching_remote_sessions(id) on delete cascade,
  ops_id uuid references public.ops_live_publications(id) on delete cascade,
  generation bigint not null,
  unique (ops_id, generation),
  check (num_nonnulls(coaching_id, ops_id) = 1)
);
revoke all on private.live_start_push_claims from public, anon, authenticated;
grant usage on schema private to service_role;
grant insert on private.live_start_push_claims to service_role;

-- Called by the authenticated Edge handlers only after a start command commits.
create function public.claim_live_start_push(p_kind text, p_id uuid, p_actor uuid, p_command uuid)
returns uuid[] language plpgsql security invoker set search_path = '' as $$
declare
  owner uuid;
  generation_number bigint;
  recipients uuid[];
begin
  if p_kind = 'coaching' then
    select s.owner_id into owner
    from public.coaching_remote_sessions s
    join public.coaching_remote_users u on u.id = s.owner_id and u.enabled
    join public.coaching_remote_commands c on c.session_id = s.id
      and c.command_id = p_command and c.actor_id = p_actor
    where s.id = p_id
      and private.live_has_premium(s.owner_id)
      and s.updated_at > statement_timestamp() - interval '2 minutes'
      and s.state #>> '{search,phase}' in ('LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING')
      and s.state ->> 'liveEndedAt' is null
      and not exists (
        select 1
        from jsonb_array_elements(coalesce(nullif(s.state #> '{session,control,departures}', 'null'::jsonb), '[]'::jsonb)) d
        where d ->> 'participantId' = s.owner_id::text
      );
    if not found then return array[]::uuid[]; end if;
    insert into private.live_start_push_claims(coaching_id, generation)
    values (p_id, 0) on conflict do nothing;
    if not found then return array[]::uuid[]; end if;

    select array_agg(e.peer_id) into recipients
    from public.community_social_edges e
    join public.community_friendships f
      on f.user_low = least(e.owner_id,e.peer_id) and f.user_high = greatest(e.owner_id,e.peer_id)
    join public.coaching_remote_users u on u.id = e.peer_id and u.enabled
    where e.owner_id = owner and e.live_enabled and f.status = 'accepted'
      and e.peer_id not in (owner,p_actor)
      and private.live_has_premium(e.peer_id)
      and exists (select 1 from public.v2_push_subscriptions d where d.owner_id = e.peer_id);
  elsif p_kind = 'ops' then
    select p.generation into generation_number
    from public.ops_live_publications p
    join public.ops_live_commands c on c.publication_id = p.id and c.generation = p.generation
      and c.command_id = p_command and c.actor_id = p_actor and c.command_type = 'publish'
    where p.id = p_id and p.owner_id = p_actor and p.sharing and p.notify_observers
      and p.closed_at is null and p.purged_at is null
      and c.created_at > statement_timestamp() - interval '2 minutes'
      and coalesce(p.purge_at,p.active_deadline) > statement_timestamp();
    if not found then return array[]::uuid[]; end if;
    insert into private.live_start_push_claims(ops_id, generation)
    values (p_id, generation_number) on conflict do nothing;
    if not found then return array[]::uuid[]; end if;

    select array_agg(a.user_id) into recipients
    from public.ops_live_access a
    join public.coaching_remote_users u on u.id = a.user_id and u.enabled
    where a.publication_id = p_id and a.generation = generation_number
      and a.revoked_at is null and a.notification_version is not null and a.user_id <> p_actor
      and public.ops_live_authorized(p_id,a.user_id)
      and exists (select 1 from public.v2_push_subscriptions d where d.owner_id = a.user_id);
  end if;
  return coalesce(recipients,array[]::uuid[]);
end;
$$;
revoke all on function public.claim_live_start_push(text,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.claim_live_start_push(text,uuid,uuid,uuid) to service_role;
commit;
