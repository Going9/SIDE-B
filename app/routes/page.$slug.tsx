import { data } from "react-router";
import type { Route } from "./+types/page.$slug";
import { getPageBySlug } from "../utils/pages";
import { markdownToHtml } from "../utils/markdown";

import { missingMeta, publicMeta, slugPath } from "../utils/public-seo";

export function meta({ data }: Route.MetaArgs) {
  const page = data?.page;
  return page ? publicMeta(page.title + " | SIDE B", page.title, slugPath(page.slug), page.image_url) : missingMeta();
}

export async function loader({ params }: Route.LoaderArgs) {
  const slug = params.slug;

  if (!slug) {
    throw data(null, { status: 404 });
  }

  const page = await getPageBySlug(slug);

  if (!page) {
    throw data(null, { status: 404 });
  }

  const { content, ...metadata } = page;
  return { page: { ...metadata, html: markdownToHtml(content) } };
}

export default function PageDetail({ loaderData }: Route.ComponentProps) {
  const { page } = loaderData;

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
            __html: page.html,
          }}
        />
      </div>
    </div>
  );
}

