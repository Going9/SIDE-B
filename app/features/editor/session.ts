import type { SupabaseClient, Session } from "@supabase/supabase-js";

export async function checkEditorSession(db: SupabaseClient): Promise<{
  session: Session | null; loginPath: string;
}> {
  try {
    const { data: { session } } = await db.auth.getSession();
    if (!session) return { session: null, loginPath: "/admin/login" };
    if (import.meta.env.VITE_EDITOR_RPC_V1 !== "false") {
      const { data, error } = await db.rpc("is_sideb_editor");
      if (error || data !== true) return { session: null, loginPath: "/admin/login?access=unavailable" };
    }
    return { session, loginPath: "/admin/login" };
  } catch {
    return { session: null, loginPath: "/admin/login?access=unavailable" };
  }
}
