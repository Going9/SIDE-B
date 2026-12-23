import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

// Public pages and both editor previews must use the same allow-list.
function render(markdown: string, onImage?: (url: string) => void): string {
  const html = marked.parse(markdown, { breaks: true, gfm: true, async: false });
  return sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "figure", "figcaption", "del", "s", "sup", "sub", "details", "summary", "center"],
    allowedAttributes: {
      a: ["href", "title"], img: ["src", "alt", "title", "width", "height"],
      th: ["colspan", "rowspan", "align"], td: ["colspan", "rowspan", "align"],
      ol: ["start"], code: ["class"], p: ["align"], div: ["align"],
    },
    allowedClasses: { code: [/^language-[\w-]+$/] },
    allowedSchemes: ["https", "http", "mailto"], allowedSchemesByTag: { img: ["https", "http"] },
    allowProtocolRelative: false,
    exclusiveFilter(frame) {
      if (frame.tag === "img" && frame.attribs.src) onImage?.(frame.attribs.src);
      return false;
    },
  });
}

export function markdownToHtml(markdown: string): string {
  return render(markdown || "");
}

export function articleImageUrls(markdown: string, cover?: string | null): string[] {
  const urls = new Set<string>(cover ? [cover] : []);
  render(markdown, (url) => urls.add(url));
  return [...urls];
}
