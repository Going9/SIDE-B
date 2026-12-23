import { Link } from "react-router";
import { useMemo } from "react";
import type { Route } from "./+types/_index";
import type { PostSummary } from "../utils/public-posts-types";
import { missingMeta, pagedPath, pageNumber, publicMeta } from "../utils/public-seo";
import { getCategoriesBySlugs, type Category } from "../utils/categories";
import { getLatestPosts, getTotalPostsCount, getSeriesStories } from "../utils/supabase";
import { LeadStory, StoryCard } from "../components/editorial";
import { hasSeries, pauses } from "../config/editorial";
import { authorPath } from "../utils/public-seo";

interface LoaderData {
  posts: PostSummary[];
  categories: Record<string, Category | null>;
  currentPage: number;
  totalPages: number;
  totalPosts: number;
  showSeries: boolean;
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
  let showSeries = hasSeries(posts.map(post => post.slug));
  // On a longer archive, a curated installment can be outside this page.
  if (!showSeries && totalPosts > posts.length && currentPage === 1) {
    try { showSeries = hasSeries((await getSeriesStories(pauses.slugs)).map(post => post.slug)); }
    catch { /* Optional navigation must not take down the journal. */ }
  }
  return { posts, categories, currentPage, totalPages, totalPosts, showSeries };
}

export default function Index({ loaderData }: Route.ComponentProps) {
  const { posts, categories, currentPage, totalPages, showSeries } = loaderData;

  const [lead, ...others] = posts;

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
      <div className="ed-shell">
        <div className="ed-rail">
          <span className="ed-kicker">Side B Journal</span>
          {showSeries && <Link className="ed-series-link" to={pauses.path}>연재 · {pauses.title} ↗</Link>}
        </div>
        {lead ? <>
          <LeadStory story={lead} label={categories[lead.category]?.label || lead.category}>
            {lead.author && <Link className="ed-author-link" to={authorPath(lead.author.slug, lead.author.display_name)}>{lead.author.display_name}</Link>}
          </LeadStory>
          {others.length > 0 && <section className="ed-section" aria-labelledby="more-stories">
            <div className="ed-rail"><h2 id="more-stories">더 읽을 이야기</h2></div>
            <div className="ed-grid">{others.map(post =>
              <StoryCard key={post.id} story={post} label={categories[post.category]?.label || post.category} />
            )}</div>
          </section>}
        </> : <p className="py-10 text-center text-gray-500">아직 게시된 글이 없습니다.</p>}
      </div>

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
