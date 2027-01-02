import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import subsetFont from "subset-font";
import { root, assetDirectory, diagrams, outputFor } from "./sources.mjs";

const force = process.argv.includes("--force");
const inputs = diagrams().filter(({hash}) => force || ["light","dark"].some(theme => !fs.existsSync(outputFor(hash,theme))));
if (inputs.length === 0) {
  console.log("Mermaid diagrams are up to date.");
  process.exit(0);
}
let executablePath = process.env.MERMAID_CHROME;
let args = ["--no-sandbox", "--disable-dev-shm-usage"];
if (!executablePath && process.platform === "linux" && process.arch === "x64") {
  const {default: bundledChromium} = await import("@sparticuz/chromium");
  executablePath = await bundledChromium.executablePath();
  args = bundledChromium.args;
}
if (!executablePath && process.platform === "darwin") {
  executablePath = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find(p => fs.existsSync(p));
}
if (!executablePath) throw new Error("Set MERMAID_CHROME to the executable path of Chrome or Chromium.");
const bundle = await build({
  stdin: { contents: 'import mermaid from "mermaid"; globalThis.lbMermaid = mermaid;', resolveDir: path.dirname(fileURLToPath(import.meta.url)), sourcefile: "mermaid-build.js" },
  bundle: true, write: false, format: "iife", minify: true, platform: "browser",
});
const fontBuffer = fs.readFileSync(path.join(root, "scripts/fonts-src/LXGWWenKai-Regular.woff2"));
const font = fontBuffer.toString("base64");
const browser = await chromium.launch({executablePath, args, headless: true});
try {
  const page = await browser.newPage({viewport: {width: 1500, height: 1000}});
  // No external network access is needed while rendering diagrams.
  await page.route("**/*", route => route.abort());
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>@font-face { font-family: "LXGW WenKai"; src: url(data:font/woff2;base64,${font}) format("woff2"); } body { margin: 0; font-family: "LXGW WenKai", serif; }</style><div id="container"></div>`);
  await page.evaluate(() => document.fonts.load('16px "LXGW WenKai"'));
  await page.addScriptTag({content: bundle.outputFiles[0].text});
  fs.mkdirSync(assetDirectory, {recursive: true});
  for (const {source, hash, file} of inputs) {
    // Embedded subset makes each SVG independent of network fonts (including on zoom).
    const diagramFont = (await subsetFont(fontBuffer, source, { targetFormat: "woff2" })).toString("base64");
    for (const theme of ["light","dark"]) {
      const svg = await page.evaluate(async ({source, hash, theme, diagramFont}) => {
        const textarea = document.createElement("textarea");
        textarea.innerHTML = source;
        const decoded = textarea.value;
        const container = document.getElementById("container");
        container.replaceChildren();
        globalThis.lbMermaid.initialize({
          startOnLoad: false,
          theme: theme === "dark" ? "dark" : "default",
          securityLevel: "strict",
          fontFamily: '"LXGW WenKai", "Noto Sans CJK SC", serif',
          htmlLabels: false,
          flowchart: { curve: "basis", htmlLabels: false },
          deterministicIds: true,
          deterministicIDSeed: hash + theme,
        });
        const result = await globalThis.lbMermaid.render("lb-mermaid-" + hash.slice(0, 16) + "-" + theme, decoded, container);
        const doc = new DOMParser().parseFromString(result.svg, "image/svg+xml");
        const el = doc.documentElement;
        if (el.localName !== "svg" || doc.querySelector("parsererror, script, foreignObject")) throw new Error("Invalid or unsupported SVG");
        // Keep text rendered by the site's own WenKai font. Ensure viewBox has
        // an intrinsic size and SVG can be read as a standalone illustration.
        const [, , w, h] = el.getAttribute("viewBox").split(/\s+/).map(Number);
        el.setAttribute("width", Math.ceil(w));
        el.setAttribute("height", Math.ceil(h));
        const css = doc.createElementNS("http://www.w3.org/2000/svg", "style");
        css.textContent = '@font-face{font-family:"LXGW WenKai";font-weight:400;src:url(data:font/woff2;base64,' + diagramFont + ') format("woff2");}';
        el.prepend(css);
        el.setAttribute("role", "img");
        el.setAttribute("aria-label", "架构流程图");
        el.removeAttribute("aria-roledescription");
        return new XMLSerializer().serializeToString(el);
      }, {source, hash, theme, diagramFont});
      const target = outputFor(hash, theme);
      fs.writeFileSync(target, svg + "\n");
      console.log(`${file}: ${theme} (${Buffer.byteLength(svg)} bytes)`);
    }
  }
} finally { await browser.close(); }
