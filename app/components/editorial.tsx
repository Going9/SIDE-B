import type { ReactNode } from "react";
import { Link } from "react-router";
import { coverFocus } from "../config/editorial";
import type { PostSummary } from "../utils/public-posts-types";
import { articlePath } from "../utils/public-seo";
import { formatDateKST } from "../utils/date";

export type Story = Pick<PostSummary, "id" | "slug" | "title" | "subtitle" | "description" | "category" | "cover_image" | "created_at">;

function Cover({ story, priority = false }: { story: Story; priority?: boolean }) {
  return <div className="ed-cover">{story.cover_image &&
    <img src={story.cover_image} alt={story.title} loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined} decoding="async" style={{ objectPosition: coverFocus(story.slug) }} />
  }</div>;
}

export function LeadStory({ story, label, detail = false, categoryHref, children }: {
  story: Story; label: string; detail?: boolean; categoryHref?: string; children?: ReactNode;
}) {
  return <div className="ed-lead">
    <Cover story={story} priority />
    <div className="ed-lead-copy">
      <div className="ed-eyebrow">{categoryHref ? <Link to={categoryHref}>{label}</Link> : label}</div>
      <h1>{detail ? story.title : <Link className="ed-stretched" to={articlePath(story.slug)}>{story.title}</Link>}</h1>
      {(story.subtitle || story.description) && <p className="ed-deck">{story.subtitle || story.description}</p>}
      <div className="ed-byline">
        <time dateTime={story.created_at}>{formatDateKST(story.created_at)}</time>
        {children}
      </div>
      {!detail && <span className="ed-read" aria-hidden="true">글 읽기 <span>↗</span></span>}
    </div>
  </div>;
}

export function StoryCard({ story, label }: { story: Story; label?: string }) {
  return <Link className="ed-card" to={articlePath(story.slug)}>
    <Cover story={story} />
    {label && <div className="ed-eyebrow">{label}</div>}
    <h3>{story.title}</h3>
    {story.subtitle && <p>{story.subtitle}</p>}
  </Link>;
}
