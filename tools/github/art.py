"""The game's artwork for the GitHub pages' pictures (tools/github/build.mjs), in both of its looks.

Everything comes from files of the repository: the facts dumped from the 1994 data (facts.test.ts), the HD artwork
(public/hd) and the new robots and arenas' mod package (public/mods). A robot's frame is cut out of them twice: as the
original draws it (palette indices through a palette) and as the remaster does (the HD picture, recolored the way
src/video/hd/artShaders.ts does it), so that one picture's two looks always show the same moment.
"""
import base64
import functools
import io
import json
import os
import zipfile

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HD = os.path.join(ROOT, 'public', 'hd')
MOD = os.path.join(ROOT, 'public', 'mods', 'omf2097r.extras.omfmod')
FACTS = os.environ.get('OMF_GITHUB_FACTS') or os.path.join(os.environ.get('TEMP', '/tmp'), 'omf-github', 'facts.json')

#: The HD artwork's pixels for one of the original's (its picture is 1600 x 1200).
SX, SY = 5, 6

ROBOTS = ['JAGUAR', 'SHADOW', 'THORN', 'PYROS', 'ELECTRA', 'KATANA', 'SHREDDER', 'FLAIL', 'GARGOYLE', 'CHRONOS', 'NOVA',
          'GLACIER', 'TEMPEST', 'HELIX', 'SPECTRE']
ARENAS = ['STADIUM', 'DANGER ROOM', 'POWER PLANT', 'FIRE PIT', 'DESERT', 'ORBITAL', 'ICE CAVE', 'ROOFTOP', 'ABYSS']
MOD_ARENAS = {5: 'orbital', 6: 'ice-cave', 7: 'rooftop', 8: 'abyss'}
IDLE = 11


@functools.cache
def made_from():
    """What the work folder's pictures are made from, as a stamp: they are made anew when any of it has changed."""
    here = os.path.dirname(os.path.abspath(__file__))
    files = [FACTS, os.path.join(HD, 'index.json'), MOD, os.path.join(here, 'art.py'), os.path.join(here, 'vga.py')]
    return [[os.path.basename(f), os.path.getsize(f), int(os.path.getmtime(f))] for f in files]


@functools.cache
def facts():
    with open(FACTS, encoding='utf8') as f:
        return json.load(f)


@functools.cache
def index():
    with open(os.path.join(HD, 'index.json'), encoding='utf8') as f:
        return json.load(f)


@functools.cache
def entries():
    return {e['hash']: e for e in index()['entries']}


@functools.cache
def mod():
    return zipfile.ZipFile(MOD)


@functools.cache
def _page(bundle, page):
    file = index()['bundles'][bundle]['pages'][page]['file']
    return Image.open(os.path.join(HD, bundle, file)).convert('RGBA')


def _unb64(s):
    return np.frombuffer(base64.b64decode(s), dtype=np.uint8)


@functools.cache
def base_palette(row):
    return np.frombuffer(bytes.fromhex(index()['palettes'][row]), dtype=np.uint8).reshape(-1, 3).astype(np.float32) / 255


@functools.cache
def ramps():
    """The 16 colors a robot can be painted in, 16 shades each (ALTPALS' first palette)."""
    return _unb64(facts()['colors']).reshape(-1, 3).astype(np.float32) / 255


def pilot_colors(robot):
    """The colors of the pilot who fights with a robot: main, second, third."""
    p = facts()['pilots'][robot]
    return p['color1'], p['color2'], p['color3']


def live_palette(base, colors):
    """The palette with a robot's own colors in the first player's places (pilotColors.ts)."""
    pal = base.copy()
    for slot, color in zip((2, 1, 0), colors):
        pal[slot * 16:slot * 16 + 16] = ramps()[color * 16:color * 16 + 16]
    pal[0] = base[0]
    return pal


# ---- the remaster's recoloring (artShaders.ts, colorTransfer and matchDistance) ------------------------------------

LUMA = np.array([0.299, 0.587, 0.114], dtype=np.float32)


def _transfer(c, b, l):
    lb, ll, lc = b @ LUMA, l @ LUMA, c @ LUMA
    k = lc / np.maximum(lb, 1e-6)
    cc, cb, cl = c - lc[..., None], b - lb[..., None], l - ll[..., None]
    nb = np.linalg.norm(cb, axis=-1)
    grey = cl * k[..., None] + cc * (ll / np.maximum(lb, 1e-6))[..., None]
    ub = cb / np.maximum(nb, 1e-6)[..., None]
    along = (cc * ub).sum(-1)
    perp = cc - along[..., None] * ub
    nl = np.linalg.norm(cl, axis=-1)
    agree = np.clip((cb * cl).sum(-1) / np.maximum(nb * nl, 1e-6), 0, 1)
    sat = np.clip((nl / np.maximum(ll, 1e-3)) / np.maximum(nb / np.maximum(lb, 1e-6), 1e-6), 0, 1)
    h = np.where(nl < 0.02, 0, agree * sat)
    color = cl * (np.maximum(along, 0) / np.maximum(nb, 1e-6))[..., None] + perp * ((ll / np.maximum(lb, 1e-6)) * h)[..., None]
    out = (ll * k)[..., None] + np.where((nb < 0.04)[..., None], grey, color)
    out = np.where((lb < 0.03)[..., None], l + (c - b), out)
    same = np.abs(l - b).max(-1) < 0.002
    return np.clip(np.where(same[..., None], c, out), 0, 1)


