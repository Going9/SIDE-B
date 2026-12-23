-- Only after inspecting scope. Restores exactly the earlier (potentially broader)
-- RLS policies; prefer repairing missing enrollment to rolling this back.
BEGIN;
DO $$
DECLARE t text; op text;
BEGIN
  FOREACH t IN ARRAY ARRAY['posts','images','authors','categories','pages','site_settings'] LOOP
    FOREACH op IN ARRAY ARRAY['insert','update','delete'] LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'sideb_editor_' || op, t);
    END LOOP;
  END LOOP;
END $$;
DROP POLICY IF EXISTS sideb_editor_image_insert ON storage.objects;
DROP POLICY IF EXISTS sideb_editor_image_update ON storage.objects;
DROP POLICY IF EXISTS sideb_editor_image_delete ON storage.objects;
COMMIT;
