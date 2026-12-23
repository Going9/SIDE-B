-- Keep existing rows and all view totals. Seal the retired interface, including
-- the column-level update grant made by 016, without changing editor identity.
BEGIN;
REVOKE ALL ON public.article_comments FROM PUBLIC, anon, authenticated, service_role;
REVOKE UPDATE(status) ON public.article_comments FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.submit_article_comment_v1(uuid,uuid,text,text),
  sideb_engagement.record(uuid,uuid,text,text,boolean) FROM PUBLIC, anon, authenticated, service_role;

-- Only the fixed view-count operation is reachable from the Data API. Keep
-- the old shared helper private so the count rules and dedup keys stay identical.
CREATE FUNCTION sideb_engagement.record_view(p_post uuid,p_reader uuid)
RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  SELECT sideb_engagement.record(p_post,p_reader,NULL,NULL,false)
$$;
REVOKE ALL ON FUNCTION sideb_engagement.record_view(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION sideb_engagement.record_view(uuid,uuid) TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.record_article_view_v1(p_post uuid,p_reader uuid)
RETURNS bigint LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  SELECT sideb_engagement.record_view(p_post,p_reader)
$$;
COMMIT;
