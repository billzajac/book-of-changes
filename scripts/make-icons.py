#!/usr/bin/env python3
"""Draw the app icons: hexagram 63/64's pair motif is too busy at 16px, so the icon is 易 on a cinnabar seal.
Needs Pillow and the WenKai TTF in sources/raw/fonts/. Out: app/icons/*.png"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "sources/raw/fonts/wenkaitc.ttf"
OUT = ROOT / "app/icons"
OUT.mkdir(parents=True, exist_ok=True)
SEAL, INK, PAPER = (177, 60, 43), (255, 247, 241), (238, 240, 236)


def icon(size, pad=0.0, round_=0.18, bg=None):
    img = Image.new("RGBA", (size, size), bg or (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    p = int(size * pad)
    d.rounded_rectangle([p, p, size - p, size - p], radius=int(size * round_), fill=SEAL)
    f = ImageFont.truetype(str(FONT), int((size - 2 * p) * 0.72))
    box = d.textbbox((0, 0), "易", font=f)
    w, h = box[2] - box[0], box[3] - box[1]
    d.text(((size - w) / 2 - box[0], (size - h) / 2 - box[1]), "易", font=f, fill=INK)
    return img


icon(192).save(OUT / "icon-192.png")
icon(512).save(OUT / "icon-512.png")
icon(512, pad=0.0, round_=0.0).save(OUT / "icon-maskable-512.png")
icon(180, round_=0.0).save(OUT / "apple-touch-icon.png")
icon(64).save(OUT / "favicon.png")
print("icons written")
