create table v2_admin_private.video_pilot_grants (
 member uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null,
 changed_by uuid not null,
 changed_at timestamptz not null default now()
);
revoke all on v2_admin_private.video_pilot_grants from public, anon, authenticated;

create function public.v2_video_pilot_access(p_member uuid,p_enabled boolean default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); active boolean; protected boolean;
begin
 if actor is null or not exists(
   select 1 from auth.users u join public.coaching_remote_users c on c.id=u.id
   where u.id=actor and c.enabled and not c.qa and u.deleted_at is null
   and u.raw_app_meta_data->>'admin_role'='owner_admin'
 ) then raise insufficient_privilege; end if;
 select c.enabled,coalesce(u.raw_app_meta_data->>'admin_role'='owner_admin',false)
 into active,protected from auth.users u join public.coaching_remote_users c on c.id=u.id
 where u.id=p_member and u.deleted_at is null and not c.qa;
 if not found or protected or actor=p_member or (p_enabled is true and active is not true)
 then raise insufficient_privilege; end if;
 if p_enabled is not null then
  insert into v2_admin_private.video_pilot_grants(member,enabled,changed_by)
  values(p_member,p_enabled,actor) on conflict(member) do update
  set enabled=excluded.enabled,changed_by=actor,changed_at=now();
 end if;
 return coalesce((select enabled from v2_admin_private.video_pilot_grants where member=p_member),false);
end;
$$;
revoke all on function public.v2_video_pilot_access(uuid,boolean) from public,anon,authenticated;
grant execute on function public.v2_video_pilot_access(uuid,boolean) to authenticated;

create function public.v2_video_publishers()
returns uuid[] language sql stable security definer set search_path='' as $$
 select array(select g.member from v2_admin_private.video_pilot_grants g
 join public.coaching_remote_users c on c.id=g.member
 join auth.users u on u.id=g.member
 where g.enabled and c.enabled and not c.qa and u.deleted_at is null
 and (auth.role()='service_role' or g.member=auth.uid()))
$$;
revoke all on function public.v2_video_publishers() from public,anon,authenticated;
grant execute on function public.v2_video_publishers() to authenticated, service_role;
