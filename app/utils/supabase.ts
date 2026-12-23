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
    const { data, error } = await supabase.from("authors").select("id,slug,display_name,profile_image_url").in("id", ids);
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

export async function getPostBySlug(slug: string): Promise<Article | null> {
  const { data, error } = await supabase.from("posts").select(detailFields).eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data ? (await withAuthors<Article>([data]))[0] : null;
}
