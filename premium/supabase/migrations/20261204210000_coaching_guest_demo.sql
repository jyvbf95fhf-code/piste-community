create table public.coaching_guest_demo_links (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text unique check (token_hash ~ '^[0-9a-f]{64}$'),
  session_id uuid references public.coaching_remote_sessions(id) on delete set null,
  bound_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  check (session_id is null or bound_at is not null),
  check (token_hash is null or expires_at is not null)
);

alter table public.coaching_guest_demo_links enable row level security;
revoke all on table public.coaching_guest_demo_links from public, anon, authenticated;
grant select, insert, update on table public.coaching_guest_demo_links to service_role;
