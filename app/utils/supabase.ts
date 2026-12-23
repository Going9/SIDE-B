import { createClient } from "@supabase/supabase-js";
import type { Article, PostSummary, PublicAuthor } from "./public-posts-types";
import { logError } from "./error-handler";

// 1. 환경 변수에서 키 가져오기
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// 2. 키가 없으면 에러 발생 (디버깅용)
if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing Supabase environment variables! Check your .env file."
  );
}

// 3. 클라이언트 생성
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// The list view never needs article bodies. Use an explicit projection rather than
// relying on a foreign-key embed (older installations have a different author FK).
const summaryFields = "id,slug,title,subtitle,description,category,cover_image,created_at,author_id";
const detailFields = `${summaryFields},content,background_color,updated_at`;
async function withAuthors<T extends PostSummary>(rows: (T & { author_id: string | null })[]): Promise<T[]> {
  const ids = [...new Set(rows.flatMap(row => row.author_id ? [row.author_id] : []))];
  const authors = new Map<string, PublicAuthor>();
  if (ids.length) {
    const { data, error } = await supabase.from("authors").select("id,slug,display_name,profile_image_url,bio").in("id", ids);
    if (error) logError(error, { component: "supabase", action: "publicAuthors" });
    for (const author of data ?? []) authors.set(author.id, author);
  }
  return rows.map(row => ({ ...row, author: row.author_id ? authors.get(row.author_id) : undefined }));
}

export const ARCHIVE_SIZE = 24;
async function listPosts(limit: number, offset: number, filter?: ["category" | "author_id", string]): Promise<PostSummary[]> {
  let query = supabase.from("posts").select(summaryFields);
  if (filter) query = query.eq(filter[0], filter[1]);
  const { data, error } = await query.order("created_at", { ascending: false }).order("id").range(offset, offset + limit - 1);
  if (error) throw error;
  return withAuthors<PostSummary>(data ?? []);
}

export const getLatestPosts = (limit = 4, offset = 0) => listPosts(limit, offset);
export const getPostsByCategory = (slug: string, page: number) => listPosts(ARCHIVE_SIZE + 1, (page - 1) * ARCHIVE_SIZE, ["category", slug]);
export const getPostsByAuthor = (id: string, page: number) => listPosts(ARCHIVE_SIZE + 1, (page - 1) * ARCHIVE_SIZE, ["author_id", id]);

export async function getTotalPostsCount(): Promise<number> {
  const { count, error } = await supabase.from("posts").select("id", { count: "exact", head: true });
  if (error) throw error;
  return count ?? 0;
}

function currentViews(counter: unknown): number | null {
  if (counter === null) return 0; // successful embed, no counter row yet
  if (!counter || typeof counter !== "object" || !("views" in counter)) return null;
  return typeof counter.views === "number" && Number.isSafeInteger(counter.views) && counter.views >= 0 ? counter.views : null;
}

export async function getPostBySlug(slug: string): Promise<Article | null> {
  // article_views.post_id is both the PK and FK; PostgREST embeds the single
  // counter (or null for an unread post) into the existing article request.
  const embedded = await supabase.from("posts").select(`${detailFields},article_views(views)`).eq("slug", slug).maybeSingle();
  if (embedded.error) {
    if (!["PGRST200", "PGRST201", "42P01", "42501"].includes(embedded.error.code)) throw embedded.error;
    // Older DB or relation unavailable: preserve the article and never invent a count.
    const { data, error } = await supabase.from("posts").select(detailFields).eq("slug", slug).maybeSingle();
    if (error) throw error;
    return data ? (await withAuthors<Article>([{...data, initialViews: null}]))[0] : null;
  }
  if (!embedded.data) return null;
  const {article_views: counter, ...post} = embedded.data;
  const initialViews = currentViews(counter);
  return (await withAuthors<Article>([{...post, initialViews}]))[0];
}


// Cards only: no body, counter or author lookup. An optional recommendation is never
// allowed to make the article itself unreadable if this query fails.
export async function getRelatedStories(id: string, category: string): Promise<PostSummary[]> {
  const { data, error } = await supabase.from("posts").select(summaryFields)
    .eq("category", category).neq("id", id).order("created_at", {ascending:false}).order("id").limit(3);
  if (error) { logError(error, {component:"article", action:"relatedStories"}); return []; }
  return data ?? [];
}

export async function getSeriesStories(slugs: string[]): Promise<PostSummary[]> {
  const { data, error } = await supabase.from("posts").select(summaryFields).in("slug", slugs);
  if (error) throw error;
  const bySlug = new Map((data ?? []).map(post => [post.slug, post]));
  return slugs.flatMap(slug => bySlug.has(slug) ? [bySlug.get(slug)!] : []);
}
