#!/usr/bin/env python3
"""Generate the app icons (PWA, Apple touch icon, favicon) into icons/.

Run from anywhere:  python3 scripts/make_icons.py   (requires Pillow)
"""
from pathlib import Path
from PIL import Image, ImageDraw

S = 1024
OUT = Path(__file__).resolve().parent.parent / "icons"
OUT.mkdir(exist_ok=True)


def draw(opaque: bool, inset: float) -> Image.Image:
    """A 2×2 slide puzzle on a dark square. `inset` is the fraction of padding around the tiles."""
    img = Image.new("RGBA", (S, S), (22, 29, 43, 255) if opaque else (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if not opaque:
        m = 90
        d.rounded_rectangle([m, m, S - m, S - m], radius=200, fill=(22, 29, 43, 255))
    cols = [(79, 156, 255), (52, 211, 153), (255, 214, 10), None]
    pad, gap = S * inset, 28
    cell = (S - 2 * pad - gap) / 2
    for i, c in enumerate(cols):
        r, col = divmod(i, 2)
        x0 = pad + col * (cell + gap)
        y0 = pad + r * (cell + gap)
        if c is None:
            d.rounded_rectangle([x0, y0, x0 + cell, y0 + cell], radius=40, fill=(14, 20, 32, 255))
        else:
            d.rounded_rectangle([x0, y0, x0 + cell, y0 + cell], radius=40, fill=c + (255,))
            d.rounded_rectangle([x0 + 18, y0 + 18, x0 + cell - 18, y0 + 78], radius=20, fill=(255, 255, 255, 60))
    return img


transparent = draw(opaque=False, inset=0.185)
opaque = draw(opaque=True, inset=0.16)       # iOS rounds the corners itself
maskable = draw(opaque=True, inset=0.24)     # Android masks ~20% from each edge

for size in (192, 512):
    transparent.resize((size, size), Image.LANCZOS).save(OUT / f"icon-{size}.png", optimize=True)
maskable.resize((512, 512), Image.LANCZOS).save(OUT / "icon-maskable-512.png", optimize=True)
opaque.resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png", optimize=True)
transparent.resize((64, 64), Image.LANCZOS).save(OUT / "favicon.png", optimize=True)
print("icons written to", OUT)
