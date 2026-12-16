"""Linear light passes -> the small pictures the live project pages load.

Every set becomes two files: one in colour (its first light), and one grey sheet, three by three,
with all its other lights. Grey values are stored as square roots; the page squares them again.

usage: python3 pack.py <renders of bike.py> <renders of tv.py> <films of art.py> <public/live>"""
import json
import os
import sys

import cv2
import numpy as np
import OpenEXR
from PIL import Image

BIKE, TV, ART, OUT = sys.argv[1:5]
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)
meta = {}


def load(path):
    with OpenEXR.File(path) as f:
        ch = f.channels()
        k = next(k for k in ("RGBA", "RGB") if k in ch)
        return np.nan_to_num(ch[k].pixels.astype(np.float32))


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - 0.055)


def size(a, w, h=None):
    h = h or int(round(a.shape[0] * w / a.shape[1]))
    return a if a.shape[1] == w else cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_CUBIC)


def save(a, path, q):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(a).save(path, quality=q, method=6, **({"alpha_quality": 90} if a.ndim == 3 and a.shape[2] == 4 else {}))
    print(f"{path:60}{a.shape} {os.path.getsize(path) // 1024} KB")


def bleed(rgb, al):
    """Carries the colours at an edge outwards, so compression has nothing to smear across it."""
    solid = (al > 0.98).astype(np.float32)[..., None]
    rgb = rgb.reshape(*al.shape, -1)
    out = rgb * solid
    for s in (2, 6, 18, 54):
        b, c = cv2.GaussianBlur(out, (0, 0), s), cv2.GaussianBlur(solid, (0, 0), s)
        b, c = b.reshape(out.shape), c.reshape(*al.shape, 1)
        take = (solid < 0.5) & (c > 0.01)
        out = np.where(take, b / np.maximum(c, 1e-5), out)
        solid = np.where(take, 1, solid).astype(np.float32)
    return out


def colour(a, path, q, w, top=99.7):
    """The set's own colours, with the shape of its edge."""
    al = a[..., 3] if a.shape[2] == 4 else np.ones(a.shape[:2], np.float32)
    k = 1 / float(np.percentile(a[..., :3].max(-1)[al > 0.5], top))
    base = a[..., :3] if a.shape[2] == 3 else bleed(a[..., :3], al)
    rgb = (srgb(size(base * k, w)) * 255 + 0.5).astype(np.uint8)
    if a.shape[2] == 4:
        rgb = np.dstack([rgb, (np.clip(size(al, w), 0, 1) * 255 + 0.5).astype(np.uint8)])
    save(rgb, path, q)
    return k


def sheet(cells, path, q, w, h, top=99.8):
    """Up to nine grey pictures on one sheet. Returns what each was multiplied by."""
    out, ks = np.zeros((h * 3, w * 3), np.uint8), []
    for i, a in enumerate(cells):
        if a is None:
            ks.append(0)
            continue
        g = np.maximum(a[..., :3] @ LUMA if a.ndim == 3 else a, 0)
        ks.append(1 / max(1e-9, float(np.percentile(g, top))))
        g = np.sqrt(np.clip(size(g * ks[-1], w, h), 0, 1))
        y, x = i // 3 * h, i % 3 * w
        out[y:y + h, x:x + w] = (g * 255 + 0.5).astype(np.uint8)
    save(out, path, q)
    return [round(k, 4) for k in ks]


