-- Set sideb.media_project_origin to the verified public Supabase API origin
-- in this SQL session before applying (no anon/service key is needed).
BEGIN;
CREATE TABLE sideb_private.media_origin (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  origin text NOT NULL CHECK (origin ~ '^https?://[[:alnum:].-]+(:[0-9]+)?$')
);
INSERT INTO sideb_private.media_origin(origin)
VALUES (nullif(rtrim(current_setting('sideb.media_project_origin',true), '/'),''));
REVOKE ALL ON sideb_private.media_origin FROM PUBLIC, anon, authenticated;

-- Deliberately no FK to images: historical, untracked and missing assets still
-- have valuable references. row_key uses site_settings.key, otherwise the row ID.
CREATE TABLE sideb_private.media_refs (
  owner_table text NOT NULL CHECK (owner_table IN ('posts','pages','authors','site_settings')),
  row_key text NOT NULL, field_name text NOT NULL,
  asset_kind text NOT NULL CHECK (asset_kind IN ('storage','site')),
  asset_path text NOT NULL,
  PRIMARY KEY (owner_table,row_key,field_name,asset_kind,asset_path)
);
CREATE INDEX IF NOT EXISTS sideb_images_storage_path_idx ON public.images(storage_path);
CREATE INDEX media_refs_by_asset ON sideb_private.media_refs(asset_kind,asset_path);
REVOKE ALL ON sideb_private.media_refs FROM PUBLIC, anon, authenticated;

-- Decode URL path components once only. Keep un-decodable paths as raw evidence.
CREATE FUNCTION sideb_private.decode_media_path(raw text) RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=''
AS $$
DECLARE i int:=1; bytes bytea:=''::bytea; pair text; ch text;
BEGIN
  IF strpos(raw,'%')=0 THEN RETURN raw; END IF;
  WHILE i<=length(raw) LOOP
    ch:=substr(raw,i,1); pair:=substr(raw,i+1,2);
    IF ch='%' AND pair ~ '^[a-fA-F0-9]{2}$' THEN
      bytes:=bytes||decode(pair,'hex'); i:=i+3;
    ELSE
      bytes:=bytes||convert_to(ch,'UTF8'); i:=i+1;
    END IF;
  END LOOP;
  RETURN convert_from(bytes,'UTF8');
EXCEPTION WHEN character_not_in_repertoire OR untranslatable_character THEN RETURN raw;
END $$;

CREATE FUNCTION sideb_private.media_paths(txt text, origin text)
RETURNS TABLE(asset_kind text,asset_path text)
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=''
AS $$
DECLARE item record; token text; clean text; path text; quoted_attr constant text := $rx$(?:src|href)[[:space:]]*=[[:space:]]*(?:"([^"]*)"|'([^']*)')$rx$;
        prefix constant text:='/storage/v1/object/public/images/';
