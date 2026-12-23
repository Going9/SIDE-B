-- Operator-only. Never apply before verified editor UUIDs have been enrolled.
-- Restrictive policies intersect existing grants and permissive policies, not replace them.
BEGIN;
DO $$
DECLARE t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM sideb_private.editors) THEN
    RAISE EXCEPTION 'Aborting: no approved editors';
  END IF;
  FOREACH t IN ARRAY ARRAY['posts','images','authors','categories','pages','site_settings'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
                   WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity) THEN
      RAISE EXCEPTION 'Aborting: %.% does not exist or RLS is not enabled', 'public', t;
    END IF;
    EXECUTE format('CREATE POLICY sideb_editor_insert ON public.%I AS RESTRICTIVE FOR INSERT TO PUBLIC WITH CHECK ((SELECT public.is_sideb_editor()))', t);
    EXECUTE format('CREATE POLICY sideb_editor_update ON public.%I AS RESTRICTIVE FOR UPDATE TO PUBLIC USING ((SELECT public.is_sideb_editor())) WITH CHECK ((SELECT public.is_sideb_editor()))', t);
    EXECUTE format('CREATE POLICY sideb_editor_delete ON public.%I AS RESTRICTIVE FOR DELETE TO PUBLIC USING ((SELECT public.is_sideb_editor()))', t);
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
                 WHERE n.nspname='storage' AND c.relname='objects' AND c.relrowsecurity) THEN
    RAISE EXCEPTION 'Aborting: Storage RLS must be enabled';
  END IF;
END $$;
CREATE POLICY sideb_editor_image_insert ON storage.objects AS RESTRICTIVE FOR INSERT TO PUBLIC
  WITH CHECK (bucket_id <> 'images' OR (SELECT public.is_sideb_editor()));
CREATE POLICY sideb_editor_image_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO PUBLIC
  USING (bucket_id <> 'images' OR (SELECT public.is_sideb_editor()))
  WITH CHECK (bucket_id <> 'images' OR (SELECT public.is_sideb_editor()));
CREATE POLICY sideb_editor_image_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO PUBLIC
  USING (bucket_id <> 'images' OR (SELECT public.is_sideb_editor()));
COMMIT;
