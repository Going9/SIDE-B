// Build first: VITE_SUPABASE_URL=http://127.0.0.1:49881 VITE_SUPABASE_ANON_KEY=fixture-only npm run build
// Run: node --test tests/public-routes.mjs. Never sends database or external requests.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createRequestHandler } from "react-router";

const origin = "https://sideb.page";
const mini = "why-drive-mini-cooper-in-tesla-era";
const title = "미니쿠퍼와 </script> 표기";
const content = "본문 ORIGINAL_BODY_ONLY\n\n![fsd.jpg](https://bozrdjbefmxldimfhrbn.supabase.co/storage/v1/object/public/images/content/1766039004911_7scov57.jpg)";
const posts = Array.from({length: 26}, (_,i) => ({
  id: String(i), slug: i === 0 ? mini : "post-" + i, title: i === 0 ? title : "포스트 " + i,
  subtitle: "부제", description: "요약", category: "life-tatste", author_id: "a",
  created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-02T00:00:00Z",
  cover_image: "/images/mini-cooper/mini-exterior.jpg", background_color: null, content
}));
const db = {
  posts, authors: [{id:"a", slug:"gong",display_name:"공익규",profile_image_url:null,bio:"에디터"},{id:"b",slug:encodeURIComponent("다른 필자"),display_name:"다른 필자",profile_image_url:null,bio:null}],
  categories: [{id:"c",slug:"life-tatste",label:"취향",description:"기록",is_active:true,display_order:1}],
  pages: [{id:"p",slug:"about",title:"소개",section:"정보",is_active:true,content:"FOOTER_BODY_ONLY"}, {id:"q",slug:"inactive",is_active:false}],
  site_settings: [{key:"site_description",value:"에디터의 기록"}],
};
const requested = [];
let outage = false;
let missingViews = false;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input instanceof Request ? input.url : input);
  assert.equal(url.origin, "http://127.0.0.1:49881", "rebuild SSR with dummy Supabase URL");
  const table = url.pathname.split("/").at(-1);
  if (missingViews && url.searchParams.get("select")?.includes("article_views(")) return Response.json({code:"PGRST200",message:"view relation unavailable"},{status:400});
  const q = url.searchParams, h = new Headers(init.headers);
  requested.push({table, fields:q.get("select"), offset:q.get("offset"),limit:q.get("limit")});
  if (outage) return Response.json({message:"unavailable"}, {status:503});
  let rows = [...(db[table] || [])];
  for (const [k,v] of q) {
    if (v.startsWith("eq.")) rows = rows.filter(row => String(row[k]) === v.slice(3));
    if (v.startsWith("neq.")) rows = rows.filter(row => String(row[k]) !== v.slice(4));
    if (v.startsWith("in.(")) rows = rows.filter(row => v.slice(4,-1).split(",").includes(row[k]));
  }
  const count = rows.length;
  if (init.method === "HEAD") return new Response(null,{headers:{"Content-Range":"0-0/" + count}});
  const off = Number(q.get("offset") || 0), limit = Number(q.get("limit") || count);
  rows = rows.slice(off, off + limit);
  const fields = q.get("select");
  if (fields && fields !== "*") rows = rows.map(row => Object.fromEntries(fields.split(",").map(k => k==="article_views(views)"?["article_views",row.id==="0"?{views:12}:null]:[k,row[k]])));
  if (h.get("accept")?.includes("vnd.pgrst.object")) {
    return rows.length === 1 ? Response.json(rows[0]) : Response.json({code:"PGRST116",message:"No rows"}, {status:406});
  }
  return Response.json(rows);
};
const handle = createRequestHandler(await import("../build/server/index.js"), "production");
const get = async path => {
  const r = await handle(new Request(origin + path, {headers:{"User-Agent":"Googlebot"}}));
  return {status:r.status, body:await r.text(), headers:r.headers};
};
test("SSR home, empty archive, non-body projections, deterministic pagination", async () => {
  const {body,status} = await get("/");
  assert.equal(status,200); assert.match(body, /lang="ko"/); assert.match(body,/에디터의 기록/);
  assert.ok(body.includes('rel="canonical" href="https://sideb.page/"'));
  assert.ok(!body.includes("ORIGINAL_BODY_ONLY") && !body.includes("FOOTER_BODY_ONLY"));
  assert.ok(requested.some(q => q.table==="posts" && q.limit==="15" && !q.fields.includes("content")));
  for (const path of ["/?page=abc","/?page=0","/?page=5000"]) assert.equal((await get(path)).status,404);
  const second = await get("/?page=2"); assert.ok(second.body.includes("https://sideb.page/?page=2"));
  db.posts=[]; try { const empty=await get("/"); assert.equal(empty.status,200); assert.ok(empty.body.includes("아직 게시된 글이 없습니다.")); } finally { db.posts=posts; }
});
test("article URL, sharing image, script-safe metadata, and Mini Cooper image repair", async () => {
  const {body,status}=await get("/article/"+mini); assert.equal(status,200);
  assert.ok(body.includes('href="'+origin+'/article/'+mini+'"')); assert.ok(body.includes('property="og:image"')); assert.ok(body.includes('name="twitter:image"'));
  const raw = body.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1];
  assert.equal(JSON.parse(raw).headline,title); assert.equal(JSON.parse(raw)["@type"],"BlogPosting");
  assert.ok(body.includes('src="/images/mini-cooper/tesla-interior.jpg"'));
  assert.ok(body.includes('aria-label="조회수 12회"'));
  assert.ok((await get("/article/post-1")).body.includes('aria-label="조회수 0회"'));
  assert.ok(!body.includes("댓글 남기기") && !body.includes("comment-title"));
  assert.equal((await get("/admin/comments")).status,404);
  assert.ok(!requested.some(q=>["article_comments","article_views","record_article_view_v1"].includes(q.table)), "initial article SSR must not wait on or count engagement");
  assert.equal((await get("/article/absent")).status,404);
});
test("real stories only: category-first home, unpromoted series, related reading, editor and sitemap", async () => {
  const lunch="a-lunch-in-the-meeting-room", evening="a-quiet-evening-after-work", series="/series/daily-pauses";
  const samples=[lunch,evening,mini,"a-side-b"].map((slug,i)=>({...posts[i],slug,title:"Story "+i}));
  db.posts=samples;
  try {
    const home=(await get("/")).body;
    for (const post of samples) assert.equal(home.split('href="/article/'+post.slug+'"').length-1,1, "one card per story");
    assert.ok(!home.includes('href="'+series+'"'), "home must not promote an overlapping series");
    const collection=await get(series);
    assert.equal(collection.status,200); assert.ok(collection.body.includes('href="'+origin+series+'"'));
    assert.ok(collection.body.replaceAll("<!-- -->","").includes("연재 글 2편") && collection.body.includes('href="/article/'+evening+'"'));
    assert.ok(!collection.body.includes('href="/article/'+mini+'"'));
    const article=(await get("/article/"+lunch)).body;
    assert.ok(!article.includes('href="'+series+'"'), "article must not promote an overlapping series");
    const related=article.match(/<section[^>]*aria-labelledby="read-next"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? "";
    assert.equal((related.match(/class="ed-card"/g)||[]).length,3);
    assert.ok(related.includes('href="/article/'+evening+'"') && !related.includes('href="/article/'+lunch+'"'));
    assert.ok(article.includes('class="ed-credit"') && article.replaceAll("<!-- -->","").includes('공익규의 글') && article.includes(">에디터<"));
    assert.ok((await get("/sitemap.xml")).body.includes("<loc>"+origin+series+"</loc>"));
    db.posts=[samples[0]];
    assert.equal((await get(series)).status,404);
    assert.ok(!(await get("/")).body.includes('href="'+series+'"'));
    assert.ok(!(await get("/sitemap.xml")).body.includes("<loc>"+origin+series+"</loc>"));
    assert.ok(!(await get("/article/"+lunch)).body.includes('aria-labelledby="read-next"'));
  } finally { db.posts=posts; }
});
test("counter relation failure keeps article readable without inventing a zero",async()=>{
  missingViews=true;
  try{
    const r=await get("/article/"+mini);assert.equal(r.status,200);
    assert.ok(r.body.includes("ORIGINAL_BODY_ONLY")&&!r.body.includes('aria-label="조회수 '));
  }finally{missingViews=false;}
});
test("reader gets sanitized HTML immediately after an edit, without shipping raw source", async () => {
  const before = posts[0].content;
  try {
    posts[0].content = "**수정한 본문**\n\n<form><button>편집용 버튼</button></form>";
    const r = await get("/article/" + mini);
    assert.equal(r.status, 200);
    assert.match(r.body, /<strong>수정한 본문<\/strong>/);
    assert.ok(!r.body.includes("**수정한 본문**") && !r.body.includes("<form>"));
    assert.ok(!r.body.includes("fonts.googleapis.com"));
  } finally { posts[0].content = before; }
});
test("canonical page alias, original category slug, author alias, and archive next/prev", async () => {
  for (const path of ["/about","/page/about"]) {
    const r=await get(path); assert.equal(r.status,200);assert.ok(r.body.includes('rel="canonical" href="'+origin+'/about"'));
  }
  for(const path of ["/life-tatste","/gong","/"+encodeURIComponent("공익규")]) {
    const r=await get(path); assert.equal(r.status,200);assert.ok(r.body.includes("?page=2"));
    if(path!=="/life-tatste") assert.ok(r.body.includes('rel="canonical" href="'+origin+'/gong"'));
  }
  const legacyAuthor = "/"+encodeURIComponent("다른 필자");
  const legacy = await get(legacyAuthor); assert.equal(legacy.status,200);
  assert.ok(legacy.body.includes('rel="canonical" href="'+origin+legacyAuthor+'"'));
  const next=await get("/life-tatste?page=2");assert.equal(next.status,200);assert.ok(next.body.includes("포스트 25"));
  assert.equal((await get("/life-tatste?page=3")).status,404);
});
test("robots and dynamic sitemap: canonical public routes only; failure must not cache an empty index", async () => {
  assert.match(await readFile("build/client/robots.txt","utf8"),/Sitemap: https:\/\/sideb\.page\/sitemap.xml/);
  const r=await get("/sitemap.xml"); assert.equal(r.status,200);assert.match(r.headers.get("content-type"),/application\/xml/);
  for(const path of ["/", "/article/"+mini,"/life-tatste","/gong","/"+encodeURIComponent("다른 필자"),"/about"]) assert.ok(r.body.includes("<loc>"+origin+path+"</loc>"));
  for(const p of ["/admin/","/page/about","/inactive"]) assert.ok(!r.body.includes(p));
  outage=true;try { const r=await get("/sitemap.xml");assert.equal(r.status,503);assert.equal(r.headers.get("cache-control"),"no-store"); } finally {outage=false;}
});
