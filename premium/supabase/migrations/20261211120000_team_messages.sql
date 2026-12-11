grant usage on schema private to service_role;

create table private.ops_team_messages (
 publication_id uuid not null references public.ops_live_publications(id) on delete cascade,
 generation bigint not null,
 id uuid not null,
 sender_id uuid not null references auth.users(id),
 body text not null check (char_length(body) between 1 and 120),
 sent_at timestamptz not null default clock_timestamp(),
 primary key (publication_id,generation,id)
);
create table private.ops_team_message_reads (
 publication_id uuid not null,
 generation bigint not null,
 message_id uuid not null,
 reader_id uuid not null references auth.users(id),
 primary key (publication_id,generation,message_id,reader_id),
 foreign key (publication_id,generation,message_id)
 references private.ops_team_messages(publication_id,generation,id) on delete cascade
);
create table private.coaching_message_push_claims (
 session_id uuid not null references public.coaching_remote_sessions(id) on delete cascade,
 command_id uuid not null,
 primary key (session_id,command_id)
);
alter table private.ops_team_messages enable row level security;
alter table private.ops_team_message_reads enable row level security;
alter table private.coaching_message_push_claims enable row level security;
revoke all on private.ops_team_messages,private.ops_team_message_reads,private.coaching_message_push_claims from public,anon,authenticated;
grant select,insert on private.ops_team_messages,private.ops_team_message_reads to service_role;
grant insert on private.coaching_message_push_claims to service_role;
grant delete on private.ops_team_messages to service_role;

create function private.purge_ops_team_messages()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 delete from private.ops_team_messages where publication_id=new.id
 and (new.purged_at is not null or generation<>new.generation);
 return null;
end;
$$;
revoke all on function private.purge_ops_team_messages() from public,anon,authenticated;
grant execute on function private.purge_ops_team_messages() to service_role;
create trigger ops_team_messages_purge after update of generation,purged_at on public.ops_live_publications
for each row when (old.generation is distinct from new.generation or old.purged_at is distinct from new.purged_at)
execute function private.purge_ops_team_messages();


create function public.ops_team_chat(p_id uuid,p_actor uuid,p_action text,p_message uuid default null,p_text text default null,p_read uuid[] default null)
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
 where u.enabled and (u.id=pub.owner_id or exists (
  select 1 from public.ops_live_access a
  where a.publication_id=p_id and a.generation=pub.generation and a.user_id=u.id
   and a.scope='publication' and a.source_access_id is null and a.revoked_at is null
 ));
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

create function public.claim_coaching_message_push(p_id uuid,p_actor uuid,p_command uuid)
returns uuid[] language plpgsql security invoker set search_path='' as $$
declare state jsonb; targets uuid[];
begin
 select s.state into state
 from public.coaching_remote_sessions s join public.coaching_remote_commands c
 on c.session_id=s.id and c.command_id=p_command and c.actor_id=p_actor
 where s.id=p_id
   and s.state #> '{session,control,closure}' is null
   and s.state #>> '{search,phase}' not in ('DEBRIEF','ARCHIVED','CANCELLED','INTERRUPTED','LEFT');
 if not found then return array[]::uuid[]; end if;
 insert into private.coaching_message_push_claims values(p_id,p_command) on conflict do nothing;
 if not found then return array[]::uuid[]; end if;
 select array_agg(distinct u.id) into targets
 from jsonb_array_elements(state->'members') member
 join public.coaching_remote_users u on u.id::text=member->>'id' and u.enabled
 where u.id<>p_actor and not exists (
  select 1 from jsonb_array_elements(coalesce(nullif(state #> '{session,control,departures}','null'::jsonb),'[]'::jsonb)) departure
  where departure->>'participantId'=u.id::text
 ) and exists(select 1 from public.v2_push_subscriptions s where s.owner_id=u.id);
 return coalesce(targets,array[]::uuid[]);
end;
$$;
revoke all on function public.ops_team_chat(uuid,uuid,text,uuid,text,uuid[]),public.claim_coaching_message_push(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.ops_team_chat(uuid,uuid,text,uuid,text,uuid[]),public.claim_coaching_message_push(uuid,uuid,uuid) to service_role;
