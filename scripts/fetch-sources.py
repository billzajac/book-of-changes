#!/usr/bin/env python3
"""Fetch and parse the two public-domain sources. Dev only; run once.

In:  zh.wikisource.org 周易/<name> (wikitext; the classical text is public domain)
     en.wikisource.org Sacred Books of the East/Volume 16/Hexagram N (Legge 1882, public domain)
Out: sources/raw/zh/NN.wikitext, sources/raw/legge/NN.txt  (cached; delete to refetch)
     sources/zhouyi.json  [{n, name, lower, upper, judgment, tuan, image, lines:[{label, zh, xiang}], wenyan}]
     sources/legge.json   [{n, judgment, lines:[str]}]
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "sources" / "raw"
UA = {"User-Agent": "book-of-changes-source-fetch/0.1 (personal study app)"}

# King Wen order (names as Wikisource titles them).
NAMES = "乾 坤 屯 蒙 需 訟 師 比 小畜 履 泰 否 同人 大有 謙 豫 隨 蠱 臨 觀 噬嗑 賁 剝 復 无妄 大畜 頤 大過 坎 離 咸 恒 遯 大壯 晉 明夷 家人 睽 蹇 解 損 益 夬 姤 萃 升 困 井 革 鼎 震 艮 漸 歸妹 豐 旅 巽 兌 渙 節 中孚 小過 既濟 未濟".split()
assert len(NAMES) == 64

LINE_LABEL = re.compile(r"^(初[九六]|[九六][二三四五]|上[九六]|用[九六])[：:，,]")


def get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return r.read().decode("utf-8")
        except Exception as e:  # network hiccup: back off and retry
            if attempt == 3 or getattr(e, 'code', None) == 404:
                raise
            print(f"  retry {url}: {e}", file=sys.stderr)
            time.sleep(2 + attempt * 3)


def cached(path, url):
    if path.exists():
        return path.read_text("utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    t = get(url)
    path.write_text(t, "utf-8")
    time.sleep(0.6)
    return t


# Wikisource marks a variant as {{另|A|B}}. Its arguments follow no fixed order relative to the received
# text (Ruan Yuan's 十三經注疏, which follows Wang Bi). By default B is the received reading; these instances
# keep A, checked one by one against the received text. Every choice is recorded in VARIANTS (sources/variants.json).
RECEIVED_FIRST = {(3, "磐", "盤"), (4, "取", "娶"), (6, "褫", "拕"), (26, "輹", "腹"), (31, "拇", "母"), (35, "鼫", "碩"),
                  (40, "墉", "庸"), (42, "國", "邦"), (44, "包", "苞"), (44, "蹢躅", "𨅙𨄃"), (54, "能", "而"), (61, "它", "他"),
                  (64, "國", "邦")}
# Where neither argument is the received reading.
EXPLICIT = {(14, "佑", "右"): "祐", (61, "既", "几、幾"): "幾"}
# Small slips in the Wikisource copy, against the received text.
TEXT_FIX = {10: [("考詳", "考祥")], 13: [("號啕", "號咷")], 29: [("剛柔济也", "剛柔際也")], 40: [("亦可丑也", "亦可醜也")], 61: [("可鼓或罷", "或鼓或罷")], 59: [("用拯馬壯，吉，悔亡。", "用拯馬壯，吉。")]}
VARIANTS = []
CUR = {"n": 0}


def pick_variant(m):
    a, b = m.group(1), m.group(2)
    k = (CUR["n"], a, b)
    if k in EXPLICIT:
        keep, other = EXPLICIT[k], f"{a} / {b}"
    else:
        keep, other = (a, b) if k in RECEIVED_FIRST else (b, a)
    VARIANTS.append({"n": CUR["n"], "text": keep, "variant": other})
    return keep


def clean_zh(s):
    s = re.sub(r"\{\{另\|([^|}]*)\|([^|}]*)\}\}", pick_variant, s)
    s = re.sub(r"-\{([^}]*)\}-", r"\1", s)  # language-variant guards: -{无}- → 无
    s = re.sub(r"<[^>]+>", "", s)
    s = re.sub(r"'''?", "", s)
    s = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\{\{[^}]*\}\}", "", s)  # editorial notes such as {{*|一作太和}}
    s = re.sub(r"[ \u3000]+", "", s)
    s = s.replace("無", "无")  # the received Zhouyi writes 无 throughout
    s = s.replace("觌", "覿").replace("愿", "願")  # simplified forms that slipped into the copy
    for a, b in TEXT_FIX.get(CUR["n"], []):
        s = s.replace(a, b)
    return s.strip()


def parse_zh(n, wt):
    CUR["n"] = n
    wt = re.sub(r"-\{([^}]*)\}-", r"\1", wt)
    wt = re.sub(r"<span\s*\n\s*", "<span ", wt)  # a tag broken over two lines
    m = re.search(r"([乾坤震巽坎離艮兌])下([乾坤震巽坎離艮兌])上", wt)
    if not m:
        raise SystemExit(f"{n}: no trigram line")
    lower, upper = m.group(1), m.group(2)
    # Split into blocks by the top-level "*'''label'''" markers.
    blocks = {}
    cur = None
    for raw in wt.splitlines():
        line = raw.rstrip()
        head = re.match(r"^\*\s*(?:<span[^>]*>)?'''(易經|彖曰|象曰|文言曰)", line)
        if head:
            cur = head.group(1)
            blocks[cur] = []
            continue
        if cur and line.startswith("*"):
            blocks[cur].append(line)
        elif cur and line.strip() == "":
            continue
        elif cur and not line.startswith("*"):
            cur = None
    jing = blocks.get("易經", [])
    judgment, lines = [], []
    for l in jing:
        depth = re.match(r"^[*#]+", l).group(0)
        text = clean_zh(l[len(depth):])
        if not text:
            continue
        if "#" in depth:
            lm = LINE_LABEL.match(text)
            if not lm:
                raise SystemExit(f"{n}: bad line {text}")
            lines.append({"label": lm.group(1), "zh": text[len(lm.group(0)):].strip()})
        else:
            judgment.append(text)
    # Judgment opens with "name：" — drop the name and colon.
    # Judgment opens with "name：" — drop the name and colon, but only when it is the name (29 opens with 習坎, part of the text).
    m0 = re.match(r"^([^：:]{1,3})[：:]", judgment[0])
    if m0 and m0.group(1) in (NAMES[n - 1], NAMES[n - 1].replace("恒", "恆")):
        judgment[0] = judgment[0][m0.end():].strip()
    elif m0:
        judgment[0] = m0.group(1) + "，" + judgment[0][m0.end():].strip()
    xiang = blocks.get("象曰", [])
    image = None
    small = []
    for l in xiang:
        depth = re.match(r"^[*#]+", l).group(0)
        text = clean_zh(l[len(depth):])
        if "#" in depth:
            small.append(text)
        elif text:
            image = text if image is None else image + text
    for i, ln in enumerate(lines):
        ln["xiang"] = small[i] if i < len(small) else None
    tuan = "".join(clean_zh(re.sub(r"^[*#]+", "", l)) for l in blocks.get("彖曰", []))
    wenyan = [clean_zh(re.sub(r"^[*#]+", "", l)) for l in blocks.get("文言曰", [])] or None
    want = 7 if n in (1, 2) else 6
    if len(lines) != want:
        raise SystemExit(f"{n}: {len(lines)} lines, want {want}")
    return {"n": n, "name": NAMES[n - 1].replace("恒", "恆"), "lower": lower, "upper": upper,
            "judgment": "".join(judgment), "tuan": tuan, "image": image, "lines": lines, "wenyan": wenyan}


def strip_html(t):
    t = re.sub(r"<(script|style)[^>]*>.*?</\1>", "", t, flags=re.S)
    t = re.sub(r"<span>\",\{.*?'>", "", t, flags=re.S)  # Proofread page-number JSON leaking into render
    t = re.sub(r"<sup[^>]*>.*?</sup>", "", t, flags=re.S)
    t = re.sub(r"<br\s*/?>|</p>|</div>|</h\d>", "\n", t)
    t = html.unescape(re.sub(r"<[^>]+>", "", t))
    t = re.sub(r"<span>\",\{.*?'>", "", t, flags=re.S)  # the same junk, once unescaped
    t = t.replace("​", "")
    return re.sub(r"\n\s*\n+", "\n\n", t)


def parse_legge(n, t):
    paras = [re.sub(r"\s+", " ", p).strip() for p in t.split("\n\n")]
    paras = [p for p in paras if p]
    # The text starts after the hexagram glyph (U+4DC0–U+4DFF); notes start at the roman-numeral heading again.
    start = next(i for i, p in enumerate(paras) if len(p) <= 2 and any(0x4DC0 <= ord(c) <= 0x4DFF for c in p))
    body = paras[start + 1:]
    judgment, lines = [], []
    for p in body:
        m = re.match(r"^(\d)\.\s+(.*)", p)
        if m and int(m.group(1)) == len(lines) + 1:
            lines.append(m.group(2))
        elif p.startswith("Explanation of"):
            continue  # Legge's sub-headings
        elif not lines:
            judgment.append(p)
        elif re.match(r"^[IVXLC]+\.\s", p):
            break  # Legge's own notes begin
        elif lines and not re.match(r"^\d", p) and len(lines) < (7 if n in (1, 2) else 6):
            lines[-1] += " " + p  # a line split across a page break
        else:
            break
    want = 7 if n in (1, 2) else 6
    if len(lines) < 6:
        print(f"  legge {n}: only {len(lines)} lines parsed; left empty", file=sys.stderr)
        return {"n": n, "judgment": None, "lines": [], "missing": True}
    return {"n": n, "judgment": " ".join(judgment), "lines": lines[:want]}


def main():
    zh, legge = [], []
    for n, name in enumerate(NAMES, 1):
        zurl = "https://zh.wikisource.org/w/index.php?title=" + urllib.parse.quote(f"周易/{name}") + "&action=raw"
        zh.append(parse_zh(n, cached(RAW / "zh" / f"{n:02d}.wikitext", zurl)))
        lurl = "https://en.wikisource.org/w/index.php?title=" + urllib.parse.quote(f"Sacred_Books_of_the_East/Volume_16/Hexagram_{n}") + "&action=render"
        try:
            legge.append(parse_legge(n, strip_html(cached(RAW / "legge" / f"{n:02d}.html", lurl))))
        except urllib.error.HTTPError:  # Wikisource has no page yet: parse-legge-ocr.py fills it
            legge.append({"n": n, "judgment": None, "lines": [], "missing": True})
        print(n, name, zh[-1]["lower"], zh[-1]["upper"], len(zh[-1]["lines"]), len(legge[-1]["lines"]))
    seen = set()
    variants = [v for v in VARIANTS if (k := (v["n"], v["text"], v["variant"])) not in seen and not seen.add(k)]
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "sources"
    (out / "variants.json").write_text(json.dumps(variants, ensure_ascii=False, indent=1), "utf-8")
    (out / "zhouyi.json").write_text(json.dumps(zh, ensure_ascii=False, indent=1), "utf-8")
    (out / "legge.json").write_text(json.dumps(legge, ensure_ascii=False, indent=1), "utf-8")


if __name__ == "__main__":
    main()
