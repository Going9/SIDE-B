import { ViewCount } from "../features/engagement/article";
import { Link } from "react-router";
import { data } from "react-router";
import { useTheme } from "../contexts/theme-context";
import type { Route } from "./+types/article.$slug";
import { getCategoryBySlug, type Category } from "../utils/categories";
import { Button } from "../components/ui/button";
import type { Article, PostSummary } from "../utils/public-posts-types";
import { SITE_ORIGIN, articlePath, authorPath, imageUrl, jsonLd, missingMeta, publicMeta } from "../utils/public-seo";
import { getPostBySlug, getRelatedStories } from "../utils/supabase";
import { markdownToHtml } from "../utils/markdown";
import { restoreArticleImages } from "../utils/article-images";
import { LeadStory, StoryCard } from "../components/editorial";
import { hasSeries, pauses } from "../config/editorial";

interface LoaderData {
  article: Omit<Article, "content"> & { html: string };
  category: Category | null;
  related: PostSummary[];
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

  const [category, related] = await Promise.all([
    getCategoryBySlug(article.category), getRelatedStories(article.id, article.category),
  ]);

  const { content, ...metadata } = article;
  return {
    article: { ...metadata, html: markdownToHtml(restoreArticleImages(article.slug, content)) },
    category, related,
  };
}

export default function ArticlePage({ loaderData }: Route.ComponentProps) {
  const { article, category, related } = loaderData;
  const seriesHere = pauses.slugs.includes(article.slug) && hasSeries([article.slug, ...related.map(post => post.slug)]);
  // Within relevant candidates, surface the other installment first.
  const next = seriesHere ? [...related].sort((a,b) => Number(pauses.slugs.includes(b.slug)) - Number(pauses.slugs.includes(a.slug))) : related;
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
      <header className="bg-[#faf9f6] dark:bg-gray-950">
        <div className="ed-shell" style={{paddingBottom:"1.5rem"}}>
          <div className="ed-rail">
            <span className="ed-kicker">Side B Journal</span>
            {seriesHere && <Link to={pauses.path} className="ed-series-link">연재 · {pauses.title} ↗</Link>}
          </div>
          <LeadStory detail story={article} label={category?.label || article.category} categoryHref={category ? "/" + encodeURIComponent(category.slug) : undefined}>
            <ViewCount key={article.id} postId={article.id} initialViews={article.initialViews} />
            {article.author && <Link className="ed-author-link" to={authorPath(article.author.slug,article.author.display_name)}>{article.author.display_name}</Link>}
          </LeadStory>
        </div>
      </header>

      {/* Article Content */}
      <div 
        className="w-full py-10 md:py-14 px-6 transition-colors"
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

      {(article.author || next.length > 0) && <aside className="bg-[#faf9f6] dark:bg-gray-950">
        <div className="ed-shell">
          {article.author && <div className="ed-credit">
            <span className="ed-kicker">Editor</span>
            <Link className="ed-author-link" to={authorPath(article.author.slug, article.author.display_name)}>{article.author.display_name}의 글 ↗</Link>
            {article.author.bio && <p>{article.author.bio}</p>}
          </div>}
          {next.length > 0 && <section className="ed-section" aria-labelledby="read-next">
            <div className="ed-rail"><h2 id="read-next">함께 읽기</h2>
              {seriesHere && <Link to={pauses.path} className="ed-series-link">{pauses.title} 모아보기 ↗</Link>}
            </div>
            <div className="ed-grid">{next.map(story => <StoryCard key={story.id} story={story} />)}</div>
          </section>}
        </div>
      </aside>}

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
