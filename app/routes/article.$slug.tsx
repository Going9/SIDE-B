import { ArticleComments, ViewCount } from "../features/engagement/article";
import { Link } from "react-router";
import { data } from "react-router";
import { useTheme } from "../contexts/theme-context";
import type { Route } from "./+types/article.$slug";
import { getCategoryBySlug, type Category } from "../utils/categories";
import { Button } from "../components/ui/button";
import type { Article } from "../utils/public-posts-types";
import { SITE_ORIGIN, articlePath, imageUrl, jsonLd, missingMeta, publicMeta } from "../utils/public-seo";
import { getPostBySlug } from "../utils/supabase";
import { markdownToHtml } from "../utils/markdown";
import { restoreArticleImages } from "../utils/article-images";
import { formatDateKST } from "../utils/date";
import { handleImageError } from "../utils/image";
import { createAuthorSlug } from "../utils/slug";

interface LoaderData {
  article: Omit<Article, "content"> & { html: string };
  category: Category | null;
}

export function meta({ data }: Route.MetaArgs) {
  const article = data?.article;
  if (!article) return missingMeta();
  return publicMeta(article.title + " | SIDE B", article.subtitle || article.description || article.title, articlePath(article.slug), article.cover_image, "article");
}

export async function loader({ params }: Route.LoaderArgs): Promise<LoaderData> {
  const slug = params.slug;

  if (!slug) {
    throw data(null, { status: 404 });
  }

  const article = await getPostBySlug(slug);

  if (!article) {
    throw data(null, { status: 404 });
  }

  // Load category in parallel
  const category = await getCategoryBySlug(article.category);

  const { content, ...metadata } = article;
  return {
    article: { ...metadata, html: markdownToHtml(restoreArticleImages(article.slug, content)) },
    category,
  };
}

