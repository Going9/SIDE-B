# Article engagement

Apply **only** `supabase/migrations/016_article_engagement.sql` after 013–015, before publishing the frontend. No historical views or comments are reconstructed.

- The article requests a view after 1.5 seconds in a visible browser tab. An anonymous random ID is scoped to the article and UTC day; repeat visits with the same ID do not increment it. Browsers without local storage read the count only. This is a browser-based estimate, not a unique-person metric; clearing storage or using a different browser can add a view. A per-article ceiling admits at most 600 new counts/minute.
- No IP, user-agent, email, or account identifier is written to these tables. Local IDs roll over daily; the private day guards are pruned on activity and nightly when pg_cron is installed. Only aggregate view totals persist. Infrastructure logs remain subject to the providers' own policies.
- Visitors can submit 1–24 character nicknames and 1–1000 character plain text messages. Every submission starts pending. At most one/minute and three/day per browser/article, 30/hour across all visitors per article, and 100 pending per article. Explicit pub/anon roles cannot insert directly, approve, or read pending comments.
- `/admin/dashboard` → **댓글** → pending, public, or hidden entries. An existing allowlisted editor may approve, hide or permanently delete. No changes to existing editor access or personal sign-in.
- Both the view and comments UI run after hydration; comment reads wait until the section approaches the viewport and paginate ten at a time. No new article SSR database calls or synchronous analytics dependencies.
- Rollback: revert the frontend first. Leave the additive DB objects and submitted comments intact. Do not drop production content.
