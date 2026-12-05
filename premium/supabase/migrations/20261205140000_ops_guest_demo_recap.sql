create or replace function public.ops_guest_demo_frame(p_id uuid, p_owner uuid, p_generation bigint default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'status', case when p.closed_at is null then 'live' when p.mission_finished then 'finished' else 'ending' end,
    'recapUntil', case when p.closed_at is not null then
      floor(extract(epoch from (p.closed_at + interval '10 minutes')) * 1000) end,
    'generation', p.generation,
    'ready', p.last_position_at is null and coalesce((p.projection_metadata->>'trackingSeconds')::bigint,0)=0
      and p.projection_metadata->>'state' is distinct from 'Pause',
    'paused', p.projection_metadata->>'state' = 'Pause',
    'seconds', p.projection_metadata->'trackingSeconds',
    'distance', p.distance_m,
    'pauseMs', case when p.last_position_at is not null and p.projection_metadata->>'trackingSeconds' is not null then
      greatest(0, floor(extract(epoch from (coalesce(p.closed_at,case when p.projection_metadata->>'state'='Pause'
        then statement_timestamp() else p.updated_at end) - p.capture_started_at)) * 1000)
        - (p.projection_metadata->>'trackingSeconds')::bigint * 1000) end,
    'points', case when p.closed_at is null then coalesce((
      select jsonb_agg(jsonb_build_array(q.segment_id, q.latitude, q.longitude, q.accuracy_m,
        floor(extract(epoch from q.captured_at) * 1000)) order by q.sequence)
      from (
        select sequence, segment_id, latitude, longitude, accuracy_m, captured_at
        from public.ops_live_points
        where publication_id = p.id and generation = p.generation
        order by sequence desc limit 2500
      ) q
    ), '[]'::jsonb) else '[]'::jsonb end)
  from public.ops_live_publications p
  where p.id = p_id and p.owner_id = p_owner and p.sharing
    and p.stopped_at is null and p.purged_at is null
    and (p_generation is null or p.generation = p_generation)
    and (p.closed_at is null and p.active_deadline > statement_timestamp()
      or p_generation is not null and p.closed_at >
        statement_timestamp() - case when p.mission_finished then interval '10 minutes' else interval '15 seconds' end);
$$;
