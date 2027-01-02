import { spawnSync } from "node:child_process";
import { root, missingDiagrams } from "../tools/mermaid-render/sources.mjs";

const force = process.argv.includes("--force");
if (!force && missingDiagrams().length === 0) {
  console.log("Mermaid diagrams are up to date (no renderer installation needed).");
  process.exit(0);
}
function run(command, args) {
  const result = spawnSync(command, args, {cwd: root, stdio:"inherit", env:process.env});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log("Rendering changed Mermaid diagrams as local SVGs...");
run(process.platform === "win32" ? "npm.cmd" : "npm", ["ci", "--prefix", "tools/mermaid-render", "--no-audit", "--no-fund"]);
run(process.execPath, ["tools/mermaid-render/generate.mjs", ...(force ? ["--force"] : [])]);
