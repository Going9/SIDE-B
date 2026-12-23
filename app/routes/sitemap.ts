import { supabase } from "../utils/supabase";
import { SITE_ORIGIN, articlePath, authorPath, slugPath } from "../utils/public-seo";

import { hasSeries, pauses } from "../config/editorial";

type Table = "posts" | "pages" | "authors" | "categories";
async function paths(table: Table): Promise<string[]> {
  const result: string[] = [];
  // Read consistently ordered batches below the default PostgREST row cap.
  for (let from = 0; ; from += 250) {
    let query = supabase.from(table).select(table === "authors" ? "slug,display_name" : "slug");
    if (table === "pages" || table === "categories") query = query.eq("is_active", true);
    const { data, error } = await query.order("id").range(from, from + 249);
    if (error) throw error;
    for (const row of (data ?? []) as unknown as { slug: string | null; display_name?: string }[]) {
      const slug = row.slug || row.display_name;
      if (!slug || slug.includes("/") || slug === "." || slug === "..") continue;
      const path = table === "posts" ? articlePath(slug) : table === "authors" ? authorPath(row.slug, row.display_name || slug) : slugPath(slug);
      if (path !== "/sitemap.xml" && path !== "/robots.txt") result.push(path);
    }
    if (!data || data.length < 250) return result;
  }
}

export async function loader() {
  try {
    const tables: Table[] = ["pages", "authors", "categories", "posts"];
    const urls = new Set(["/", ...(await Promise.all(tables.map(paths))).flat()]);
    if (hasSeries(pauses.slugs.filter(slug => urls.has(articlePath(slug))))) urls.add(pauses.path);
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      [...urls].map(path => "<url><loc>" + SITE_ORIGIN + path.replaceAll("&", "&amp;") + "</loc></url>").join("\n") + "\n</urlset>";
    return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" } });
  } catch {
    return new Response("Sitemap temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
}
