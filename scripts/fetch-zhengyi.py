#!/usr/bin/env python3
"""Fetch the 周易正義 (Wang Bi 注 + Kong Yingda 疏, Tang) from zh.wikisource.org.

In:  zh.wikisource.org 周易正義/<juan><name> (wikitext; public domain).
Out: sources/zhengyi/NN.txt, one file per hexagram, King Wen order.
     Wang Bi's notes are written 〔注〕…〔/注〕; Kong Yingda's sub-commentary keeps its [疏] marker.
Raw wikitext is cached in sources/raw/zhengyi/.

Writers check commentary claims ("Wang Bi reads…", "Kong Yingda says…") against these files.
"""
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "sources" / "raw" / "zhengyi"
OUT = ROOT / "sources" / "zhengyi"
UA = {"User-Agent": "book-of-changes-source-fetch/1.0"}
API = "https://zh.wikisource.org/w/api.php"


def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return r.read().decode("utf-8")
        except Exception as e:  # network hiccup: retry
            print(f"  retry {url}: {e}", file=sys.stderr)
            time.sleep(2 * (i + 1))
    raise SystemExit(f"failed: {url}")


def titles():
    out, off = [], None
    while True:
        u = f"{API}?action=query&list=prefixsearch&pslimit=100&format=json&pssearch=" + urllib.parse.quote("周易正義/")
        if off:
            u += f"&psoffset={off}"
        d = json.loads(get(u))
        out += [p["title"] for p in d["query"]["prefixsearch"]]
        off = d.get("continue", {}).get("psoffset")
        if not off:
            return out


def clean(wt):
    wt = re.sub(r"\{\{header.*?\n\}\}", "", wt, flags=re.S)
    wt = re.sub(r"-\{A\|([^}]*)\}-", r"\1", wt)
    wt = re.sub(r"\{\{\*\|(.*?)\}\}", lambda m: "〔注〕" + m.group(1).strip() + "〔/注〕", wt, flags=re.S)
    wt = re.sub(r"\[\[File:[^\]]*\]\]", "", wt)
    wt = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", wt)
    wt = re.sub(r"\{\{[^{}]*\}\}", "", wt)
    wt = re.sub(r"<[^>]+>", "", wt)
    wt = re.sub(r"[ \t]+\n", "\n", wt)
    return re.sub(r"\n{3,}", "\n\n", wt).strip() + "\n"


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    found = {}
    for t in titles():
        if not re.match(r"周易正義/0[1-6]\D", t):
            continue
        p = RAW / (t.split("/", 1)[1] + ".wikitext")
        if not p.exists():
            p.write_text(get(f"https://zh.wikisource.org/w/index.php?action=raw&title=" + urllib.parse.quote(t)), "utf-8")
            time.sleep(0.5)
        wt = p.read_text("utf-8")
        m = re.search(r"第([一二三四五六七八九十]+)卦", wt)
        if not m:
            print(f"  no hexagram number in {t}", file=sys.stderr)
            continue
        n = cn(m.group(1))
        if n in found:
            print(f"  {t}: hexagram {n} already from {found[n]}", file=sys.stderr)
            continue
        found[n] = t
        (OUT / f"{n:02d}.txt").write_text(f"# {t}\n\n" + clean(wt), "utf-8")
    missing = [n for n in range(1, 65) if n not in found]
    print(f"{len(found)} hexagrams written to {OUT}" + (f"; missing {missing}" if missing else ""))
    return 1 if missing else 0


def cn(s):
    d = dict(zip("一二三四五六七八九", range(1, 10)))
    if s == "十":
        return 10
    if "十" in s:
        a, b = s.split("十")
        return (d[a] if a else 1) * 10 + (d[b] if b else 0)
    return d[s]


if __name__ == "__main__":
    sys.exit(main())
