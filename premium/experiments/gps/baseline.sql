CREATE OR REPLACE FUNCTION public.coaching_commit(p_session_id uuid, p_actor_id uuid, p_command_id uuid, p_fingerprint text, p_expected bigint, p_state jsonb, p_invite text DEFAULT NULL::text, p_batch jsonb DEFAULT NULL::jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare current_row public.coaching_remote_sessions; previous public.coaching_remote_commands; invite public.coaching_remote_invites; point jsonb; begin
 if not exists(select 1 from public.coaching_remote_users where id=p_actor_id and enabled) then raise exception 'access_denied' using errcode='42501'; end if;
 if p_expected=-1 then
  insert into public.coaching_remote_sessions(id,owner_id,version,state) values(p_session_id,p_actor_id,0,p_state) on conflict do nothing;
 end if;
 select * into current_row from public.coaching_remote_sessions where id=p_session_id for update;
 if not found then raise exception 'session_not_found' using errcode='42501'; end if;
 select * into previous from public.coaching_remote_commands where session_id=p_session_id and command_id=p_command_id;
 if found then
  if previous.actor_id<>p_actor_id or previous.fingerprint<>p_fingerprint then raise exception 'command_reused' using errcode='22023'; end if;
  return previous.accepted_version;
 end if;
 if current_row.version<>greatest(p_expected,0) then raise exception 'version_conflict' using errcode='PT409'; end if;
 if p_expected=-1 and (current_row.owner_id<>p_actor_id or current_row.state<>p_state) then raise exception 'session_exists' using errcode='PT409'; end if;
 if p_invite is not null then
  select * into invite from public.coaching_remote_invites where token_hash=p_invite and session_id=p_session_id for update;
  if not found or invite.consumed_by is not null or invite.expires_at<=now() then raise exception 'invite_invalid' using errcode='42501'; end if;
  update public.coaching_remote_invites set consumed_by=p_actor_id where token_hash=p_invite;
 elsif not (current_row.state->'members' @> jsonb_build_array(jsonb_build_object('id',p_actor_id::text))) then raise exception 'not_member' using errcode='42501'; end if;
 if p_batch is not null then
  insert into public.coaching_remote_batches(session_id,actor_id,batch_id,kind) values(p_session_id,p_actor_id,p_command_id,p_batch->>'kind');
  for point in select value from jsonb_array_elements(p_batch->'points') loop
   insert into public.coaching_remote_points(session_id,actor_id,kind,sequence,segment_id,point) values(p_session_id,p_actor_id,p_batch->>'kind',(point->>'sequence')::bigint,point->>'segmentId',point);
  end loop;
 end if;
 update public.coaching_remote_sessions set state=p_state, version=(p_state->>'version')::bigint,updated_at=now() where id=p_session_id;
 insert into public.coaching_remote_commands values(p_session_id,p_command_id,p_actor_id,p_fingerprint,(p_state->>'version')::bigint);
 for point in select value from jsonb_array_elements(p_state->'members') loop
  perform realtime.send(jsonb_build_object('sessionId',p_session_id,'version',p_state->'version'),'version','coaching:'||p_session_id::text||':'||(point->>'id'),true);
 end loop;
 return (p_state->>'version')::bigint;
end $function$
;
