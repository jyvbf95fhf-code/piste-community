create table public.ops_guest_demo_links (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  session_id uuid not null,
  generation bigint not null check (generation > 0),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  foreign key (session_id, owner_id) references public.ops_live_publications(id, owner_id) on delete cascade
);
alter table public.ops_guest_demo_links enable row level security;
revoke all on public.ops_guest_demo_links from public, anon, authenticated;
grant select, insert, update on public.ops_guest_demo_links to service_role;

create function public.ops_guest_demo_frame(p_id uuid, p_owner uuid, p_generation bigint default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('generation', p.generation,
    'paused', p.projection_metadata->>'state' = 'Pause',
    'seconds', p.projection_metadata->'trackingSeconds',
    'distance', p.distance_m,
    'points', coalesce((
      select jsonb_agg(jsonb_build_array(q.segment_id, q.latitude, q.longitude, q.accuracy_m,
        floor(extract(epoch from q.captured_at) * 1000)) order by q.sequence)
      from (
        select sequence, segment_id, latitude, longitude, accuracy_m, captured_at
        from public.ops_live_points
        where publication_id = p.id and generation = p.generation
        order by sequence desc limit 2500
      ) q
    ), '[]'::jsonb))
  from public.ops_live_publications p
  where p.id = p_id and p.owner_id = p_owner and p.sharing
    and p.stopped_at is null and p.closed_at is null and p.purged_at is null
    and p.active_deadline > statement_timestamp()
    and (p_generation is null or p.generation = p_generation);
$$;
revoke all on function public.ops_guest_demo_frame(uuid,uuid,bigint) from public, anon, authenticated;
grant execute on function public.ops_guest_demo_frame(uuid,uuid,bigint) to service_role;
