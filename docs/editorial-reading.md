# Reader discovery

The homepage features the newest post, then shows the remaining posts on the page once each. Titles, images, bylines and dates come from published records. The first image is eager, the others are lazy. Update editorial photo focal points in `app/config/editorial.ts`; the original image is not modified.

The first curated collection is **일상의 여백** (`/series/daily-pauses`). Its ordered list of published slugs is in the same config. Unpublished or renamed articles are not rendered, and a collection with fewer than two available stories is removed from the homepage and sitemap and returns 404.

An article lists up to three other current stories in its category, newest first, with another installment of the current collection preferred among these candidates. An empty or failed recommendation query does not block publication. The editor block links to the existing author page and uses the author’s published bio; no synthetic profiles, views or posts.
