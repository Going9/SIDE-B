import { data } from "react-router";
import type { Route } from "./+types/$slug";
import { getPageBySlug } from "../utils/pages";
import { getCategoryBySlug } from "../utils/categories";
import { ARCHIVE_SIZE, getPostsByAuthor } from "../utils/supabase";
import { getPostsByCategory } from "../utils/supabase";
import { getAuthorBySlug, getAuthorByDisplayName } from "../utils/authors";
import { markdownToHtml } from "../utils/markdown";
import type { PostSummary } from "../utils/public-posts-types";
import { authorPath, missingMeta, pagedPath, pageNumber, publicMeta, slugPath } from "../utils/public-seo";
import {
  Card,
  CardContent,
} from "../components/ui/card";
import { Link } from "react-router";
import { formatDateKSTFull } from "../utils/date";
import { handleImageError } from "../utils/image";
import PostCard from "../components/post-card";
import { getCategoriesBySlugs } from "../utils/categories";
import type { Category } from "../utils/categories";
import { createAuthorSlug } from "../utils/slug";

interface LoaderData {
  type: "page" | "category" | "author";
  page?: {
    id: string;
    slug: string;
    title: string;
    content: string;
    image_url: string | null;
  };
  category?: {
    href: string;
    label: string;
    description: string;
    category: string;
  };
  author?: {
    id: string;
    display_name: string;
    slug: string;
    bio: string | null;
    profile_image_url: string | null;
  };
  posts?: PostSummary[];
  currentPage?: number;
  hasNext?: boolean;
  categories?: Record<string, Category | null>;
}

export function meta({ data }: Route.MetaArgs) {
  if (!data) return missingMeta();
  if (data.page) return publicMeta(data.page.title + " | SIDE B", data.page.title, slugPath(data.page.slug), data.page.image_url);
  const item = data.author || data.category;
  if (!item) return missingMeta();
  const title = data.author?.display_name || data.category?.label || "SIDE B";
  const path = data.author ? authorPath(data.author.slug, data.author.display_name) : slugPath(data.category?.category || "");
  const n = data.currentPage ?? 1;
  return publicMeta(title + " | SIDE B" + (n > 1 ? " | " + n + "페이지" : ""), data.author?.bio || data.category?.description || title, pagedPath(path, n), data.author?.profile_image_url || data.posts?.[0]?.cover_image);
}

export async function loader({ params, request }: Route.LoaderArgs): Promise<LoaderData> {
  const slug = params.slug;

  if (!slug) {
    throw data(null, { status: 404 });
  }

  // First, check if this is a page
  const page = await getPageBySlug(slug);
  if (page) {
    return {
      type: "page",
      page: {
        id: page.id,
        slug: page.slug,
        title: page.title,
        content: page.content,
        image_url: page.image_url,
      },
    };
  }

  // Second, check if this is an author (by slug)
  // Try slug first, then fallback to display_name for backward compatibility
  const currentPage = pageNumber(request);
  let author = await getAuthorBySlug(slug);
  if (!author) {
    // React Router has already decoded the path parameter.
    author = await getAuthorByDisplayName(slug);
  }
  if (author) {
    // Fetch posts by this author
    const rows = await getPostsByAuthor(author.id, currentPage);
    if (currentPage > 1 && !rows.length) throw data(null, { status: 404 });
    const posts = rows.slice(0, ARCHIVE_SIZE);
    
    // Load categories for all posts
    const categorySlugs = [...new Set(posts.map((post) => post.category))];
    const categories = await getCategoriesBySlugs(categorySlugs);
    
    return {
      type: "author",
      author: {
        id: author.id,
        display_name: author.display_name,
        slug: author.slug || author.display_name,
        bio: author.bio,
        profile_image_url: author.profile_image_url,
      },
      posts, currentPage, hasNext: rows.length > ARCHIVE_SIZE,
      categories,
    };
  }

  // Third, check if it's a category
  const category = await getCategoryBySlug(slug);
  if (!category) {
    throw data(null, { status: 404 });
  }

  // Fetch posts from Supabase for this category
  const rows = await getPostsByCategory(category.slug, currentPage);
  if (currentPage > 1 && !rows.length) throw data(null, { status: 404 });

  return {
    type: "category",
    category: {
      href: `/${category.slug}`,
      label: category.label,
      description: category.description,
      category: category.slug,
    },
    posts: rows.slice(0, ARCHIVE_SIZE), currentPage, hasNext: rows.length > ARCHIVE_SIZE,
  };
}

