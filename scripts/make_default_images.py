#!/usr/bin/env python3
"""Generate the built-in puzzle pictures and images/builtin/manifest.json.

Your own photos go in images/ itself; the app lists that folder automatically.

Run from anywhere:  python3 scripts/make_default_images.py
Requires Pillow. The pictures are procedurally drawn so they carry no licence
baggage, and each is designed so every tile has something recognizable in it.
"""
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

S = 900
OUT = Path(__file__).resolve().parent.parent / "images" / "builtin"
OUT.mkdir(exist_ok=True)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def vertical_gradient(stops):
    img = Image.new("RGB", (S, S))
    px = img.load()
    for y in range(S):
        t = y / (S - 1)
        seg = min(int(t * (len(stops) - 1)), len(stops) - 2)
        local = t * (len(stops) - 1) - seg
        col = lerp(stops[seg], stops[seg + 1], local)
        for x in range(S):
            px[x, y] = col
    return img


def aurora():
    rnd = random.Random(1)
    img = vertical_gradient([(6, 10, 30), (20, 40, 90), (10, 90, 110), (40, 160, 120), (12, 18, 40)])
    d = ImageDraw.Draw(img, "RGBA")
    for _ in range(260):  # stars
        x, y = rnd.randrange(S), rnd.randrange(int(S * 0.6))
        r = rnd.choice([1, 1, 1, 2])
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, rnd.randrange(120, 255)))
    # aurora ribbons
    for k, (col, phase) in enumerate([((80, 255, 180, 70), 0.0), ((160, 120, 255, 60), 1.3), ((255, 120, 200, 45), 2.4)]):
        pts = []
        for x in range(0, S + 10, 10):
            y = S * 0.32 + 70 * math.sin(x / 110 + phase) + 30 * math.sin(x / 37 + phase * 2)
            pts.append((x, y))
        for i in range(0, 120, 6):
            d.line([(x, y + i) for x, y in pts], fill=(col[0], col[1], col[2], max(8, col[3] - i // 2)), width=8)
    # mountains
    for layer, (base, col) in enumerate([(0.62, (18, 28, 50)), (0.72, (10, 16, 32)), (0.84, (5, 8, 18))]):
        pts = [(0, S)]
        for x in range(0, S + 30, 30):
            y = S * base - 90 * abs(math.sin(x / 140 + layer)) - 40 * abs(math.sin(x / 53 + layer * 3))
            pts.append((x, y))
        pts.append((S, S))
        d.polygon(pts, fill=col)
    # moon
    d.ellipse([S * 0.72, S * 0.12, S * 0.72 + 90, S * 0.12 + 90], fill=(255, 245, 210))
    d.ellipse([S * 0.72 + 25, S * 0.12 - 10, S * 0.72 + 105, S * 0.12 + 70], fill=(14, 30, 70))
    return img


def neurons():
    rnd = random.Random(7)
    img = vertical_gradient([(14, 20, 32), (22, 30, 52), (14, 20, 32)])
    d = ImageDraw.Draw(img, "RGBA")
    nodes = [(rnd.randrange(60, S - 60), rnd.randrange(60, S - 60)) for _ in range(26)]
    palette = [(79, 156, 255), (52, 211, 153), (240, 169, 75), (248, 113, 113), (192, 132, 252), (255, 214, 10)]
    for i, (x, y) in enumerate(nodes):
        near = sorted(nodes, key=lambda p: (p[0] - x) ** 2 + (p[1] - y) ** 2)[1:4]
        for nx, ny in near:
            col = palette[i % len(palette)]
            d.line([(x, y), (nx, ny)], fill=(*col, 110), width=4)
            # synapse bulbs along the edge
            for t in (0.33, 0.66):
                bx, by = x + (nx - x) * t, y + (ny - y) * t
                d.ellipse([bx - 5, by - 5, bx + 5, by + 5], fill=(*col, 200))
    glow = img.filter(ImageFilter.GaussianBlur(6))
    img = Image.blend(img, glow, 0.5)
    d = ImageDraw.Draw(img, "RGBA")
    for i, (x, y) in enumerate(nodes):
        col = palette[i % len(palette)]
        r = rnd.randrange(22, 40)
        d.ellipse([x - r - 8, y - r - 8, x + r + 8, y + r + 8], fill=(*col, 60))
        d.ellipse([x - r, y - r, x + r, y + r], fill=col)
        d.ellipse([x - r // 2, y - r // 2, x + r // 2, y + r // 2], fill=(255, 255, 255, 170))
        d.text((x + r + 6, y - 8), str(i + 1), fill=(231, 236, 243, 230))
    return img


def orbits():
    rnd = random.Random(3)
    img = vertical_gradient([(30, 10, 50), (90, 30, 90), (200, 80, 60), (250, 170, 60)])
    d = ImageDraw.Draw(img, "RGBA")
    cx, cy = S * 0.5, S * 0.52
    for i in range(12, 0, -1):
        r = i * 38
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, 60 + i * 8), width=3)
    cols = [(79, 156, 255), (52, 211, 153), (255, 214, 10), (248, 113, 113), (192, 132, 252), (255, 255, 255)]
    for i in range(1, 13):
        r = i * 38
        a = rnd.random() * math.tau
        px, py = cx + r * math.cos(a), cy + r * math.sin(a)
        pr = rnd.randrange(12, 34)
        col = cols[i % len(cols)]
        d.ellipse([px - pr - 10, py - pr - 10, px + pr + 10, py + pr + 10], fill=(*col, 70))
        d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=col)
        d.text((px + pr + 4, py - 6), "ABCDEFGHIJKL"[i - 1], fill=(255, 255, 255, 220))
    d.ellipse([cx - 60, cy - 60, cx + 60, cy + 60], fill=(255, 240, 180))
    return img


def tangram():
    rnd = random.Random(11)
    img = Image.new("RGB", (S, S), (231, 236, 243))
    d = ImageDraw.Draw(img, "RGBA")
    cols = [(79, 156, 255), (52, 211, 153), (240, 169, 75), (248, 113, 113), (192, 132, 252), (255, 214, 10), (14, 20, 32)]
    for i in range(70):
        kind = rnd.choice(["tri", "circ", "rect", "ring"])
        x, y = rnd.randrange(S), rnd.randrange(S)
        r = rnd.randrange(40, 150)
        col = (*cols[i % len(cols)], rnd.randrange(150, 235))
        if kind == "tri":
            a = rnd.random() * math.tau
            pts = [(x + r * math.cos(a + k * math.tau / 3), y + r * math.sin(a + k * math.tau / 3)) for k in range(3)]
            d.polygon(pts, fill=col)
        elif kind == "circ":
            d.ellipse([x - r, y - r, x + r, y + r], fill=col)
        elif kind == "ring":
            d.ellipse([x - r, y - r, x + r, y + r], outline=col, width=rnd.randrange(8, 24))
        else:
            w, h = r, rnd.randrange(30, 120)
            d.rounded_rectangle([x - w // 2, y - h // 2, x + w // 2, y + h // 2], radius=12, fill=col)
    return img


PICTURES = {"aurora.png": aurora, "neurons.png": neurons, "orbits.png": orbits, "shapes.png": tangram}

if __name__ == "__main__":
    for name, fn in PICTURES.items():
        fn().save(OUT / name, optimize=True)
        print("wrote", OUT / name)
    manifest = sorted(p.name for p in OUT.iterdir() if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".gif"})
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print("manifest:", manifest)
