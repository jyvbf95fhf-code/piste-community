// Pipe the generated SQL to psql -v ON_ERROR_STOP=1 against a test database.
// Only synthetic rows, temporary functions and tables. No application writes.
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../supabase/migrations/20261220171000_v2_command_receipts.sql',import.meta.url),'utf8');
console.log(`begin;
create temp table coaching_remote_users(id uuid primary key,enabled boolean);
create temp table community_feed_posts(like public.community_feed_posts including indexes including defaults);
create temp table community_feed_commands(like public.community_feed_commands including indexes including defaults);
create temp table community_feed_likes(like public.community_feed_likes including indexes including defaults);
create temp table v2_personal_commands(like public.v2_personal_commands including indexes including defaults);
create temp table v2_personal_records(like public.v2_personal_records including indexes including defaults);
create function pg_temp.community_require_actor(uuid) returns void language plpgsql as $$begin if not exists(select from pg_temp.coaching_remote_users where id=$1 and enabled) then raise insufficient_privilege;end if;end$$;
create function pg_temp.community_feed_visible(uuid,uuid) returns boolean language sql as $$select true$$;
create function pg_temp.community_feed_snapshot(uuid) returns jsonb language sql as $$select '{"legacy":true}'::jsonb$$;
create function pg_temp.community_feed_window_v1(uuid,int) returns jsonb language sql as $$select jsonb_build_object('ownerId',$1,'n',$2)$$;
`
 +sql.replaceAll('public.','pg_temp.').replaceAll('private.','pg_temp.')
 +`do $test$
declare
 a uuid:=gen_random_uuid();c uuid:=gen_random_uuid();s uuid:=gen_random_uuid();r jsonb;x jsonb;
 b jsonb:=jsonb_build_object('action','create-post','commandId',c,'post','{"type":"session","visibility":"contacts","attachment":{"type":"session","sourceId":"ops:fake"}}'::jsonb);
 payload jsonb:=jsonb_build_object('gpsTrack',repeat('x',10000));
begin
 insert into pg_temp.coaching_remote_users values(a,true);
 r:=pg_temp.community_feed_command_window_v2(a,b,0);
 if r<>jsonb_build_object('ownerId',a,'createdPostId',c) then raise exception 'ack';end if;
 if pg_temp.community_feed_command_window_v2(a,b,0)<>r then raise exception 'retry';end if;
 if pg_temp.community_feed_command_window_v2(a,jsonb_set(b,'{commandId}',to_jsonb(gen_random_uuid())),0)<>r then raise exception 'duplicate';end if;
 if (select count(*) from pg_temp.community_feed_posts)<>1 then raise exception 'duplicate rows';end if;
 begin perform pg_temp.community_feed_command_window_v2(a,b||'{"extra":1}',0);raise exception 'reuse';exception when sqlstate '22023' then null;end;
 begin perform pg_temp.community_feed_command_window_v2(gen_random_uuid(),b,0);raise exception 'auth';exception when insufficient_privilege then null;end;
 b:=jsonb_build_object('action','toggle-like','commandId',gen_random_uuid(),'postId',c);
 r:=pg_temp.community_feed_command_window_v2(a,b,5);
 if r<>jsonb_build_object('ownerId',a,'n',5) then raise exception 'window';end if;
 perform pg_temp.community_feed_command_window_v2(a,b,5);
 update pg_temp.community_feed_commands set fingerprint=b where command_id=(b->>'commandId')::uuid;
 if pg_temp.community_feed_command(a,b)<>'{"legacy":true}'::jsonb or (select count(*) from pg_temp.community_feed_likes)<>1 then raise exception 'legacy';end if;
 r:=pg_temp.v2_personal_commit(a,'ops',s,0,c,'put',payload);
 if exists(select from pg_temp.v2_personal_commands where accepted_record?'payload') then raise exception 'receipt';end if;
 perform pg_temp.v2_personal_commit(a,'ops',s,1,gen_random_uuid(),'put','{"gpsTrack":[1,2]}');
 if pg_temp.v2_personal_commit(a,'ops',s,0,c,'put',payload)<>r then raise exception 'ops replay';end if;
 begin perform pg_temp.v2_personal_commit(a,'ops',s,0,c,'put','{}');raise exception 'invalid replay' using errcode='XX000';exception when sqlstate 'P0001' then if sqlerrm<>'Command reused' then raise;end if;end;
 c:=gen_random_uuid();
 x:=pg_temp.v2_personal_commit(a,'ops',s,2,c,'remove','{}');
 if x->'payload'<>'{"gpsTrack":[1,2]}'::jsonb or x<>pg_temp.v2_personal_commit(a,'ops',s,2,c,'remove','{}') then raise exception 'remove';end if;
end $test$;
select true as passed;rollback;`);
