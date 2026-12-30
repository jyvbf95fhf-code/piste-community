-- Isolated benchmark only. No automatic migration or grant to mobile clients.
begin;
create table public.coaching_gps_chunks(
 session_id uuid not null references public.coaching_remote_sessions(id) on delete cascade,
 revision bigint not null, role text not null check(role in ('tracer','search')),
 idx integer not null check(idx>=0), points jsonb not null check(jsonb_array_length(points)>0),
 primary key(session_id,role,idx,revision)
);
alter table public.coaching_gps_chunks enable row level security;
revoke all on public.coaching_gps_chunks from public,anon,authenticated;
grant select,insert,delete on public.coaching_gps_chunks to service_role;

create function public.coaching_expand(sid uuid, doc jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare part record; result jsonb:=doc-'_gpsChunks';
begin
 if not doc ? '_gpsChunks' then return doc; end if;
 for part in
  select role,jsonb_agg(segment order by idx) as segments from (
   select role,idx,jsonb_agg(p.value order by revision,p.ord) segment
   from public.coaching_gps_chunks c cross join lateral jsonb_array_elements(c.points) with ordinality p(value,ord)
   where c.session_id=sid group by role,idx
  ) grouped group by role
 loop
  result:=jsonb_set(result,case when part.role='tracer' then '{tracer,gpsPose,segments}'::text[] else '{search,gpsSearch,segments}'::text[] end,part.segments);
 end loop;
 if (doc#>>'{_gpsChunks,tracer}')::bigint is distinct from
  (select count(*) from jsonb_array_elements(result#>'{tracer,gpsPose,segments}') a cross join lateral jsonb_array_elements(a.value))
 or (doc#>>'{_gpsChunks,search}')::bigint is distinct from
  (select count(*) from jsonb_array_elements(result#>'{search,gpsSearch,segments}') a cross join lateral jsonb_array_elements(a.value))
 then raise exception 'Journal GPS incomplet'; end if;
 return result;
end $$;
create view public.coaching_wire with (security_invoker=true) as
 select s.id,s.owner_id,s.version,s.state,
 case when s.state ? '_gpsChunks' then
 (select json_agg(ordered) from (
  select c.role,c.idx,c.points from public.coaching_gps_chunks c
  where c.session_id=s.id order by c.role,c.idx,c.revision
 ) ordered) end chunks
 from public.coaching_remote_sessions s;
revoke all on public.coaching_wire from public,anon,authenticated;
grant select on public.coaching_wire to service_role;
create view public.coaching_expanded with (security_invoker=true) as
 select id,owner_id,version,updated_at,public.coaching_expand(id,state) state from public.coaching_remote_sessions;
revoke all on public.coaching_expanded from public,anon,authenticated;
grant select on public.coaching_expanded to service_role;

-- Use the authorized result in the same snapshot. Preserve order and ended markers.
create function public.community_live_expanded(p_actor uuid,p_session_id uuid default null)
returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(case when item->'state' ? '_gpsChunks' then
 jsonb_set(item,'{state}',public.coaching_expand((item->>'id')::uuid,item->'state'))
 else item end order by n),'[]'::jsonb)
 from jsonb_array_elements(public.community_live_sessions(p_actor,p_session_id)) with ordinality t(item,n)
$$;
revoke all on function public.community_live_expanded(uuid,uuid) from public,anon,authenticated;
grant execute on function public.community_live_expanded(uuid,uuid) to service_role;

create function public.coaching_commit_delta(p_session_id uuid,p_actor_id uuid,p_command_id uuid,p_fingerprint text,p_expected bigint,p_state jsonb,p_invite text,p_batch jsonb,p_delta jsonb)
returns bigint language plpgsql set search_path='' as $$
declare old_doc jsonb; accepted bigint; archived boolean; chunk record;
begin
 -- Serialize with the original commit. It retains all membership, version,
 -- idempotency, GPS uniqueness and realtime checks in the same transaction.
 select state into old_doc from public.coaching_remote_sessions where id=p_session_id for update;
 archived:=exists(select 1 from public.coaching_remote_commands where session_id=p_session_id and command_id=p_command_id);
 if p_delta is not null then
  if p_batch is null or p_expected<0 or p_invite is not null or old_doc is null or
     (p_state->>'version')::bigint is distinct from p_expected+1 then raise exception 'invalid delta'; end if;
  if jsonb_typeof(p_state->'_gpsChunks') is distinct from 'object' then raise exception 'missing counts'; end if;
 end if;
 accepted:=public.coaching_commit(p_session_id,p_actor_id,p_command_id,p_fingerprint,p_expected,p_state,p_invite,p_batch);
 if archived then return accepted; end if;
 if p_delta is null then
  if old_doc ? '_gpsChunks' then delete from public.coaching_gps_chunks where session_id=p_session_id; end if;
  return accepted;
 end if;
 -- Import the existing checkpoint once, including legacy sessions and pauses.
 if not old_doc ? '_gpsChunks' then
  insert into public.coaching_gps_chunks
   select p_session_id,p_expected,t.role,s.n-1,s.value
   from (values ('tracer',old_doc#>'{tracer,gpsPose,segments}'),('search',old_doc#>'{search,gpsSearch,segments}')) t(role,segments)
   cross join lateral jsonb_array_elements(t.segments) with ordinality s(value,n);
 end if;
 insert into public.coaching_gps_chunks
  select p_session_id,accepted,d.role,d.idx,d.points from jsonb_to_recordset(p_delta) d(role text,idx integer,points jsonb);
 return accepted;
end $$;
revoke all on function public.coaching_expand(uuid,jsonb),public.coaching_commit_delta(uuid,uuid,uuid,text,bigint,jsonb,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.coaching_expand(uuid,jsonb),public.coaching_commit_delta(uuid,uuid,uuid,text,bigint,jsonb,text,jsonb,jsonb) to service_role;
commit;
