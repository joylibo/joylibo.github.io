#!/usr/bin/env python3
"""把 LXGW WenKai 拆成「高频包 + 长尾包」，让访客不必下载完整的 8 MB 字体。

- 高频包：全站内容当前用到的字，每个页面都会下载，并在 <head> 里 preload。
- 长尾包：字体里其余的字，切成多个小文件；靠 unicode-range，
  只有页面真的出现这些字时浏览器才会下载。

新课件里出现新字时不用重跑：那个字已经在某个长尾包里。想把新字并进高频包时
才需要运行本脚本（在本机运行，结果提交进仓库，服务器部署步骤不变）：

    pip install fonttools brotli
    python3 scripts/fontSplit.py

已有分包时，日常文章更新更建议增量刷新（保留大小约 400 KB 的原始高频包和长尾
包文件，只为新常用字生成按需加载的小补充包）：

    python3 scripts/fontSplit.py --refresh

文件名带内容哈希，所以重跑后不会被 nginx 的一年缓存挡住。

输出：
    static/fonts/wenkai/*.woff2     字体切片
    assets/css/fonts-generated.css  @font-face 声明
    data/fonts.json                 需要 preload 的高频包路径
"""
import argparse
import hashlib
import io
import json
import multiprocessing
import pathlib
import re
import shutil
import subprocess
import tempfile

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "scripts" / "fonts-src"
OUT_DIR = ROOT / "static" / "fonts" / "wenkai"
CSS_OUT = ROOT / "assets" / "css" / "fonts-generated.css"
DATA_OUT = ROOT / "data" / "fonts.json"

FAMILY = "LXGW WenKai"
WEIGHTS = {400: "LXGWWenKai-Regular.woff2", 500: "LXGWWenKai-Medium.woff2"}
TAIL_CHARS_PER_SLICE = 600

# 这些目录里的文本决定高频包的内容
SCAN_DIRS = ["content", "data", "i18n", "layouts", "config", "assets/js",
             "themes/hugoplate/layouts", "themes/hugoplate/i18n"]
SCAN_SUFFIXES = {".md", ".html", ".toml", ".yaml", ".yml", ".json", ".js"}
# 不管内容里有没有，这些常用符号始终放进高频包
ALWAYS_CORE = [(0x20, 0x7E), (0xA0, 0xFF), (0x2010, 0x2027), (0x2030, 0x205E),
               (0x3000, 0x303F), (0xFF00, 0xFFEF)]


def site_codepoints():
    cps = set()
    for lo, hi in ALWAYS_CORE:
        cps.update(range(lo, hi + 1))
    for name in SCAN_DIRS:
        for path in (ROOT / name).rglob("*"):
            if path.is_file() and path.suffix in SCAN_SUFFIXES:
                cps.update(map(ord, path.read_text(errors="ignore")))
    return cps


def unicode_range(cps):
    """把码点集合压缩成 CSS unicode-range，相邻码点合并为区间。"""
    parts, cps = [], sorted(cps)
    start = prev = cps[0]
    for cp in cps[1:] + [None]:
        if cp is not None and cp == prev + 1:
            prev = cp
            continue
        parts.append(f"U+{start:X}" if start == prev else f"U+{start:X}-{prev:X}")
        start = prev = cp
    return ",".join(parts)


def build_slice(job):
    ttf_path, name, cps = job
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.recalc_timestamp = False
    font = TTFont(ttf_path, recalcTimestamp=False)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=cps)
    subsetter.subset(font)
    font.flavor = "woff2"
    buf = io.BytesIO()
    font.save(buf)
    data = buf.getvalue()
    filename = f"{name}.{hashlib.sha1(data).hexdigest()[:8]}.woff2"
    (OUT_DIR / filename).write_bytes(data)
    return filename, cps, len(data)


def face(filename, weight, cps):
    return (f"@font-face{{font-family:'{FAMILY}';"
            f"src:url('../fonts/wenkai/{filename}') format('woff2');"
            f"font-weight:{weight};font-style:normal;font-display:swap;"
            f"unicode-range:{unicode_range(cps)}}}")


# 增量刷新不重排旧切片、不动原高频包 URL，不让回访者重新下载大字体。
# 原长尾文件保留；其 CSS 覆盖范围排除补充包里已经收录的真实字形。
FACE_RE = re.compile(
    r"^@font-face\{font-family:'LXGW WenKai';"
    r"src:url\('\.\./fonts/wenkai/([^']+)'\) format\('woff2'\);"
    r"font-weight:(400|500);font-style:normal;font-display:swap;"
    r"unicode-range:([^}]+)\}$"
)


def decode_ranges(value):
    cps = set()
    for interval in value.split(","):
        ends = interval.removeprefix("U+").split("-")
        cps.update(range(int(ends[0], 16), int(ends[-1], 16) + 1))
    return cps


def source_as_ttf(source, target):
    # 网站的 npm 依赖已经包含这个 WOFF2 解码器；有它时不必让 Python
    # 对完整的 8 MB WOFF2 字库做一次昂贵的重新编码。
    decoder = ROOT / "node_modules" / ".bin" / "woff2_decompress.js"
    if decoder.is_file():
        subprocess.run([str(decoder), str(source), str(target)], check=True)
    else:
        font = TTFont(source, recalcTimestamp=False)
        font.flavor = None
        font.save(target)
        font.close()


