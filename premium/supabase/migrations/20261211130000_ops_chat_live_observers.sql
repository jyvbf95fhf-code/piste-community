create or replace function public.ops_team_chat(p_id uuid,p_actor uuid,p_action text,p_message uuid default null,p_text text default null,p_read uuid[] default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 pub public.ops_live_publications;
 team uuid[];
 targets uuid[] := array[]::uuid[];
 active boolean;
 messages jsonb;
begin
 -- Serialize writes with publication changes and evaluate access against this generation.
 if p_action='send' then
  select * into pub from public.ops_live_publications where id=p_id for update;
 else
  select * into pub from public.ops_live_publications where id=p_id;
 end if;
 if not found or not public.ops_live_authorized(p_id,p_actor) then
  raise exception 'Conversation inaccessible' using errcode='42501';
 end if;
 select coalesce(array_agg(u.id),array[]::uuid[]) into team
 from public.coaching_remote_users u
 join (
  select pub.owner_id as id
  union
  select a.user_id from public.ops_live_access a
  where a.publication_id=p_id and a.generation=pub.generation and a.scope='publication' and a.revoked_at is null
 ) participant on participant.id=u.id
 where u.enabled and public.ops_live_authorized(p_id,u.id);
 if not p_actor=any(team) then raise exception 'Équipe uniquement' using errcode='42501'; end if;
 active:=pub.closed_at is null and pub.stopped_at is null and pub.active_deadline>statement_timestamp();
 if p_action='send' then
  if not active then raise exception 'Mission terminée' using errcode='42501'; end if;
  if p_message is null or p_text is null or char_length(btrim(p_text)) not between 1 and 120 then
   raise exception 'Message invalide' using errcode='22023';
  end if;
  if exists (select 1 from private.ops_team_messages m where m.publication_id=p_id and m.generation=pub.generation and m.id=p_message) then
   if not exists (select 1 from private.ops_team_messages m where m.publication_id=p_id and m.generation=pub.generation and m.id=p_message and m.sender_id=p_actor and m.body=btrim(p_text)) then
    raise exception 'Identifiant réutilisé' using errcode='PT409';
   end if;
  else
   if (select count(*) from private.ops_team_messages m where m.publication_id=p_id and m.generation=pub.generation)>=500 then
    raise exception 'Conversation pleine' using errcode='22023';
   end if;
   insert into private.ops_team_messages(publication_id,generation,id,sender_id,body) values(p_id,pub.generation,p_message,p_actor,btrim(p_text));
   select coalesce(array_agg(distinct s.owner_id),array[]::uuid[]) into targets
   from public.v2_push_subscriptions s where s.owner_id=any(team) and s.owner_id<>p_actor;
  end if;
 elsif p_action='read' then
  if coalesce(cardinality(p_read),0)>500 then raise exception 'Lecture invalide' using errcode='22023'; end if;
  insert into private.ops_team_message_reads(publication_id,generation,message_id,reader_id)
  select p_id,pub.generation,m.id,p_actor from private.ops_team_messages m
  where m.publication_id=p_id and m.generation=pub.generation and m.id=any(p_read) and m.sender_id<>p_actor
  on conflict do nothing;
 elsif p_action<>'list' or p_action is null then
  raise exception 'Opération inconnue' using errcode='22023';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'sender',coalesce(u.display_name,'Participant'),
 'text',m.body,'time',to_char(m.sent_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 'outgoing',m.sender_id=p_actor,'read',r.reader_id is not null) order by m.sent_at,m.id),'[]'::jsonb) into messages
 from private.ops_team_messages m
 left join public.coaching_remote_users u on u.id=m.sender_id
 left join private.ops_team_message_reads r on r.publication_id=p_id and r.generation=pub.generation and r.message_id=m.id and r.reader_id=p_actor
 where m.publication_id=p_id and m.generation=pub.generation;
 return jsonb_build_object('messages',messages,'canSend',active,'recipients',targets);
end;
$$;
