#!/usr/bin/env python3
"""Guide templates for player photos and team logos -> public/templates/ (needs Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "public" / "templates"
FILL, LINE, INK = "#cbd5e1", "#e11d48", "#334155"


def text(d, xy, s, size):
    try:
        font = ImageFont.truetype("arial.ttf", size)
    except OSError:
        font = ImageFont.load_default(size)
    d.text(xy, s, fill=INK, font=font, anchor="mm")


def player():
    w, h = 1070, 1000
    im = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(im)
    d.ellipse((0, 690, w, 1310), fill=FILL)                # shoulders reach the side and bottom edges
    d.rectangle((455, 580, 615, 760), fill=FILL)           # neck
    d.ellipse((315, 70, 755, 650), fill=FILL)              # head: 58 % of the height
    for x in range(0, w, 40):
        d.line((x, 350, x + 20, 350), fill=LINE, width=4)  # eyes at 35 %
    for y in range(0, h, 40):
        d.line((w // 2, y, w // 2, y + 20), fill=LINE, width=4)
    text(d, (160, 320), "eyes", 40)
    text(d, (w // 2, 860), "bottom 25 % fades out on the card", 34)
    text(d, (w // 2, 950), "1070 x 1000 px  -  delete this layer before export", 34)
    im.save(OUT / "player-photo-template.png", optimize=True)


def logo():
    s = 512
    im = Image.new("RGB", (s, s), "white")
    d = ImageDraw.Draw(im)
    pad = round(s * 0.05)
    d.rectangle((pad, pad, s - pad, s - pad), outline=LINE, width=4)
    d.ellipse((pad, pad, s - pad, s - pad), outline=FILL, width=6)
    text(d, (s // 2, s // 2 - 20), "keep the logo inside the box", 24)
    text(d, (s // 2, s // 2 + 20), "512 x 512 px - delete before export", 22)
    im.save(OUT / "team-logo-template.png", optimize=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    player()
    logo()
