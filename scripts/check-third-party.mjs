import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { diagrams } from "../tools/mermaid-render/sources.mjs";

const dir = path.resolve(process.argv[2] || "public");
function walk(root) {
  return fs.readdirSync(root, {withFileTypes:true}).flatMap(entry => {
    const p = path.join(root, entry.name);
    return entry.isDirectory() ? walk(p) : [p];
  });
}
const allFiles = walk(dir);
const pageFiles = allFiles.filter(f => f.endsWith(".html"));
let diagramsFound = 0;
const renderedHashes = new Set();
const knownHashes = new Set(diagrams().map(d => d.hash));
for (const file of pageFiles) {
  const html = fs.readFileSync(file,"utf8");
  const name = path.relative(dir,file);
  // Check executable resources and resource hints, not external article links.
  for (const tag of html.match(/<(?:script|link)\b[^>]*>/gi) || []) {
    assert(!/cdnjs\.cloudflare\.com|use\.fontawesome\.com|cdn\.jsdelivr\.net\/npm\/mermaid|storage\.googleapis\.com\/workbox-cdn/i.test(tag), name + ": legacy CDN hint/script");
  }
  assert(!/navigator\s*\.\s*serviceWorker\s*\.\s*register\s*\(/.test(html), name + ": unexpectedly registering service worker");
  assert(!/import\s+mermaid\s+from\s*["']https?:/.test(html),name + ": browser Mermaid import");
  for (const tag of html.match(/<i\b[^>]*>/gi) || []) {
    assert(!/\bfa-(?:brands|solid|regular|github|bilibili|clock|folder|circle-user)\b/.test(tag),name + ": legacy font icon");
  }
  for (const match of html.matchAll(/data-lb-mermaid=(?:"|')?([a-f0-9]{64})/g)) {
    assert(knownHashes.has(match[1]),name + ": unexpected diagram hash");
    renderedHashes.add(match[1]);
    diagramsFound++;
  }
}
// Blog and related-content cards deliberately use the site's compact text-only layout.
const blogHtml = fs.readFileSync(path.join(dir, "blog", "index.html"), "utf8");
const blogCards = blogHtml.match(/<article\b[^>]*\bclass=(?:"[^"]*\blb-content-card\b[^"]*"|'[^']*\blb-content-card\b[^']*'|lb-content-card(?=\s|>))[^>]*>[\s\S]*?<\/article>/gi) || [];
assert(blogCards.length > 0, "Blog list must use the original text-only content cards");
for (const card of blogCards) {
  assert(!/<(?:img|picture)\b/i.test(card), "Blog card must not render cover images");
  assert(/lb-content-card__title/.test(card), "Blog card title structure must remain intact");
}
assert(diagramsFound > 0 || knownHashes.size === 0, "Mermaid articles render diagrams");
const svgFiles = allFiles.filter(f => f.endsWith(".svg") && path.dirname(f) === path.join(dir,"mermaid"));
assert.equal(svgFiles.length,renderedHashes.size * 2,"light and dark SVGs published for every rendered diagram");
for (const file of svgFiles) {
  const svg = fs.readFileSync(file,"utf8");
  assert(svg.includes("data:font/woff2;base64,"), path.basename(file) + ": embedded subset");
  assert(!/<script\b|<foreignObject\b|(?:href|src)=["']https?:/i.test(svg),path.basename(file) + ": no runtime dependency");
}
for (const file of allFiles.filter(f => f.endsWith(".css"))) {
  assert(!/url\([^)]*(?:cdnjs\.cloudflare\.com|use\.fontawesome\.com)\/[^)]*\)/i.test(fs.readFileSync(file,"utf8")),path.relative(dir,file) + ": CDN font");
}
// Unit-test the migration worker with only its own Workbox scope cache.
const handlers = new Map();const called = [];
const scope = "https://example.test/";
vm.runInNewContext(fs.readFileSync(path.join(dir,"service-worker.js"),"utf8"), {
  self:{addEventListener:(name,handler)=>handlers.set(name,handler),skipWaiting:async()=>called.push("skipWaiting"), registration:{scope,unregister:async()=>called.push("unregister")}},
  caches:{delete:async(name)=>called.push(name)}
});
assert(!handlers.has("fetch"),"retirement worker has no fetch handler");
for (const name of ["install","activate"]) {
  let completion; handlers.get(name)({waitUntil(promise){completion=promise;}}); await completion;
}
assert.deepEqual(called,["skipWaiting","workbox-runtime-"+scope,"unregister"]);
// Unit-test home GA events: a nonresponding gtag must not stop a course link.
const events=[];let clicked;let prevented = false;const link = {dataset:{lbGaEvent:"home_course_click_zero_to_fullstack"},href:"/zero-to-fullstack/",textContent:"零到全栈",addEventListener:(_,handler)=>{clicked=handler;}};
vm.runInNewContext(fs.readFileSync("assets/js/home-course-ga.js","utf8"), {
  window:{gtag:(...args)=>events.push(args)},document:{readyState:"complete",querySelectorAll:()=>[link]}
});
clicked({button:0,preventDefault(){prevented=true;}});
assert(!prevented,"analytics must not cancel native navigation");
assert.equal(events.length,1);
assert.equal(events[0][1],"home_course_click_zero_to_fullstack");
assert.equal(events[0][2].transport_type,"beacon");
assert.equal(events[0][2].event_callback,undefined);
console.log(`Third-party checks passed: ${pageFiles.length} HTML pages, ${diagramsFound} diagrams, no legacy remote fonts/runtime scripts, native navigation and worker retirement.`);
