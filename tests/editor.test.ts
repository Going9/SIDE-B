import test from "node:test";
import assert from "node:assert/strict";
import { managedPaths, protectImages } from "../app/features/editor/media";
import { deletePost } from "../app/features/editor/posts";
import { markdownToHtml } from "../app/utils/markdown";
import type { SupabaseClient } from "@supabase/supabase-js";

const host = "https://project.example";
const body = host + "/storage/v1/object/public/images/content/";
test("body, shared cover, HTML, reference and captioned Markdown images follow the rendering parser", () => {
  const md = `![one](${body}shared.png "caption")\n\n![two][ref]\n\n[ref]: ${body}two.jpg\n\n<img src="${body}third%20photo.jpg" alt="third">\n\n![static](/images/mini.jpg)\n\n![external](https://elsewhere.example/img.jpg)`;
  assert.deepEqual(managedPaths(md, body+"shared.png?width=100",host), ["content/shared.png","content/third photo.jpg","content/two.jpg"]);
});
test("published layout and editorial markup survive, non-editorial form controls do not", () => {
  const html = markdownToHtml("# Heading\n\n**text**\n\n<a href=\"https://example.org/credit\">사진</a>\n\n<form><button>not editorial</button></form>");
  assert.match(html, /<h1>Heading<\/h1>/); assert.match(html, /<strong>text<\/strong>/);
  assert.match(html, /href="https:\/\/example.org\/credit"/); assert.doesNotMatch(html, /<form|<button/);
});
test("retired/missing content or failed activation blocks save; legacy covers may be untracked",async () => {
  const rows=(data: unknown) => ({from:()=>({select:()=>({eq:async()=>({data,error:null})}),
    update:()=>({eq:()=>({eq:()=>({select:()=>({single:async()=>({error:{message:"not updated"}})})})})})})}) as unknown as SupabaseClient;
  await assert.rejects(protectImages(rows([]), ["content/missing"]));
  await assert.rejects(protectImages(rows([{id:"a",status:"deleted"}]), ["content/retired"]));
  await assert.rejects(protectImages(rows([{id:"a",status:"temp"}]), ["content/temp"]));
  await protectImages(rows([{id:"a",status:"active"}]), ["content/ok"]);
  await protectImages(rows([]), ["public/legacy-cover"]);
});
test("article deletion touches only the post table and verifies an affected row", async () => {
  const calls: string[]=[];
  const db={from:(table:string)=>{calls.push(table);return {delete:()=>({eq:(col:string,id:string)=>{calls.push(col,id);return {select:()=>({single:async()=>({error:null})})};}})};}} as unknown as SupabaseClient;
  await deletePost(db,"example");assert.deepEqual(calls,["posts","id","example"]);
});
