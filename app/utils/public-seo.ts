import type { MetaDescriptor } from "react-router";

export const SITE_ORIGIN = "https://sideb.page";
const defaultImage = "/side_b_favicon_v3_base.png";
export const slugPath = (slug: string) => "/" + encodeURIComponent(slug);
// The author editor historically persisted encodeURIComponent(display_name), whereas
// migrations stored raw names. Both representations refer to the same public URL.
export const authorPath = (slug: string | null, displayName: string) => {
  const name = displayName.trim();
  return slugPath(!slug || slug === encodeURIComponent(name) ? name : slug);
};
export const articlePath = (slug: string) => "/article" + slugPath(slug);
export const pagedPath = (path: string, page = 1) => page === 1 ? path : path + "?page=" + page;

export function pageNumber(request: Request) {
  const raw = new URL(request.url).searchParams.get("page") ?? "1";
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(n) || n < 1 || n > Math.floor(Number.MAX_SAFE_INTEGER / 25)) {
    throw new Response("Not Found", { status: 404 });
  }
  return n;
}

export function imageUrl(raw?: string | null) {
  try {
    const url = new URL(raw?.trim() || defaultImage, SITE_ORIGIN);
    if (["https:", "http:"].includes(url.protocol)) return url.href;
  } catch { /* fall through to site image */ }
  return SITE_ORIGIN + defaultImage;
}

export function publicMeta(title: string, description: string, path: string, image?: string | null, type = "website"): MetaDescriptor[] {
  const url = SITE_ORIGIN + path;
  return [
    { title }, { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    ...Object.entries({ title, description, url, type, image: imageUrl(image), locale: "ko_KR", site_name: "SIDE B" })
      .map(([key, content]) => ({ property: "og:" + key, content })),
    ...Object.entries({ card: image ? "summary_large_image" : "summary", title, description, image: imageUrl(image) })
      .map(([key, content]) => ({ name: "twitter:" + key, content })),
  ];
}

export const missingMeta = () => [{ title: "페이지를 찾을 수 없습니다 | SIDE B" }, { name: "robots", content: "noindex" }];

// JSON embedded as raw script text must never contain a literal '<' (e.g. </script>).
export const jsonLd = (value: object) => JSON.stringify(value).replace(/</g, "\\u003c");
