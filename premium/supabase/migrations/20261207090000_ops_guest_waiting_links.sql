alter table public.ops_guest_demo_links
  add column local_mission_id text check (local_mission_id ~ '^operational-[0-9]+-[a-z0-9]+$'),
  alter column session_id drop not null,
  alter column generation drop not null,
  add constraint ops_guest_demo_link_target check (
    (session_id is not null and generation is not null)
    or (session_id is null and generation is null and local_mission_id is not null)
  );
