import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const assetDirectory = path.join(root, "assets/mermaid");
export function diagrams() {
  const found = new Map();
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(file); continue; }
      if (!file.endsWith(".md")) continue;
      const markdown = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
      let fence = null;
      let lines = [];
      for (const line of markdown.split("\n")) {
        if (fence) {
          const match = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
          if (match && match[1][0] === fence.marker[0] && match[1].length >= fence.marker.length) {
            if (fence.mermaid) {
              const source = lines.join("\n").trim();
              const hash = createHash("sha256").update(source).digest("hex");
              const old = found.get(hash);
              found.set(hash, { source, file: path.relative(root, file), hash, occurrences: (old?.occurrences || 0) + 1 });
            }
            fence = null;
            lines = [];
          } else if (fence.mermaid) {
            lines.push(line.slice(Math.min(fence.indent, line.match(/^ */)[0].length)));
          }
          continue;
        }
        const match = line.match(/^( {0,3})(`{3,}|~{3,})[ \t]*(.*)$/);
        if (match) fence = { indent: match[1].length, marker: match[2], mermaid: /^mermaid(?:[ \t]|$)/.test(match[3]) };
      }
    }
  }
  walk(path.join(root, "content"));
  return [...found.values()];
}
export function outputFor(hash, theme) {
  return path.join(assetDirectory, `${hash}-${theme}.svg`);
}
export function missingDiagrams() {
  return diagrams().filter(({hash}) => ["light", "dark"].some(theme => !fs.existsSync(outputFor(hash, theme))));
}
