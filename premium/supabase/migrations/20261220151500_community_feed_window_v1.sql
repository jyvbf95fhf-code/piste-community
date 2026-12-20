-- Staged for the isolated feed API. No change to existing RPCs.
CREATE OR REPLACE FUNCTION public.community_feed_window_v1(p_actor uuid, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  posts jsonb;
  more boolean;
  profiles jsonb;
begin
  perform private.community_require_actor(p_actor);
  if p_limit is null or p_limit not between 5 and 100 then raise exception 'invalid_window';end if;
  -- Authorize before grouping; keep all shared contributions to a Coaching card.
  with visible as materialized (
    select p.id,p.created_at,
      case when p.publication#>>'{attachment,type}'='session'
             and p.publication#>>'{attachment,sourceId}' like 'coaching:%'
             and p.publication->>'visibility'<>'private'
           then jsonb_build_array(p.publication#>>'{attachment,sourceId}',p.publication->>'visibility')
           else to_jsonb(p.id) end grp
    from public.community_feed_posts p
    where private.community_feed_visible(p_actor,p.id)
    order by p.created_at desc,p.id limit 100
  ), groups_ordered as (
    select grp,row_number() over(order by first_date desc,first_id) as pos from (
      select distinct on (grp) grp,created_at first_date,id first_id from visible
      order by grp,created_at desc,id
    ) first_cards
  )
  select coalesce(jsonb_agg(
    q.publication || jsonb_build_object(
      'id', q.id, 'authorId', q.author_id, 'createdAt', q.created_at,
      'likes', coalesce((select jsonb_agg(l.actor_id order by l.actor_id)
        from public.community_feed_likes l where l.post_id = q.id), '[]'::jsonb),
      'comments', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'authorId', c.author_id, 'text', c.text, 'createdAt', c.created_at)
        order by c.created_at, c.id)
        from public.community_feed_comments c where c.post_id = q.id), '[]'::jsonb)
    ) || case when metadata.team is null then '{}'::jsonb
      else jsonb_build_object('coachingTeam', metadata.team) end
    order by q.created_at desc, q.id), '[]'::jsonb)
  ,exists(select 1 from groups_ordered where pos>p_limit)
  into posts,more
  from visible v join groups_ordered g on g.grp=v.grp and g.pos<=p_limit
  join public.community_feed_posts q on q.id=v.id
  cross join lateral (select private.community_feed_coaching_team(p_actor, q.author_id, q.publication) as team offset 0) metadata;

  select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'displayName',u.display_name,'dogIds','[]'::jsonb)),'[]'::jsonb)
  into profiles
  from public.coaching_remote_users u
  where u.enabled and (u.id=p_actor or u.id in(
    select (j->>'authorId')::uuid from jsonb_array_elements(posts) j
    union
    select (c->>'authorId')::uuid from jsonb_array_elements(posts) j cross join lateral jsonb_array_elements(j->'comments') c
  ));
  return jsonb_build_object('version',1,'ownerId',p_actor,'posts',posts,'profiles',profiles,'more',more);
end;
$function$
;
revoke execute on function public.community_feed_window_v1(uuid,integer) from public,anon,authenticated;
grant execute on function public.community_feed_window_v1(uuid,integer) to service_role;