def _distance(c, b):
    nc = c / (np.linalg.norm(c, axis=-1, keepdims=True) + 0.08)
    nb = b / (np.linalg.norm(b, axis=-1, keepdims=True) + 0.08)
    return np.linalg.norm(nc - nb, axis=-1) + 0.35 * np.abs((c - b) @ LUMA)


def recolor(hd, native, pad, base, live):
    """An HD picture (RGBA) of a native sprite (palette indices, `pad` transparent pixels around it) in live colors."""
    a = np.asarray(hd, dtype=np.float32) / 255
    h, w = a.shape[:2]
    raw = np.pad(native, pad + 2)
    c = a[..., :3]
    vis = a[..., 3] > 0.004
    ys, xs = np.nonzero(vis)
    col = c[ys, xs]
    # The native pixel a HD pixel belongs to: the best match among the 3 x 3 around it.
    u, v = (xs + 0.5) * raw_scale(raw, w, 1), (ys + 0.5) * raw_scale(raw, h, 0)
    nx, ny = np.floor(u).astype(int) + 2, np.floor(v).astype(int) + 2
    best, best_d = np.full(len(xs), -1), np.full(len(xs), 1e9, dtype=np.float32)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            r = raw[np.clip(ny + j, 0, raw.shape[0] - 1), np.clip(nx + i, 0, raw.shape[1] - 1)].astype(int)
            d = np.where(r == 0, 1e9, _distance(col, base[r]) + 0.03 * (i * i + j * j))
            take = d < best_d
            best_d, best = np.where(take, d, best_d), np.where(take, r, best)
    # ... and the mapping blended over the 2 x 2 around the point, of those in the same color zone.
    px, py = u - 0.5, v - 0.5
    x0, y0 = np.floor(px).astype(int), np.floor(py).astype(int)
    tx, ty = px - x0, py - y0
    acc, weight = np.zeros_like(col), np.zeros(len(xs), dtype=np.float32)
    for j in (0, 1):
        for i in (0, 1):
            r = raw[np.clip(y0 + j + 2, 0, raw.shape[0] - 1), np.clip(x0 + i + 2, 0, raw.shape[1] - 1)].astype(int)
            d = _distance(col, base[r])
            ok = (r != 0) & (d <= best_d + 0.2)
            wgt = np.where(ok, (tx if i else 1 - tx) * (ty if j else 1 - ty) * np.exp(-12 * np.maximum(d - best_d, 0)) + 1e-4, 0)
            acc += _transfer(col, base[r], live[r]) * wgt[..., None]
            weight += wgt
    only = _transfer(col, base[np.maximum(best, 0)], live[np.maximum(best, 0)])
    out = np.where((weight > 0)[..., None], acc / np.maximum(weight, 1e-9)[..., None], np.where((best >= 0)[..., None], only, col))
    res = a.copy()
    res[ys, xs, :3] = out
    return Image.fromarray((res * 255 + 0.5).astype(np.uint8), 'RGBA')


def raw_scale(raw, size, axis):
    return (raw.shape[axis] - 4) / size


# ---- the robots ----------------------------------------------------------------------------------------------------

def sprite(robot, move, i):
    return facts()['robots'][robot]['moves'][str(move)]['sprites'][i]


def _native(s):
    return _unb64(s['px']).reshape(s['h'], s['w'])


@functools.lru_cache(maxsize=None)
def hd_frame(robot, move, i, colors=None):
    """A robot's sprite in HD: (picture, x, y): where its top left corner stands from the robot's feet, in HD pixels."""
    s = sprite(robot, move, i)
    native = _native(s)
    if robot >= 11:
        name = ROBOTS[robot].lower()
        hd = json.loads(mod().read(f'robots/{name}/hd.json'))
        pad = hd['pad']
        file = next(e['file'] for e in hd['sprites'] if e['anim'] == move and e['sprite'] == i)
        full = Image.open(io.BytesIO(mod().read(f'robots/{name}/{file}'))).convert('RGBA')
        base = live_palette(base_palette(0), hd['colors'][::-1] if hd.get('order') == 'slots' else hd['colors'])
        full = full.resize(((s['w'] + 2 * pad) * SX, (s['h'] + 2 * pad) * SY), Image.LANCZOS) if full.size != ((s['w'] + 2 * pad) * SX, (s['h'] + 2 * pad) * SY) else full
    else:
        e = entries()[s['hash']]
        pad = e['pad']
        full = Image.new('RGBA', (e['fw'], e['fh']))
        full.paste(_page(e['bundle'], e['page']).crop((e['x'], e['y'], e['x'] + e['w'], e['y'] + e['h'])), (e['tx'], e['ty']))
        base = base_palette(e['palette'])
    if colors is not None:
        full = recolor(full, native, pad, base, live_palette(base, colors))
    return full, (s['x'] - pad) * SX, (s['y'] - pad) * SY


