create table v2_admin_private.ops_support (
 id uuid primary key default gen_random_uuid(),
 member uuid not null references public.coaching_remote_users(id) on delete cascade,
 sent timestamptz not null default now(), events jsonb not null
);
create index ops_support_member_time on v2_admin_private.ops_support(member,sent);
create table v2_admin_private.ops_recovery (
 publication uuid primary key, member uuid not null references public.coaching_remote_users(id) on delete cascade,
 saved timestamptz not null default now(), summary jsonb not null, points jsonb not null
);
alter table v2_admin_private.ops_support enable row level security;
alter table v2_admin_private.ops_recovery enable row level security;
revoke all on v2_admin_private.ops_support,v2_admin_private.ops_recovery from public,anon,authenticated;
create function public.v2_ops_support(p_action text,p_data jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); ev jsonb; last_s int:=-1;
begin
 if not exists(select from public.coaching_remote_users where id=u and enabled) then raise insufficient_privilege; end if;
 if p_action='send' then
  if jsonb_typeof(p_data) is distinct from 'array' or octet_length(p_data::text)>6000 then raise invalid_parameter_value;end if;
  if jsonb_array_length(p_data) not between 1 and 80 then raise invalid_parameter_value;end if;
  for ev in select value from jsonb_array_elements(p_data) loop
   if jsonb_typeof(ev)<>'array' or jsonb_array_length(ev)<>2 or jsonb_typeof(ev->0)<>'number' or (ev->>0)!~'^[0-9]{1,6}$' or jsonb_typeof(ev->1)<>'string' or (ev->>1) not in ('tracking_started','tracking_paused','tracking_resumed','tracking_stopped','acquiring','fresh','poor','recovering','stale','unavailable','denied','unsupported','hidden','offline','online','background','foreground','pagehide','pageshow','write_failed','write_ok','conflict','rescue_ok','rescue_failed','restored','screen_locked','unlock_press','unlock_cancel','unlock_ok','unlock_backup') then raise invalid_parameter_value;end if;
   if (ev->>0)::int not between greatest(0,last_s) and 604800 or (last_s=-1 and (ev->>0)::int<>0) then raise invalid_parameter_value;end if;
   last_s:=(ev->>0)::int;
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('ops-support-'||u::text,0));
  if exists(select from v2_admin_private.ops_support where member=u and sent>now()-interval '1 minute') then raise exception 'rate_limit';end if;
  insert into v2_admin_private.ops_support(member,events) values(u,p_data);
  return '{"ok":true}'::jsonb;
 elsif p_action='inbox' then
  if not exists(select from auth.users where id=u and raw_app_meta_data->>'admin_role'='owner_admin') then raise insufficient_privilege;end if;
  return (select coalesce(jsonb_agg(x),'[]'::jsonb) from (select m.display_name as name,s.sent,s.events from v2_admin_private.ops_support s join public.coaching_remote_users m on m.id=s.member where s.sent>now()-interval '7 days' order by s.sent desc limit 30) x);
 elsif p_action='recovery' then
  return coalesce((select summary from v2_admin_private.ops_recovery where member=u and saved>now()-interval '7 days' order by saved desc limit 1),'{}'::jsonb);
 elsif p_action='points' then
  return (select points from v2_admin_private.ops_recovery where member=u and saved>now()-interval '7 days' and publication::text=p_data->>'id');
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function public.v2_ops_support(text,jsonb) from public,anon;
grant execute on function public.v2_ops_support(text,jsonb) to authenticated;
select cron.schedule('piste-ops-support-retention','17 * * * *', $job$
delete from v2_admin_private.ops_support where sent<now()-interval '7 days';
delete from v2_admin_private.ops_recovery where saved<now()-interval '7 days';
$job$);