export default function ArticlePage({ loaderData }: Route.ComponentProps) {
  const { article, category } = loaderData;
  const { theme } = useTheme();
  const isDark = theme === "dark";
  
  // Adjust background color for dark mode
  // If a custom background color is set, we need to ensure text is visible
  const getBackgroundColor = () => {
    if (!article.background_color) {
      return isDark ? "#1a1a1a" : "#faf9f6";
    }
    // In dark mode, if background is light, use a darker version
    if (isDark) {
      try {
        // Check if background is light (brightness > 128)
        const hex = article.background_color.replace("#", "").trim();
        if (hex.length === 6) {
          const r = parseInt(hex.substring(0, 2), 16);
          const g = parseInt(hex.substring(2, 4), 16);
          const b = parseInt(hex.substring(4, 6), 16);
          const brightness = (r * 299 + g * 587 + b * 114) / 1000;
          if (brightness > 128) {
            // Light background in dark mode - use darker version
            return "#1a1a1a";
          }
        }
      } catch (e) {
        // If parsing fails, use dark background
        return "#1a1a1a";
      }
    }
    return article.background_color;
  };
  
  const backgroundColor = getBackgroundColor();
  
  // Calculate button colors based on background brightness
  const getButtonColors = () => {
    try {
      const hex = backgroundColor.replace("#", "").trim();
      if (hex.length === 6) {
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);
        const brightness = (r * 299 + g * 587 + b * 114) / 1000;
        
        if (brightness > 128) {
          // Light background - use dark button with white text
          return "!bg-[#111111] !text-white !border-[#111111] hover:!bg-[#333333]";
        } else {
          // Dark background - use white outline button
          return "!bg-transparent !text-white !border-white hover:!bg-white/10";
        }
      }
    } catch (e) {
      // Fallback
    }
    
    // Default based on theme
    return isDark
      ? "!bg-transparent !text-white !border-white hover:!bg-white/10"
      : "!bg-[#111111] !text-white !border-[#111111] hover:!bg-[#333333]";
  };
  
  const buttonClassName = getButtonColors();

  return (
    <article className="w-full min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@context": "https://schema.org", "@type": "BlogPosting",
        headline: article.title, description: article.subtitle || article.description || undefined,
        mainEntityOfPage: SITE_ORIGIN + articlePath(article.slug), inLanguage: "ko",
        datePublished: article.created_at, dateModified: article.updated_at || undefined,
        image: article.cover_image ? imageUrl(article.cover_image) : undefined,
        author: article.author ? { "@type": "Person", name: article.author.display_name } : undefined,
        publisher: { "@type": "Organization", name: "SIDE B", url: SITE_ORIGIN }
      }) }} />
      {/* Hero Section - Two Column Layout */}
      <section className="w-full min-h-screen flex flex-col lg:flex-row bg-white dark:bg-gray-900 transition-colors">
        {/* Left Column - Cover Image */}
        <div className="w-full lg:w-1/2 h-[50vh] lg:h-screen relative overflow-hidden bg-gray-100 dark:bg-gray-800">
          {article.cover_image && article.cover_image.trim() !== "" ? (
            <img
              src={article.cover_image}
              alt={article.title}
              className="w-full h-full object-cover"
              loading="eager"
              fetchPriority="high"
              decoding="async"
              onError={handleImageError}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400 dark:text-gray-500">
              <span className="text-sm uppercase tracking-wider font-mono">
                {category?.label || "IMAGE"}
              </span>
            </div>
          )}
        </div>

        {/* Right Column - Text Content */}
        <div 
          className="w-full lg:w-1/2 flex flex-col px-6 md:px-8 lg:px-12 py-12 md:py-16 lg:py-24"
          style={{
            backgroundColor: backgroundColor,
          }}
        >
          <div className="flex-1 flex flex-col justify-between max-w-2xl mx-auto w-full">
            {/* Top Section */}
            <div className="flex-1 flex flex-col">
              {/* Category */}
              {category && (
                <div className="mb-6 md:mb-8">
                  <Link
                    to={`/${category.slug}`}
                    className={`text-xs font-bold uppercase tracking-wider hover:opacity-70 transition-opacity ${
                      isDark ? "text-gray-100" : "text-[#111111]"
                    }`}
                  >
                    {category.label}
                  </Link>
                </div>
              )}

              {/* Title */}
              <h1 className={`text-3xl md:text-4xl lg:text-5xl xl:text-6xl font-bold tracking-tight leading-tight mb-4 md:mb-6 underline decoration-2 underline-offset-4 ${
                isDark ? "text-gray-100" : "text-[#111111]"
              }`}>
                {article.title}
              </h1>

              {/* Subtitle */}
              {article.subtitle && (
                <p className={`text-base md:text-lg lg:text-xl leading-relaxed mb-6 md:mb-8 ${
                  isDark ? "text-gray-100" : "text-[#111111]"
                }`}>
                  {article.subtitle}
                </p>
              )}

              {/* Date */}
              <div
                className={`text-sm mb-8 md:mb-12 ${
                  isDark ? "text-gray-100" : "text-[#111111]"
                }`}
              >
                <time dateTime={article.created_at}>{formatDateKST(article.created_at)}</time>
                <ViewCount key={article.id} postId={article.id} />
              </div>
            </div>

            {/* Bottom Section - Author Profile */}
            {article.author && (
              <Link
                to={`/${article.author.slug || createAuthorSlug(article.author.display_name)}`}
                className="flex items-center gap-3 pt-8 border-t border-gray-200 dark:border-gray-800 hover:opacity-70 transition-opacity"
              >
                <div className="w-12 h-12 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-700 flex-shrink-0 ring-1 ring-gray-300 dark:ring-gray-600">
                  {article.author.profile_image_url ? (
                    <img
                      src={article.author.profile_image_url}
                      alt={article.author.display_name}
                      className="w-full h-full object-cover"
                      onError={handleImageError}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gray-300 dark:bg-gray-600">
                      <span className="text-gray-600 dark:text-gray-400 text-sm font-medium">
                        {article.author.display_name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                  )}
                </div>
                <div>
                  <div className={`text-sm font-medium ${
                    isDark ? "text-gray-100" : "text-[#111111]"
                  }`}>
                    {article.author.display_name}
                  </div>
                </div>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Article Content */}
      <div 
        className="w-full py-16 md:py-24 px-6 transition-colors"
        style={{
          backgroundColor: backgroundColor,
        }}
      >
        <div className="container mx-auto max-w-3xl">
          <div
            className="markdown-content prose prose-lg prose-slate dark:prose-invert max-w-none"
            dangerouslySetInnerHTML={{
              __html: article.html,
            }}
          />
        </div>
      </div>

      <ArticleComments key={article.id} postId={article.id} />

      {/* Footer Navigation */}
      <footer 
        className="w-full py-12 px-6 transition-colors"
        style={{
          backgroundColor: backgroundColor,
        }}
      >
        <div className="container mx-auto max-w-4xl">
          <div className="flex items-center justify-between">
            {category && (
              <Button 
                variant="outline"
                asChild
                className={buttonClassName}
              >
                <Link to={`/${category.slug}`} className="no-underline">
                  카테고리로 돌아가기
                </Link>
              </Button>
            )}
            <Button 
              variant="outline"
              asChild
              className={buttonClassName}
            >
              <Link to="/" className="no-underline">
                홈으로 돌아가기
              </Link>
            </Button>
          </div>
        </div>
      </footer>
    </article>
  );
}
