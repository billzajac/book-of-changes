#!/usr/bin/env bash
# Subset the OFL Han fonts to the characters the app uses. Dev only; rerun after content changes.
# Needs: pip install fonttools brotli (set PYFTSUBSET if not on PATH).
# Sources: sources/raw/fonts/{notoseriftc,wenkaitc}.ttf (Google Fonts, OFL). EB Garamond woff2 files are already Latin subsets.
set -euo pipefail
cd "$(dirname "$0")/.."
PYFTSUBSET="${PYFTSUBSET:-pyftsubset}"
SRC=sources/raw/fonts
node -e '
const fs=require("fs");const set=new Set();const han=/\p{Script=Han}/u;
for (const c of fs.readFileSync("app/data/text.json","utf8")) if (han.test(c)) set.add(c);
for (const d of ["app/data/hexagrams/","app/js/"]) for (const f of fs.readdirSync(d,{recursive:true})) { const p=d+f; if (fs.statSync(p).isFile()) for (const c of fs.readFileSync(p,"utf8")) if (han.test(c)) set.add(c); }
for (const c of "，。、；：？！「」『』（）《》〈〉…—·") set.add(c);
fs.writeFileSync("sources/raw/fonts/han-chars.txt",[...set].join(""));console.log("han chars:",set.size);'
FLAGS=(--flavor=woff2 --layout-features='*' --no-hinting --desubroutinize)
"$PYFTSUBSET" "$SRC/notoseriftc.ttf" --text-file="$SRC/han-chars.txt" --unicodes="U+0020-007E,U+3000-303F,U+FF00-FFEF" "${FLAGS[@]}" --output-file=app/fonts/notoseriftc.woff2
"$PYFTSUBSET" "$SRC/wenkaitc.ttf" --text-file="$SRC/han-chars.txt" --unicodes="U+3000-303F,U+FF00-FFEF" "${FLAGS[@]}" --output-file=app/fonts/wenkaitc.woff2
