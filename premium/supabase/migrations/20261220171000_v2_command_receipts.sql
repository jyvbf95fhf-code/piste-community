-- Requires community_feed_window_v1. No rewrite of historical records.
-- Limit NULL is reserved for the original API, 0 acknowledges a background
-- publication, and 5..100 returns only the caller's authorized window.
create or replace function private.feed_reply_v2(p_actor uuid,p_limit int)
returns jsonb language plpgsql set search_path='' as $$
begin
 if p_limit is null then return public.community_feed_snapshot(p_actor); end if;
 if p_limit=0 then return jsonb_build_object('ownerId',p_actor); end if;
 return public.community_feed_window_v1(p_actor,p_limit);
end $$;

create or replace function private.feed_receipt_v2(body jsonb)
returns jsonb language sql immutable strict set search_path='' as $$
 select jsonb_build_object('sha256',encode(sha256(convert_to(body::text,'UTF8')),'hex'))
$$;

CREATE OR REPLACE FUNCTION private.feed_apply_v2(p_actor uuid, p_body jsonb, p_limit int)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare action text:=p_body->>'action';cid uuid:=(p_body->>'commandId')::uuid;pid uuid;prior jsonb;pub jsonb;answer jsonb;begin
 perform private.community_require_actor(p_actor);if cid is null or octet_length(p_body::text)>262144 then raise exception 'invalid_command' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('community-feed:'||p_actor::text,0));
 select fingerprint into prior from public.community_feed_commands where actor_id=p_actor and command_id=cid;
 if found then if prior<>p_body and prior<>private.feed_receipt_v2(p_body) then raise exception 'command_reused' using errcode='22023';end if;answer:=private.feed_reply_v2(p_actor,p_limit);if action='create-post' then answer:=answer||jsonb_build_object('createdPostId',cid);end if;return answer;end if;
 if action='create-post' then
 pub:=p_body->'post';if pub is null or pub->>'visibility' not in ('private','contacts','community') or length(pub->>'text')>1200 or (coalesce(pub->>'text','')='' and coalesce(pub->'attachment','null'::jsonb)='null'::jsonb) or pub->>'type' not in ('text','session','track') then raise exception 'invalid_post' using errcode='22023';end if;
 if (select count(*) from public.community_feed_posts where author_id=p_actor and created_at>now()-interval '1 hour')>=60 then raise exception 'post_rate_limit' using errcode='54000';end if;
 insert into public.community_feed_posts values(cid,p_actor,pub,now(),false);
 elsif action='update-profile' then
 if length(trim(p_body->>'displayName')) not between 1 and 80 then raise exception 'invalid_name' using errcode='22023';end if;update public.coaching_remote_users set display_name=trim(p_body->>'displayName') where id=p_actor;
 else
 pid:=(p_body->>'postId')::uuid;perform 1 from public.community_feed_posts where id=pid for update;
 if not private.community_feed_visible(p_actor,pid) then raise exception 'post_denied' using errcode='42501';end if;
 case action
 when 'toggle-like' then if exists(select 1 from public.community_feed_likes where post_id=pid and actor_id=p_actor) then delete from public.community_feed_likes where post_id=pid and actor_id=p_actor;else insert into public.community_feed_likes values(pid,p_actor);end if;
 when 'add-comment' then if length(trim(p_body->>'text')) not between 1 and 600 then raise exception 'invalid_comment' using errcode='22023';end if;insert into public.community_feed_comments values(gen_random_uuid(),pid,p_actor,p_body->>'text',now());
 when 'delete-comment' then delete from public.community_feed_comments where id=(p_body->>'commentId')::uuid and post_id=pid and author_id=p_actor;if not found then raise exception 'comment_denied' using errcode='42501';end if;
 when 'delete-post' then update public.community_feed_posts set deleted=true where id=pid and author_id=p_actor;if not found then raise exception 'post_denied' using errcode='42501';end if;
 when 'hide-post','report-post' then insert into public.community_feed_marks values(pid,p_actor,action) on conflict do nothing;
 else raise exception 'invalid_action' using errcode='22023';end case;end if;
 insert into public.community_feed_commands (actor_id,command_id,fingerprint) values(p_actor,cid,private.feed_receipt_v2(p_body));answer:=private.feed_reply_v2(p_actor,p_limit);if action='create-post' then answer:=answer||jsonb_build_object('createdPostId',cid);end if;return answer;end $function$;

