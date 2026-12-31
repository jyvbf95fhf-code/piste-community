-- Preserve the existing access rules and the complete single-session response.
-- The directory only consumes mode, driver exclusions, phase and the newest
-- timestamp per track. No coordinates are needed to calculate freshness.
DO $guard$
BEGIN
 IF md5(pg_get_functiondef('public.community_live_sessions(uuid,uuid)'::regprocedure)) <> '460a83a54e413b7c4cc8434d9eda8d85'
 THEN RAISE EXCEPTION 'Live access function changed. Review before applying.'; END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.community_live_sessions(p_actor uuid, p_session_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin perform private.community_require_actor(p_actor);
 return coalesce((select jsonb_agg(q.projection order by q.updated_at desc,q.id) from (
  select s.id,s.updated_at,case when terminal.ended then
   jsonb_build_object('id',s.id,'status','ended','ended',true,'owner_id',case when s.state->'session'->>'mode'='full_blind' then null else s.owner_id end)
   else jsonb_build_object('id',s.id,'owner_id',s.owner_id,'version',s.version,'updated_at',s.updated_at,'state',case when p_session_id is not null then s.state else jsonb_build_object(
    'session',jsonb_build_object('mode',s.state#>'{session,mode}',
      'roles',jsonb_build_object('driver',s.state#>'{session,roles,driver}'),
      'control',jsonb_build_object('departures',coalesce((select jsonb_agg(jsonb_build_object('participantId',d->'participantId'))
       from jsonb_array_elements(case when jsonb_typeof(s.state#>'{session,control,departures}')='array' then s.state#>'{session,control,departures}' else '[]'::jsonb end) d where d->>'participantId'=p_actor::text),'[]'::jsonb))),
    'members',coalesce((select jsonb_agg(jsonb_build_object('id',m->'id','role','driver'))
       from jsonb_array_elements(case when jsonb_typeof(s.state->'members')='array' then s.state->'members' else '[]'::jsonb end) m where m->>'role'='driver'),'[]'::jsonb),
    'assist',coalesce(s.state->'assist' not in ('false'::jsonb,'null'::jsonb,'0'::jsonb,'""'::jsonb),false),
    'tracer',jsonb_build_object('gpsPose',(select jsonb_build_object('segments',case when max((t::text)::numeric) is null then '[]'::jsonb
       else jsonb_build_array(jsonb_build_array(jsonb_build_object('timestamp',max((t::text)::numeric)))) end)
       from jsonb_path_query(s.state,'$.tracer.gpsPose.segments[*][*].timestamp ? (@.type() == "number")') t)),
    'search',jsonb_build_object('phase',s.state#>'{search,phase}','gpsSearch',(select jsonb_build_object('segments',case when max((t::text)::numeric) is null then '[]'::jsonb
       else jsonb_build_array(jsonb_build_array(jsonb_build_object('timestamp',max((t::text)::numeric)))) end)
       from jsonb_path_query(s.state,'$.search.gpsSearch.segments[*][*].timestamp ? (@.type() == "number")') t))) end) end projection
  from public.coaching_remote_sessions s
  join public.coaching_remote_users u on u.id=s.owner_id and u.enabled
  cross join lateral (select (s.state->'liveEndedAt' is not null and s.state->'liveEndedAt'<>'null'::jsonb) or coalesce(s.state->'search'->>'phase' in ('DEBRIEF','ARCHIVED','CANCELLED','INTERRUPTED'),false)
   or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(s.state#>'{session,control,departures}')='array' then s.state#>'{session,control,departures}' else '[]'::jsonb end) d where d->>'participantId'=s.owner_id::text) ended) terminal
  where private.live_has_premium(p_actor) and private.live_has_premium(s.owner_id) and (p_session_id is null or s.id=p_session_id)
   and ((not terminal.ended and s.state->'search'->>'phase' in ('LAYING','TRACK_FINISHED','LAYING_WAIT','SEARCH_READY','SEARCH_RUNNING')) or (p_session_id is not null and terminal.ended))
   and (p_session_id is not null or s.owner_id<>p_actor)
   and (s.owner_id=p_actor or exists(select 1 from public.community_friendships f join public.community_social_edges e on e.owner_id=s.owner_id and e.peer_id=p_actor and e.live_enabled where f.user_low=least(s.owner_id,p_actor) and f.user_high=greatest(s.owner_id,p_actor) and f.status='accepted'))
  order by s.updated_at desc,s.id limit 30
 ) q),'[]'::jsonb);
end $function$;

