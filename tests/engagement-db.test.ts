import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("retiring comments archives existing rows; readers and editors retain only daily view counting", async () => {
  const db = new PGlite();
  const post = "11111111-1111-4111-8111-111111111111",
    reader = "22222222-2222-4222-8222-222222222222";
  const val = async (sql: string, args: string[] = []) =>
    (await db.query<{ n: number }>(sql, args)).rows[0]?.n;
  const migrate = async (file: string) =>
    db.exec(
      await readFile(
        new URL("../supabase/migrations/" + file, import.meta.url),
        "utf8",
      ),
    );
  const view = () =>
    val("SELECT public.record_article_view_v1($1,$2)::int n", [post, reader]);
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE TABLE public.posts(id uuid PRIMARY KEY); INSERT INTO public.posts VALUES('${post}');
      CREATE FUNCTION public.is_sideb_editor() RETURNS boolean LANGUAGE sql STABLE AS 'SELECT true';`);
    await migrate("016_article_engagement.sql");
    await db.exec("SET ROLE anon");
    assert.equal(await view(), 1);
    await db.query(
      "SELECT public.submit_article_comment_v1($1,$2,'reader','archived row')",
      [post, reader],
    );
    await db.exec(
      "RESET ROLE; UPDATE public.article_comments SET status='approved';",
    );
    await migrate("017_disable_comments.sql");
    for (const role of ["anon", "authenticated", "service_role"]) {
      await db.exec(`SET ROLE ${role}`);
      await assert.rejects(
        val("SELECT * FROM public.article_comments"),
        /permission/,
      );
      await assert.rejects(
        val("UPDATE public.article_comments SET status='hidden'"),
        /permission/,
      );
      await assert.rejects(
        val("DELETE FROM public.article_comments"),
        /permission/,
      );
      await assert.rejects(
        val(
          "INSERT INTO public.article_comments(post_id,nickname,body) VALUES($1,'reader','x')",
          [post],
        ),
        /permission/,
      );
      await assert.rejects(
        val("SELECT public.submit_article_comment_v1($1,$2,'reader','x')", [
          post,
          reader,
        ]),
        /permission/,
      );
      await assert.rejects(
        val("SELECT sideb_engagement.record($1,$2,'reader','x',true)", [
          post,
          reader,
        ]),
        /permission/,
      );
      if (role !== "service_role") {
        assert.equal(await view(), 1);
        assert.equal(
          await val("SELECT views::int n FROM public.article_views"),
          1,
        );
        await assert.rejects(
          val("SELECT * FROM sideb_engagement.guards"),
          /permission/,
        );
        await assert.rejects(
          val("UPDATE public.article_views SET views=3"),
          /permission/,
        );
      }
      await db.exec("RESET ROLE");
    }
    assert.equal(
      await val(
        "SELECT count(*)::int n FROM public.article_comments WHERE body='archived row' AND status='approved'",
      ),
      1,
    );
    await db.exec(
      "UPDATE sideb_engagement.guards SET day=day-1; SET ROLE anon",
    );
    assert.equal(await view(), 2);
    assert.equal(await view(), 2);
  } finally {
    await db.close();
  }
});
