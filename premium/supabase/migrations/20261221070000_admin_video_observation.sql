-- Observations only. No session identifiers, GPS data, media or viewer lists.
create table v2_admin_private.video_month (
 member uuid references public.coaching_remote_users(id) on delete cascade,
 period date not null, sent integer not null default 0, watched integer not null default 0,
 audience bigint not null default 0, peak integer not null default 0,
 last_sample timestamptz, primary key(period,member)
);
create table v2_admin_private.video_week (
 member uuid references public.coaching_remote_users(id) on delete cascade,
 week_start date not null, minutes integer not null default 0, notified boolean not null default false,
 bonus integer not null default 0 check (bonus between 0 and 6000),
 unlimited boolean not null default false, primary key(week_start,member)
);
revoke all on v2_admin_private.video_month,v2_admin_private.video_week from public,anon,authenticated;
alter table v2_admin_private.budget add column fixed numeric not null default 0 check (fixed>=0 and fixed<=spend);
create or replace function public.v2_admin_hub(p_actor uuid,p_op text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare req uuid;org_id uuid;member_id uuid;ids uuid[];item jsonb;out_data jsonb;n int;viewers int;
 week_begin date:=date_trunc('week',now() at time zone 'Europe/Paris')::date;
 threshold_minutes integer; msg text;
 period_start date:=date_trunc('month',now() at time zone 'UTC')::date;when_due timestamptz;
begin
 if p_op='failure' then
  insert into v2_admin_private.failures(status) values((p->>'status')::int);return '{}'::jsonb;
 end if;
 if p_op='heartbeat' then
  insert into v2_admin_private.activity select id,now(),p->'camera'='true'::jsonb from public.coaching_remote_users where id=p_actor and enabled
   on conflict(member) do update set seen=now(),camera=excluded.camera where v2_admin_private.activity.seen<now()-interval '15 seconds';
  if found and (p->'camera'='true'::jsonb or p->'watching'='true'::jsonb) then
   viewers=case when p->'camera'='true'::jsonb then least(1000,greatest(0,(p->>'viewers')::int)) else 0 end;
   insert into v2_admin_private.video_month as v(member,period,sent,watched,audience,peak,last_sample)
    values(p_actor,period_start,case when p->'camera'='true'::jsonb then 1 else 0 end,
      case when p->'camera'='true'::jsonb then 0 else 1 end,viewers,viewers,now())
    on conflict(period,member) do update set sent=v.sent+excluded.sent,watched=v.watched+excluded.watched,
     audience=v.audience+excluded.audience,peak=greatest(v.peak,excluded.peak),last_sample=now()
    where v.last_sample is null or v.last_sample<=now()-interval '55 seconds';
   if found and p->'camera'='true'::jsonb then
    insert into v2_admin_private.video_week as w(member,week_start,minutes)
     values(p_actor,week_begin,1)
     on conflict(week_start,member) do update set minutes=w.minutes+1;
    update v2_admin_private.video_week set notified=true
     where member=p_actor and week_start=week_begin and not unlimited and not notified and minutes>=60+bonus
     returning 60+bonus into threshold_minutes;
    if found then
     msg='Vidéo Live · '||threshold_minutes||' min de diffusion atteintes cette semaine. La vidéo continue sans restriction. Remise à zéro lundi à minuit (Paris).';
     insert into public.v2_account_notices(owner_id,body,push_state) values(p_actor,msg,'inbox');
     return jsonb_build_object('weeklyVideoAlert',msg);
    end if;
   end if;
  end if;
  return '{}'::jsonb;
 end if;
 if p_op not in ('overview','live','photos') then perform pg_advisory_xact_lock(175205,5);end if;
 if not exists(select from auth.users u join public.coaching_remote_users m on m.id=u.id where m.enabled and m.id=p_actor and u.raw_app_meta_data->>'admin_role'='owner_admin') then raise exception 'owner_required' using errcode='42501';end if;
 if p_op='photos' then
  return coalesce((select jsonb_object_agg(id,profile_photo) from public.coaching_remote_users where enabled and id in (select value::uuid from jsonb_array_elements_text(p->'ids') limit 16)),'{}');
 end if;
 if p_op in ('overview','live') then
  out_data=jsonb_build_object('sampled',now(),'online',(select count(*) from v2_admin_private.activity where seen>=now()-interval '2 minutes'),
  'video',(select count(*) from v2_admin_private.activity where camera and seen>=now()-interval '2 minutes'),
  'ops',(select count(*) from public.ops_live_publications where closed_at is null and stopped_at is null and not mission_finished and active_deadline>now()),
  'coaching',(select count(*) from public.coaching_remote_sessions where state#>>'{search,phase}'='SEARCH_RUNNING' and updated_at>=now()-interval '2 hours'),
  'errors',(select count(*) from v2_admin_private.failures where stamp>now()-interval '24 hours'),
  'bytes',pg_database_size(current_database()));
  if p_op='live' then return out_data;end if;
  return out_data||jsonb_build_object(
   'videoWeek',coalesce((select jsonb_object_agg(member,jsonb_build_object('weekly',minutes,'bonus',bonus,'unlimited',unlimited)) from v2_admin_private.video_week where week_start=week_begin),'{}'::jsonb),
   'videoMonth',coalesce((select jsonb_object_agg(member,to_jsonb(v)-'member'-'last_sample') from v2_admin_private.video_month v where period=period_start),'{}'::jsonb),
   'counts',(with tracks as (
    select state#>>'{session,roles,driver}' uid,'coaching' t,null::text ops_status from public.coaching_remote_sessions where state#>>'{search,phase}' in ('DEBRIEF','ARCHIVED')
    and state#>>'{search,gpsSearch,phase}'='finished' and state#>>'{search,gpsSearch,provenance}'='device-geolocation'
    and state#>>'{search,gpsSearch,actorId}'=state#>>'{session,roles,driver}' and state#>>'{search,gpsSearch,segments,0,0}' is not null
    union all select owner_id::text,'ops',payload->>'status' from public.v2_personal_records where kind='ops' and deleted_at is null and (payload->>'status'='À compléter' or (payload->>'status' in ('Terminée','Archivée') and payload->>'completedAt' is not null))
    and payload->>'gpsOwnerId'=owner_id::text and payload#>>'{gpsTrack,phase}'='finished'
    and payload#>>'{gpsTrack,provenance}'='device-geolocation' and payload#>>'{gpsTrack,segments,0,0}' is not null)
    select jsonb_object_agg(uid,jsonb_build_array(c,o,archived,pending)) from (select uid,count(*) filter(where t='coaching') c,count(*) filter(where t='ops') o,
     count(*) filter(where ops_status='Archivée') archived,count(*) filter(where ops_status='À compléter') pending from tracks group by uid) totals),
   'groups',(select jsonb_agg(to_jsonb(g)||jsonb_build_object('ids',(select coalesce(jsonb_agg(member),'[]') from v2_admin_private.roster where org=g.id)) order by name) from v2_admin_private.organizations g),
   'campaigns',(select jsonb_agg(to_jsonb(q)) from (select c.id,c.label,c.suffix,c.max_uses,coalesce(jsonb_agg(r.member_id) filter(where r.member_id is not null),'[]') ids from v2_premium_private.codes c left join v2_premium_private.redemptions r on r.code_id=c.id group by c.id order by c.created_at desc) q),
   'notices',(select jsonb_agg(to_jsonb(t)) from (select id,audience,due,sent,recipients,left(body,70) as preview from v2_admin_private.broadcasts order by due desc limit 50)t),
   'budget',(select jsonb_agg(to_jsonb(x)) from v2_admin_private.budget x));
 end if;
 if p->'confirmed' is distinct from 'true'::jsonb then raise exception 'confirmation_required';end if;
 req=(p->>'requestId')::uuid;
 insert into v2_admin_private.hub_requests(actor,id,op) values(p_actor,req,p_op) on conflict do nothing;
 if not found then return jsonb_build_object('duplicate',true);end if;
 if p_op='campaign' then
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') not in (1,10,25,50) then raise exception 'invalid_batch';end if;
  for item in select value from jsonb_array_elements(p->'items') loop
   out_data=v2_premium_private.catalog(p_actor,'create',null,item);
   if not (out_data->>'created')::boolean then raise exception 'duplicate_code';end if;
  end loop;
 elsif p_op in ('bulk','group','renew') then
  if p_op='renew' then
   org_id=(p->>'group')::uuid;
   select array_agg(member order by member) into ids from v2_admin_private.roster where org=org_id;
  else
   select array_agg(distinct value::uuid order by value::uuid) into ids from jsonb_array_elements_text(p->'ids');
  end if;
  n=coalesce(cardinality(ids),0);
  if n not between 1 and 500 or exists(select from unnest(ids) i left join auth.users u on u.id=i left join public.coaching_remote_users m on m.id=i where m.enabled is not true or u.id is null or u.raw_app_meta_data->>'admin_role'='owner_admin') then raise exception 'invalid_recipients';end if;
  if p_op='group' then
   if n>(p->>'seats')::integer then raise exception 'capacity';end if;
   if nullif(p->>'group','') is null then insert into v2_admin_private.organizations(name,seats) values(trim(p->>'name'),(p->>'seats')::integer) returning id into org_id;
   else
    org_id=(p->>'group')::uuid;
    update v2_admin_private.organizations set name=trim(p->>'name'),seats=(p->>'seats')::integer where id=org_id;
    delete from v2_admin_private.roster where org=org_id;
   end if;
   insert into v2_admin_private.roster select org_id,unnest(ids);
  else
   if p_op='renew' and (select array_agg(value::uuid order by value::uuid) from jsonb_array_elements_text(p->'ids')) is distinct from ids then raise exception 'roster_changed';end if;
   foreach member_id in array ids loop
    perform v2_premium_private.member_command(p_actor,case when p_op='bulk' and p->>'right'='science' then 'assign-scientific-role' else 'gift-premium' end,member_id,p);
   end loop;
  end if;
 elsif p_op='announce' then
  when_due=coalesce(nullif(p->>'due','')::timestamptz,now());
  if p->>'audience'='one' and not exists(select from public.coaching_remote_users where id=(p->>'target')::uuid and enabled) then raise exception 'target_required';end if;
  insert into v2_admin_private.broadcasts(id,actor,audience,target,body,due) values(req,p_actor,p->>'audience',case when p->>'audience'='one' then (p->>'target')::uuid end,trim(p->>'body'),when_due);
  if when_due<=now() then n=v2_admin_private.dispatch_notice(req);end if;
 elsif p_op='cancel' then
  delete from v2_admin_private.broadcasts where id=(p->>'notice')::uuid and sent is null;
  if not found then raise exception 'already_sent';end if;
 elsif p_op='videoAllowance' then
  member_id=(p->>'target')::uuid;
  if not exists(select from public.coaching_remote_users where id=member_id and enabled) then raise exception 'invalid_member';end if;
  insert into v2_admin_private.video_week as w(member,week_start,bonus,unlimited)
   values(member_id,week_begin,(p->>'bonus')::integer,(p->>'unlimited')::boolean)
   on conflict(week_start,member) do update set bonus=excluded.bonus,unlimited=excluded.unlimited,
    notified=case when w.minutes<60+excluded.bonus then false else w.notified end;
 elsif p_op='budget' then
  insert into v2_admin_private.budget(provider,spend,ceiling,updated,fixed) values(p->>'provider',(p->>'spend')::numeric,(p->>'ceiling')::numeric,now(),coalesce((p->>'fixed')::numeric,0))
   on conflict(provider) do update set spend=excluded.spend,ceiling=excluded.ceiling,fixed=excluded.fixed,updated=now();
 else raise exception 'unknown_operation';end if;
 return jsonb_build_object('ok',true,'count',n);
end $$;
revoke all on function public.v2_admin_hub(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.v2_admin_hub(uuid,text,jsonb) to service_role;

create function v2_admin_private.purge_video_month() returns void language sql set search_path='' as $$
 delete from v2_admin_private.video_week where week_start < (date_trunc('week',now() at time zone 'Europe/Paris')-interval '7 days')::date;
 delete from v2_admin_private.video_month where period < (date_trunc('month',now() at time zone 'UTC')-interval '1 month')::date;
$$;
revoke all on function v2_admin_private.purge_video_month() from public,anon,authenticated;
select cron.schedule('piste-video-month-cleanup','15 0 1 * *','select v2_admin_private.purge_video_month()');
