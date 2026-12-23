-- Staged, opt-in; does not alter current posts or switch the deployed frontend.
BEGIN;
CREATE OR REPLACE FUNCTION public.save_editor_post_v1(p_id text, p_post jsonb, p_paths text[])
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  path text;
  media record;
  result_id text;
  post_values public.posts%ROWTYPE;
  has_row boolean;
BEGIN
  IF NOT public.is_sideb_editor() THEN
    RAISE EXCEPTION 'Editorial access required' USING ERRCODE='42501';
  END IF;
  IF jsonb_typeof(p_post) IS DISTINCT FROM 'object'
     OR nullif(btrim(p_post->>'title'), '') IS NULL
     OR nullif(btrim(p_post->>'slug'), '') IS NULL
     OR p_paths IS NULL THEN
    RAISE EXCEPTION 'Invalid post' USING ERRCODE='22023';
  END IF;
  SELECT * INTO post_values FROM jsonb_populate_record(NULL::public.posts, p_post);
  -- Deterministic lock ordering when two writers share assets. Never demote or delete.
  FOR path IN SELECT DISTINCT u FROM unnest(p_paths) AS t(u) ORDER BY u LOOP
    has_row := false;
    FOR media IN SELECT i.id, i.status FROM public.images i
                 WHERE i.storage_path=path ORDER BY i.id FOR UPDATE LOOP
      has_row := true;
      IF media.status='temp' THEN
        UPDATE public.images SET status='active' WHERE id=media.id AND status='temp';
        IF NOT FOUND THEN RAISE EXCEPTION 'Cannot protect image'; END IF;
      ELSIF media.status <> 'active' THEN
        RAISE EXCEPTION 'Replace retired image';
      END IF;
    END LOOP;
    IF NOT has_row AND path NOT LIKE 'public/%' THEN RAISE EXCEPTION 'Unregistered image'; END IF;
  END LOOP;
  IF p_id IS NULL THEN
    INSERT INTO public.posts (title,slug,category,author_id,subtitle,description,content,cover_image,background_color)
    VALUES (post_values.title,post_values.slug,post_values.category,post_values.author_id,post_values.subtitle,
            post_values.description,post_values.content,post_values.cover_image,post_values.background_color)
    RETURNING id::text INTO STRICT result_id;
  ELSE
    UPDATE public.posts SET title=post_values.title,slug=post_values.slug,category=post_values.category,
      author_id=post_values.author_id,subtitle=post_values.subtitle,description=post_values.description,
      content=post_values.content,cover_image=post_values.cover_image,background_color=post_values.background_color,
      updated_at=now() WHERE id::text=p_id RETURNING id::text INTO STRICT result_id;
  END IF;
  RETURN result_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_editor_post_v1(text,jsonb,text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_editor_post_v1(text,jsonb,text[]) TO authenticated;
COMMIT;
