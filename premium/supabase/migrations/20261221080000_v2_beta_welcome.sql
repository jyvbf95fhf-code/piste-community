create table if not exists v2_admin_private.beta_welcome_policy (
 singleton boolean primary key check (singleton),
 opens_at timestamptz not null default clock_timestamp()
);
insert into v2_admin_private.beta_welcome_policy(singleton) values(true) on conflict do nothing;
create table if not exists v2_admin_private.beta_welcome_seen (
 member uuid primary key references auth.users(id) on delete cascade,
 dismissed_at timestamptz not null default now()
);
revoke all on v2_admin_private.beta_welcome_policy, v2_admin_private.beta_welcome_seen from public, anon, authenticated;

create or replace function public.v2_beta_welcome(p_owner uuid, p_dismiss boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_owner is distinct from auth.uid() then
   raise insufficient_privilege;
 end if;
 if not exists (
   select 1 from auth.users u cross join v2_admin_private.beta_welcome_policy p
   where u.id=p_owner and u.created_at >= p.opens_at
 ) then return false; end if;
 if p_dismiss then
   insert into v2_admin_private.beta_welcome_seen(member) values(p_owner) on conflict do nothing;
   return false;
 end if;
 return not exists(select 1 from v2_admin_private.beta_welcome_seen where member=p_owner);
end;
$$;
revoke all on function public.v2_beta_welcome(uuid,boolean) from public, anon, authenticated;
grant execute on function public.v2_beta_welcome(uuid,boolean) to authenticated;
