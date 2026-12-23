import { supabase } from "./supabase";
import { logError } from "./error-handler";
import type { FooterPage } from "./public-posts-types";
import type { Page } from "../types/db";

/**
 * Get page by slug
 */
export async function getPageBySlug(slug: string): Promise<Page | null> {
  const { data, error } = await supabase
    .from("pages")
    .select("*")
    .eq("slug", slug)
    .eq("is_active", true)
    .single();

  if (error) {
    if (error.code === "PGRST116") {
      return null; // Not found
    }
    logError(error, { component: "pages", action: "getPageBySlug", metadata: { slug } });
    throw error;
  }

  return (data as Page) || null;
}

/**
 * Get all pages (for admin)
 */
export async function getAllPages(): Promise<Page[]> {
  const { data, error } = await supabase
    .from("pages")
    .select("*")
    .order("section", { ascending: true })
    .order("display_order", { ascending: true })
    .order("slug", { ascending: true });

  if (error) {
    logError(error, { component: "pages", action: "getAllPages" });
    return [];
  }

  return (data || []) as Page[];
}

/**
 * Get active pages grouped by section (for footer)
 */
export async function getActivePagesBySection(): Promise<Record<string, FooterPage[]>> {
  const { data, error } = await supabase
    .from("pages")
    .select("id,slug,title,section")
    .eq("is_active", true)
    .order("section", { ascending: true })
    .order("display_order", { ascending: true })
    .order("slug", { ascending: true });

  if (error) {
    logError(error, { component: "pages", action: "getActivePagesBySection" });
    return {};
  }

  // Group pages by section
  const grouped: Record<string, FooterPage[]> = {};
  (data || []).forEach((page) => {
    const section = page.section || "정보";
    if (!grouped[section]) {
      grouped[section] = [];
    }
    grouped[section].push(page);
  });

  return grouped;
}

/**
 * Create or update page
 */
export async function upsertPage(
  slug: string,
  title: string,
  content: string,
  section: string = "정보",
  imageUrl: string | null = null,
  displayOrder: number = 0,
  isActive: boolean = true
): Promise<Page | null> {
  const { data, error } = await supabase
    .from("pages")
    .upsert(
      {
        slug,
        title,
        content,
        section,
        image_url: imageUrl,
        display_order: displayOrder,
        is_active: isActive,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "slug",
      }
    )
    .select()
    .single();

  if (error) {
    logError(error, { component: "pages", action: "upsertPage", metadata: { slug } });
    return null;
  }

  return (data as Page) || null;
}

