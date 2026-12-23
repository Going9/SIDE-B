-- Additive. Does not modify existing posts, sessions, editor roles or image policies.
BEGIN;
CREATE SCHEMA sideb_engagement;
REVOKE ALL ON SCHEMA sideb_engagement FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA sideb_engagement TO anon, authenticated;

CREATE TABLE public.article_views (
  post_id uuid PRIMARY KEY REFERENCES public.posts(id) ON DELETE CASCADE,
  views bigint NOT NULL DEFAULT 0 CHECK (views >= 0)
);
CREATE TABLE public.article_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  nickname text NOT NULL CHECK (char_length(nickname) BETWEEN 1 AND 24),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','hidden')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX article_comments_read ON public.article_comments(post_id,status,created_at DESC,id DESC);
CREATE INDEX article_comments_queue ON public.article_comments(status,created_at DESC,id DESC);
CREATE INDEX article_comments_recent ON public.article_comments(post_id,created_at DESC);
ALTER TABLE public.article_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.article_comments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.article_views, public.article_comments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.article_views, public.article_comments TO anon, authenticated;
GRANT UPDATE(status), DELETE ON public.article_comments TO authenticated;
CREATE POLICY read_views ON public.article_views FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY read_approved ON public.article_comments FOR SELECT TO anon,authenticated USING (status='approved');
CREATE POLICY editor_read ON public.article_comments FOR SELECT TO authenticated USING ((SELECT public.is_sideb_editor()));
CREATE POLICY editor_moderate ON public.article_comments FOR UPDATE TO authenticated
  USING ((SELECT public.is_sideb_editor())) WITH CHECK ((SELECT public.is_sideb_editor()));
CREATE POLICY editor_remove ON public.article_comments FOR DELETE TO authenticated USING ((SELECT public.is_sideb_editor()));

-- A random, per-article, per-day browser identifier; never an IP, UA, email or account ID.
CREATE TABLE sideb_engagement.guards (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  day date NOT NULL,
  reader uuid NOT NULL,
  seen_at timestamptz,
  last_comment timestamptz,
  submitted smallint NOT NULL DEFAULT 0,
  PRIMARY KEY(post_id,day,reader)
);
CREATE INDEX engagement_expiry ON sideb_engagement.guards(day);
CREATE INDEX engagement_recent ON sideb_engagement.guards(post_id,seen_at) WHERE seen_at IS NOT NULL;
ALTER TABLE sideb_engagement.guards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sideb_engagement.guards FROM PUBLIC,anon,authenticated;

-- Both mutations use the same short serialized critical section per article. Inputs are
-- bounded, and aggregate ceilings also apply when a client discards its local identifier.
CREATE FUNCTION sideb_engagement.record(p_post uuid,p_reader uuid,p_name text,p_body text,p_is_comment boolean)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  d date := timezone('UTC',now())::date;
  total bigint; updated integer;
  nick text := btrim(p_name,E' \t\n\r');
  msg text := btrim(p_body,E' \t\n\r');
BEGIN
  IF p_reader IS NULL OR p_is_comment IS NULL OR NOT EXISTS(SELECT 1 FROM public.posts WHERE id=p_post) THEN
    RAISE EXCEPTION 'Invalid article or reader' USING ERRCODE='22023';
  END IF;
  IF p_is_comment AND (nick IS NULL OR char_length(nick) NOT BETWEEN 1 AND 24 OR
                         msg IS NULL OR char_length(msg) NOT BETWEEN 1 AND 1000) THEN
    RAISE EXCEPTION 'Invalid comment' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_post::text, 16));
  DELETE FROM sideb_engagement.guards WHERE ctid IN
    (SELECT g.ctid FROM sideb_engagement.guards g WHERE g.day < d ORDER BY g.day LIMIT 32 FOR UPDATE SKIP LOCKED);
  IF p_is_comment THEN
    IF (SELECT count(*) FROM (SELECT 1 FROM public.article_comments WHERE post_id=p_post AND status='pending' LIMIT 100) t)>=100
      OR (SELECT count(*) FROM (SELECT 1 FROM public.article_comments WHERE post_id=p_post AND created_at > now()-interval '1 hour' LIMIT 30) t)>=30 THEN
      RAISE EXCEPTION 'Comment limit' USING ERRCODE='P0429';
    END IF;
    INSERT INTO sideb_engagement.guards AS g(post_id,day,reader,last_comment,submitted)
      VALUES(p_post,d,p_reader,now(),1) ON CONFLICT(post_id,day,reader) DO UPDATE
      SET last_comment=now(),submitted=g.submitted+1 WHERE g.submitted < 3 AND (g.last_comment IS NULL OR g.last_comment<=now()-interval '1 minute');
    GET DIAGNOSTICS updated = ROW_COUNT;
    IF updated=0 THEN RAISE EXCEPTION 'Comment limit' USING ERRCODE='P0429'; END IF;
    INSERT INTO public.article_comments(post_id,nickname,body) VALUES(p_post,nick,msg);
    RETURN 1;
  END IF;
  SELECT views INTO total FROM public.article_views WHERE post_id=p_post;
  IF EXISTS(SELECT 1 FROM sideb_engagement.guards WHERE post_id=p_post AND day=d AND reader=p_reader AND seen_at IS NOT NULL)
    OR (SELECT count(*) FROM (SELECT 1 FROM sideb_engagement.guards WHERE post_id=p_post AND seen_at > now()-interval '1 minute' LIMIT 600) t)>=600
    THEN RETURN COALESCE(total,0); END IF;
  INSERT INTO sideb_engagement.guards AS g(post_id,day,reader,seen_at) VALUES(p_post,d,p_reader,now())
    ON CONFLICT(post_id,day,reader) DO UPDATE SET seen_at=excluded.seen_at;
  INSERT INTO public.article_views AS v(post_id,views) VALUES(p_post,1)
    ON CONFLICT(post_id) DO UPDATE SET views=v.views+1 RETURNING views INTO total;
  RETURN total;
END $$;
REVOKE ALL ON FUNCTION sideb_engagement.record(uuid,uuid,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION sideb_engagement.record(uuid,uuid,text,text,boolean) TO anon,authenticated;

CREATE FUNCTION public.record_article_view_v1(p_post uuid,p_reader uuid) RETURNS bigint
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  SELECT sideb_engagement.record(p_post,p_reader,NULL,NULL,false)
$$;
CREATE FUNCTION public.submit_article_comment_v1(p_post uuid,p_reader uuid,p_name text,p_body text) RETURNS bigint
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  SELECT sideb_engagement.record(p_post,p_reader,p_name,p_body,true)
$$;
REVOKE ALL ON FUNCTION public.record_article_view_v1(uuid,uuid),public.submit_article_comment_v1(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_article_view_v1(uuid,uuid),public.submit_article_comment_v1(uuid,uuid,text,text) TO anon,authenticated;
-- Scheduled expiry independent of traffic on Supabase projects with pg_cron.
-- Without pg_cron stale day keys are also removed opportunistically above.
DO $schedule$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN
    PERFORM cron.schedule('sideb-expire-engagement-guards','15 0 * * *',
      'DELETE FROM sideb_engagement.guards WHERE day < timezone(''UTC'',now())::date');
  END IF;
END $schedule$;
COMMIT;
