create function private.community_feed_coaching_session(p_author uuid, p_publication jsonb)
returns table (owner_id uuid, state jsonb)
language sql stable security invoker set search_path = '' as $$
  select s.owner_id, s.state
  from public.coaching_remote_sessions s
  where s.id = case
    when p_publication #>> '{attachment,sourceId}' ~ '^coaching:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then substring(p_publication #>> '{attachment,sourceId}' from 10)::uuid
  end
  and p_publication #>> '{attachment,type}' = 'session'
  and s.state #>> '{search,phase}' in ('DEBRIEF', 'ARCHIVED')
  and s.state->'members' @> jsonb_build_array(jsonb_build_object('id', p_author));
$$;

create function private.community_feed_coaching_team(p_actor uuid, p_author uuid, p_publication jsonb)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'initiator', owner.display_name,
    'participants', coalesce(team.participants, '[]'::jsonb),
    'via', coalesce(team.friends, '[]'::jsonb)
  )
  from private.community_feed_coaching_session(p_author, p_publication) s
  left join public.coaching_remote_users owner on owner.id = s.owner_id and owner.enabled
  cross join lateral (
    select
      jsonb_agg(jsonb_build_object('name', u.display_name, 'roles', roles.labels)
        order by (u.id = s.owner_id) desc, u.display_name, u.id) as participants,
      jsonb_agg(u.display_name order by u.display_name, u.id)
        filter (where f.status = 'accepted') as friends
    from jsonb_array_elements(s.state->'members') member
    join public.coaching_remote_users u on u.id::text = member->>'id' and u.enabled
    left join public.community_friendships f
      on f.user_low = least(p_actor, u.id) and f.user_high = greatest(p_actor, u.id)
    cross join lateral (
      select jsonb_agg(r.role order by r.position) as labels
      from (values ('driver', 1), ('traceur', 2), ('coach', 3), ('observer', 4)) r(role, position)
      where member->>'role' = r.role
         or s.state #>> array['session', 'roles', r.role] = u.id::text
         or (r.role = 'observer' and (s.state #> '{session,roles,observers}') ? u.id::text)
    ) roles
    where roles.labels is not null
  ) team;
$$;

create or replace function private.community_feed_visible(p_actor uuid, p_post uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select exists (
    select 1
    from public.community_feed_posts p
    join public.coaching_remote_users author on author.id = p.author_id and author.enabled
    where p.id = p_post and not p.deleted
      and (
        p.author_id = p_actor or p.publication->>'visibility' = 'community'
        or (p.publication->>'visibility' = 'contacts' and (
          exists (
            select 1 from public.community_friendships f
            where f.user_low = least(p_actor, p.author_id)
              and f.user_high = greatest(p_actor, p.author_id) and f.status = 'accepted'
          )
          or exists (
            select 1
            from private.community_feed_coaching_session(p.author_id, p.publication) s
            cross join lateral jsonb_array_elements(s.state->'members') member
            join public.coaching_remote_users u on u.id::text = member->>'id' and u.enabled
            join public.community_friendships f
              on f.user_low = least(p_actor, u.id) and f.user_high = greatest(p_actor, u.id)
            where f.status = 'accepted'
          )
        ))
      )
      and not exists (
        select 1 from public.community_feed_marks m
        where m.post_id = p.id and m.actor_id = p_actor and m.kind = 'hide-post'
      )
  );
$$;

create or replace function public.community_feed_snapshot(p_actor uuid, p_post_id uuid default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  posts jsonb;
  profiles jsonb;
begin
  perform private.community_require_actor(p_actor);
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
  into posts
  from (
    select p.id, p.author_id, p.created_at, p.publication
    from public.community_feed_posts p
    where (p_post_id is null or p.id = p_post_id) and private.community_feed_visible(p_actor, p.id)
    order by p.created_at desc, p.id
    limit 100
  ) q
  cross join lateral (select private.community_feed_coaching_team(p_actor, q.author_id, q.publication) as team) metadata;

  select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'displayName',u.display_name,'dogIds','[]'::jsonb)),'[]'::jsonb)
  into profiles
  from public.coaching_remote_users u
  where u.enabled and (u.id=p_actor or u.id in(
    select (j->>'authorId')::uuid from jsonb_array_elements(posts) j
    union
    select (c->>'authorId')::uuid from jsonb_array_elements(posts) j cross join lateral jsonb_array_elements(j->'comments') c
  ));
  return jsonb_build_object('version',1,'ownerId',p_actor,'posts',posts,'profiles',profiles);
end;
$$;

revoke all on function private.community_feed_coaching_session(uuid,jsonb),
  private.community_feed_coaching_team(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function private.community_feed_coaching_session(uuid,jsonb),
  private.community_feed_coaching_team(uuid,uuid,jsonb) to service_role;