BEGIN
 -- Editorial Markdown destinations (including reference definitions), raw HTML
 -- attributes, legacy plain URLs, site-relative assets and textual settings.
 -- This is a conservative inventory, not a proof that an unlisted object is unused.
 FOR item IN
   SELECT a[1] AS raw, true AS heuristic FROM regexp_matches(regexp_replace(txt,quoted_attr,' ','gi'),
     $rx$(https?://[^[:space:]<>"'\[\]`]+|/(?:storage/v1/object/public/images|images)/[^[:space:]<>"'\[\]`]+)$rx$, 'gi') a
   UNION ALL
   SELECT coalesce(a[1],a[2]), false FROM regexp_matches(txt,quoted_attr,'gi') a
 LOOP
   token:=btrim(item.raw); clean:=split_part(split_part(token,'?',1),'#',1);
   IF item.heuristic THEN
     -- A Markdown terminator is not part of the object name. Preserve balanced
     -- parentheses inside a filename (e.g. product(2).jpg) and percent-encoding.
     WHILE right(clean,1)=')' AND length(replace(clean,'(',''))>length(replace(clean,')','')) LOOP
       clean:=left(clean,-1);
     END LOOP;
   END IF;
   IF starts_with(clean,origin||prefix) THEN
     path:=substr(clean,length(origin||prefix)+1); asset_kind:='storage';
   ELSIF starts_with(clean,prefix) THEN
     path:=substr(clean,length(prefix)+1); asset_kind:='storage';
   ELSIF starts_with(clean,'https://sideb.page/images/') THEN
     path:=substr(clean,length('https://sideb.page')+1); asset_kind:='site';
   ELSIF starts_with(clean,'/images/') THEN
     path:=clean; asset_kind:='site';
   ELSE CONTINUE;
   END IF;
   IF path<>'' THEN asset_path:=sideb_private.decode_media_path(path); RETURN NEXT; END IF;
 END LOOP;
END $$;

CREATE FUNCTION sideb_private.media_fields(source text, item jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT SET search_path=''
AS $$ SELECT CASE source
  WHEN 'posts' THEN jsonb_build_object('content',item->>'content','cover_image',item->>'cover_image')
  WHEN 'pages' THEN jsonb_build_object('content',item->>'content','image_url',item->>'image_url')
  WHEN 'authors' THEN jsonb_build_object('profile_image_url',item->>'profile_image_url')
  WHEN 'site_settings' THEN jsonb_build_object('value',item->>'value')
  ELSE '{}'::jsonb END $$;

CREATE FUNCTION sideb_private.refresh_media_refs(source text, source_key text, item jsonb, verify_new boolean)
RETURNS void LANGUAGE plpgsql SET search_path=''
AS $$
DECLARE project_origin text; ref record; asset record; tracked boolean;
BEGIN
 SELECT o.origin INTO STRICT project_origin FROM sideb_private.media_origin o;
 -- The admin role authorizes the write; the field list and references come
 -- from the actual OLD/NEW row, never a browser-supplied array of image paths.
 IF verify_new AND source='posts' THEN
   FOR ref IN SELECT DISTINCT p.asset_path FROM jsonb_each_text(sideb_private.media_fields(source,item)) f
     CROSS JOIN LATERAL sideb_private.media_paths(f.value,project_origin) p
     WHERE p.asset_kind='storage' AND NOT EXISTS (
       SELECT 1 FROM sideb_private.media_refs old WHERE old.owner_table=source AND old.row_key=source_key
         AND old.asset_kind='storage' AND old.asset_path=p.asset_path) ORDER BY p.asset_path LOOP
     tracked:=false;
     FOR asset IN SELECT i.id,i.status FROM public.images i WHERE i.storage_path=ref.asset_path
                  ORDER BY i.id FOR UPDATE LOOP
       tracked:=true;
       IF asset.status='temp' THEN UPDATE public.images SET status='active' WHERE id=asset.id;
       ELSIF asset.status<>'active' THEN RAISE EXCEPTION 'Replace retired image'; END IF;
     END LOOP;
     IF NOT tracked AND NOT starts_with(ref.asset_path,'public/') THEN RAISE EXCEPTION 'Unregistered image'; END IF;
   END LOOP;
 END IF;
 DELETE FROM sideb_private.media_refs r WHERE r.owner_table=source AND r.row_key=source_key;
 INSERT INTO sideb_private.media_refs(owner_table,row_key,field_name,asset_kind,asset_path)
 SELECT DISTINCT source,source_key,f.key,p.asset_kind,p.asset_path
 FROM jsonb_each_text(sideb_private.media_fields(source,item)) f
 CROSS JOIN LATERAL sideb_private.media_paths(f.value,project_origin) p;
END $$;

CREATE FUNCTION sideb_private.sync_media_refs() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE row_data jsonb; key_col text:=CASE WHEN TG_TABLE_NAME='site_settings' THEN 'key' ELSE 'id' END;
BEGIN
 IF TG_OP='DELETE' OR (TG_OP='UPDATE' AND (to_jsonb(OLD)->>key_col) IS DISTINCT FROM (to_jsonb(NEW)->>key_col)) THEN
   DELETE FROM sideb_private.media_refs WHERE owner_table=TG_TABLE_NAME AND row_key=to_jsonb(OLD)->>key_col;
 END IF;
 IF TG_OP<>'DELETE' THEN
   row_data:=to_jsonb(NEW);
   IF TG_OP='INSERT' OR (to_jsonb(OLD)->>key_col) IS DISTINCT FROM (row_data->>key_col)
      OR sideb_private.media_fields(TG_TABLE_NAME,to_jsonb(OLD)) IS DISTINCT FROM sideb_private.media_fields(TG_TABLE_NAME,row_data) THEN
     -- Only approved editors may affect image registry state via this trigger.
     -- Maintenance writes still update references, but never promote an upload.
     PERFORM sideb_private.refresh_media_refs(TG_TABLE_NAME,row_data->>key_col,row_data,public.is_sideb_editor());
   END IF;
 END IF;
 RETURN NULL;
END $$;

DO $$
DECLARE t text; key_col text;
BEGIN
 FOREACH t IN ARRAY ARRAY['posts','pages','authors','site_settings'] LOOP
   key_col:=CASE WHEN t='site_settings' THEN 'key' ELSE 'id' END;
   EXECUTE format('CREATE TRIGGER sideb_sync_media_refs AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION sideb_private.sync_media_refs()',t);
   -- Trigger-creation lock holds until COMMIT, so writes cannot slip past backfill.
   EXECUTE format('SELECT sideb_private.refresh_media_refs(%L,r.%I::text,to_jsonb(r),false) FROM public.%I r',t,key_col,t);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION sideb_private.decode_media_path(text), sideb_private.media_paths(text,text),
  sideb_private.media_fields(text,jsonb), sideb_private.refresh_media_refs(text,text,jsonb,boolean),
  sideb_private.sync_media_refs() FROM PUBLIC, anon, authenticated;

-- Keep the public RPC signature for deployed clients. p_paths is accepted for
-- compatibility only: transactional triggers derive references from persisted data.
CREATE OR REPLACE FUNCTION public.save_editor_post_v1(p_id text, p_post jsonb, p_paths text[])
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE result_id text; v public.posts%ROWTYPE;
BEGIN
 IF NOT public.is_sideb_editor() THEN RAISE EXCEPTION 'Editorial access required' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_post) IS DISTINCT FROM 'object' OR nullif(btrim(p_post->>'title'),'') IS NULL
    OR nullif(btrim(p_post->>'slug'),'') IS NULL THEN RAISE EXCEPTION 'Invalid post' USING ERRCODE='22023'; END IF;
 SELECT * INTO v FROM jsonb_populate_record(NULL::public.posts,p_post);
 IF p_id IS NULL THEN
   INSERT INTO public.posts(title,slug,category,author_id,subtitle,description,content,cover_image,background_color)
   VALUES(v.title,v.slug,v.category,v.author_id,v.subtitle,v.description,v.content,v.cover_image,v.background_color)
   RETURNING id::text INTO STRICT result_id;
 ELSE
   UPDATE public.posts SET title=v.title,slug=v.slug,category=v.category,author_id=v.author_id,
     subtitle=v.subtitle,description=v.description,content=v.content,cover_image=v.cover_image,
     background_color=v.background_color,updated_at=now() WHERE id::text=p_id RETURNING id::text INTO STRICT result_id;
 END IF;
 RETURN result_id;
END $$;
COMMIT;
