import { checkEditorSession } from "../features/editor/session";
import { deletePost } from "../features/editor/posts";
import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router";
import type { Route } from "./+types/admin.dashboard";
import { supabase } from "../utils/supabase";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { LoadingScreen, LoadingSpinner } from "../components/ui/loading-spinner";
import { ToastProvider, useToast } from "../components/ui/toast";
import type { Post } from "../types/db";
import { formatDateKSTFull } from "../utils/date";
import { logError, formatErrorMessage } from "../utils/error-handler";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Admin Dashboard | SIDE B" }];
}

function AdminDashboardContent() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    async function checkAuth() {
      const { session, loginPath } = await checkEditorSession(supabase);

      if (!session) {
        navigate(loginPath, { replace: true });
        return;
      }

      setIsCheckingAuth(false);
      await fetchPosts();
    }

    checkAuth();
  }, [navigate]);

  async function fetchPosts() {
    try {
      const { data, error } = await supabase.from("posts").select("*").order("created_at", { ascending: false });

      if (error) {
        logError(error, { component: "AdminDashboard", action: "fetchPosts" });
        showToast(formatErrorMessage(error), "error");
        return;
      }

      setPosts((data || []) as Post[]);
    } catch (err) {
      logError(err, { component: "AdminDashboard", action: "fetchPosts" });
      showToast("게시글을 불러오는데 실패했습니다.", "error");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDelete(postId: string, title: string) {
    if (!window.confirm(`정말 "${title}" 게시글을 삭제하시겠습니까?`)) {
      return;
    }

    setDeletingId(postId);

    try {
      await deletePost(supabase, postId);
      setPosts((previous) => previous.filter((post) => post.id !== postId));
      showToast("게시글이 삭제되었습니다.", "success");
    } catch (err) {
      showToast("게시글 삭제 중 오류가 발생했습니다.", "error");
      logError(err, { component: "AdminDashboard", action: "deletePost", metadata: { postId } });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    navigate("/admin/login");
  }


  if (isCheckingAuth || isLoading) {
    return <LoadingScreen message="로딩 중..." />;
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-4 sm:py-8 px-4 transition-colors">
      <div className="container mx-auto max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6 sm:mb-8">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#111111] dark:text-gray-100">Admin Dashboard</h1>
          <div className="flex flex-wrap gap-2 sm:gap-4">
            <Link to="/admin/comments"><Button variant="outline" size="sm" className="text-xs sm:text-sm">댓글</Button></Link>
            <Link to="/admin/categories">
              <Button variant="outline" size="sm" className="text-xs sm:text-sm">카테고리</Button>
            </Link>
            <Link to="/admin/authors">
              <Button variant="outline" size="sm" className="text-xs sm:text-sm">작성자</Button>
            </Link>
            <Link to="/admin/settings">
              <Button variant="outline" size="sm" className="text-xs sm:text-sm">설정</Button>
            </Link>
            <Link to="/admin/pages">
              <Button variant="outline" size="sm" className="text-xs sm:text-sm">페이지</Button>
            </Link>
            <Link to="/admin/write">
              <Button size="sm" className="text-xs sm:text-sm">글쓰기</Button>
            </Link>
            <Button variant="outline" size="sm" onClick={handleLogout} className="text-xs sm:text-sm">
              Logout
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg sm:text-xl">All Posts</CardTitle>
          </CardHeader>
          <CardContent>
            {posts.length === 0 ? (
              <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                <p>게시글이 없습니다. 첫 번째 게시글을 작성해보세요!</p>
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 dark:border-gray-700">
                        <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-300">Title</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-300">Category</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-300">Created</th>
                        <th className="text-right py-3 px-4 font-semibold text-gray-700 dark:text-gray-300">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {posts.map((post) => (
                        <tr key={post.id} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800">
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#111111] dark:text-gray-100">{post.title}</div>
                            <div className="text-sm text-gray-500 dark:text-gray-400">{post.slug}</div>
                          </td>
                          <td className="py-3 px-4 text-gray-600 dark:text-gray-400">{post.category}</td>
                          <td className="py-3 px-4 text-gray-600 dark:text-gray-400 text-sm">{formatDateKSTFull(post.created_at)}</td>
                          <td className="py-3 px-4">
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => navigate(`/admin/edit/${post.id}`)}
                                disabled={deletingId === post.id}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleDelete(post.id, post.title)}
                                disabled={deletingId === post.id}
                                className="text-red-600 hover:text-red-700 hover:border-red-300 dark:text-red-400 dark:hover:text-red-300"
                              >
                                {deletingId === post.id ? (
                                  <span className="flex items-center gap-1">
                                    <LoadingSpinner size="sm" />
                                    삭제 중...
                                  </span>
                                ) : (
                                  "Delete"
                                )}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {/* Mobile Card View */}
                <div className="md:hidden space-y-4">
                  {posts.map((post) => (
                    <div
                      key={post.id}
                      className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3"
                    >
                      <div>
                        <h3 className="font-semibold text-[#111111] dark:text-gray-100 text-base mb-1">{post.title}</h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">{post.slug}</p>
                        <div className="flex flex-wrap gap-2 text-xs text-gray-600 dark:text-gray-400">
                          <span className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded">{post.category}</span>
                          <span>{formatDateKSTFull(post.created_at)}</span>
                        </div>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => navigate(`/admin/edit/${post.id}`)}
                          disabled={deletingId === post.id}
                          className="flex-1 text-xs"
                        >
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDelete(post.id, post.title)}
                          disabled={deletingId === post.id}
                          className="flex-1 text-xs text-red-600 hover:text-red-700 hover:border-red-300 dark:text-red-400 dark:hover:text-red-300"
                        >
                          {deletingId === post.id ? (
                            <span className="flex items-center justify-center gap-1">
                              <LoadingSpinner size="sm" />
                              삭제 중...
                            </span>
                          ) : (
                            "Delete"
                          )}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  return (
    <ToastProvider>
      <AdminDashboardContent />
    </ToastProvider>
  );
}

