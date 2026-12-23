import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
test("daily views, moderation, least privilege, limits, and deletion use real PostgreSQL roles", async () => {
  const db = new PGlite(),
    post = "11111111-1111-4111-8111-111111111111",
    reader = "22222222-2222-4222-8222-222222222222";
  const q = async (sql: string, params: any[] = []) =>
    (await db.query<{ n: number }>(sql, params)).rows[0]?.n;
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE TABLE public.posts(id uuid PRIMARY KEY); INSERT INTO public.posts VALUES('${post}');
    CREATE FUNCTION public.is_sideb_editor() RETURNS boolean LANGUAGE sql STABLE AS 'SELECT coalesce(current_setting(''mock.editor'',true), '''') = ''yes''';`);
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/016_article_engagement.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec("SET ROLE anon");
    const seen = () =>
      q("SELECT public.record_article_view_v1($1,$2)::int n", [post, reader]);
    const submit = (name: string, body: string, visitor = reader) =>
      q("SELECT public.submit_article_comment_v1($1,$2,$3,$4)::int n", [
        post,
        visitor,
        name,
        body,
      ]);
    assert.equal(await seen(), 1);
    assert.equal(await seen(), 1);
    assert.equal(await q("SELECT views::int n FROM public.article_views"), 1);
    await assert.rejects(
      q("UPDATE public.article_views SET views=3"),
      /permission/,
    );
    await assert.rejects(
      q("SELECT * FROM sideb_engagement.guards"),
      /permission/,
    );
    await assert.rejects(submit("  ", "hi"), /Invalid comment/);
    await assert.rejects(submit("guest", "a".repeat(1001)), /Invalid comment/);
    await assert.rejects(
      q(
        "SELECT public.record_article_view_v1(gen_random_uuid(),gen_random_uuid())",
      ),
      /Invalid article/,
    );
    await submit("reader", "First");
    await assert.rejects(submit("reader", "Second"), /Comment limit/);
    assert.equal(
      await q("SELECT count(*)::int n FROM public.article_comments"),
      0,
    );
    await assert.rejects(
      q(
        "INSERT INTO public.article_comments(nickname,body,post_id) VALUES ('guest','Second',$1)",
        [post],
      ),
      /permission/,
    );
    await assert.rejects(
      q("UPDATE public.article_comments SET status='approved'"),
      /permission/,
    );
    await db.exec("SET ROLE authenticated");
    assert.equal(
      await q("SELECT count(*)::int n FROM public.article_comments"),
      0,
    );
    assert.equal(
      (
        await db.query(
          "UPDATE public.article_comments SET status='approved' RETURNING id",
        )
      ).rows.length,
      0,
    );
    await db.exec("SET mock.editor='yes'");
    assert.equal(
      await q(
        "SELECT count(*)::int n FROM public.article_comments WHERE status='pending'",
      ),
      1,
    );
    await db.exec("UPDATE public.article_comments SET status='approved'");
    await db.exec("SET ROLE anon");
    assert.equal(
      await q("SELECT count(*)::int n FROM public.article_comments"),
      1,
    );
    await db.exec(
      "SET ROLE authenticated;UPDATE public.article_comments SET status='hidden';SET ROLE anon",
    );
    assert.equal(
      await q("SELECT count(*)::int n FROM public.article_comments"),
      0,
    );
    await db.exec(
      "SET ROLE authenticated;DELETE FROM public.article_comments;RESET ROLE",
    );
    await db.exec("UPDATE sideb_engagement.guards SET day=day-1");
    await db.exec("SET ROLE anon");
    assert.equal(await seen(), 2);
    await db.exec("RESET ROLE");
    assert.equal(
      await q("SELECT count(*)::int n FROM sideb_engagement.guards"),
      1,
    );
    await db.exec(
      `INSERT INTO public.article_comments(post_id,nickname,body) SELECT '${post}','n','body' FROM generate_series(1,30)`,
    );
    await db.exec("SET ROLE anon");
    await assert.rejects(
      submit("guest", "new browser", "33333333-3333-4333-8333-333333333333"),
      /Comment limit/,
    );
    await db.exec("RESET ROLE;DELETE FROM public.posts");
    assert.equal(
      await q("SELECT count(*)::int n FROM sideb_engagement.guards"),
      0,
    );
  } finally {
    await db.close();
  }
});
