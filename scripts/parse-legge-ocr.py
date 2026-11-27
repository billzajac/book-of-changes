#!/usr/bin/env python3
"""Fill Legge's Text for the hexagrams that Wikisource lacks (32–64) from the archive.org OCR of SBE 16.

In:  sources/raw/sbe16-sacredbooksoftheeastvol16_202002.txt (archive.org item sacredbooksoftheeastvol16_202002)
     sources/legge.json (from fetch-sources.py)
Out: sources/legge.json with entries marked "ocr": true. OCR noise is cleaned lightly; the app says so.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OCR = ROOT / "sources/raw/sbe16-sacredbooksoftheeastvol16_202002.txt"
ROMAN = {}
for i in range(1, 65):
    vals = [(50, "L"), (40, "XL"), (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")]
    n, s = i, ""
    for v, r in vals:
        while n >= v:
            s += r
            n -= v
    ROMAN[i] = s

HEAD_OVERRIDE = {46: 10449, 54: 11532, 61: 12545, 63: 12809}
ORD = r"(first|second|third|fourth|fifth|sixth|topmost|lowest)"
LINE_START = re.compile(r"^([1-7Il])[.,]\s+(?:\(?(?:The|In)\b)", re.I)
HEADER_JUNK = re.compile(r"^(THE\s+Y[IÎi].*KING|TEXT\.?|SECT.*|[A-Z\s]*HEXAGRAM.*|\d+|[IVXL\d ]+)$")


def clean(s):
    s = re.sub(r"¬\s*\n\s*", "", s)          # hyphenated line breaks
    s = re.sub(r"-\s*\n\s*(?=[a-z])", "", s)
    s = re.sub(r"\s+", " ", s)
    s = s.replace("^", "").replace("’■", "’")
    return s.strip()


def sections(text):
    """Locate each hexagram's heading line: 'XXXIII.  The  Thun  Hexagram.' (OCR noise tolerated)."""
    lines = text.split("\n")
    heads = {}
    for i, l in enumerate(lines):
        m = re.match(r"^\s*([XLVI1l][XLVI1l ,]*)[.,]\s+T\S*\s+.*Hexagram\.\s*$", l)
        if not m:
            continue
        r = m.group(1).replace(" ", "").replace(",", "").replace("1", "I").replace("l", "I")
        for n, rr in ROMAN.items():
            if rr == r and n >= 31 and n not in heads:
                heads[n] = i
    # OCR mangled these headings beyond the pattern; their line numbers in the OCR file (1-based) were checked by hand.
    for n, ln in HEAD_OVERRIDE.items():
        heads.setdefault(n, ln - 1)
    return lines, heads


def parse(lines, start, end, n):
    paras, buf = [], []
    for l in lines[start + 1:end]:
        if l.strip() == "":
            if buf:
                paras.append("\n".join(buf))
                buf = []
        else:
            buf.append(l)
    if buf:
        paras.append("\n".join(buf))
    paras = [p for p in paras if not HEADER_JUNK.match(clean(p))]
    judgment = clean(paras[0]) if paras else None
    out, i = [], 1
    while i < len(paras):
        p = clean(paras[i])
        m = LINE_START.match(p)
        if m and len(out) < 7:
            txt = p[len(m.group(1)) + 1:].strip()
            # A line cut by a page break: its rest is the next paragraph that starts lower-case.
            j = i + 1
            while not re.search(r"[.!?)’']$", txt) and j < len(paras):
                q = clean(paras[j])
                if q[:1].islower():
                    txt += " " + q
                    break
                j += 1
            out.append(txt)
        i += 1
    # Place each line by the ordinal it names ("The third line ..."); an unplaced slot stays None.
    want = 7 if n in (1, 2) else 6
    slots = [None] * want
    pos = {"first": 0, "lowest": 0, "second": 1, "third": 2, "fourth": 3, "fifth": 4, "sixth": 5, "topmost": 5}
    for t in out:
        m = re.search(ORD, t[:60], re.I)
        k = pos.get(m.group(1).lower()) if m else None
        if k is not None and slots[k] is None:
            slots[k] = t
    return judgment, slots


def main():
    if not OCR.exists():  # archive.org item sacredbooksoftheeastvol16_202002 (public domain scan)
        import urllib.request
        url = "https://archive.org/download/sacredbooksoftheeastvol16_202002/Sacred-Books-Of-The-East-Vol-16_djvu.txt"
        OCR.write_bytes(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "book-of-changes-source-fetch/0.1"}), timeout=120).read())
    text = OCR.read_text("utf-8")
    lines, heads = sections(text)
    data = json.loads((ROOT / "sources/legge.json").read_text("utf-8"))
    order = sorted(heads.items(), key=lambda kv: kv[1])
    bounds = {n: (i, order[k + 1][1] if k + 1 < len(order) else i + 400) for k, (n, i) in enumerate(order)}
    filled, short = [], []
    for e in data:
        n = e["n"]
        if not e.get("missing"):
            continue
        if n not in bounds:
            short.append((n, "no heading"))
            continue
        j, ls = parse(lines, *bounds[n], n)
        if sum(1 for x in ls if x) < 6:
            short.append((n, [i + 1 for i, x in enumerate(ls) if not x]))
        e.update({"judgment": j, "lines": ls, "ocr": True})
        e.pop("missing", None)
        filled.append(n)
    (ROOT / "sources/legge.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), "utf-8")
    print("filled", len(filled), "short", short)


if __name__ == "__main__":
    main()
