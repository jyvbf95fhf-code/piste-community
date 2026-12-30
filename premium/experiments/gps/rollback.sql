-- Stop all sandbox writers and readers first. Restore complete documents atomically.
begin;
lock table public.coaching_remote_sessions in access exclusive mode;
update public.coaching_remote_sessions set state=public.coaching_expand(id,state)
 where state ? '_gpsChunks';
drop function public.community_live_expanded(uuid,uuid);
drop view public.coaching_wire;
drop view public.coaching_expanded;
drop function public.coaching_commit_delta(uuid,uuid,uuid,text,bigint,jsonb,text,jsonb,jsonb);
drop function public.coaching_expand(uuid,jsonb);
drop table public.coaching_gps_chunks;
commit;
