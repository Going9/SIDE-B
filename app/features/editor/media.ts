import type { SupabaseClient } from "@supabase/supabase-js";
import { articleImageUrls } from "../../utils/markdown";

export function managedPaths(content: string, cover: string | null, projectUrl: string): string[] {
  const base = new URL(projectUrl);
  const prefix = base.pathname.replace(/\/$/, "") + "/storage/v1/object/public/images/";
  const paths = new Set<string>();
  for (const url of articleImageUrls(content, cover)) {
    let image: URL;
    try { image = new URL(url, base.origin); } catch { continue; }
    if (image.origin !== base.origin || !image.pathname.startsWith(prefix)) continue;
    const path = decodeURIComponent(image.pathname.slice(prefix.length));
    if (path) paths.add(path);
  }
  return [...paths].sort();
}

export async function uploadEditorImage(db: SupabaseClient, file: File) {
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError || !user) throw new Error("로그인 후 다시 시도해주세요.");
  const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) || "img";
  const storagePath = `content/${crypto.randomUUID()}.${ext}`;
  const bucket = db.storage.from("images");
  const { error } = await bucket.upload(storagePath, file, { cacheControl: "3600", upsert: false });
  if (error) throw new Error("이미지 업로드에 실패했습니다.");
  const { data: { publicUrl: url } } = bucket.getPublicUrl(storagePath);
  // Until reference tracking is complete, retain uploads even if the editor closes.
  // Never delete an object in response to an ambiguous network/DB error.
  const { data, error: insertError } = await db.from("images").insert({
    user_id: user.id, public_url: url, storage_path: storagePath, status: "active",
  }).select("id").single();
  if (insertError || !data) throw new Error("이미지 등록을 확인할 수 없습니다. 글은 저장되지 않았습니다.");
  return { id: String(data.id), name: file.name, url, storagePath };
}

// Existing installs still use caller-scoped PostgREST/RLS until the atomic RPC is enabled.
export async function protectImages(db: SupabaseClient, paths: string[]) {
  for (const path of paths) {
    const { data, error } = await db.from("images").select("id,status").eq("storage_path", path);
    if (error) throw new Error("이미지 상태를 확인할 수 없어 글을 저장하지 않았습니다.");
    if (!data?.length) {
      // Legacy cover uploads to public/ had no registry row. Content uploads always did.
      if (path.startsWith("public/")) continue;
      throw new Error("등록 정보를 확인할 수 없는 본문 이미지가 있습니다. 이미지를 다시 업로드해주세요.");
    }
    for (const row of data) {
      if (row.status === "active") continue;
      if (row.status !== "temp") throw new Error("삭제 표시된 이미지를 교체한 뒤 저장해주세요.");
      const { error: activateError } = await db.from("images").update({ status: "active" })
        .eq("id", row.id).eq("status", "temp").select("id").single();
      if (activateError) throw new Error("이미지를 보호할 수 없어 글을 저장하지 않았습니다. 다시 시도해주세요.");
    }
  }
}
