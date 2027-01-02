import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import engine from "../assets/js/search.js";

const root = path.resolve(process.argv[2] || "public");
const index = JSON.parse(fs.readFileSync(path.join(root, "searchindex.json"), "utf8"));
const prepared = engine.preparePages(index);
const run = (query) => engine.findResults(prepared, engine.parseQuery(query));
let anchors = 0;
const seen = new Set();
for (const page of index) {
  assert.ok(!seen.has(page.slug), "Duplicate search entry " + page.slug);
  seen.add(page.slug);
  assert.equal(page.headings.length, page.content.split("\n\n").length, "Headings and content do not align: " + page.slug);
  const filename = path.join(root, decodeURIComponent(new URL(page.slug, "https://example.invalid").pathname), "index.html");
  const html = fs.readFileSync(filename, "utf8");
  const ids = new Set([...html.matchAll(/<h[1-6]\b[^>]*?\bid=(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi)]
    .map((m) => m[1] ?? m[2] ?? m[3]));
  for (const heading of page.headings) {
    if (heading.anchor) {
      assert.ok(ids.has(heading.anchor), "Missing real heading anchor: " + page.slug + "#" + heading.anchor);
      anchors++;
    }
  }
}
assert.ok(anchors > 100, "Expected the course to have substantial indexed headings");

function first(query, slug) {
  const found = run(query);
  assert.ok(found.total > 0, "No results: " + query);
  const hit = found.results[0];
  assert.ok(hit.page.slug.includes(slug), query + " ranked unexpected lesson: " + hit.page.slug);
  return hit;
}

let hit = first("cancel-in-progress", "module-7-6");
assert.equal(hit.anchor, "工作流的并发控制");
assert.match(engine.resultExcerpt(hit, engine.parseQuery("cancel-in-progress")), /cancel-in-progress/i);
assert.ok(engine.highlightParts(engine.resultExcerpt(hit, engine.parseQuery("cancel-in-progress")), ["cancel-in-progress"]).some((p) => p.match));
hit = first("PostgreSQL", "module-7-5");
assert.equal(hit.anchor, "", "Whole-lesson title match should link to page start");
first("模块7-5", "module-7-5");
first("ｎｇｉｎｘ", "module-7-2");
first("React Next.js", "module-4-5");
hit = first("OPTIONS 预检", "module-5-5");
assert.ok(hit.anchor, "Section-level match should have anchor");
assert.match(engine.resultExcerpt(hit, engine.parseQuery("OPTIONS 预检")), /OPTIONS/i);
assert.match(engine.resultExcerpt(hit, engine.parseQuery("OPTIONS 预检")), /预检/);
hit = first("跨域", "module-5-5");
assert.match(engine.resultExcerpt(hit, engine.parseQuery("跨域")), /跨域/);
assert.equal(run("绝对不存在的查询咕噜咕噜").total, 0);
assert.equal(run("  ").total, 0);

const test = engine.preparePages(Array.from({ length: 25 }, (_, i) => ({
  slug: "/example-" + i + "/", title: "测试", description: "前言",
  content: "这个章节讨论数据库的索引。", headings: [{ title: "索引机制", anchor: "index" }],
})));
const capped = engine.findResults(test, engine.parseQuery("索引"));
assert.equal(capped.total, 25);
assert.equal(capped.results.length, 20);
assert.equal(capped.results[0].anchor, "index");
assert.ok(engine.highlightParts("中文Ｎｇｉｎｘ", ["nginx"]).some((p) => p.match && p.text === "Ｎｇｉｎｘ"));
assert.equal(engine.findResults(engine.preparePages([{ title: "旧索引", content: "未升级的正文搜索" }]), engine.parseQuery("正文搜索")).total, 1);

console.log("Search verified: " + index.length + " articles, " + anchors + " real heading anchors, contextual excerpts, multilingual input, result ranking and cap.");
