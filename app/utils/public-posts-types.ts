import type { Author, Page, Post } from "../types/db";

export type PublicAuthor = Pick<Author, "id" | "slug" | "display_name" | "profile_image_url" | "bio">;
export type PostSummary = Pick<Post, "id" | "slug" | "title" | "subtitle" | "description" | "category" | "cover_image" | "created_at"> & { author?: PublicAuthor };
export type Article = PostSummary & Pick<Post, "content" | "background_color" | "updated_at"> & { initialViews: number | null };
export type FooterPage = Pick<Page, "id" | "slug" | "title" | "section">;
