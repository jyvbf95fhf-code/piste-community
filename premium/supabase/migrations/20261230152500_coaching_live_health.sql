-- Keep the existing transaction, command deduplication and realtime publication.
-- Only recreate omitted, unchanged segment prefixes on the exact locked version.
create function public.coaching_gps_append_v1(p_session_id uuid, p_actor_id uuid,
 p_command_id uuid,p_fingerprint text,p_expected bigint,p_state jsonb,p_batch jsonb,p_prefix jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare prev public.coaching_remote_sessions; path text[]; segments jsonb; spec jsonb;
 k text; n int; fresh boolean; accepted bigint;
begin
 select * into prev from public.coaching_remote_sessions where id=p_session_id for update;
 if not found then raise exception 'missing' using errcode='42501'; end if;
 fresh := prev.version=p_expected and not exists(select 1 from public.coaching_remote_commands
  where session_id=p_session_id and command_id=p_command_id);
 if fresh then
  if (p_state->>'version')::bigint is distinct from p_expected+1 or p_batch is null then
   raise exception 'invalid version' using errcode='22023';
  end if;
  foreach k in array array['pose','search'] loop
   spec:=p_prefix->k;
   if spec is null then continue; end if;
   path:=case when k='pose' then array['tracer','gpsPose','segments'] else array['search','gpsSearch','segments'] end;
   segments:=prev.state#>path;
   n:=jsonb_array_length(segments);
   if n is distinct from (spec->>'count')::int or n<1 or
      jsonb_array_length(segments->-1) is distinct from (spec->>'last')::int or
      jsonb_typeof(p_state#>path) is distinct from 'array' then
    raise exception 'invalid prefix' using errcode='22023';
   end if;
   p_state:=jsonb_set(p_state,path,jsonb_set(segments,array[(n-1)::text],(segments->-1)||(p_state#>path)),false);
  end loop;
 end if;
 -- An obsolete version either replays the original ack or raises PT409.
 accepted:=public.coaching_commit(p_session_id,p_actor_id,p_command_id,p_fingerprint,p_expected,p_state,null,p_batch);
 return jsonb_build_object('accepted',accepted,'fresh',fresh);
end $$;
revoke all on function public.coaching_gps_append_v1 from public,anon,authenticated;
grant execute on function public.coaching_gps_append_v1 to service_role;

-- Anonymous, sparse acknowledgements. No coordinates or spectator identifiers.
create table private.coaching_live_samples(
 session_id uuid references public.coaching_remote_sessions(id) on delete cascade,
 kind text check(kind in ('pose','search')), stamp bigint not null, observed bigint not null,
 bucket bigint not null, primary key(session_id,kind,bucket)
);
alter table private.coaching_live_samples enable row level security;
revoke all on private.coaching_live_samples from public,anon,authenticated;
grant select,insert on private.coaching_live_samples to service_role;
create function public.coaching_live_sample_v1(p_id uuid,p_kind text,p_stamp bigint,p_seen bigint)
returns void language sql security invoker set search_path='' as $$
 insert into private.coaching_live_samples(session_id,kind,stamp,observed,bucket)
 select p_id,p_kind,p_stamp,p_seen,p_seen/30000
 where p_seen between extract(epoch from now())*1000-90000 and extract(epoch from now())*1000+5000
 and p_stamp between p_seen-3600000 and p_seen+5000
 on conflict do nothing;
$$;
revoke all on function public.coaching_live_sample_v1 from public,anon,authenticated;
grant execute on function public.coaching_live_sample_v1 to service_role;

create function public.coaching_live_health_v1() returns jsonb
language sql stable security invoker set search_path='' as $$
 with recent as materialized (
  select id,state#>>'{search,phase}' phase from public.coaching_remote_sessions
  where updated_at>=now()-interval '24 hours' order by updated_at desc,id limit 5
 ), points as materialized (
  select r.id,r.phase,p.kind,p.actor_id,p.sequence,
   floor(extract(epoch from p.server_received_at)*1000)::bigint received,
   case when p.point->>'capturedAt' ~ '^[0-9]{10,15}$' then (p.point->>'capturedAt')::bigint end captured,
   case when p.point->>'timestamp' ~ '^[0-9]{10,15}([.][0-9]+)?$' then floor((p.point->>'timestamp')::numeric)::bigint end stamp,
   case when p.point->>'syncErrors' ~ '^[0-9]{1,6}$' then (p.point->>'syncErrors')::int end errors,
   case when p.point->>'pendingBefore' ~ '^[0-9]{1,6}$' then (p.point->>'pendingBefore')::int end pending
  from recent r join public.coaching_remote_points p on p.session_id=r.id
 ), valid as (
  select *,greatest(0,received-captured) lag_ms from points where captured<=received+5000
 ), aggregate_gps as (
  select id,kind,phase,count(*) n,max(captured) latest,max(errors) errors,
   round(avg(lag_ms)) mean_ms,max(lag_ms) max_ms,
   percentile_disc(0.95) within group(order by lag_ms) p95,count(*) filter(where lag_ms>15000) late,
   (array_agg(lag_ms order by captured desc,sequence desc))[1] last_ms,
   (array_agg(pending order by captured desc,sequence desc))[1] pending
  from valid group by id,kind,phase
 ), receipts as (
  select p.id,p.kind,s.bucket,s.observed,max(p.received) received,max(p.captured) captured
  from valid p join private.coaching_live_samples s on s.session_id=p.id and s.kind=p.kind and s.stamp=p.stamp
  where s.observed>=p.received group by p.id,p.kind,s.bucket,s.observed
 ), viewers as (
  select id,kind,count(*) samples,round(avg(observed-received)) downstream,
   round(avg(observed-captured)) total,round(avg(received-captured)) upstream,max(observed) seen
  from receipts group by id,kind
 )
 select coalesce(jsonb_agg(jsonb_build_object('ref',upper(left(id::text,8)),
 'kind',case kind when 'pose' then 'Pose' else 'Recherche' end,
 'active',coalesce(phase=case kind when 'pose' then 'LAYING' else 'SEARCH_RUNNING' end,false),
 'at',latest,'count',n,'avg',mean_ms,'max',max_ms,'p95',p95,'late',late,'lastLag',last_ms,'pending',pending,
 'errors',errors,'samples',coalesce(samples,0),'downstream',downstream,'total',total,'upstream',upstream,'seen',seen)
 order by latest desc),'[]'::jsonb) from aggregate_gps left join viewers using(id,kind);
$$;
revoke all on function public.coaching_live_health_v1 from public,anon,authenticated;
grant execute on function public.coaching_live_health_v1 to service_role;