def refresh():
    if not CSS_OUT.exists() or not DATA_OUT.exists():
        raise SystemExit("尚无初始字体分包，请先运行 python3 scripts/fontSplit.py")
    lines = CSS_OUT.read_text().splitlines()
    faces = []
    for line in lines:
        if not line.startswith("@font-face"):
            continue
        match = FACE_RE.fullmatch(line)
        if not match:
            raise SystemExit("字体声明格式未知，请勿自动覆盖：" + line[:100])
        name, weight, ranges = match.groups()
        faces.append((name, int(weight), decode_ranges(ranges), line))

    site = site_codepoints()
    replacement = {}
    with tempfile.TemporaryDirectory() as temp:
        for weight, source in WEIGHTS.items():
            selected = [row for row in faces if row[1] == weight]
            core = [row for row in selected if "-core." in row[0]]
            extras = [row for row in selected if "-extra." in row[0]]
            tails = [row for row in selected if re.search(r"-t[0-9]+\.", row[0])]
            if len(core) != 1 or len(extras) > 1 or not tails or len(core)+len(extras)+len(tails)!=len(selected):
                raise SystemExit(f"{weight}: 未识别的字体分包，停止增量刷新")
            if any(not (OUT_DIR / row[0]).is_file() for row in selected):
                raise SystemExit(f"{weight}: 缺少原字体文件，停止增量刷新")
            old_extra = set().union(*(row[2] for row in extras))
            tail_ranges = set().union(*(row[2] for row in tails))
            requested = site & tail_ranges
            if not requested:
                print(f"{weight}: 无新增高频字，保留已有文件")
                continue

            ttf = pathlib.Path(temp) / f"{weight}.ttf"
            source_as_ttf(SRC_DIR / source, ttf)
            font = TTFont(ttf, lazy=True, recalcTimestamp=False)
            real_chars = set(font.getBestCmap())
            font.close()
            new_chars = requested & real_chars
            if not new_chars:
                print(f"{weight}: 字库无对应新字，保留已有文件")
                continue
            promoted = old_extra | new_chars
            filename, _, size = build_slice((str(ttf), f"{weight}-extra", sorted(promoted)))

            # 确认补充包实际包含全部声明的字形，且旧高频、长尾、补充包
            # 的总覆盖范围完全保留。不含真实字形的旧长尾区间不被错误删除。
            extra_font = TTFont(OUT_DIR / filename, lazy=True)
            if not promoted <= set(extra_font.getBestCmap()):
                raise SystemExit(f"{weight}: 补充包缺少字形，停止刷新")
            extra_font.close()
            before = set().union(*(row[2] for row in selected))
            after = core[0][2] | promoted | set().union(*(row[2] - promoted for row in tails))
            if before != after or promoted & core[0][2]:
                raise SystemExit(f"{weight}: CSS 字形覆盖不一致，停止刷新")

            for name, _, ranges, line in tails:
                remaining = ranges - promoted
                if remaining != ranges:
                    replacement[line] = face(name, weight, remaining) if remaining else None
            for _, _, _, line in extras:
                replacement[line] = None
            # 旧补充包文件故意保留，避免旧 CSS 页签失效；重建全量时才清理。
            replacement[core[0][3]] = core[0][3] + "\n" + face(filename, weight, promoted)
            print(f"{weight}: 新增 {len(new_chars)} 字，补充包共 {len(promoted)} 字，{size / 1024:.1f} KB；原核心包不变")

    if replacement:
        output = "\n".join(replacement.get(line, line) for line in lines if replacement.get(line, line) is not None) + "\n"
        temporary = CSS_OUT.with_suffix(".css.tmp")
        temporary.write_text(output)
        temporary.replace(CSS_OUT)
    else:
        print("现有字体分包已覆盖当前内容；未更新文件")

def main():
    site = site_codepoints()
    shutil.rmtree(OUT_DIR, ignore_errors=True)
    OUT_DIR.mkdir(parents=True)

    css = ["/* 由 scripts/fontSplit.py 生成，不要手动修改 */"]
    core_paths = []
    with tempfile.TemporaryDirectory() as tmp, multiprocessing.Pool() as pool:
        for weight, source in WEIGHTS.items():
            font = TTFont(SRC_DIR / source, recalcTimestamp=False)
            font.flavor = None
            ttf_path = pathlib.Path(tmp) / f"{weight}.ttf"
            font.save(ttf_path)
            cmap = set(font.getBestCmap())

            core = sorted(cmap & site)
            tail = sorted(cmap - site)
            jobs = [(str(ttf_path), f"{weight}-core", core)]
            for i in range(0, len(tail), TAIL_CHARS_PER_SLICE):
                index = i // TAIL_CHARS_PER_SLICE + 1
                jobs.append((str(ttf_path), f"{weight}-t{index:02d}",
                             tail[i:i + TAIL_CHARS_PER_SLICE]))

            results = pool.map(build_slice, jobs)
            css.append(face(results[0][0], weight, results[0][1]))
            for filename, cps, _ in results[1:]:
                # 字库的空位也算进区间：unicode-range 能短很多，而这些码点本来就没字
                css.append(face(filename, weight,
                                set(range(cps[0], cps[-1] + 1)) - site))
            core_paths.append(f"fonts/wenkai/{results[0][0]}")

            sizes = [size for _, _, size in results[1:]]
            print(f"{weight}: 字库 {len(cmap)} 字，高频包 {len(core)} 字 "
                  f"{results[0][2] // 1024} KB，长尾包 {len(sizes)} 个，"
                  f"{min(sizes) // 1024}–{max(sizes) // 1024} KB")

    CSS_OUT.write_text("\n".join(css) + "\n")
    DATA_OUT.write_text(json.dumps({"preload": core_paths}, indent=2) + "\n")
    print(f"CSS {CSS_OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="增量补充新字，保留旧字体文件与核心预加载")
    args = parser.parse_args()
    if args.refresh:
        refresh()
    else:
        main()
