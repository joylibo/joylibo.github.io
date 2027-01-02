import assert from "node:assert/strict";
import fs from "node:fs";
const css = fs.readFileSync("assets/css/custom.css", "utf8");
const theme = JSON.parse(fs.readFileSync("data/theme.json", "utf8"));
const parse = block => Object.fromEntries([...block.matchAll(/--([\w-]+)\s*:\s*(#[\da-f]{6})\s*;/gi)].map(m=>[m[1],m[2].toUpperCase()]));
const light = parse(css.match(/:root\s*\{([^}]+)\}/)[1]);
const dark = parse(css.match(/\.dark\s*\{([^}]+)\}/)[1]);
function luminance(color) {
  const rgb = color.slice(1).match(/.{2}/g).map(x => parseInt(x,16) / 255);
  return rgb.map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
}
function check(f,b,name) {
  const pair=[luminance(f),luminance(b)].sort((a,b)=>a-b);
  const ratio=(pair[1]+.05)/(pair[0]+.05);
  assert(ratio>=4.5,`${name}: ${f} on ${b} is ${ratio.toFixed(2)}:1; expected 4.5:1`);
}
for(const [name,p,mode] of [["light",light,theme.colors.default],["dark",dark,theme.colors.darkmode]]) {
  for(const fg of ["lb-text-primary","lb-text-secondary","lb-text-tertiary","lb-accent","lb-accent-light"]) {
    for(const bg of ["lb-bg","lb-surface","lb-accent-muted"]) check(p[fg],p[bg],name+" "+fg);
  }
  assert.equal(p["lb-accent"],mode.theme_color.primary.toUpperCase());
  assert.equal(p["lb-text-tertiary"],mode.text_color.text_light.toUpperCase());
}
for(const token of ["lb-code-comment","lb-code-operator","lb-code-number","lb-code-line-number","lb-code-error"]){
  check(light[token],"#272822",token);
  check(light[token],"#3C3D38",token+" highlighted line");
}
check(light["lb-code-error"],"#1E0010","code error background");
assert(/\.lb-license a\s*\{[^}]*text-decoration:\s*underline/.test(css),"license links distinguished beyond color");
assert(!/class="opacity-60">\{\{ \.Count \}\}/.test(fs.readFileSync("layouts/_partials/widgets/section-sidebar.html","utf8")),"tag counts must not use opacity to convey secondary importance");
console.log("Contrast checks passed: light/dark text, accent, code token colors including highlighted lines, and visibly distinguished license links.");
