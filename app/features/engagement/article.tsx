import { useEffect, useState } from "react";
import { readerId } from "./reader";

export function ViewCount({
  postId,
  initialViews,
}: {
  postId: string;
  initialViews: number | null;
}) {
  const [recorded, setViews] = useState<number | null>(null);
  const snapshotAvailable = initialViews !== null;
  const views =
    recorded === null ? initialViews : Math.max(recorded, initialViews ?? 0);
  useEffect(() => {
    let alive = true,
      sent = false,
      timeout: ReturnType<typeof setTimeout> | undefined;
    async function read() {
      const { supabase } = await import("../../utils/supabase");
      if (!alive) return;
      const { data, error } = await supabase
        .from("article_views")
        .select("views")
        .eq("post_id", postId)
        .maybeSingle();
      if (alive && !error) setViews(Number(data?.views || 0));
    }
    async function count() {
      if (sent || document.visibilityState !== "visible") return;
      sent = true;
      const id = readerId(postId);
      if (!id || /bot\b|crawler|spider|preview/i.test(navigator.userAgent)) {
        if (!snapshotAvailable) await read();
        return;
      }
      const { supabase } = await import("../../utils/supabase");
      if (!alive || document.visibilityState !== "visible") return;
      const { data, error } = await supabase.rpc("record_article_view_v1", {
        p_post: postId,
        p_reader: id,
      });
      if (alive && !error && data != null) setViews(Number(data));
      else if (alive && !snapshotAvailable) await read();
    }
    function schedule() {
      clearTimeout(timeout);
      if (!sent && document.visibilityState === "visible")
        timeout = setTimeout(() => {
          void count().catch(() => {});
        }, 1500);
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      alive = false;
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [postId, snapshotAvailable]);
  return views === null ? null : (
    <span aria-label={`조회수 ${views}회`}>
      {" "}
      · 조회 {views.toLocaleString("ko-KR")}
    </span>
  );
}