export default function SlugPage({ loaderData }: Route.ComponentProps) {
  const { type, page, category, author, posts, categories } = loaderData;

  const n = loaderData.currentPage ?? 1;
  const path = author ? authorPath(author.slug, author.display_name) : slugPath(category?.category || "");
  const pager = (n > 1 || loaderData.hasNext) && (
    <nav aria-label="페이지네이션" className="flex justify-center gap-6 py-8">
      {n > 1 && <Link to={pagedPath(path, n - 1)}>이전</Link>}
      {loaderData.hasNext && <Link to={pagedPath(path, n + 1)}>다음</Link>}
    </nav>
  );

  // Render page if it's a page
  if (type === "page" && page) {
    return (
      <div className="w-full min-h-screen bg-[#faf9f6] dark:bg-gray-950 transition-colors">
        <div className="container mx-auto max-w-3xl px-6 py-16 md:py-24">
          {page.image_url && (
            <div className="mb-8">
              <img
                src={page.image_url}
                alt={page.title}
                className="w-full h-auto rounded-lg"
              />
            </div>
          )}
          <h1 className="text-4xl md:text-5xl font-bold text-[#111111] dark:text-gray-100 mb-8 tracking-tight">
            {page.title}
          </h1>
          <div
            className="markdown-content prose prose-lg prose-slate dark:prose-invert max-w-none"
            dangerouslySetInnerHTML={{
              __html: markdownToHtml(page.content),
            }}
          />
        </div>
      </div>
    );
  }

  // Render author if it's an author
  if (type === "author" && author && posts !== undefined && categories) {
    return (
      <div className="w-full min-h-screen bg-[#faf9f6] dark:bg-[#1a1a1a] transition-colors">
        {/* Profile Section */}
        <section className="w-full py-16 md:py-24 px-6">
          <div className="container mx-auto max-w-4xl">
            <div className="flex flex-col items-center text-center">
              {/* Profile Image - Larger, centered */}
              <div className="mb-8">
                {author.profile_image_url ? (
                  <div className="w-40 h-40 md:w-48 md:h-48 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-700 ring-2 ring-gray-300 dark:ring-gray-600 mx-auto">
                    <img
                      src={author.profile_image_url}
                      alt={author.display_name}
                      className="w-full h-full object-cover"
                      onError={handleImageError}
                    />
                  </div>
                ) : (
                  <div className="w-40 h-40 md:w-48 md:h-48 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center ring-2 ring-gray-300 dark:ring-gray-600 mx-auto">
                    <span className="text-5xl md:text-6xl font-bold text-gray-600 dark:text-gray-400">
                      {author.display_name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                )}
              </div>

              {/* Name */}
              <h1 className="text-4xl md:text-5xl font-bold text-[#111111] dark:text-gray-100 mb-6 tracking-tight">
                {author.display_name}
              </h1>

              {/* Bio */}
              {author.bio && (
                <p className="text-lg md:text-xl text-gray-600 dark:text-gray-400 leading-relaxed max-w-3xl">
                  {author.bio}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Posts Grid */}
        {posts.length > 0 && (
          <section className="w-full py-8 px-6">
            <div className="container mx-auto max-w-7xl">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    category={categories[post.category]}
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {pager}
        {/* Empty State */}
        {posts.length === 0 && (
          <section className="w-full py-16 px-6">
            <div className="container mx-auto max-w-4xl text-center">
              <p className="text-gray-500 dark:text-gray-400 text-lg">
                아직 작성한 글이 없습니다.
              </p>
            </div>
          </section>
        )}
      </div>
    );
  }

  // Render category if it's a category
  if (type === "category" && category && posts) {
    return (
      <div className="w-full">
        {/* Category Header */}
        <section className="w-full py-16 md:py-24 px-6 bg-[#faf9f6] dark:bg-[#1a1a1a] transition-colors">
          <div className="container mx-auto max-w-5xl">
            <h1 className="text-5xl md:text-6xl font-bold text-[#111111] dark:text-gray-100 tracking-tight mb-6">
              {category.label}
            </h1>
            <p className="text-xl md:text-2xl text-gray-600 dark:text-gray-400 leading-relaxed max-w-3xl">
              {category.description}
            </p>
          </div>
        </section>

        {/* Posts Grid */}
        <section className="w-full py-16 px-6 bg-[#faf9f6] dark:bg-[#1a1a1a] transition-colors">
          <div className="container mx-auto max-w-7xl">
            {posts.length === 0 ? (
              <div className="text-center py-16">
                <p className="text-gray-500 dark:text-gray-400 text-lg">
                  이 카테고리에 게시글이 없습니다.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {posts.map((post) => (
                  <div key={post.id} className="relative block h-full group">
                    <Card className="h-full overflow-hidden transition-all duration-300 flex flex-col group/article hover:shadow-lg dark:hover:shadow-gray-900/20 bg-[#faf9f6] dark:bg-[#1a1a1a] shadow-sm border border-gray-200/50 dark:border-gray-800/50 dark:shadow-gray-900/30 dark:hover:shadow-gray-900/50">
                      {/* Cover Image */}
                      {post.cover_image && post.cover_image.trim() !== "" ? (
                        <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800 aspect-[3/4]">
                          <img
                            src={post.cover_image}
                            alt={post.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                            loading="lazy"
                            decoding="async"
                            onError={handleImageError}
                          />
                          {/* Category overlay - bottom left */}
                          <div className="absolute bottom-0 left-0 p-3">
                            <span className="text-xs font-bold text-white uppercase tracking-wider">
                              {category.label}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="relative w-full bg-gray-200 dark:bg-gray-700 aspect-[3/4]">
                          <div className="absolute inset-0 flex items-center justify-center text-gray-400 dark:text-gray-500">
                            <span className="text-xs uppercase tracking-wider font-mono">
                              {category.label}
                            </span>
                          </div>
                          {/* Category overlay - bottom left */}
                          <div className="absolute bottom-0 left-0 p-3">
                            <span className="text-xs font-bold text-white uppercase tracking-wider">
                              {category.label}
                            </span>
                          </div>
                        </div>
                      )}

                      <CardContent className="!px-3 !py-3 flex-1 flex flex-col justify-between min-h-0">
                        {/* Text Content */}
                        <div className="flex flex-col min-w-0">
                          {/* Title */}
                          <h2 className="font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] leading-tight tracking-tight mb-2 group-hover:opacity-70 transition-opacity text-base md:text-lg">
                            <Link to={`/article/${post.slug}`} className="after:absolute after:inset-0">{post.title}</Link>
                          </h2>

                          {/* Description */}
                          {post.subtitle && (
                            <p className="text-[#666] dark:text-[#999] leading-relaxed overflow-hidden text-xs md:text-sm line-clamp-2 mb-2">
                              {post.subtitle}
                            </p>
                          )}

                          {/* Date */}
                          <time
                            dateTime={post.created_at}
                            className="text-xs text-[#999] dark:text-[#666]"
                          >
                            {formatDateKSTFull(post.created_at)}
                          </time>
                        </div>

                        {/* Bottom: Author Profile - always at bottom */}
                        {post.author && (
                          <div className="flex items-center justify-end gap-2 pt-3 mt-3 border-t border-gray-200/50 dark:border-gray-800/50 flex-shrink-0">
                            <Link
                              to={`/${post.author.slug || createAuthorSlug(post.author.display_name)}`}
                              className="relative z-10 flex items-center gap-2 hover:opacity-70 transition-opacity"
                            >
                              <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-700 flex-shrink-0 ring-1 ring-gray-300 dark:ring-gray-600">
                                {post.author.profile_image_url ? (
                                  <img
                                    src={post.author.profile_image_url}
                                    alt={post.author.display_name}
                                    className="w-full h-full object-cover"
                                    onError={handleImageError}
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center bg-gray-300 dark:bg-gray-600">
                                    <span className="text-gray-600 dark:text-gray-400 text-xs font-medium">
                                      {post.author.display_name.charAt(0).toUpperCase()}
                                    </span>
                                  </div>
                                )}
                              </div>
                              <span className="text-xs text-[#666] dark:text-[#999] font-medium">
                                {post.author.display_name}
                              </span>
                            </Link>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
        {pager}
      </div>
    );
  }

  // Should not reach here, but just in case
  throw data(null, { status: 404 });
}

