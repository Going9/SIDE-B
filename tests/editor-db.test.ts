import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const sql=(path:string)=>readFile(new URL("../supabase/"+path,import.meta.url),"utf8");
test("real PostgreSQL: enrollment, restrictive policies, isolated writes and transactional media updates", async()=>{
 const db=new PGlite();
 const owner="11111111-1111-4111-8111-111111111111", other="22222222-2222-4222-8222-222222222222";
 try {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth; CREATE SCHEMA storage; GRANT USAGE ON SCHEMA auth,storage TO anon,authenticated;
  CREATE TABLE auth.users(id uuid PRIMARY KEY); INSERT INTO auth.users VALUES ('${owner}');
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
  CREATE TABLE public.posts(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,title text, slug text UNIQUE,category text,author_id uuid,subtitle text,description text,content text,cover_image text,background_color text,updated_at timestamptz);
  CREATE TABLE public.images(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),storage_path text,status text,user_id uuid);
  CREATE TABLE public.authors(user_id uuid);
  CREATE TABLE public.categories(id integer);CREATE TABLE public.pages(id integer);CREATE TABLE public.site_settings(id integer);
  CREATE TABLE storage.objects(bucket_id text,name text);
  INSERT INTO public.images(storage_path,status,user_id) VALUES ('content/shared','temp','${owner}'),('content/unrelated','temp','${owner}');
  INSERT INTO public.authors VALUES ('${owner}');`);
  for(const t of ["public.posts","public.images","public.authors","public.categories","public.pages","public.site_settings","storage.objects"]){
    await db.exec(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;GRANT SELECT,INSERT,UPDATE,DELETE ON ${t} TO authenticated;GRANT SELECT ON ${t} TO anon;
    CREATE POLICY base_read ON ${t} FOR SELECT TO PUBLIC USING (true);
    CREATE POLICY original_writers ON ${t} FOR ALL TO authenticated USING (true) WITH CHECK (true)`);
  }
  await db.exec(await sql("migrations/013_pause_image_cleanup_and_add_editors.sql"));
  await db.exec(await sql("migrations/014_editor_post_rpc.sql"));
  const enforce=await sql("operations/enforce-editor-access.sql"), enroll=await sql("operations/enroll-existing-editor.sql");
  await assert.rejects(db.exec(enforce),/no approved editors/); await db.exec("ROLLBACK");
  await assert.rejects(db.exec(enroll),/verified sole existing owner/);
  await db.exec(`SET sideb.verified_editor_id = '${owner}'`);await db.exec(enroll);await db.exec(enforce);
  assert.deepEqual((await db.query("SELECT deleted_count FROM public.cleanup_temp_images_older_than_24h()")).rows,[{deleted_count:0}]);
  await db.exec(`SET ROLE authenticated;SET request.jwt.claim.sub = '${other}'`);
  await assert.rejects(db.query("INSERT INTO public.posts(title) VALUES('unauthorized')"),/row-level security/);
  await assert.rejects(db.query("INSERT INTO storage.objects VALUES ('images','x')"),/row-level security/);
  await db.query("INSERT INTO storage.objects VALUES ('separate-bucket','x')");
  const run=(id:string|null,slug:string,paths:string[])=>db.query<{id:string}>("SELECT public.save_editor_post_v1($1,$2,$3) AS id",[id,JSON.stringify({slug,title:"Test",content:"editorial text"}),paths]);
  await assert.rejects(run(null,"disallowed",[]),/Editorial access required/);
  await db.exec(`SET request.jwt.claim.sub = '${owner}'`);
  await assert.rejects(run(null,"fails",["content/shared","content/zzz-missing"]),/Unregistered image/);
  assert.equal((await db.query<{status:string}>("SELECT status FROM public.images WHERE storage_path='content/shared'")).rows[0].status,"temp");
  const id=(await run(null,"first",["content/shared","public/legacy-cover"])).rows[0].id;
  await run(null,"second",["content/shared"]);await run(id,"first",["content/shared"]);
  await db.query("DELETE FROM public.posts WHERE id=$1",[id]);
  assert.deepEqual((await db.query("SELECT status FROM public.images ORDER BY storage_path")).rows,[{status:"active"},{status:"temp"}]);
  assert.deepEqual((await db.query("SELECT slug FROM public.posts")).rows,[{slug:"second"}]);
  await db.exec("SET ROLE anon");assert.deepEqual((await db.query("SELECT slug FROM public.posts")).rows,[{slug:"second"}]);
  await db.exec("RESET ROLE");await db.exec(await sql("operations/rollback-editor-access.sql"));
  assert.equal((await db.query<{n:number}>("SELECT count(*)::int AS n FROM sideb_private.editors")).rows[0].n,1);
 } finally {await db.close();}
});