@functools.lru_cache(maxsize=None)
def classic_frame(robot, move, i, colors=None):
    """The same sprite as the original draws it: (picture, x, y) in native pixels."""
    s = sprite(robot, move, i)
    pal = live_palette(base_palette(63), colors if colors is not None else (0, 1, 13))
    idx = _native(s)
    rgba = np.zeros((*idx.shape, 4), dtype=np.uint8)
    rgba[..., :3] = (pal[idx] * 255 + 0.5).astype(np.uint8)
    rgba[..., 3] = np.where(idx == 0, 0, 255)
    return Image.fromarray(rgba, 'RGBA'), s['x'], s['y']


# ---- the arenas ----------------------------------------------------------------------------------------------------

def hd_arena(a):
    """An arena's widescreen painting, 2880 x 1200 (576 x 200 native pixels)."""
    if a < 5:
        return Image.open(os.path.join(HD, f'scene-ARENA{a}', 'wide_1.webp')).convert('RGB')
    return Image.open(io.BytesIO(mod().read(f'arenas/{MOD_ARENAS[a]}/hd/background.webp'))).convert('RGB')


def classic_arena(a):
    """The arena in the original's 256 colors, 576 x 200."""
    s = facts()['scenes'][f'ARENA{a}']
    pal = _unb64(s['palettes'][0]).reshape(-1, 3)
    return Image.fromarray(pal[_unb64(s['px']).reshape(s['h'], s['w'])], 'RGB')


# ---- the original's lettering --------------------------------------------------------------------------------------

def pixel_text(text, font='big', gap=0):
    """Text in the original's font as a mask (1 where a pixel is set)."""
    size = 8 if font == 'big' else 6
    cells = []
    for ch in text:
        g = _unb64(facts()['fonts'][font][ord(ch) - 32]).reshape(size, size)
        cells.append(g)
        if gap:
            cells.append(np.zeros((size, gap), dtype=np.uint8))
    return np.concatenate(cells, axis=1) if cells else np.zeros((size, 0), dtype=np.uint8)


def scene_sprite(scene, anim, i, look):
    """A sprite of one of the original's screens, in one of the two looks (HD: 5 x 6 pixels for one, the margin cut off)."""
    s = facts()['scenes'][scene]
    sp = s['anims'][str(anim)]['sprites'][i]
    if look == 'hd':
        e = entries()[sp['hash']]
        full = Image.new('RGBA', (e['fw'], e['fh']))
        full.paste(_page(e['bundle'], e['page']).crop((e['x'], e['y'], e['x'] + e['w'], e['y'] + e['h'])), (e['tx'], e['ty']))
        p = e['pad']
        return full.crop((p * SX, p * SY, full.width - p * SX, full.height - p * SY))
    idx = _native(sp)
    pal = _unb64(s['palettes'][0]).reshape(-1, 3)
    rgba = np.zeros((*idx.shape, 4), dtype=np.uint8)
    rgba[..., :3] = pal[idx]
    rgba[..., 3] = np.where(idx == 0, 0, 255)
    return Image.fromarray(rgba, 'RGBA')


def sheet(robot, move, colors, look, flip=False):
    """A robot's animation as one picture, its frames side by side: (picture, frame width, height, x, y, [(frame, ticks)]).

    Sizes and the place of a frame's top left corner (from the robot's feet) are in the look's own pixels."""
    m = facts()['robots'][robot]['moves'][str(move)]
    used = sorted({f for f, _ in m['frames']})
    get = hd_frame if look == 'hd' else classic_frame
    pics = [get(robot, move, i, colors) for i in used]
    x0, y0 = min(x for _, x, _ in pics), min(y for _, _, y in pics)
    x1, y1 = max(x + p.width for p, x, _ in pics), max(y + p.height for p, _, y in pics)
    # (cut to what is visible in any of them)
    boxes = [(p.getbbox(), x, y) for p, x, y in pics]
    x0, y0 = min(b[0] + x for b, x, _ in boxes), min(b[1] + y for b, _, y in boxes)
    x1, y1 = max(b[2] + x for b, x, _ in boxes), max(b[3] + y for b, _, y in boxes)
    w, h = x1 - x0, y1 - y0
    out = Image.new('RGBA', (w * len(pics), h))
    for n, (p, x, y) in enumerate(pics):
        cell = Image.new('RGBA', (w, h))
        cell.paste(p, (x - x0, y - y0))
        out.paste(cell.transpose(Image.FLIP_LEFT_RIGHT) if flip else cell, (n * w, 0))
    if flip:
        x0 = -(x0 + w)
    return out, w, h, x0, y0, [(used.index(f), t) for f, t in m['frames']]