# ------------------------------------------------------------------ the bike
geo = json.load(open(f"{BIKE}/bike.json")) if os.path.exists(f"{BIKE}/bike.json") else {}
for name, w, cell in (("bar", 2400, 1300), ("barp", 1240, 700), ("phone", 1400, 760)) if geo else ():
    sky = load(f"{BIKE}/{name}_sky.exr")
    k = colour(sky, f"{OUT}/bike/{name}.webp", 84, w)
    def grey(light):
        a = load(f"{BIKE}/{name}_{light}.exr")
        g = bleed(a[..., :3] @ LUMA, a[..., 3])[..., 0].astype(np.float32)
        # a lamp mirrored in a key reads as a smudge next to its symbol: only its glow stays
        for q in geo[name].get("keys", {}).values():
            x0, x1 = (int(f(p[0] for p in q) * g.shape[1]) for f in (min, max))
            y0, y1 = (int(f(p[1] for p in q) * g.shape[0]) for f in (min, max))
            m = (x1 - x0) // 9
            part = g[y0 + m:y1 - m, x0 + m:x1 - m]
            n = max(3, (x1 - x0) * 2 // 5) | 1
            calm = cv2.morphologyEx(part, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n)))
            part[:] = np.minimum(part, cv2.GaussianBlur(calm, (0, 0), n / 4) * 1.08)
        return g
    lamps = [grey(f"lamp{i}") for i in range(8)]
    h = int(round(cell * sky.shape[0] / sky.shape[1]))
    # the eight lamps share one scale, so the light swells and fades as it passes
    top = max(float(np.percentile(a, 99.85)) for a in lamps)
    cells = [np.minimum(a / top, 1) for a in lamps]
    cells.append(grey("screen") if os.path.exists(f"{BIKE}/{name}_screen.exr") else None)
    ks = sheet(cells, f"{OUT}/bike/{name}-light.webp", 74, cell, h, 100)
    # the same in one light, for computers that can't mix it themselves (see COCKPIT in scripts/live/road.ts)
    c = cv2.imread(f"{OUT}/bike/{name}.webp", cv2.IMREAD_UNCHANGED)[..., [2, 1, 0, 3]]
    c = size(c, 1600 if name == "bar" else 900)
    rgb, at = np.power(c[..., :3] / 255.0, 2.2), lambda i: size(cells[i], c.shape[1], c.shape[0])[..., None]
    top, low = rgb.max(-1, keepdims=True), rgb.min(-1, keepdims=True)
    paint = 1 + (rgb / np.maximum(top, 1e-4) - 1) * np.clip((1 - low / np.maximum(top, 1e-4) - 0.62) / 0.24, 0, 1)
    glow = at(8) * np.array([0.28, 0.33, 0.42]) if cells[8] is not None else 0
    lit = rgb * np.array([0.80, 0.88, 1.15]) * 0.46 + paint * (at(3) * 0.8 * np.array([1, 0.66, 0.36]) + glow)
    x = lit * 1.5 * 0.62
    x = np.clip(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0, 1)
    still = np.dstack([srgb(x.astype(np.float32)) * 255 + 0.5, c[..., 3]]).astype(np.uint8)
    save(still, f"{OUT}/bike/{name}-still.webp", 78)
    meta[name] = {**geo[name], "cells": ks}

