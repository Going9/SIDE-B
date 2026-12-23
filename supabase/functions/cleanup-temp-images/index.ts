// Until every public reference has a transactional owner, a temp row is never
// proof that the Storage object is unused. Keep the old scheduler URL harmless.
Deno.serve(() => Response.json({
  mode: "paused", deletedCount: 0,
  message: "Automatic image deletion is disabled pending verified references.",
}, { headers: { "cache-control": "no-store" } }));
