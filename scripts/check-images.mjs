import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import path from "node:path";

const root=path.resolve(process.argv[2]||"public");
const read=(file)=>readFileSync(path.join(root,file),"utf8");
const attr=(tag,name)=>{
  const m=tag.match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,"i"));
  return m?.[1]??m?.[2]??m?.[3];
};
const imgs=html=>html.match(/<img\b[^>]*>/gi)||[];
const local=(file,url)=>{
  if(!url||/^(?:https?:|\/\/|data:)/i.test(url))return;
  const clean=decodeURIComponent(url.split(/[?#]/,1)[0]);
  const target=clean.startsWith("/")?path.join(root,clean):path.resolve(root,path.dirname(file),clean);
  assert.ok(existsSync(target),`${file}: missing image ${url}`);
};
const toy=root.endsWith("/dist");
const home="index.html";
const lesson="zero-to-fullstack/lessons/module-7-6/index.html";
const banner=imgs(read(home)).find(tag=>/\/banner(?:_hu_[^/.]+)?\.webp/i.test(attr(tag,"src")||""));
assert.ok(banner,"Missing homepage banner");
assert.equal(attr(banner,"loading"),"eager");
assert.equal(attr(banner,"fetchpriority"),"high");
if(!toy)assert.ok(attr(banner,"srcset")?.includes("400w"),"Missing smaller banner candidate");
const shots=imgs(read(lesson)).filter(tag=>/module-7-6-/.test(attr(tag,"data-original-src")||""));
assert.equal(shots.length,8,"Missing a lesson screenshot or its original");
assert.equal(attr(shots[0],"loading"),"eager");
for(const shot of shots.slice(1))assert.equal(attr(shot,"loading"),"lazy");
for(const [file,list] of [[home,[banner,...imgs(read(home)).filter(x=>/feature[123]|cta-bilibili/.test(attr(x,"src")||""))]],[lesson,shots]]){
  for(const tag of list){
    local(file,attr(tag,"src"));local(file,attr(tag,"data-original-src"));
    assert.ok(Number(attr(tag,"width"))>0&&Number(attr(tag,"height"))>0,`Missing intrinsic size: ${file}`);
    const candidates=attr(tag,"srcset");
    if(candidates)for(const part of candidates.split(","))local(file,part.trim().split(/\s+/)[0]);
  }
}
console.log(`Image checks passed: responsive homepage, ${shots.length} screenshots, deferred offscreen images and local originals (${toy?"Toy":"website"}).`);
