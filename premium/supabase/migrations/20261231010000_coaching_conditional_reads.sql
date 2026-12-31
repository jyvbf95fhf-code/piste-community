-- Only the authenticated Coaching handler can request snapshots. The same
-- statement checks membership, orders the page and tests each revision.
create function public.coaching_conditional_read_v1(p_actor uuid,p_session uuid,p_known jsonb)
returns jsonb language sql stable security invoker set search_path='' as $$
 with page as materialized (
  select s.id,s.updated_at,s.state,
    s.version::text||'-'||s.xmin::text||'-'||(extract(epoch from s.updated_at)*1000000)::bigint::text as tag
  from public.coaching_remote_sessions s
  where (p_session is null or s.id=p_session)
    and s.state @> jsonb_build_object('members',jsonb_build_array(jsonb_build_object('id',p_actor)))
    and exists(select from public.coaching_remote_users u where u.id=p_actor and u.enabled)
  order by s.updated_at desc,s.id limit 30
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'tag',tag,'state',
   case when p_known->>id::text=tag then null else state end)
   order by updated_at desc,id),'[]'::jsonb) from page;
$$;
revoke all on function public.coaching_conditional_read_v1(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.coaching_conditional_read_v1(uuid,uuid,jsonb) to service_role;