create or replace function public.community_feed_command_before_auto(p_actor uuid,p_body jsonb)
returns jsonb language sql set search_path='' as $$
 select private.feed_apply_v2(p_actor,p_body,null)
$$;

CREATE OR REPLACE FUNCTION private.feed_dispatch_v2(p_actor uuid, p_body jsonb, p_limit int)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare existing public.community_feed_posts%rowtype;prior jsonb;cid uuid;pub jsonb;begin
 perform private.community_require_actor(p_actor);
 if p_body->>'action'='create-post' and p_body->'post'->'attachment'->>'type'='session' then
  cid:=(p_body->>'commandId')::uuid;pub:=p_body->'post';
  if cid is null or octet_length(p_body::text)>262144 or pub->>'visibility' not in ('private','contacts','community') then raise exception 'invalid_command' using errcode='22023';end if;
  perform pg_advisory_xact_lock(hashtextextended('community-feed:'||p_actor::text,0));
  select fingerprint into prior from public.community_feed_commands where actor_id=p_actor and command_id=cid;
  if found and prior<>p_body and prior<>private.feed_receipt_v2(p_body) then raise exception 'command_reused' using errcode='22023';end if;
  select * into existing from public.community_feed_posts p where p.author_id=p_actor and p.publication->'attachment'->>'type'='session' and p.publication->'attachment'->>'sourceId'=pub->'attachment'->>'sourceId' order by p.created_at,p.id limit 1 for update;
  if found then
   -- A repeated automatic publication must never revive or widen a private post.
   -- A newly requested private copy restricts the existing post atomically.
   if prior is null and pub->>'visibility'='private' then update public.community_feed_posts set publication=jsonb_set(publication,'{visibility}','"private"'::jsonb) where author_id=p_actor and publication->'attachment'->>'type'='session' and publication->'attachment'->>'sourceId'=pub->'attachment'->>'sourceId';end if;
   insert into public.community_feed_commands (actor_id,command_id,fingerprint) values(p_actor,cid,private.feed_receipt_v2(p_body)) on conflict do nothing;
   return private.feed_reply_v2(p_actor,p_limit)||jsonb_build_object('createdPostId',existing.id);
  end if;
 end if;
 return private.feed_apply_v2(p_actor,p_body,p_limit);
end $function$;

create or replace function public.community_feed_command(p_actor uuid,p_body jsonb)
returns jsonb language sql set search_path='' as $$
 select private.feed_dispatch_v2(p_actor,p_body,null)
$$;

create or replace function public.community_feed_command_window_v2(p_actor uuid,p_body jsonb,p_limit int)
returns jsonb language plpgsql set search_path='' as $$
begin
 if p_limit is null or (p_limit<>0 and p_limit not between 5 and 100) then
  raise exception 'invalid_window' using errcode='22023';
 end if;
 return private.feed_dispatch_v2(p_actor,p_body,p_limit);
end $$;
revoke all on function private.feed_reply_v2(uuid,int) from public,anon,authenticated;
grant execute on function private.feed_reply_v2(uuid,int) to service_role;
revoke all on function private.feed_receipt_v2(jsonb) from public,anon,authenticated;
grant execute on function private.feed_receipt_v2(jsonb) to service_role;
revoke all on function private.feed_apply_v2(uuid,jsonb,int) from public,anon,authenticated;
grant execute on function private.feed_apply_v2(uuid,jsonb,int) to service_role;
revoke all on function private.feed_dispatch_v2(uuid,jsonb,int) from public,anon,authenticated;
grant execute on function private.feed_dispatch_v2(uuid,jsonb,int) to service_role;
revoke all on function public.community_feed_command_window_v2(uuid,jsonb,int) from public,anon,authenticated;
grant execute on function public.community_feed_command_window_v2(uuid,jsonb,int) to service_role;

