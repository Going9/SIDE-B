-- In ONE transaction/session, set sideb.verified_editor_id to the operator-verified
-- auth.users.id before running (e.g. SET LOCAL sideb.verified_editor_id = '...').
-- Run as project owner; never infer identity from a request, display name or author ID.
DO $$
DECLARE expected uuid := nullif(current_setting('sideb.verified_editor_id', true), '')::uuid;
BEGIN
  IF expected IS NULL OR (SELECT count(*) FROM auth.users) <> 1
     OR NOT EXISTS (SELECT 1 FROM auth.users WHERE id=expected)
     OR EXISTS (SELECT 1 FROM public.authors WHERE user_id IS DISTINCT FROM expected)
     OR EXISTS (SELECT 1 FROM public.images WHERE user_id IS DISTINCT FROM expected)
     OR EXISTS (SELECT 1 FROM sideb_private.editors WHERE user_id<>expected) THEN
    RAISE EXCEPTION 'Stop: independently verified sole existing owner required';
  END IF;
  INSERT INTO sideb_private.editors(user_id) VALUES (expected) ON CONFLICT DO NOTHING;
END $$;
