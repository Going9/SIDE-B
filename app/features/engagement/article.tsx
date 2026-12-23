import { useEffect, useRef, useState, type FormEvent } from "react";
import { readerId } from "./reader";

type Comment = {
  id: string;
  nickname: string;
  body: string;
  created_at: string;
};
const fmt = (s: string) =>
  new Date(s).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });

export function ViewCount({ postId }: { postId: string }) {
  const [views, setViews] = useState<number | null>(null);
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
        await read();
        return;
      }
      const { supabase } = await import("../../utils/supabase");
      if (!alive || document.visibilityState !== "visible") return;
      const { data, error } = await supabase.rpc("record_article_view_v1", {
        p_post: postId,
        p_reader: id,
      });
      if (alive && !error && data != null) setViews(Number(data));
      else if (alive) await read();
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
  }, [postId]);
  return views === null ? null : (
    <span aria-label={`조회수 ${views}회`}>
      {" "}
      · 조회 {views.toLocaleString("ko-KR")}
    </span>
  );
}

export function ArticleComments({ postId }: { postId: string }) {
  const root = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false),
    [page, setPage] = useState(0),
    [retry, setRetry] = useState(0);
  const [items, setItems] = useState<Comment[]>([]),
    [more, setMore] = useState(false),
    [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false),
    [notice, setNotice] = useState("");
  const sendingRef = useRef(false);
  useEffect(() => {
    if (!root.current || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(root.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setLoading(true);
    setFailed(false);
    async function load() {
      const { supabase } = await import("../../utils/supabase");
      if (!active) return;
      const { data, error } = await supabase
        .from("article_comments")
        .select("id,nickname,body,created_at")
        .eq("post_id", postId)
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(page * 10, page * 10 + 10);
      if (!active) return;
      if (error) throw error;
      const batch = (data ?? []) as Comment[];
      setMore(batch.length > 10);
      setItems((prev) => {
        const merged = new Map((page ? prev : []).map((c) => [c.id, c]));
        for (const c of batch.slice(0, 10)) merged.set(c.id, c);
        return [...merged.values()];
      });
    }
    load()
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [postId, visible, page, retry]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sendingRef.current) return;
    const form = e.currentTarget,
      values = new FormData(form),
      nick = String(values.get("nickname") || "").trim(),
      body = String(values.get("body") || "").trim();
    if (!nick || !body) {
      setNotice("닉네임과 댓글을 입력해 주세요.");
      return;
    }
    sendingRef.current = true;
    setSending(true);
    setNotice("");
    try {
      const { supabase } = await import("../../utils/supabase");
      const { error } = await supabase.rpc("submit_article_comment_v1", {
        p_post: postId,
        p_reader: readerId(postId, true),
        p_name: nick,
        p_body: body,
      });
      if (error) {
        setNotice(
          error.code === "P0429"
            ? "댓글 작성이 잠시 제한되었습니다. 나중에 다시 시도해 주세요."
            : "댓글을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.",
        );
        return;
      }
      form.reset();
      setNotice("댓글을 남겼습니다. 에디터 확인 후 공개됩니다.");
    } catch {
      setNotice("댓글을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }
  return (
    <section
      ref={root}
      aria-labelledby="comment-title"
      className="mx-auto max-w-3xl border-t border-current/20 px-6 py-10"
    >
      <h2 id="comment-title" className="mb-2 text-xl font-bold">
        댓글
      </h2>
      <p className="mb-4 text-sm">
        댓글은 에디터 확인 후 공개됩니다. 연락처 등 개인정보는 적지 말아 주세요.
      </p>
      <form onSubmit={submit} className="grid gap-3 mb-6">
        <label className="grid gap-1 text-sm">
          닉네임
          <input
            required
            name="nickname"
            maxLength={24}
            className="max-w-72 rounded border border-current/30 bg-transparent px-3 py-2"
          />
        </label>
        <label className="grid gap-1 text-sm">
          내용
          <textarea
            required
            name="body"
            maxLength={1000}
            rows={3}
            className="rounded border border-current/30 bg-transparent px-3 py-2"
          />
        </label>
        <button
          disabled={sending}
          className="justify-self-start rounded border border-current px-4 py-2 text-sm disabled:opacity-50"
        >
          {sending ? "보내는 중…" : "댓글 남기기"}
        </button>
        <p role="status" className="text-sm">
          {notice}
        </p>
      </form>
      <ul className="divide-y divide-current/15">
        {items.map((c) => (
          <li key={c.id} className="py-4">
            <strong className="text-sm break-words">{c.nickname}</strong>{" "}
            <time className="ml-2 text-xs opacity-75" dateTime={c.created_at}>
              {fmt(c.created_at)}
            </time>
            <p className="mt-2 whitespace-pre-wrap break-words">{c.body}</p>
          </li>
        ))}
      </ul>
      {loading ? (
        <p className="text-sm">댓글 불러오는 중…</p>
      ) : failed ? (
        <button
          className="text-sm underline"
          onClick={() => setRetry((n) => n + 1)}
        >
          댓글 다시 불러오기
        </button>
      ) : !items.length ? (
        <p className="text-sm">아직 공개된 댓글이 없습니다.</p>
      ) : more ? (
        <button
          className="text-sm underline"
          onClick={() => setPage((n) => n + 1)}
        >
          댓글 더 보기
        </button>
      ) : null}
    </section>
  );
}
