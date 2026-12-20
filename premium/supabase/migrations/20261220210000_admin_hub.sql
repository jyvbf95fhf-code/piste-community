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
