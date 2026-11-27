#!/usr/bin/env python3
"""Vendor Mandarin syllable recordings for the readings in a pack's lexicon. (Core script.)

Usage: python3 -I scripts/core/vendor-audio.py [APP_DIR]
APP_DIR is the pack's app folder (default: app/ in this repository).

Recordings: hugolpz/audio-cmn, 24k-abr/syllabs (Chen Wang, CC BY-SA). One file per
syllable and tone (cmn-dao4.mp3). This copies only the syllables that
APP_DIR/data/lexicon.json uses into APP_DIR/audio/<syllable>.mp3 and writes
APP_DIR/audio/index.json, the list app/js/core/audio.js uses to map a pinyin
reading to a file, and APP_DIR/audio/LICENSE.txt. Re-run after adding lexicon
entries; existing files are kept. It asks GitHub for one file tree, then
fetches each new file.
"""
import json, sys, time, urllib.request
from pathlib import Path

APP = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / 'app'
OUT = APP / 'audio'
BASE = 'https://raw.githubusercontent.com/hugolpz/audio-cmn/master/24k-abr/syllabs/'
TREE = 'https://api.github.com/repos/hugolpz/audio-cmn/git/trees/master?recursive=1'
H = {'User-Agent': 'AudioVendor/1.0'}
MARKS = {'ā': 'a1', 'á': 'a2', 'ǎ': 'a3', 'à': 'a4', 'ē': 'e1', 'é': 'e2', 'ě': 'e3', 'è': 'e4', 'ī': 'i1', 'í': 'i2', 'ǐ': 'i3', 'ì': 'i4',
         'ō': 'o1', 'ó': 'o2', 'ǒ': 'o3', 'ò': 'o4', 'ū': 'u1', 'ú': 'u2', 'ǔ': 'u3', 'ù': 'u4', 'ǖ': 'ü1', 'ǘ': 'ü2', 'ǚ': 'ü3', 'ǜ': 'ü4'}
LICENSE = ('Mandarin syllable recordings by Chen Wang, from https://github.com/hugolpz/audio-cmn (24k-abr/syllabs).\n'
           'License: Creative Commons Attribution-ShareAlike (CC BY-SA). Copied unchanged.\n')


def candidates(py):
    """'dào' -> ['dao4', '_dao4'], 'lǜ' -> ['lv4', ...]; same rule as app/js/core/audio.js."""
    tone, base = '5', ''
    for ch in py.lower().strip():
        if ch in MARKS:
            base += MARKS[ch][0]; tone = MARKS[ch][1]
        else:
            base += ch
    out = []
    for b in (base.replace('ü', 'v'), base.replace('ü', 'u'), base.replace('u', 'v')):
        for c in (f'{b}{tone}', f'_{b}{tone}'):
            if c not in out:
                out.append(c)
    return out


def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=60).read()


def main():
    lex = json.loads((APP / 'data' / 'lexicon.json').read_text())
    tree = json.loads(fetch(TREE))
    have = {p['path'].split('/')[-1][4:-4] for p in tree['tree'] if p['path'].startswith('24k-abr/syllabs/cmn-')}
    want = set()
    for e in lex.values():
        for py in e.get('py', []):
            hit = next((c for c in candidates(py) if c in have), None)
            if hit:
                want.add(hit)
    OUT.mkdir(exist_ok=True)
    got = 0
    for s in sorted(want):
        f = OUT / f'{s}.mp3'
        if f.exists():
            continue
        data = fetch(f'{BASE}cmn-{s}.mp3')
        if not (data.startswith(b'ID3') or data[:1] == b'\xff'):  # an MP3 starts with a tag or a frame
            sys.exit(f'audio: cmn-{s}.mp3 is not an MP3 ({len(data)} bytes); nothing more written')
        f.write_bytes(data)
        got += 1
        time.sleep(0.05)
    files = sorted(p.stem for p in OUT.glob('*.mp3'))
    (OUT / 'index.json').write_text(json.dumps(files, separators=(',', ':')))
    (OUT / 'LICENSE.txt').write_text(LICENSE)
    print(f'audio: {got} downloaded, {len(files)} files')


if __name__ == '__main__':
    main()
