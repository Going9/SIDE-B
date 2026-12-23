-- Only for the named SIDE-B article. Holds the row lock and aborts if any
-- expected literal is missing, duplicated or partially replaced. Re-run is safe.
DO $$
DECLARE
 slug_key constant text:='why-drive-mini-cooper-in-tesla-era';
 old_texts text[]:=ARRAY[
   '![fsd.jpg](https://bozrdjbefmxldimfhrbn.supabase.co/storage/v1/object/public/images/content/1766039004911_7scov57.jpg)',
   '![car-7037130_1280.jpg](https://bozrdjbefmxldimfhrbn.supabase.co/storage/v1/object/public/images/content/1766039677583_5mv4jk.jpg)',
   '![cassettes-5148645_1280.jpg](https://bozrdjbefmxldimfhrbn.supabase.co/storage/v1/object/public/images/content/1766039884474_qdb4oq.jpg)',
   '![bmw-3342135_1280.jpg](https://bozrdjbefmxldimfhrbn.supabase.co/storage/v1/object/public/images/content/1766040058631_n9028.jpg)',
   '출처: 코리아중앙데일리'
 ];
 new_texts text[]:=ARRAY[
   '![테슬라 차량 실내](/images/mini-cooper/tesla-interior.jpg)',
   '![미니쿠퍼 스티어링 휠과 실내](/images/mini-cooper/mini-interior.jpg)',
   '![빈티지 카세트테이프](/images/mini-cooper/cassette-tapes.jpg)',
   '![클래식 미니쿠퍼](/images/mini-cooper/mini-exterior.jpg)',
   '사진: <a href="https://www.pexels.com/photo/interior-of-a-tesla-car-17219660/">Stephen Fuller / Pexels</a>'
 ];
 body text; i int; pristine boolean:=true; done boolean:=true; old_n int; new_n int;
BEGIN
 SELECT content INTO STRICT body FROM public.posts WHERE slug=slug_key FOR UPDATE;
 IF body IS NULL THEN RAISE EXCEPTION 'Missing article content'; END IF;
 FOR i IN 1..array_length(old_texts,1) LOOP
   old_n:=(length(body)-length(replace(body,old_texts[i],'')))/length(old_texts[i]);
   new_n:=(length(body)-length(replace(body,new_texts[i],'')))/length(new_texts[i]);
   pristine:=pristine AND old_n=1 AND new_n=0;
   done:=done AND old_n=0 AND new_n=1;
 END LOOP;
 IF done THEN RETURN; END IF;
 IF NOT pristine THEN RAISE EXCEPTION 'Mini article changed since verification; no changes made'; END IF;
 FOR i IN 1..array_length(old_texts,1) LOOP body:=replace(body,old_texts[i],new_texts[i]); END LOOP;
 UPDATE public.posts SET content=body WHERE slug=slug_key;
END $$;
