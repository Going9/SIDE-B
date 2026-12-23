-- Additive baseline. Does not change existing editor access, content or object data.
BEGIN;
CREATE SCHEMA IF NOT EXISTS sideb_private;
REVOKE ALL ON SCHEMA sideb_private FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS sideb_private.editors (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
REVOKE ALL ON sideb_private.editors FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_sideb_editor() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT EXISTS(SELECT 1 FROM sideb_private.editors e WHERE e.user_id = (SELECT auth.uid())) $$;
REVOKE ALL ON FUNCTION public.is_sideb_editor() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_sideb_editor() TO anon, authenticated;

-- Preserve the old scheduler contract but never claim to have removed objects.
CREATE OR REPLACE FUNCTION public.cleanup_temp_images_older_than_24h()
RETURNS TABLE(deleted_count integer, deleted_paths text[])
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$ SELECT 0, ARRAY[]::text[] $$;
REVOKE ALL ON FUNCTION public.cleanup_temp_images_older_than_24h() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_temp_images_older_than_24h() TO service_role;
-- These five legacy BEFORE UPDATE triggers only set NEW.updated_at = now().
-- Leave differently named functions alone. pg_catalog remains implicitly visible.
DO $$
DECLARE fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['update_images_updated_at','update_authors_updated_at',
    'update_categories_updated_at','update_pages_updated_at','update_site_settings_updated_at'] LOOP
    IF to_regprocedure(format('public.%I()',fn)) IS NOT NULL THEN
      EXECUTE format('ALTER FUNCTION public.%I() SET search_path TO pg_catalog',fn);
    END IF;
  END LOOP;
END $$;
COMMIT;
