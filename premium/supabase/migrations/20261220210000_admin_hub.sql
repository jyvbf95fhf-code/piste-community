-- Install before the matching coaching handler, keep console service-only.
alter table v2_premium_private.codes drop constraint codes_duration_check,
 add constraint codes_duration_check check(duration in ('7_days','1_month','3_months','6_months','1_year','permanent'));
CREATE OR REPLACE FUNCTION v2_premium_private.code_expiry(p_duration text, p_now timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
begin
 case p_duration when '7_days' then return p_now+interval '7 days'; when '6_months' then return p_now+interval '6 months'; when '1_month' then return p_now+interval '1 month'; when '3_months' then return p_now+interval '3 months'; when '1_year' then return p_now+interval '1 year'; when 'permanent' then return null; else raise exception 'invalid_duration' using errcode='22023';end case;
end $function$
;
CREATE OR REPLACE FUNCTION v2_admin_private.gift_record(previous jsonb, p_payload jsonb, p_actor uuid, p_now timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
declare expiry timestamptz;anchor timestamptz;active boolean;
begin
 if coalesce(p_payload->>'giftDuration','') not in ('7_days','6_months','1_month','3_months','1_year','permanent') then raise exception 'invalid_gift_duration';end if;
 active=previous->>'entitlement'='premium' and previous->>'source'='gift' and previous->>'revoked_at' is null and (previous->>'granted_at')::timestamptz<=p_now and (previous->>'expires_at' is null or (previous->>'expires_at')::timestamptz>p_now);
 if active and previous->>'expires_at' is null then return previous||jsonb_build_object('last_request_id',p_payload->>'requestId');end if;
 anchor=case when active then greatest(p_now,(previous->>'expires_at')::timestamptz) else p_now end;
 expiry=case p_payload->>'giftDuration' when '7_days' then anchor+interval '7 days' when '6_months' then anchor+interval '6 months' when '1_month' then anchor+interval '1 month' when '3_months' then anchor+interval '3 months' when '1_year' then anchor+interval '1 year' else null end;
 return jsonb_build_object('entitlement','premium','source','gift','source_id',p_actor,'granted_by',p_actor,'granted_at',case when active then (previous->>'granted_at')::timestamptz else p_now end,'last_granted_at',p_now,'expires_at',expiry,'revoked_at',null,'last_request_id',p_payload->>'requestId');
end $function$
;
create table v2_admin_private.organizations(
 id uuid primary key default gen_random_uuid(),name text unique not null check(length(btrim(name)) between 2 and 80),
 seats int not null check(seats between 1 and 500));
create table v2_admin_private.roster(
 org uuid references v2_admin_private.organizations on delete cascade,
 member uuid references public.coaching_remote_users on delete cascade,primary key(org,member));
create table v2_admin_private.hub_requests(
 actor uuid references auth.users on delete cascade,id uuid,op text not null,created_at timestamptz default now(),primary key(actor,id));
create table v2_admin_private.broadcasts(
 id uuid primary key,actor uuid not null references auth.users on delete cascade,
 audience text not null check(audience in ('one','all','premium')), target uuid references auth.users on delete cascade,
 body text not null check(length(btrim(body)) between 1 and 600),due timestamptz not null,sent timestamptz,recipients int);
create table v2_admin_private.activity(
 member uuid primary key references public.coaching_remote_users on delete cascade,seen timestamptz not null,camera boolean not null);
create table v2_admin_private.failures(
 stamp timestamptz not null default now(),status integer not null check(status between 500 and 599));
create index hub_failures_idx on v2_admin_private.failures(stamp);
create table v2_admin_private.budget(provider text primary key check(provider in ('Supabase','Vercel','LiveKit')),
 spend numeric not null check(spend between 0 and 1000000),ceiling numeric not null check(ceiling between 1 and 1000000),
 updated timestamptz not null default now());
revoke all on v2_admin_private.organizations,v2_admin_private.roster,v2_admin_private.hub_requests,v2_admin_private.broadcasts,v2_admin_private.activity,v2_admin_private.failures,v2_admin_private.budget from public,anon,authenticated;

create or replace function v2_admin_private.dispatch_notice(p_id uuid) returns integer
language plpgsql set search_path='' as $$
declare b v2_admin_private.broadcasts;total int;
begin
 select * into b from v2_admin_private.broadcasts where id=p_id and due<=now() and sent is null for update;
 if not found then return 0;end if;
 if not exists(select from auth.users u join public.coaching_remote_users m on m.id=u.id where m.enabled and m.id=b.actor and u.raw_app_meta_data->>'admin_role'='owner_admin') then return 0;end if;
 insert into public.v2_account_notices(owner_id,body,push_state)
 select u.id,b.body,'inbox' from auth.users u join public.coaching_remote_users m on m.id=u.id
 where m.enabled and (b.audience='one' and u.id=b.target or not coalesce(m.qa,false) and (b.audience='all' or b.audience='premium' and (
 u.raw_app_meta_data->>'admin_role'='owner_admin' or v2_premium_private.entitlement(u.id) is not null or
 exists(select from (values (u.raw_app_meta_data->'premium_gift'),(u.raw_app_meta_data->'premium_entitlement')) as records(g)
 where g->>'entitlement'='premium' and g->>'source' in ('premium','gift','admin_grant','access_code')
 and g->>'revoked_at' is null and coalesce(g->>'status','') not in ('expired','inactive','revoked')
 and (g->>'granted_at')::timestamptz<=now() and (g->>'expires_at' is null or (g->>'expires_at')::timestamptz>now())))));
 get diagnostics total=row_count;
 update v2_admin_private.broadcasts set sent=now(),recipients=total where id=b.id;
 return total;
end $$;
create or replace function v2_admin_private.run_hub() returns void language plpgsql set search_path='' as $$
declare k uuid;
begin
 for k in select id from v2_admin_private.broadcasts where sent is null and due<=now() order by due limit 25 for update skip locked loop
  perform v2_admin_private.dispatch_notice(k);
 end loop;
 delete from v2_admin_private.activity where seen<now()-interval '5 minutes';
 delete from v2_admin_private.failures where stamp<now()-interval '25 hours';
 delete from v2_admin_private.broadcasts where sent<now()-interval '30 days';
end $$;
select cron.schedule('piste-admin-inbox','* * * * *','select v2_admin_private.run_hub()');
revoke all on function v2_admin_private.dispatch_notice(uuid),v2_admin_private.run_hub() from public,anon,authenticated;

create or replace function public.v2_admin_hub(p_actor uuid,p_op text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare req uuid;org_id uuid;member_id uuid;ids uuid[];item jsonb;out_data jsonb;n int;when_due timestamptz;
begin
 if p_op='failure' then
  insert into v2_admin_private.failures(status) values((p->>'status')::int);return '{}'::jsonb;
 end if;
 if p_op='heartbeat' then
  insert into v2_admin_private.activity select id,now(),p->'camera'='true'::jsonb from public.coaching_remote_users where id=p_actor and enabled
   on conflict(member) do update set seen=now(),camera=excluded.camera where v2_admin_private.activity.seen<now()-interval '15 seconds';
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
   'counts',(with tracks as (
    select state#>>'{session,roles,driver}' uid,'coaching' t from public.coaching_remote_sessions where state#>>'{search,phase}' in ('DEBRIEF','ARCHIVED')
    and state#>>'{search,gpsSearch,phase}'='finished' and state#>>'{search,gpsSearch,provenance}'='device-geolocation'
    and state#>>'{search,gpsSearch,actorId}'=state#>>'{session,roles,driver}' and state#>>'{search,gpsSearch,segments,0,0}' is not null
    union all select owner_id::text,'ops' from public.v2_personal_records where kind='ops' and deleted_at is null and payload->>'status' in ('Terminée','Archivée')
    and payload->>'gpsOwnerId'=owner_id::text and payload->>'completedAt' is not null and payload#>>'{gpsTrack,phase}'='finished'
    and payload#>>'{gpsTrack,provenance}'='device-geolocation' and payload#>>'{gpsTrack,segments,0,0}' is not null)
    select jsonb_object_agg(uid,jsonb_build_array(c,o)) from (select uid,count(*) filter(where t='coaching') c,count(*) filter(where t='ops') o from tracks group by uid) totals),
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
 elsif p_op='budget' then
  insert into v2_admin_private.budget values(p->>'provider',(p->>'spend')::numeric,(p->>'ceiling')::numeric,now())
   on conflict(provider) do update set spend=excluded.spend,ceiling=excluded.ceiling,updated=now();
 else raise exception 'unknown_operation';end if;
 return jsonb_build_object('ok',true,'count',n);
end $$;
revoke all on function public.v2_admin_hub(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.v2_admin_hub(uuid,text,jsonb) to service_role;
