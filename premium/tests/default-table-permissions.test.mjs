import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('The migration only restricts future public tables created by postgres',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 await db.exec(`
  create role anon; create role authenticated; create role service_role;
  alter default privileges for role postgres in schema public
   grant maintain, trigger, references, truncate on tables to anon, authenticated, service_role;
  create table public.existing(id int);
  alter table public.existing enable row level security;
  create policy own_read on public.existing for select to authenticated using (false);
  insert into public.existing values (1);
 `);
 const sql=await readFile(new URL('../supabase/migrations/20261212120000_v2_default_table_permissions.sql',import.meta.url),'utf8');
 await db.exec(sql);await db.exec(sql);
 await db.exec('create table public.future(id int)');
 for(const role of ['anon','authenticated','service_role']){
  const {rows:[row]}=await db.query(`select
   has_table_privilege($1,'public.existing','TRUNCATE') as existing,
   has_table_privilege($1,'public.future','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES,MAINTAIN') as future`,[role]);
  assert.equal(row.existing,true);assert.equal(row.future,role==='service_role');
 }
 assert.equal((await db.query('select * from public.existing')).rows.length,1);
 assert.equal((await db.query("select * from pg_policies where policyname='own_read'")).rows.length,1);
 await db.exec('grant select on public.future to authenticated');
 assert.equal((await db.query("select has_table_privilege('authenticated','public.future','select') as ok")).rows[0].ok,true);
});
