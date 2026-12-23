import { Link } from "react-router";
import type { Route } from "./+types/series.daily-pauses";
import { getSeriesStories } from "../utils/supabase";
import { hasSeries, pauses } from "../config/editorial";
import { missingMeta, publicMeta } from "../utils/public-seo";
import { StoryCard } from "../components/editorial";

export async function loader() {
  const posts = await getSeriesStories(pauses.slugs);
  if (!hasSeries(posts.map(post => post.slug))) throw new Response("Not Found", { status:404 });
  return { posts };
}
export function meta({ data }: Route.MetaArgs) {
  return data ? publicMeta(pauses.title + " | SIDE B 연재", pauses.description, pauses.path, data.posts[0]?.cover_image) : missingMeta();
}
export default function Series({ loaderData: { posts } }: Route.ComponentProps) {
  return <div className="bg-[#faf9f6] dark:bg-gray-950"><div className="ed-shell">
    <div className="ed-rail"><span className="ed-kicker">Side B Series</span><Link className="ed-series-link" to="/">전체 글 ↗</Link></div>
    <header><h1 className="ed-series-title">{pauses.title}</h1><p className="ed-deck">{pauses.description}</p></header>
    <section className="ed-section" aria-labelledby="series-stories">
      <div className="ed-rail"><h2 id="series-stories">연재 글 {posts.length}편</h2></div>
      <div className="ed-grid">{posts.map(post => <StoryCard key={post.id} story={post} />)}</div>
    </section>
  </div></div>;
}