# ------------------------------------------------------------------ the television and its remote
if os.path.exists(f"{TV}/set_sky.exr") and os.path.exists(f"{TV}/set_bulb.exr"):
    geo = json.load(open(f"{TV}/tv.json"))
    sky = load(f"{TV}/set_sky.exr")
    H, W = sky.shape[:2]
    names = ["backl", "backc", "backr", "frontl", "frontc", "frontr", "bulb"]
    q = geo["set"]["screen"]
    X0, X1 = min(p[0] for p in q) - 0.012, max(p[0] for p in q) + 0.012
    Y0, Y1 = min(p[1] for p in q) - 0.012, max(p[1] for p in q) + 0.020
    # each light as "how many times the daylight": smooth, so it can be small, and the sharp picture keeps its detail
    ratio = {}
    for n in names:
        a = size(load(f"{TV}/set_{n}.exr"), W // 2, H // 2) @ LUMA
        s = size(sky, W // 2, H // 2) @ LUMA
        r = np.clip(a / np.maximum(s, 0.012), 0, None)
        h_, w_ = r.shape
        hole = np.zeros((h_, w_), np.uint8)
        hole[int(Y0 * h_):int(Y1 * h_), int(X0 * w_):int(X1 * w_)] = 1
        # behind the screen, and around its edge, the wall's light goes on
        k_ = np.ones_like(r)
        f, m = r * (1 - hole), (1 - hole).astype(np.float32)
        for s_ in (9, 31, 91):
            b, c = cv2.GaussianBlur(f, (0, 0), s_), cv2.GaussianBlur(m, (0, 0), s_)
            fill = b / np.maximum(c, 1e-4)
            r = np.where((hole > 0) & (c > 0.02) & (k_ > 0), fill, r)
            k_ = np.where((hole > 0) & (c > 0.02), 0, k_)
        ratio[n] = cv2.GaussianBlur(r, (0, 0), 1.6)
    day = 1 / float(np.percentile(sky.max(-1), 99.5))
    for name, x0, x1, y0, y1, w, cell in (("wide", 0.0, 1.0, 0.315, 0.865, 2000, 760), ("tall", 0.083, 0.765, 0.0, 1.0, 1300, 560)):
        a = sky[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)] * day
        save((srgb(size(a, w)) * 255 + 0.5).astype(np.uint8), f"{OUT}/tv/{name}.webp", 82)
        cells = [r[int(y0 * r.shape[0]):int(y1 * r.shape[0]), int(x0 * r.shape[1]):int(x1 * r.shape[1])] for r in (ratio[n] for n in names)]
        ks = sheet(cells, f"{OUT}/tv/{name}-light.webp", 76, cell, int(round(cell * a.shape[0] / a.shape[1])), 99.9)
        meta["tv-" + name] = {
            "aspect": round(a.shape[1] / a.shape[0], 5),
            "width": round(geo["set"]["width"] * (x1 - x0), 4),
            "screen": [[round((p[0] - x0) / (x1 - x0), 5), round((p[1] - y0) / (y1 - y0), 5)] for p in q],
            "cells": ks,
        }
    room = load(f"{TV}/remote_room.exr")
    colour(room, f"{OUT}/tv/remote.webp", 86, 800)
    cells = []
    for n in ("frontl", "frontc", "frontr", "bulb"):
        a = load(f"{TV}/remote_{n}.exr")
        cells.append(bleed(a[..., :3] @ LUMA, a[..., 3])[..., 0])
    meta["remote"] = {**geo["remote"], "cells": sheet(cells, f"{OUT}/tv/remote-light.webp", 80, 460, int(round(460 * room.shape[0] / room.shape[1])))}

# ------------------------------------------------------------------ the films
for f in sorted(os.listdir(ART)) if os.path.isdir(ART) else []:
    if not f.endswith(".png"):
        continue
    a = np.asarray(Image.open(f"{ART}/{f}").convert("RGB"))
    name = f[:-4].replace("_", "-")
    save(a, f"{OUT}/tv/films/{name}.webp", 82)
    save(size(a, 320), f"{OUT}/tv/films/{name}-small.webp", 80)
    # its colours alone, for the light around the television and the blurred picture behind the menus
    g = cv2.GaussianBlur(size(np.power(a / 255.0, 2.2).astype(np.float32), 96), (0, 0), 7)
    grey = g @ LUMA
    g = np.maximum(grey[..., None] + (g - grey[..., None]) * 1.25, 0)
    g *= 0.34 / float(g.max(-1).mean())
    g = g / (1 + np.maximum(g.max(-1, keepdims=True) - 0.5, 0))
    save((srgb(g) * 255 + 0.5).astype(np.uint8), f"{OUT}/tv/films/{name}-glow.webp", 92)

old = {}
path = os.path.join(os.path.dirname(os.path.abspath(OUT)), "..", "src", "content", "live.json")
if os.path.exists(path):
    old = json.load(open(path))
old.update(meta)
json.dump(old, open(path, "w"), indent=2)
