create function private.community_feed_coaching_metrics(p_state jsonb, p_publication jsonb)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with points as (
    select (point->>'x')::double precision as lng, (point->>'y')::double precision as lat,
      coalesce(point->>'breakBefore'='true',false) as separate, ord
    from jsonb_array_elements(case
      when p_state #>> '{session,mode}' = 'normal'
        and p_state #>> '{session,traceType}' in ('prepared','gpx')
        and p_publication #> '{attachment,fields,map}' is not null
        and jsonb_typeof(p_state #> '{session,preparation,geometry,points}') = 'array'
      then p_state #> '{session,preparation,geometry,points}' else '[]'::jsonb end)
      with ordinality as geometry(point,ord)
    where point->>'space'='wgs84' and jsonb_typeof(point->'x')='number' and jsonb_typeof(point->'y')='number'
  ), pairs as (
    select *, lag(lat) over (order by ord) as last_lat, lag(lng) over (order by ord) as last_lng,
      lag(ord) over (order by ord) as last_ord
    from points
  ), published_search as (
    select p_publication #> '{attachment,fields,distance}' is not null
      or jsonb_array_length(case when jsonb_typeof(p_publication #> '{attachment,fields,map,segments}')='array'
        then p_publication #> '{attachment,fields,map,segments}' else '[]'::jsonb end)>0 as available
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'plannedDistanceM', (select round(sum(12742000 * asin(sqrt(least(1.0,
      power(sin(radians(lat-last_lat)/2),2)+cos(radians(last_lat))*cos(radians(lat))*power(sin(radians(lng-last_lng)/2),2)
    ))))) from pairs where not separate and last_ord=ord-1),
    'completedDistanceM', case when available and jsonb_typeof(p_state #> '{search,gpsSearch,distanceM}')='number'
      then p_state #> '{search,gpsSearch,distanceM}' end,
    'pauseMs', case when available and jsonb_typeof(p_state #> '{search,gpsSearch}')='object' then
      case when jsonb_typeof(p_state #> '{search,searchTotalPausedMs}')='number' then p_state #> '{search,searchTotalPausedMs}'
        when jsonb_typeof(p_state #> '{search,searchPausedDuration}')='number'
          then to_jsonb(1000 * (p_state #>> '{search,searchPausedDuration}')::numeric) end end
  ))
  from published_search;
$$;
revoke all on function private.community_feed_coaching_metrics(jsonb,jsonb) from public, anon, authenticated;
grant execute on function private.community_feed_coaching_metrics(jsonb,jsonb) to service_role;

create or replace function private.community_feed_coaching_team(p_actor uuid, p_author uuid, p_publication jsonb)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'initiator', owner.display_name,
    'participants', coalesce(team.participants, '[]'::jsonb),
    'via', coalesce(team.friends, '[]'::jsonb),
    'metrics', private.community_feed_coaching_metrics(s.state, p_publication)
  )
  from private.community_feed_coaching_session(p_author, p_publication) s
  left join public.coaching_remote_users owner on owner.id = s.owner_id and owner.enabled
  cross join lateral (
    select
      jsonb_agg(jsonb_build_object('name', u.display_name, 'roles', roles.labels)
        order by (u.id = s.owner_id) desc, u.display_name, u.id) as participants,
      jsonb_agg(u.display_name order by u.display_name, u.id)
        filter (where f.status = 'accepted') as friends
    from jsonb_array_elements(s.state->'members') member
    join public.coaching_remote_users u on u.id::text = member->>'id' and u.enabled
    left join public.community_friendships f
      on f.user_low = least(p_actor, u.id) and f.user_high = greatest(p_actor, u.id)
    cross join lateral (
      select jsonb_agg(r.role order by r.position) as labels
      from (values ('driver', 1), ('traceur', 2), ('coach', 3), ('observer', 4)) r(role, position)
      where member->>'role' = r.role
         or s.state #>> array['session', 'roles', r.role] = u.id::text
         or (r.role = 'observer' and (s.state #> '{session,roles,observers}') ? u.id::text)
    ) roles
    where roles.labels is not null
  ) team;
$$;
