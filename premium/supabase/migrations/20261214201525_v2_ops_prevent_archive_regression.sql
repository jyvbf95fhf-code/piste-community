create or replace function private.v2_ops_prevent_archive_regression()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if old.kind='ops' and old.deleted_at is null and old.payload->>'status'='Archivée'
    and (new.payload->>'status' is distinct from 'Archivée' or new.payload->>'trackingState' is distinct from 'stopped') then
   raise exception 'Archived OPS cannot be reopened' using errcode='P0001';
 end if;
 return new;
end;
$$;
revoke all on function private.v2_ops_prevent_archive_regression() from public, anon, authenticated;
create trigger v2_ops_no_archive_regression before update on public.v2_personal_records for each row execute function private.v2_ops_prevent_archive_regression();
