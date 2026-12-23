import type { SupabaseClient } from "@supabase/supabase-js";
import { managedPaths, protectImages } from "./media";

export interface EditorFields {
  title: string; slug: string; category: string; author_id: string; subtitle: string;
  description: string; content: string; background_color: string;
}
type PostInput = Omit<EditorFields, "author_id" | "background_color"> & {
  author_id: string | null; cover_image: string | null; background_color?: string | null;
};

export async function savePost(db: SupabaseClient, fields: EditorFields, cover: string | null, id?: string) {
  const payload: PostInput = {
    title: fields.title, slug: fields.slug, category: fields.category, author_id: fields.author_id || null,
    subtitle: fields.subtitle, description: fields.description || fields.subtitle, content: fields.content,
    cover_image: cover, background_color: fields.background_color.trim() || null,
  };
  const paths = managedPaths(fields.content, cover, import.meta.env.VITE_SUPABASE_URL);
  if (import.meta.env.VITE_EDITOR_RPC_V1 !== "false") {
    // No fallback after an RPC error: the commit status might be unknown.
    const { error } = await db.rpc("save_editor_post_v1", { p_id: id ?? null, p_post: payload, p_paths: paths });
    if (error) throw new Error("글을 저장하지 못했습니다. 관리자 권한과 이미지 등록 상태를 확인해주세요.");
    return;
  }
  await protectImages(db, paths); // Run before saving: failure cannot cause a duplicate post on retry.
  const write = (post: PostInput) => {
    const rows = db.from("posts");
    return (id ? rows.update({ ...post, updated_at: new Date().toISOString() }).eq("id", id) : rows.insert(post))
      .select("id").single();
  };
  let { error } = await write(payload);
  if (error && ["42703", "PGRST204"].includes(error.code) && error.message.includes("background_color")) {
    const { background_color: _, ...legacy } = payload;
    ({ error } = await write(legacy));
  }
  if (error) throw new Error(error.code === "23505" ? "이미 사용 중인 주소입니다." : "글 저장을 확인하지 못했습니다. 대시보드를 확인한 뒤 다시 시도해주세요.");
}

export async function deletePost(db: SupabaseClient, id: string) {
  // Images may be shared by other articles, pages, author profiles and site settings.
  const { error } = await db.from("posts").delete().eq("id", id).select("id").single();
  if (error) throw new Error("게시글 삭제를 확인할 수 없습니다.");
}
