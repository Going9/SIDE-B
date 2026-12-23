import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { checkEditorSession } from "../features/editor/session";
import { supabase } from "../utils/supabase";

type Status = "pending" | "approved" | "hidden";
const labels: Record<Status, string> = {
  pending: "승인 대기",
  approved: "공개",
  hidden: "숨김",
};
type Row = {
  id: string;
  nickname: string;
  body: string;
  created_at: string;
  status: Status;
  posts: { title: string; slug: string } | null;
};
export function meta() {
  return [
    { title: "댓글 관리 | SIDE B" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}
export default function AdminComments() {
  const navigate = useNavigate(),
    [ready, setReady] = useState(false),
    [status, setStatus] = useState<Status>("pending");
  const [rows, setRows] = useState<Row[]>([]),
    [page, setPage] = useState(0),
    [next, setNext] = useState(false),
    [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(""),
    [loading, setLoading] = useState(true),
    [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    checkEditorSession(supabase).then(({ session, loginPath }) => {
      if (!active) return;
      if (!session) navigate(loginPath, { replace: true });
      else setReady(true);
    });
    return () => {
      active = false;
    };
  }, [navigate]);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    setLoading(true);
    async function load() {
      const { data, error } = await supabase
        .from("article_comments")
        .select("id,nickname,body,status,created_at,posts(title,slug)")
        .eq("status", status)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(page * 20, page * 20 + 20);
      if (!active) return;
      if (error) throw error;
      const results = (data || []) as unknown as Row[];
      if (!results.length && page > 0) {
        setPage((p) => p - 1);
        return;
      }
      setRows(results.slice(0, 20));
      setNext(results.length > 20);
    }
    load()
      .catch(() => {
        if (active) {
          setRows([]);
          setNext(false);
          setNotice("목록을 불러오지 못했습니다.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ready, status, page, revision]);
  async function moderate(c: Row, to: "approved" | "hidden" | "delete") {
    if (
      busy ||
      (to === "delete" && !window.confirm("이 댓글을 영구 삭제할까요?"))
    )
      return;
    setBusy(c.id);
    setNotice("");
    try {
      const q =
        to === "delete"
          ? supabase.from("article_comments").delete()
          : supabase.from("article_comments").update({ status: to });
      const { error } = await q
        .eq("id", c.id)
        .eq("status", c.status)
        .select("id")
        .single();
      if (error) throw error;
      setNotice(
        to === "delete"
          ? "삭제했습니다."
          : to === "approved"
            ? "공개했습니다."
            : "숨겼습니다.",
      );
    } catch {
      setNotice("처리하지 못했습니다. 현재 상태를 다시 확인해 주세요.");
    } finally {
      setBusy("");
      setRevision((v) => v + 1);
    }
  }
  const btn =
    "rounded border border-current/30 px-3 py-1.5 text-sm disabled:opacity-45";
  return (
    <section
      className="mx-auto min-h-screen max-w-4xl p-6"
      aria-label="관리자 댓글 관리"
    >
      <Link to="/admin/dashboard" className="text-sm underline">
        관리자 대시보드
      </Link>
      <h1 className="my-5 text-2xl font-bold">댓글 관리</h1>
      <div className="flex gap-2">
        {(Object.keys(labels) as Status[]).map((s) => (
          <button
            key={s}
            className={
              btn + " aria-pressed:font-bold aria-pressed:border-current"
            }
            aria-pressed={s === status}
            onClick={() => {
              setStatus(s);
              setPage(0);
              setNotice("");
            }}
          >
            {labels[s]}
          </button>
        ))}
        <button
          aria-label="댓글 목록 새로고침"
          className={btn}
          onClick={() => setRevision((v) => v + 1)}
        >
          새로고침
        </button>
      </div>
      <p role="status" className="my-2 text-sm">
        {notice}
      </p>
      {loading ? (
        <p>불러오는 중…</p>
      ) : !rows.length ? (
        <p>댓글이 없습니다.</p>
      ) : (
        <ul className="divide-y divide-current/15">
          {rows.map((c) => (
            <li key={c.id} className="py-4">
              {c.posts && (
                <Link
                  to={`/article/${encodeURIComponent(c.posts.slug)}`}
                  className="text-sm underline"
                >
                  {c.posts.title}
                </Link>
              )}
              <p className="mt-2 break-words">
                <strong>{c.nickname}</strong> ·{" "}
                {new Date(c.created_at).toLocaleString("ko-KR", {
                  timeZone: "Asia/Seoul",
                })}
              </p>
              <p className="my-2 whitespace-pre-wrap break-words">{c.body}</p>
              <div className="flex gap-2">
                {c.status !== "approved" && (
                  <button
                    className={btn}
                    disabled={!!busy}
                    onClick={() => moderate(c, "approved")}
                  >
                    공개
                  </button>
                )}
                {c.status !== "hidden" && (
                  <button
                    className={btn}
                    disabled={!!busy}
                    onClick={() => moderate(c, "hidden")}
                  >
                    숨김
                  </button>
                )}
                <button
                  className={btn}
                  disabled={!!busy}
                  onClick={() => moderate(c, "delete")}
                >
                  삭제
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <nav aria-label="댓글 페이지" className="mt-4 flex gap-2">
        {page > 0 && (
          <button
            className={btn}
            disabled={loading}
            onClick={() => setPage((p) => p - 1)}
          >
            이전
          </button>
        )}
        {next && (
          <button
            className={btn}
            disabled={loading}
            onClick={() => setPage((p) => p + 1)}
          >
            다음
          </button>
        )}
      </nav>
    </section>
  );
}
