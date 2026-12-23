import { Link } from "react-router";
import { useMemo } from "react";
import type { Route } from "./+types/_index";
import type { PostSummary } from "../utils/public-posts-types";
import { missingMeta, pagedPath, pageNumber, publicMeta } from "../utils/public-seo";
import { getCategoriesBySlugs, type Category } from "../utils/categories";
import { getLatestPosts, getTotalPostsCount } from "../utils/supabase";
import PostCard from "../components/post-card";

interface LoaderData {
  posts: PostSummary[];
  categories: Record<string, Category | null>;
  currentPage: number;
  totalPages: number;
  totalPosts: number;
}

export function meta({ data, matches }: Route.MetaArgs) {
  if (!data) return missingMeta();
  const layout = matches.find(match => match?.id === "routes/_layout")?.data as { siteDescription?: string } | undefined;
  const title = "SIDE B | " + (layout?.siteDescription || "개발자의 취향과 기록") + (data.currentPage > 1 ? " | " + data.currentPage + "페이지" : "");
  return publicMeta(title, "기술, 자동차, 자산, 그리고 내면에 대한 기록.", pagedPath("/", data.currentPage), data.posts[0]?.cover_image);
}

export async function loader({ request }: Route.LoaderArgs): Promise<LoaderData> {
  const currentPage = pageNumber(request);
  const totalPosts = await getTotalPostsCount();
  const totalPages = 1 + Math.ceil(Math.max(0, totalPosts - 15) / 5);
  if (currentPage > totalPages) throw new Response("Not Found", { status: 404 });
  const posts = totalPosts === 0 ? [] : await getLatestPosts(currentPage === 1 ? 15 : 5, currentPage === 1 ? 0 : 15 + (currentPage - 2) * 5);
  const categories = await getCategoriesBySlugs([...new Set(posts.map(post => post.category))]);
  return { posts, categories, currentPage, totalPages, totalPosts };
}

export default function Index({ loaderData }: Route.ComponentProps) {
  const { posts, categories, currentPage, totalPages } = loaderData;

  // Memoize post groups to avoid recalculation on re-renders
  const postGroups = useMemo(() => {
    const groups: PostSummary[][] = [];
    for (let i = 0; i < posts.length; i += 5) {
      groups.push(posts.slice(i, i + 5));
    }
    return groups;
  }, [posts]);

  // Memoize page numbers calculation
  const pageNumbers = useMemo((): (number | string)[] => {
    const pages: (number | string)[] = [];
    const maxVisible = 7;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      pages.push(1);

      if (currentPage <= 3) {
        for (let i = 2; i <= 4; i++) {
          pages.push(i);
        }
        pages.push("...");
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push("...");
        for (let i = totalPages - 3; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        pages.push("...");
        for (let i = currentPage - 1; i <= currentPage + 1; i++) {
          pages.push(i);
        }
        pages.push("...");
        pages.push(totalPages);
      }
    }

    return pages;
  }, [currentPage, totalPages]);

  return (
    <div className="w-full bg-[#faf9f6] dark:bg-gray-950 transition-colors">
      {/* Posts Sections */}
      <section className="w-full py-16 md:py-24 px-4 md:px-6">
        <div className="container mx-auto max-w-7xl">
          {posts.length === 0 && <p className="text-center text-gray-500">아직 게시된 글이 없습니다.</p>}
          {postGroups.map((group, groupIndex) => {
            const isReversed = groupIndex % 2 === 1; // Alternate layout direction
            const largePost = group[0];
            const smallPosts = group.slice(1, 5);

            return (
              <div
                key={groupIndex}
                className={`mb-16 md:mb-24 last:mb-0 ${
                  groupIndex > 0
                    ? "border-t border-[#e5e5e5] dark:border-[#262626] pt-16 md:pt-24"
                    : ""
                }`}
              >
                <div
                  className={`grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8 ${
                    isReversed ? "lg:grid-flow-dense" : ""
                  }`}
                >
                  {/* Large Card */}
                  {largePost && (
                    <div className={isReversed ? "lg:col-start-2" : ""}>
                      <PostCard
                        post={largePost}
                        category={categories[largePost.category]}
                        priority={groupIndex === 0}
                        isLarge
                      />
                    </div>
                  )}

                  {/* Small Cards Grid */}
                  <div
                    className={`grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 ${
                      isReversed ? "lg:col-start-1" : ""
                    }`}
                  >
                    {smallPosts.map((post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        category={categories[post.category]}
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pagination */}
      {totalPages > 1 && (
        <nav
          className="flex justify-center items-center gap-2 py-8 px-4"
          aria-label="페이지네이션"
        >
          {/* Previous Button */}
          <Link
            to={currentPage > 1 ? `/?page=${currentPage - 1}` : "#"}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              currentPage > 1
                ? "text-[#1a1a1a] dark:text-[#f5f5f5] hover:bg-gray-100 dark:hover:bg-gray-800"
                : "text-gray-400 dark:text-gray-600 cursor-not-allowed"
            }`}
            aria-disabled={currentPage === 1}
          >
            이전
          </Link>

          {/* Page Numbers */}
          <div className="flex gap-1">
            {pageNumbers.map((page, index) => {
              if (page === "...") {
                return (
                  <span
                    key={`ellipsis-${index}`}
                    className="px-4 py-2 text-gray-400 dark:text-gray-600"
                  >
                    ...
                  </span>
                );
              }

              const pageNum = page as number;
              const isActive = pageNum === currentPage;

              return (
                <Link
                  key={pageNum}
                  to={`/?page=${pageNum}`}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#1a1a1a] dark:bg-[#f5f5f5] text-white dark:text-[#1a1a1a]"
                      : "text-[#1a1a1a] dark:text-[#f5f5f5] hover:bg-gray-100 dark:hover:bg-gray-800"
                  }`}
                  aria-current={isActive ? "page" : undefined}
                >
                  {pageNum}
                </Link>
              );
            })}
          </div>

          {/* Next Button */}
          <Link
            to={currentPage < totalPages ? `/?page=${currentPage + 1}` : "#"}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              currentPage < totalPages
                ? "text-[#1a1a1a] dark:text-[#f5f5f5] hover:bg-gray-100 dark:hover:bg-gray-800"
                : "text-gray-400 dark:text-gray-600 cursor-not-allowed"
            }`}
            aria-disabled={currentPage === totalPages}
          >
            다음
          </Link>
        </nav>
      )}
    </div>
  );
}
