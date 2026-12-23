# Article engagement

016 introduced view counts and now-retired comments. Apply **only** `supabase/migrations/017_disable_comments.sql` on a database already at 016 before publishing the views-only frontend. Existing view counts, articles, and archived comments are preserved.

- The article requests a view after 1.5 seconds in a visible browser tab. An anonymous random ID is scoped to the article and UTC day; repeat visits with the same ID do not increment it. Browsers without local storage read the count only. This is a browser-based estimate, not a unique-person metric; clearing storage or using a different browser can add a view. A per-article ceiling admits at most 600 new counts/minute.
- No IP, user-agent, email, or account identifier is written to these tables. Local IDs roll over daily; the private day guards are pruned on activity and nightly when pg_cron is installed. Only aggregate view totals persist. Infrastructure logs remain subject to the providers' own policies.
- The current total is rendered in the first HTML, via the existing article query and its unique article_views relation. An absent counter row means zero; if the relation is unavailable the count is omitted instead. After hydration an eligible view updates the number without delaying navigation.
- Comment forms and moderation routes were retired. Database owners retain archival access to existing comments; browser roles cannot submit, list, edit or delete them.