-- Only OPS put operations can recover the payload from an identical, verified
-- retry. Keep the original timestamps and revision. Deletes require the full row.
CREATE OR REPLACE FUNCTION public.v2_personal_commit(p_owner uuid, p_kind text, p_id uuid, p_expected bigint, p_command uuid, p_operation text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 prior public.v2_personal_commands%rowtype;
 current_record public.v2_personal_records%rowtype;
 fingerprint text;
 accepted jsonb;
 dog_ref uuid;
 dog_deleted timestamptz;
begin
 if p_owner is null or p_id is null or p_command is null or p_expected is null or p_expected < 0
 or p_kind is null or p_kind not in ('profile','dog','track','ops','session-dog-link')
 or p_operation is null or p_operation not in ('put','remove')
 or p_payload is null or jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text)>5500000 then
  raise exception 'Invalid persistence command' using errcode='22023';
 end if;
 if not exists (select 1 from public.coaching_remote_users where id=p_owner and enabled=true) then
  raise exception 'Pilot account not enabled' using errcode='42501';
 end if;
 fingerprint := encode(sha256(convert_to(jsonb_build_object('kind',p_kind,'id',p_id,'expected',p_expected,'operation',p_operation,'payload',p_payload)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended('v2-command:'||p_owner::text||':'||p_command::text,0));
 select * into prior from public.v2_personal_commands where owner_id=p_owner and command_id=p_command;
 if found then
  if prior.fingerprint<>fingerprint then raise exception 'Command reused' using errcode='P0001'; end if;
  if p_kind='ops' and p_operation='put' and prior.accepted_record->>'receipt'='ops-put-v1' then
   return (prior.accepted_record-'receipt') || jsonb_build_object('payload',p_payload);
  end if;
  return prior.accepted_record;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('v2-record:'||p_owner::text||':'||p_kind||':'||p_id::text,0));
 select * into current_record from public.v2_personal_records where owner_id=p_owner and kind=p_kind and id=p_id for update;
 if coalesce(current_record.revision,0)<>p_expected then raise exception 'Revision conflict' using errcode='P0001'; end if;
 if p_operation='put' and p_kind in ('profile','track','ops','session-dog-link') then
  dog_ref := nullif(case when p_kind='profile' then p_payload->>'primary_dog_id' else p_payload->>'dogId' end,'')::uuid;
  if dog_ref is not null then
   select deleted_at into dog_deleted from public.v2_personal_records where owner_id=p_owner and kind='dog' and id=dog_ref for share;
   if not found or dog_deleted is not null then raise exception 'Dog unavailable' using errcode='P0001'; end if;
  end if;
 end if;
 if p_operation='remove' and current_record.id is null then raise exception 'Record unavailable' using errcode='P0001'; end if;
 insert into public.v2_personal_records(owner_id,kind,id,schema_version,revision,payload,updated_at,deleted_at)
 values(p_owner,p_kind,p_id,1,p_expected+1,case when p_operation='remove' then current_record.payload else p_payload end,clock_timestamp(),case when p_operation='remove' then clock_timestamp() else null end)
 on conflict(owner_id,kind,id) do update set revision=excluded.revision,payload=excluded.payload,updated_at=excluded.updated_at,deleted_at=excluded.deleted_at
 returning * into current_record;
 accepted:=jsonb_build_object('schemaVersion',current_record.schema_version,'kind',current_record.kind,'id',current_record.id,'revision',current_record.revision,'payload',current_record.payload,'updatedAt',current_record.updated_at,'deletedAt',current_record.deleted_at);
 insert into public.v2_personal_commands(owner_id,command_id,fingerprint,accepted_record) values(p_owner,p_command,fingerprint,
  case when p_kind='ops' and p_operation='put'
    then (accepted-'payload')||jsonb_build_object('receipt','ops-put-v1')
    else accepted end);
 return accepted;
end;
$function$;
