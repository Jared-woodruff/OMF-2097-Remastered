"""Step 3 of `npm run github`: puts the GitHub pages' pictures together (docs/media, and docs/media/1994 for the light theme).

The moving ones are SVG files with everything inside: painted plates (the remastered edition's come from build.mjs, the
1994 edition's are drawn here), the robots' own frames as film strips that CSS steps through, and a few drawn particles.
GitHub shows them as pictures, so nothing in them may come from outside. Motion stops for readers who ask for less of it.

Usage: python tools/github/compose.py <work folder> <output folder> [names...]
"""
import base64
import hashlib
import io
import json
import os
import pickle
import random
import shutil
import struct
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import art  # noqa: E402
import vga  # noqa: E402
from vga import (BLACK, CH, CW, EDGE, GREEN, GREEN_DARK, GREEN_DIM, GREY, ICE, ICE_DARK, NAVY, WHITE, YELLOW,  # noqa: E402
                 YELLOW_DARK, Screen)

WORK, OUT = (sys.argv[1], sys.argv[2]) if len(sys.argv) > 2 else (None, None)
ONLY = set(sys.argv[3:])
C = json.load(open(os.path.join(WORK, 'content.json'), encoding='utf8')) if WORK else {}
STRIP_Q = 68                                    # the film strips' quality: they are most of a picture's size
TICK = 0.055                                    # a tick of the robots' animations, slower than in a fight: they only wait


def colors(robot):
    return tuple(C['ROBOTS'][robot].get('colors') or art.pilot_colors(robot))


# ---- pictures inside a picture -------------------------------------------------------------------------------------

def webp(im, q=82, lossless=False):
    b = io.BytesIO()
    im.save(b, 'WEBP', quality=q, method=6, lossless=lossless, **({} if lossless else {'alpha_quality': 88}))
    return b.getvalue()


def uri(im, q=82, lossless=False):
    return 'data:image/webp;base64,' + base64.b64encode(webp(im, q, lossless)).decode()


def n(v):
    return f'{v:.2f}'.rstrip('0').rstrip('.')


def image(href, x, y, w, h, cls=''):
    return f'<image href="{href}" x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}" preserveAspectRatio="none"{f" class={chr(34)}{cls}{chr(34)}" if cls else ""}/>'


def strip(robot, move, cols, look, flip, size=1.0):
    """A robot's film strip, from the work folder's cache (recoloring the HD frames takes a while): twice as many pixels
    as it is shown with at `size`. (its file, whole width, frame width and height, x, y, [(frame, ticks)]), in the look's
    own pixels at size 1, whatever the file's."""
    size = min(1.0, size) if look == 'hd' else 1.0
    file = os.path.join(WORK, 'strips', hashlib.sha1(repr((robot, move, cols, look, flip, round(size, 3), art.made_from(), STRIP_Q)).encode()).hexdigest()[:16] + '.pickle')
    if not os.path.exists(file) and _mine(file):
        im, w, h, *rest = art.sheet(robot, move, cols, look, flip)
        full = im.width
        if look != 'hd':
            data = uri(im.resize((im.width * 5, im.height * 6), Image.NEAREST), lossless=True)
        elif size == 1:
            data = uri(im, STRIP_Q)
        else:
            # (frame by frame, each a whole number of pixels wide)
            fw, fh = max(1, round(w * size)), max(1, round(h * size))
            small = Image.new('RGBA', (fw * (full // w), fh))
            for i in range(full // w):
                small.paste(im.crop((i * w, 0, i * w + w, h)).resize((fw, fh), Image.LANCZOS), (i * fw, 0))
            data = uri(small, STRIP_Q)
        with open(file + '.part', 'wb') as f:
            pickle.dump((data, full, w, h, *rest), f)
        os.replace(file + '.part', file)
        os.unlink(file + '.lock')
    with open(file, 'rb') as f:
        return pickle.load(f)


def _mine(file):
    """Whether this process makes a strip: the first that needs it does, the others wait for it."""
    os.makedirs(os.path.dirname(file), exist_ok=True)
    try:
        os.close(os.open(file + '.lock', os.O_CREAT | os.O_EXCL))
        return True
    except FileExistsError:
        end = time.time() + 90
        while not os.path.exists(file) and time.time() < end:
            time.sleep(.05)
        return not os.path.exists(file)                  # (whoever began it never finished)


class Svg:
    """A moving picture: w x h CSS pixels."""

    def __init__(self, w, h):
        self.w, self.h, self.css, self.body, self.defs, self.id = w, h, [], [], [], 0

    def add(self, s):
        self.body.append(s)

    def actor(self, look, robot, x, foot, size=1.0, flip=False, move=art.IDLE, into=None, shadow=True, tick=TICK, cols=None):
        """A robot in its own animation, its feet at (x, foot); `size` 1: a pixel of 1994 is 2.5 x 3 CSS pixels."""
        data, full, w, h, ox, oy, frames = strip(robot, move, cols or colors(robot), look, flip, size)
        kx, ky = (CW / art.SX, CH / art.SY) if look == 'hd' else (CW, CH)
        kx, ky = kx * size, ky * size
        total = sum(t for _, t in frames)
        self.id += 1
        name = f'a{self.id}'
        at, steps = 0, []
        for f, t in frames:
            steps.append(f'{n(at / total * 100)}%{{transform:translateX({n(-f * w * kx)}px)}}')
            at += t
        self.css.append(f'@keyframes {name}{{{"".join(steps)}}}.{name}{{animation:{name} {n(total * tick)}s step-end infinite}}')
        out = []
        if shadow:
            out.append(f'<ellipse cx="{n(x)}" cy="{n(foot)}" rx="{n(w * kx * .44)}" ry="{n(9 * size)}" fill="#000" opacity=".4"/>')
        out.append(f'<svg x="{n(x + ox * kx)}" y="{n(foot + oy * ky)}" width="{n(w * kx)}" height="{n(h * ky)}" overflow="hidden">'
                   + image(data, 0, 0, full * kx, h * ky, name) + '</svg>')
        (self.body if into is None else into).extend(out)

    def particles(self, kind, look, x0, y0, x1, y1, seed=1, into=None, few=1.0):
        """What is in an arena's air, over the area; in the 1994 edition whole pixels that jump from place to place."""
        r = random.Random(seed)
        w, h = x1 - x0, y1 - y0
        hd = look == 'hd'
        out = []
        ease = (lambda k: 'linear') if hd else (lambda k: f'steps({k})')
        self.id += 1
        p = f'p{self.id}'

        def dot(x, y, s, fill, cls, dur, delay, op=1.0):
            shape = (f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(s)}"' if hd else
                     f'<rect x="{n(round(x / CW) * CW)}" y="{n(round(y / CH) * CH)}" width="{CW}" height="{n(CH)}"')
            out.append(f'{shape} fill="{fill}" opacity="{n(op)}" class="{cls}" style="animation-duration:{n(dur)}s;animation-delay:{n(-delay)}s"/>')

        if kind in ('embers', 'bubbles'):
            up = h + 20
            sway = 26 if kind == 'embers' else 10
            self.css.append(f'@keyframes {p}{{0%{{transform:translate(0,0)}}50%{{transform:translate({sway}px,{n(-up * .5)}px)}}100%{{transform:translate({n(sway * .3)}px,{n(-up)}px)}}}}'
                            f'.{p}{{animation:{p} 6s {ease(26)} infinite}}')
            for _ in range(round((20 if kind == 'embers' else 15) * few)):
                fill = r.choice(['#ffb347', '#ff7a1f', '#ffe08a']) if kind == 'embers' else r.choice(['#bff6ff', '#8fe6f5'])
                d = r.uniform(4.5, 9)
                dot(x0 + r.random() * w, y1 + 8, r.uniform(.9, 2.2 if kind == 'embers' else 3.2), fill, p, d, r.random() * d, r.uniform(.45, .95))
        elif kind == 'snow':
            self.css.append(f'@keyframes {p}{{0%{{transform:translate(0,0)}}50%{{transform:translate(-26px,{n(h * .5 + 8)}px)}}100%{{transform:translate(-14px,{n(h + 16)}px)}}}}'
                            f'.{p}{{animation:{p} 8s {ease(30)} infinite}}')
            for _ in range(round(26 * few)):
                d = r.uniform(5, 11)
                dot(x0 + r.random() * (w + 30), y0 - 6, r.uniform(.9, 2.3), '#fff', p, d, r.random() * d, r.uniform(.4, .95))
        elif kind in ('motes', 'sand'):
            dx, dy = (-60, -26) if kind == 'motes' else (-w * .5, 14)
            self.css.append(f'@keyframes {p}{{0%{{transform:translate(0,0);opacity:0}}30%,70%{{opacity:.8}}100%{{transform:translate({n(dx)}px,{n(dy)}px);opacity:0}}}}'
                            f'.{p}{{animation:{p} 9s {ease(18)} infinite}}')
            for _ in range(round(16 * few)):
                d = r.uniform(6, 12) if kind == 'motes' else r.uniform(2.5, 5)
                dot(x0 + r.random() * w * (1 if kind == 'motes' else 1.4), y0 + r.random() * h, r.uniform(.7, 1.6),
                    '#dfe8ff' if kind == 'motes' else '#ffe9a8', p, d, r.random() * d)
        elif kind == 'rain':
            self.css.append(f'@keyframes {p}{{0%{{transform:translate(0,0)}}100%{{transform:translate(-34px,{n(h + 40)}px)}}}}.{p}{{animation:{p} .8s {ease(8)} infinite}}')
            for _ in range(round(34 * few)):
                d, x = r.uniform(.6, 1.0), x0 + r.random() * (w + 40)
                out.append(f'<path d="M{n(x)} {n(y0 - 30)}l-3 22" stroke="#cfd8ff" stroke-width="{n(1 if hd else CW)}" opacity="{n(r.uniform(.2, .5))}" class="{p}" '
                           f'style="animation-duration:{n(d)}s;animation-delay:{n(-r.random() * d)}s"/>')
        elif kind == 'flashes':
            self.css.append(f'@keyframes {p}{{0%,3%,100%{{opacity:0}}1%{{opacity:1}}}}.{p}{{opacity:0;animation:{p} 7s infinite}}')
            for _ in range(round(9 * few)):
                x, y, s = x0 + w * r.uniform(.34, .97), y0 + h * r.uniform(.1, .6), r.uniform(7, 13)
                shape = (f'M{n(x)} {n(y - s)}L{n(x + 1.3)} {n(y - 1.3)}L{n(x + s)} {n(y)}L{n(x + 1.3)} {n(y + 1.3)}L{n(x)} {n(y + s)}L{n(x - 1.3)} {n(y + 1.3)}L{n(x - s)} {n(y)}L{n(x - 1.3)} {n(y - 1.3)}Z' if hd else
                         f'M{n(x)} {n(y - 6)}h{CW}v6h5v{n(CH)}h-5v6h-{CW}v-6h-5v-{n(CH)}h5z')
                out.append(f'<path d="{shape}" fill="#fff" class="{p}" style="animation-delay:{n(-r.random() * 7)}s"/>')
        if kind in ('storm', 'rain'):
            # Lightning: the whole arena lights up, twice in short order; the storm shows its bolt.
            q = p + 'l'
            self.css.append(f'@keyframes {q}{{0%,4%,8%,100%{{opacity:0}}1%{{opacity:.5}}5%{{opacity:.3}}}}.{q}{{opacity:0;animation:{q} 9s {"" if hd else "step-end "}-3s infinite}}')
            out.append(f'<rect x="{n(x0)}" y="{n(y0)}" width="{n(w)}" height="{n(h)}" fill="{"#a9c8ff" if kind == "storm" else "#ffb0f0"}" class="{q}"/>')
            if kind == 'storm':
                x, y = x0 + w * .62, y0
                pts = [(x, y)]
                while y < y0 + h * .62:
                    y += r.uniform(12, 24)
                    x += r.uniform(-20, 14)
                    pts.append((x, y))
                line = ' '.join(f'{n(a)},{n(b)}' for a, b in pts)
                out.append(f'<g class="{q}" fill="none" stroke-linejoin="bevel"><polyline points="{line}" stroke="#7fb2ff" stroke-width="7" opacity=".5"/><polyline points="{line}" stroke="#fff" stroke-width="2.5"/></g>')
        (self.body if into is None else into).extend(out)

    def save(self, file, title):
        os.makedirs(os.path.dirname(file), exist_ok=True)
        s = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n(self.w)} {n(self.h)}" width="{n(self.w)}" height="{n(self.h)}" role="img" aria-label="{title}">'
             f'<style>{"".join(self.css)}@media(prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>'
             + (f'<defs>{"".join(self.defs)}</defs>' if self.defs else '') + ''.join(self.body) + '</svg>\n')
        with open(file, 'w', encoding='utf8', newline='\n') as f:
            f.write(s)
        return len(s)


# ---- plates --------------------------------------------------------------------------------------------------------

def plate(name):
    """One of the remastered edition's plates (plates.mjs), shot at twice its size."""
    return Image.open(os.path.join(WORK, 'plates', name + '.png')).convert('RGBA')


def screen_of(w, h, k):
    """A 1994 screen that covers w x h CSS pixels, one of its own being `k` x 2.5 wide and `k` x 3 high."""
    return Screen(int(w / (CW * k) + .999), round(h / (CH * k)))


def drawn(s, k):
    """The finished 1994 screen as an element."""
    return image(uri(s.image(), lossless=True), 0, 0, s.w * CW * k, s.h * CH * k)


def window(stage, at, w, h):
    """A window of w x h of the original's pixels onto an arena in 256 colors."""
    x, y = (int(v) for v in at)
    return art.classic_arena(stage).crop((x, y, x + w, y + h))


def folder(look):
    return OUT if look == 'hd' else os.path.join(OUT, '1994')


# ---- the rounds' banners and the other pages' headers --------------------------------------------------------------

#: In CSS pixels: the picture, where the arena starts under the robots' heads, where the robot stands, and its size.
WIDE = {'w': 838, 'h': 240, 'top': 42, 'x': 690, 'foot': 258, 'k': 1.0}
PHONE = {'w': 324, 'h': 176, 'top': 34, 'x': 266, 'foot': 192, 'k': 2 / 3}
DOC = {'w': 838, 'h': 176, 'top': 42, 'x': 716, 'foot': 200, 'k': .8}


def banner(name, look, g, b):
    """An arena in a frame, a robot who stands out of it, and the lettering in front of them."""
    W, H, T, k = g['w'], g['h'], g['top'], g['k']
    s = Svg(W, H)
    s.defs.append(f'<clipPath id="s"><rect y="{T}" width="{W}" height="{H - T}"/></clipPath><clipPath id="b"><rect y="-20" width="{W}" height="{H + 20}"/></clipPath>')
    if look == 'hd':
        s.add(image(uri(plate(name + '-back'), 76), 0, 0, W, H))
    else:
        c = screen_of(W, H, k)
        t = round(T / (CH * k))
        c.picture(window(b['stage'], b['at'], c.w, c.h - t), 0, t)
        c.dither(0, t, c.w, c.h - t, (0, 0, 12), lambda u, v: 2.6 - u * 2.9 if g is DOC else 1.25 - u * (1.5 if g is PHONE else 2.1))
        c.border(0, t, c.w, c.h - t)
        s.add(drawn(c, k))
    air, cast = [], []
    s.particles(C['STAGES'][b['stage']]['fx'], look, 0, T, W, H, seed=b['seed'], into=air)
    s.add('<g clip-path="url(#s)">' + ''.join(air) + '</g>')
    for a in b['cast']:
        s.actor(look, a['robot'], g['x'] + a.get('dx', 0) * CW * k, g['foot'], k * a.get('size', 1), flip=a.get('flip', False), into=cast, shadow=False)
    s.add('<g clip-path="url(#b)">' + ''.join(cast) + '</g>')
    if look == 'hd':
        s.add(image(uri(plate(name + '-front'), 78), 0, 0, W, H))
    else:
        s.add(drawn(b['front'](g), k))
    if b.get('over'):
        b['over'](s)
    return f'{name} {look}', s.save(os.path.join(folder(look), name + '.svg'), b['alt'])


def round_banner(args):
    i, look, phone = args
    r = C['ROUNDS'][i]
    st = C['STAGES'][r['stage']]
    return banner(f'round-{r["key"]}' + ('-phone' if phone else ''), look, PHONE if phone else WIDE, {
        'stage': r['stage'], 'at': st['phone' if phone else 'at'], 'seed': i + 3, 'cast': r['cast'],
        'alt': f'Round {i + 1}: {" ".join(r["title"]).replace("&", "and").capitalize()}', 'front': lambda g: round_front(g, f'ROUND {i + 1}', r.get('short', r['title']) if phone else r['title'], st['name'], (8 - i) / 8)})


def round_front(g, tag, lines, caption, health=None):
    phone = g is PHONE
    s = screen_of(g['w'], g['h'], g['k'])
    t = round(g['top'] / (CH * g['k']))
    s.rect(0, s.h - 1, s.w, 1, EDGE)
    # The round, on a plate over the frame, and the page's health: what is left of it to read.
    s.panel(9, t - 8, len(tag) * 8 + 8, 14)
    s.text(tag, 13, t - 5, YELLOW, YELLOW_DARK)
    if health is not None:
        s.health(9 + len(tag) * 8 + 13, t - 4, 46 if phone else 100, 6, health)
    big = 3 if len(lines) == 1 and not phone else 2
    top = t + (15 if len(lines) == 1 else 12) + (2 if phone else 0)
    for j, line in enumerate(lines):
        s.text(line, 10, top + j * (18 if phone else 19), GREEN, GREEN_DARK, k=big)
    s.text(caption, 10, s.h - 10, ICE, ICE_DARK, font='small')
    return s


def bonus(args):
    """The bonus stage's banner: the way into the fight inside the README."""
    look, phone = args
    b, g = C['BONUS'], PHONE if phone else WIDE
    coin = 9 + len(b['tag']) * 8 + 8 + 5                  # (1994: where INSERT COIN's plate starts)

    def front(g):
        s = screen_of(g['w'], g['h'], g['k'])
        t = round(g['top'] / (CH * g['k']))
        s.rect(0, s.h - 1, s.w, 1, EDGE)
        s.panel(9, t - 8, len(b['tag']) * 8 + 8, 14)
        s.text(b['tag'], 13, t - 5, YELLOW, YELLOW_DARK)
        for j, line in enumerate(b['short' if phone else 'title']):
            s.text(line, 10, t + 12 + (2 if phone else 0) + j * (18 if phone else 19), GREEN, GREEN_DARK, k=2)
        # (on plates of their own: the sand behind them is as bright as they are)
        if not phone:
            s.panel(coin, t - 8, 11 * 8 + 8, 14)
        caption = b['phoneCaption' if phone else 'caption']
        s.panel(9, s.h - 15, len(caption) * 6 + 8, 11, grid=99)
        s.text(caption, 13, s.h - 13, ICE, ICE_DARK, font='small')
        return s

    def over(s):
        s.css.append('@keyframes coin{0%,62%{opacity:1}63%,100%{opacity:0}}.coin{animation:coin 1.1s step-end infinite}')
        if look == 'hd':
            pic = image(uri(plate('coin'), 90), 194, 19, 190, 38)
        else:
            c = Screen(90, 9)
            c.text('INSERT COIN', 1, 1, YELLOW, YELLOW_DARK)
            k = g['k']
            pic = image(uri(c.image(), lossless=True), (coin + 3) * CW * k, (round(g['top'] / (CH * k)) - 6) * CH * k, c.w * CW * k, c.h * CH * k)
        s.add(f'<g class="coin">{pic}</g>')
    return banner('bonus' + ('-phone' if phone else ''), look, g, {'stage': b['stage'], 'at': b['phone' if phone else 'at'], 'seed': 31, 'cast': b['phoneCast' if phone else 'cast'],
                                                                   'alt': 'Bonus stage: fight right here, on this page', 'front': front, 'over': None if phone else over})


def doc_header(args):
    i, look, phone = args
    d = C['DOCS'][i]
    if phone:
        st = C['STAGES'][d['stage']]
        return banner(f'doc-{d["key"]}-phone', look, PHONE, {'stage': d['stage'], 'at': st['phone'], 'seed': i + 20, 'cast': [{'robot': d['robot'], 'size': d.get('size', 1)}],
                                                             'alt': d['title'].capitalize(), 'front': lambda g: round_front(g, 'ONE MUST FALL 2097', d['short'], st['name'])})
    x, y = C['STAGES'][d['stage']]['at']

    def front(g):
        s = screen_of(g['w'], g['h'], g['k'])
        t = round(g['top'] / (CH * g['k']))
        tag = 'ONE MUST FALL 2097 REMASTERED'
        s.panel(12, t - 6, len(tag) * 6 + 8, 11, grid=99)
        s.text(tag, 16, t - 3, YELLOW, YELLOW_DARK, font='small')
        s.text(d['title'], 13, t + 10, GREEN, GREEN_DARK, k=2)
        words, lines = d['line'].upper().split(), ['']
        for w in words:
            if len(lines[-1]) + len(w) + 1 > 41:
                lines.append('')
            lines[-1] = f'{lines[-1]} {w}'.strip()
        for j, line in enumerate(lines):
            s.text(line, 13, s.h - 9 - 9 * (len(lines) - j) + 5, ICE, ICE_DARK, font='small')
        return s
    return banner(f'doc-{d["key"]}', look, DOC, {'stage': d['stage'], 'at': [x, y + (14 if look == 'hd' else 20)], 'seed': i + 20,
                                                'cast': [{'robot': d['robot'], 'size': d.get('size', 1)}], 'alt': d['title'].capitalize(), 'front': front})


# ---- the title picture ---------------------------------------------------------------------------------------------

HERO = {'': {'w': 838, 'h': 480, 'top': 52, 'k': 1.0, 'left': 104, 'right': 736, 'foot': 450, 'stage': [120.4, 57.3], 'slant': 34, 'key': 399},
        '-phone': {'w': 324, 'h': 392, 'top': 36, 'k': 2 / 3, 'left': 56, 'right': 268, 'foot': 374, 'stage': [190.8, 22], 'slant': 20, 'key': 328}}


def hero(suffix):
    """The Desert at sunset, two robots, and the F2 key: a line sweeps over everything and turns 1994 into the remaster."""
    g = HERO[suffix]
    W, H, T, k, sl = g['w'], g['h'], g['top'], g['k'], g['slant']
    cw, ch = CW * k, CH * k
    vx, vy = g['stage']
    s = Svg(W, H)
    mid = W / 2
    s.defs.append(f'<clipPath id="s"><rect y="{T}" width="{W}" height="{H - T}" rx="8"/></clipPath>'
                  f'<clipPath id="v"><path class="w" d="M{n(mid + sl)} 0H{3 * W}V{H}H{n(mid - sl)}Z"/></clipPath>')
    # Half and half; F2: the remaster; F2: 1994; F2: half and half again.
    off = mid + sl + 14
    s.css.append(f'.w{{animation:w 15s cubic-bezier(.65,0,.2,1) infinite}}@keyframes w{{0%,12%{{transform:translateX(0)}}21%,50%{{transform:translateX({n(-off)}px)}}62%,84%{{transform:translateX({n(off)}px)}}93%,100%{{transform:translateX(0)}}}}'
                 '.k{animation:k 15s infinite}@keyframes k{0%,10%,13%,48%,51.5%,82%,85.5%,100%{transform:translateY(0)}11%,12%,49%,50.5%,83%,84.5%{transform:translateY(5px)}}'
                 '.o{animation:o 15s infinite}@keyframes o{0%,12%,53%,100%{opacity:1}18%,49%{opacity:.3}}.n{animation:n 15s infinite}@keyframes n{0%,53%,88%,100%{opacity:1}60%,83%{opacity:.3}}'
                 '.e{animation:e 3.2s ease-in-out infinite}@keyframes e{0%,100%{opacity:.25}50%{opacity:.95}}')
    ex, ew, eh = (W - 153 * cw) / 2, 153 * cw, 95 * ch
    x0, y0 = int(vx), int(vy)
    nw, nh = int(W / cw + 2), 200 - y0
    old = art.classic_arena(4).crop((x0, y0, x0 + nw, 200))
    left = [f'<g clip-path="url(#s)">{image(uri(old.resize((nw * 5, nh * 6), Image.NEAREST), lossless=True), (x0 - vx) * cw, T + (y0 - vy) * ch, nw * cw, nh * ch)}</g>']
    em = art.scene_sprite('MELEE', 5, 1, 'vga')
    left.append(image(uri(em.resize((em.width * 5, em.height * 6), Image.NEAREST), lossless=True), ex, 0, ew, eh))
    s.actor('vga', 0, g['left'], g['foot'], k, into=left)
    s.actor('vga', 5, g['right'], g['foot'], k, flip=True, into=left)
    s.add('<g>' + ''.join(left) + '</g>')
    new = art.hd_arena(4).crop((round(vx * 5), round(vy * 6), round((vx + W / cw) * 5), 1200))
    right = [f'<g clip-path="url(#s)">{image(uri(new, 82), 0, T, W, H - T)}']
    s.particles('sand', 'hd', 0, T + (H - T) * .3, W, H, seed=5, into=right)
    right.append('</g>' + image(uri(art.scene_sprite('MELEE', 5, 1, 'hd'), 86), ex, 0, ew, eh))
    for x in (62.4, 91.6):                               # the emblem's eyes
        right.append(f'<path class="e" d="M{n(ex + (x - 4.5) * cw)} {n(15.5 * ch)}h{n(9 * cw)}l{n(-4.5 * cw)} {n(12.5 * ch)}z" fill="#7dff5a"/>')
    s.actor('hd', 0, g['left'], g['foot'], k, into=right)
    s.actor('hd', 5, g['right'], g['foot'], k, flip=True, into=right)
    s.add('<g clip-path="url(#v)">' + ''.join(right) + '</g>')
    line = f'M{n(mid + sl)} 0L{n(mid - sl)} {H}'
    s.add(f'<g class="w"><path d="{line}" stroke="#8fdcff" stroke-width="12" opacity=".3"/><path d="{line}" stroke="#fff" stroke-width="2.5"/></g>')
    key = plate('key' + suffix)
    kw, kh = key.width / 2, key.height / 2
    s.add(f'<g class="k">{image(uri(key, 92), mid - kw / 2, g["key"], kw, kh)}</g>')
    for name, cls, side in (('year-old', 'o', -1), ('year-now', 'n', 1)):
        y = plate(name + suffix)
        yw, yh = y.width / 2, y.height / 2
        s.add(image(uri(y, 92), mid + side * (kw / 2 + 9) - (yw if side < 0 else 0), g['key'] + kh / 2 - yh / 2 - 2, yw, yh, cls))
    return f'hero{suffix}', s.save(os.path.join(OUT, f'hero{suffix}.svg'), 'One Must Fall 2097 Remastered')


def social(_):
    """The repository's picture where its link is shared (1280 x 640, GitHub's own size): the title picture, held still."""
    W, H, cw, ch = 1280, 640, 4, 4.8                      # (one of 1994's pixels)
    x0, y0, slant = 119, 63, 42
    halves = []
    for look in ('vga', 'hd'):
        hd = look == 'hd'
        sx, sy = (art.SX, art.SY) if hd else (1, 1)
        soft = Image.LANCZOS if hd else Image.NEAREST
        arena = art.hd_arena(4) if hd else art.classic_arena(4)
        im = arena.crop((x0 * sx, y0 * sy, (x0 + W // cw) * sx, 200 * sy)).resize((W, round((200 - y0) * ch)), soft).crop((0, 0, W, H)).convert('RGBA')
        emblem = art.scene_sprite('MELEE', 5, 1, look)
        ew, eh = round(153 * cw * .84), round(95 * ch * .84)
        emblem = emblem.resize((ew, eh), soft)
        im.alpha_composite(emblem, ((W - ew) // 2, 14))
        for robot, x, flip in ((0, 172, False), (5, W - 172, True)):
            frame, ox, oy = (art.hd_frame if hd else art.classic_frame)(robot, art.IDLE, 0, colors(robot))
            w, h = round(frame.width * cw / sx), round(frame.height * ch / sy)
            left = ox * cw / sx
            frame = (frame.transpose(Image.FLIP_LEFT_RIGHT) if flip else frame).resize((w, h), soft)
            im.alpha_composite(frame, (round(x + (-left - w if flip else left)), round(574 + oy * ch / sy)))
        halves.append(im)
    over = Image.new('L', (W, H), 0)
    ImageDraw.Draw(over).polygon([(W // 2 + slant, 0), (W, 0), (W, H), (W // 2 - slant, H)], fill=255)
    im = Image.composite(halves[1], halves[0], over)
    big = Image.new('RGBA', (W * 2, H * 2))
    line = [(W + slant * 2, 0), (W - slant * 2, H * 2)]
    ImageDraw.Draw(big).line(line, fill=(143, 220, 255, 80), width=32)
    im.alpha_composite(big.resize((W, H), Image.LANCZOS))
    big = Image.new('RGBA', (W * 2, H * 2))
    ImageDraw.Draw(big).line(line, fill=(255, 255, 255, 255), width=8)
    im.alpha_composite(big.resize((W, H), Image.LANCZOS))
    foot = plate('social')
    key = plate('key')
    kx, ky = (W - key.width) // 2, H - foot.height - key.height - 6
    im.alpha_composite(foot, (0, H - foot.height))
    im.alpha_composite(key, (kx, ky))
    for name, side in (('year-old', -1), ('year-now', 1)):
        y = plate(name)
        im.alpha_composite(y, (W // 2 + side * (key.width // 2 + 16) - (y.width if side < 0 else 0), ky + (key.height - y.height) // 2 - 6))
    file = os.path.join(OUT, 'social-preview.jpg')
    im.convert('RGB').save(file, quality=90, optimize=True)
    return 'social', os.path.getsize(file)


# ---- the buttons, the stage select, the robots, the end ------------------------------------------------------------

def button(args):
    i, look = args
    b = C['BUTTONS'][i]
    name, W, H = f'btn-{b["key"]}', 412, 92
    s = Svg(W, H)
    if look == 'hd':
        s.css.append('.g{animation:g 5s ease-in infinite}@keyframes g{0%,60%{transform:translateX(-160px) skewX(-20deg)}80%,100%{transform:translateX(520px) skewX(-20deg)}}')
        s.defs.append('<clipPath id="f"><path d="M18 4H408V70L394 84H4V18Z"/></clipPath>')
        s.add(image(uri(plate(name), 92), 0, 0, W, H))
        s.add(f'<g clip-path="url(#f)"><rect class="g" width="70" height="{H}" fill="#fff" opacity=".28" style="animation-delay:{-2.5 * i}s"/></g>')
    else:
        k = .8
        c = screen_of(W, H, k)
        play = b['key'] == 'play'
        c.panel(0, 0, c.w, c.h, edge=YELLOW if play else EDGE)
        x = (c.w - 24 - len(b['label']) * 16) // 2
        ink, dark = (YELLOW, YELLOW_DARK) if play else (GREEN, GREEN_DARK)
        for j in range(9):                               # an arrow of pixels: to the right, or down into its tray
            if play:
                c.rect(x + j, 7 + j // 2 + j % 2, 1, 17 - 2 * (j // 2 + j % 2), ink)
            elif j < 6:
                c.rect(x + j - 1, 14 + j, 13 - 2 * j, 1, ink)
        if not play:
            c.rect(x + 3, 7, 5, 8, ink)
            c.rect(x - 2, 22, 15, 2, ink)
        c.text(b['label'], x + 24, 7, ink, dark, k=2)
        c.text(b['sub'].upper(), c.w // 2, c.h - 10, ICE, ICE_DARK, font='small', align='center')
        s.add(drawn(c, k))
        if play:
            s.css.append('.b{animation:b 1.2s step-end infinite}@keyframes b{0%{opacity:0}50%{opacity:1}}')
            s.add(f'<rect class="b" x="1" y="1.2" width="{W - 2}" height="{n(c.h * CH * k - 2.4)}" fill="none" stroke="#fff" stroke-width="2.2"/>')
    return f'{name} {look}', s.save(os.path.join(folder(look), name + '.svg'), f'{b["label"].capitalize()}: {b["sub"]}')


def tile(args):
    """A round on the stage select: its arena and its robot."""
    i, look = args
    r = C['ROUNDS'][i]
    name, W, H, k = f'tile-{r["key"]}', 204, 132, .8
    s = Svg(W, H)
    s.defs.append(f'<clipPath id="b"><rect width="{W}" height="{H}"/></clipPath>')
    if look == 'hd':
        s.add(image(uri(plate(name + '-back'), 82), 0, 0, W, H))
    else:
        c = screen_of(W, H, k)
        x, y = C['STAGES'][r['stage']]['tile']
        c.picture(window(r['stage'], (x + 10, y + 8), c.w, c.h), 0, 0)
        s.add(drawn(c, k))
    cast = []
    for a in r['cast'][-1:]:
        s.actor(look, a['robot'], 134, 192, k, into=cast, shadow=False)
    s.add('<g clip-path="url(#b)">' + ''.join(cast) + '</g>')
    if look == 'hd':
        s.add(image(uri(plate(name + '-front'), 80), 0, 0, W, H))
    else:
        c = screen_of(W, H, k)
        c.rect(0, c.h - 14, c.w, 14, NAVY)
        c.rect(0, c.h - 14, c.w, 1, EDGE)
        c.border(0, 0, c.w, c.h)
        c.text(r['nav'], c.w // 2 + 1, c.h - 11, GREEN, GREEN_DARK, align='center')
        c.panel(0, 0, 14, 13, grid=99)
        c.text(str(i + 1), 4, 3, YELLOW, YELLOW_DARK)
        s.add(drawn(c, k))
    return f'{name} {look}', s.save(os.path.join(folder(look), name + '.svg'), f'Round {i + 1}: {r["nav"].capitalize()}')


def bot(args):
    """A robot as on the pilot select."""
    i, look = args
    r = C['ROBOTS'][i]
    name, W, H, k = f'robot-{r["name"].lower()}', 134, 186, .6
    s = Svg(W, H)
    s.defs.append(f'<clipPath id="b"><rect width="{W}" height="{H}"/></clipPath>')
    if look == 'hd':
        s.add(image(uri(plate(name + '-back'), 76), 0, 0, W, H))
    else:
        c = screen_of(W, H, k)
        c.panel(0, 0, c.w, c.h)
        s.add(drawn(c, k))
    cast = []
    s.actor(look, i, W / 2 + r.get('dx', 0), 146 + r.get('dy', 0), k * r.get('size', 1), into=cast)
    s.add('<g clip-path="url(#b)">' + ''.join(cast) + '</g>')
    if look == 'hd':
        s.add(image(uri(plate(name + '-front'), 80), 0, 0, W, H))
    else:
        c = screen_of(W, H, k)
        c.rect(0, c.h - 24, c.w, 24, NAVY)
        c.rect(0, c.h - 24, c.w, 1, EDGE)
        c.border(0, 0, c.w, c.h)
        c.text(r['name'], c.w // 2 + 1, c.h - 21, GREEN, GREEN_DARK, align='center')
        c.text(r['pilot'], c.w // 2 + 1, c.h - 10, ICE, ICE_DARK, font='small', align='center')
        s.add(drawn(c, k))
    return f'{name} {look}', s.save(os.path.join(folder(look), name + '.svg'), r['name'].capitalize())


def pilot(args):
    """A pilot's portrait, in the light of their robot's color."""
    i, look = args
    W, H, k = 84, 92, .5
    s = Svg(W, H)
    face = art.scene_sprite('VS', 4, i, look)
    w, h = (v * c * k / a for v, c, a in zip(face.size, (CW, CH), (art.SX, art.SY) if look == 'hd' else (1, 1)))
    big = min(1, (H + 6) / h)                              # (Kreissack's is larger, and goes down to his collar)
    w, h = w * big, h * big
    x, y = (W - w) / 2, max(H - h, 5)
    if look == 'hd':
        back = plate(f'robot-{C["ROBOTS"][i]["name"].lower()}-back')
        at = (back.width - W * 2) // 2
        s.add(image(uri(back.convert('RGB').crop((at, 40, at + W * 2, 40 + H * 2)), 76), 0, 0, W, H))
        s.add(image(uri(face.resize((round(w * 2), round(h * 2)), Image.LANCZOS), 84), x, y, w, h))
        s.add(f'<rect x=".75" y=".75" width="{W - 1.5}" height="{H - 1.5}" fill="none" stroke="{C["ROBOTS"][i]["glow"]}" stroke-width="1.5"/>')
    else:
        c = screen_of(W, H, k)
        c.panel(0, 0, c.w, c.h)
        if big < 1:
            face = face.resize((round(face.width * big), round(face.height * big)), Image.NEAREST)
        c.picture(face, (c.w - face.width) // 2, max(c.h - face.height, 3))
        c.border(0, 0, c.w, c.h)
        s.add(drawn(c, k))
    return f'pilot-{i} {look}', s.save(os.path.join(folder(look), f'pilot-{i}.svg'), art.facts()['lang'][20 + i].strip())


#: On a line, and (on a phone, beside the portrait) in three rows. For each: the size, and where the names and bars start.
STATS = {'': (552, 18, ((0, 0), (174, 0), (364, 0)), (52, 244, 452)), '-phone': (190, 66, ((0, 0), (0, 22), (0, 44)), (89, 89, 89))}


def stats(args):
    """A pilot's power, agility and endurance, as bars like the pilot select's (they go from 1 to 20)."""
    i, look, suffix = args
    p = art.facts()['pilots'][i]
    W, H, names, bars = STATS[suffix]
    k = .6
    s = Svg(W, H)
    values = [(name, p[name]) for name in ('power', 'agility', 'endurance')]
    if look == 'hd':
        s.defs.append('<linearGradient id="g" x2="0" y2="1"><stop stop-color="#a6ffb8"/><stop offset=".45" stop-color="#2fe060"/><stop offset="1" stop-color="#0a7a34"/></linearGradient>')
        s.add(image(uri(plate('stats' + suffix), 88), 0, 0, W, H))
        for (_, v), (_, y), x in zip(values, names, bars):
            y += 6 if suffix else 4
            s.add(f'<rect x="{x - .5}" y="{y + .5}" width="100" height="9" fill="#06120f" stroke="#2b6a4a"/><rect x="{x + 1}" y="{y + 2}" width="{n(v / 20 * 97)}" height="6" fill="url(#g)"/>')
    else:
        c = screen_of(W, H, k)
        for (name, v), (x, y), at in zip(values, names, bars):
            x, y, at, w = round(x / (CW * k)), round(y / (CH * k)) + (3 if suffix else 2), round(at / (CW * k)), 66
            c.text(name.upper(), x + 1, y, (0, 120, 60), None, font='small')
            c.rect(at, y - 1, w, 7, (0, 68, 0))
            c.rect(at + 1, y, w - 2, 5, BLACK)
            c.rect(at + 1, y, round((w - 2) * v / 20), 5, GREEN_DIM)
            c.rect(at + 1, y, round((w - 2) * v / 20), 1, GREEN)
        s.add(drawn(c, k))
    return f'stats-{i}{suffix} {look}', s.save(os.path.join(folder(look), f'stats-{i}{suffix}.svg'), ', '.join(f'{name} {v}' for name, v in values).capitalize() + ', of 20')


def ending(args):
    """CONTINUE? and its countdown."""
    look, suffix = args
    e = C['CONTINUE']
    phone = bool(suffix)
    W, H, k = (324, 230, 2 / 3) if phone else (838, 250, 1.0)
    s = Svg(W, H)
    st = C['STAGES'][e['stage']]
    s.defs.append(f'<clipPath id="b"><rect width="{W}" height="{H}"/></clipPath>')
    if look == 'hd':
        s.add(image(uri(plate(f'continue{suffix}-back'), 84), 0, 0, W, H))
    else:
        c = screen_of(W, H, k)
        c.picture(window(e['stage'], st['phone' if phone else 'at'], c.w, c.h), 0, 0)
        c.dither(0, 0, c.w, c.h, (0, 0, 12), lambda u, v: .62 + abs(v - .5) * .5)
        s.add(drawn(c, k))
    cast = []
    s.particles(st['fx'], look, 0, H * .3, W, H, seed=9, into=cast)
    foot = H + 22 * k
    s.actor(look, e['left'], 44 if phone else 122, foot, k, into=cast, shadow=False)
    s.actor(look, e['right'], W - (44 if phone else 122), foot, k, flip=True, into=cast, shadow=False)
    s.add('<g clip-path="url(#b)">' + ''.join(cast) + '</g>')
    # The countdown: ten digits, a second each.
    d, dy = (86, 66) if phone else (106, 104)
    s.css.append('.d{opacity:0;animation:d 10s step-end infinite}@keyframes d{0%{opacity:1}10%,100%{opacity:0}}@media(prefers-reduced-motion:reduce){.d0{opacity:1}}')
    for i in range(10):
        v = 9 - i
        if look == 'hd':
            pic = image(uri(plate(f'digit-{v}').resize((d * 2, d * 2), Image.LANCZOS), 88), W / 2 - d / 2, dy, d, d)
        else:
            q = 5 if phone else 4
            g = Screen(8 * q + 2, 8 * q + 2)
            g.text(str(v), 1, 1, YELLOW, YELLOW_DARK, k=q)
            pic = image(uri(g.image(), lossless=True), W / 2 - g.w * CW * k / 2 + 2, dy + 2, g.w * CW * k, g.h * CH * k)
        s.add(f'<g class="d d{i}" style="animation-delay:{i - 10 if i else 0}s">{pic}</g>')
    if look == 'hd':
        s.add(image(uri(plate(f'continue{suffix}-front'), 88), 0, 0, W, H))
    else:
        c = screen_of(W, H, k)
        c.border(0, 0, c.w, c.h)
        c.text('CONTINUE?', c.w // 2, 9 if phone else 11, GREEN, GREEN_DARK, k=2, align='center')
        c.text(e['line'], c.w // 2, c.h - 11, YELLOW, YELLOW_DARK, font='small', align='center')
        s.add(drawn(c, k))
    return f'continue{suffix} {look}', s.save(os.path.join(folder(look), f'continue{suffix}.svg'), 'Continue? Play One Must Fall 2097 in your browser')


# ---- the feature cards: footage in a frame -------------------------------------------------------------------------
# The footage is not in the repository (1280 x 720 frames, 12 a second, taken of the paused game step by step, each in
# both looks: <take>/0000.jpg ... and <take>_c/...): without it the cards stay as they are.

FOOTAGE = os.environ.get('OMF_GITHUB_FOOTAGE') or os.path.join(art.ROOT, '.captures', 'readme4')
FPS = 12
CARD_W, CARD_H, CARD_WINDOW = 412, 318, 232              # as shown; the pictures are twice as large


def frames_of(take, look):
    """A take's frames in one of the looks (a take without classic frames is the same in both)."""
    d = os.path.join(FOOTAGE, take + ('' if look == 'hd' else '_c'))
    d = d if os.path.isdir(d) else os.path.join(FOOTAGE, take)
    return [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith('.jpg')] if os.path.isdir(d) else []


def shrink(file, w, h, box=None, soft=.75):
    """A frame (or the part of it in `box`) at w x h: a little soft, which halves an animation's size."""
    im = Image.open(file).convert('RGB').resize((round(w * soft), round(h * soft)), Image.LANCZOS, box=box)
    return im if soft == 1 else im.resize((w, h), Image.BICUBIC)


def pixels(files, size, box=(0, 0, 1280, 720), own=(427, 200), count=200):
    """Classic frames (or the part of them in `box`) in the original's own pixels, `own` of them, and its colors: without
    the footage's noise an animation of them is sharp, and smaller lossless than any other way."""
    small = [Image.open(f).convert('RGB').resize(own, Image.BOX, box=box) for f in files]
    look = small[::max(1, len(small) // 6)]
    sheet = Image.new('RGB', (own[0], own[1] * len(look)))
    for i, im in enumerate(look):
        sheet.paste(im, (0, i * own[1]))
    colors_ = sheet.quantize(count, Image.Quantize.MEDIANCUT, kmeans=2, dither=Image.Dither.NONE)
    return [im.quantize(palette=colors_, dither=Image.Dither.NONE).convert('RGB').resize(size, Image.NEAREST) for im in small]


def animation(file, out, ms, q=42, lossless=False):
    """An animated WebP; `lossless`: that or lossy, whichever is smaller."""
    os.makedirs(os.path.dirname(file), exist_ok=True)
    if len(out) == 1:
        out[0].save(file, 'WEBP', quality=84, method=6)
        return os.path.getsize(file)
    best = film(out, ms, q)
    if lossless:
        b = io.BytesIO()
        out[0].save(b, 'WEBP', save_all=True, append_images=out[1:], duration=ms, loop=0, method=4, kmin=2000, kmax=4000, lossless=True, quality=60)
        best = min(best, b.getvalue(), key=len)
    with open(file, 'wb') as f:
        f.write(best)
    return len(best)


def film(frames, ms, q, block=16, change=8, spark=70, sparks=6):
    """An animated WebP, lossy. libwebp's own animations leave a pixel alone until it changes by a dozen levels at once,
    so a fading flash stays behind as gray blocks, or ask for a key frame every few pictures, which costs a third more.
    Here a block is drawn again as soon as it differs from what was last sent of it: by `change` levels on average over
    4x4 pixels (by fewer in the dark, where less is seen), or by `spark` in some single ones."""
    w, h = frames[0].size
    H, W = -(-h // block), -(-w // block)
    times = ms if isinstance(ms, (list, tuple)) else [ms] * len(frames)
    parts, sent = [], None
    for im, t in zip(frames, times):
        now = np.asarray(im.convert('RGB')).astype(np.int16)
        if sent is None:
            sent = now.copy()
            parts.append([0, 0, w, h, t, still(im.convert('RGB'), q)])
            continue
        def cells(a):
            return a.reshape(H * 4, block // 4, W * 4, block // 4, 3).mean((1, 3))
        edge = ((0, H * block - h), (0, W * block - w), (0, 0))
        d = np.pad(now - sent, edge)
        light = cells(np.pad(np.maximum(now, sent), edge, mode='edge')).max(2)
        fine = np.abs(cells(d)).max(2) / np.clip(light / 96, .3, 1)
        new = fine.reshape(H, 4, W, 4).max((1, 3)) > change
        new |= (np.abs(d).max(2).reshape(H, block, W, block) > spark).sum((1, 3)) >= sparks
        if not new.any():
            parts[-1][4] += t
            continue
        ys, xs = np.where(new.any(1))[0] * block, np.where(new.any(0))[0] * block
        x0, y0, x1, y1 = xs[0], ys[0], min(w, xs[-1] + block), min(h, ys[-1] + block)
        mask = np.repeat(np.repeat(new, block, 0), block, 1)[y0:y1, x0:x1]
        area = now[y0:y1, x0:x1]
        sent[y0:y1, x0:x1][mask] = area[mask]
        if mask.all():
            data = still(Image.fromarray(area.astype(np.uint8), 'RGB'), q)
        else:
            data = still(Image.fromarray(np.dstack([around(area, mask), mask.astype(np.uint8) * 255]), 'RGBA'), q)
        parts.append([x0, y0, x1 - x0, y1 - y0, t, data])
    body = chunk(b'VP8X', bytes([0x12, 0, 0, 0]) + u24(w - 1) + u24(h - 1)) + chunk(b'ANIM', bytes(6))
    for x, y, a, b, t, data in parts:
        body += chunk(b'ANMF', u24(x // 2) + u24(y // 2) + u24(a - 1) + u24(b - 1) + u24(round(t)) + bytes(1) + data)
    return b'RIFF' + struct.pack('<I', len(body) + 4) + b'WEBP' + body


def u24(v):
    return struct.pack('<I', int(v))[:3]


def chunk(tag, data):
    return tag + struct.pack('<I', len(data)) + data + bytes(len(data) & 1)


def still(im, q):
    """A picture's chunks of pixels, as an animation's frame holds them."""
    b = io.BytesIO()
    im.save(b, 'WEBP', quality=q, method=4, exact=True)
    d, at, out = b.getvalue(), 12, b''
    while at < len(d):
        end = at + 8 + struct.unpack('<I', d[at + 4:at + 8])[0]
        end += end & 1
        if d[at:at + 4] in (b'ALPH', b'VP8 ', b'VP8L'):
            out += d[at:end]
        at = end
    return out


def around(rgb, mask, radii=(12, 4, 1)):
    """The picture with everything outside the mask a smooth continuation of what is in it: the encoder mixes neighbors,
    and a hard edge there would show as a line."""
    out, todo = rgb.astype(np.float32), ~mask
    out[todo] = rgb[mask].mean(0)
    layers = np.dstack([rgb * mask[..., None], mask * 255]).astype(np.int32)
    for r in radii:
        k = 2 * r + 1
        s = np.pad(layers, ((r + 1, r), (r + 1, r), (0, 0)), 'edge').cumsum(0, dtype=np.int32).cumsum(1, dtype=np.int32)
        s = s[k:, k:] - s[:-k, k:] - s[k:, :-k] + s[:-k, :-k]
        ok = todo & (s[..., 3] > 0)
        out[ok] = s[ok][:, :3] * 255 / s[ok][:, 3:]
    return out.clip(0, 255).astype(np.uint8)


#: GitHub's dark page. The clips' cut corners have its color: transparent ones would make them a fifth larger.
CANVAS = (13, 17, 23)


def flat(im, mask):
    return Image.composite(im.convert('RGB'), Image.new('RGB', im.size, CANVAS), mask)


def card_plate(card, look):
    """A card without its footage: (picture, the footage's place shows through)."""
    size = (CARD_W * 2, CARD_H * 2)
    if look == 'hd':
        return plate(f'card-{card["key"]}').resize(size, Image.LANCZOS)
    k = .6
    s = Screen(275, 177)
    t = 129
    s.panel(0, t, s.w, s.h - t, grid=99)
    s.text(card['title'], 9, t + 6, GREEN, GREEN_DARK, k=2, drop=.5)
    lines = ['']
    for w in card['line'].upper().split():
        if len(lines[-1]) + len(w) + 1 > 43:
            lines.append('')
        lines[-1] = f'{lines[-1]} {w}'.strip()
    for j, line in enumerate(lines[:3]):
        s.text(line, 9, t + 25 + 8 * j - (3 if len(lines) > 2 else 0), ICE, ICE_DARK, font='small')
    if card.get('door'):
        x, y = s.w - 53, t + 6
        s.panel(x, y, 46, 14, grid=99, edge=YELLOW)
        for j in range(4):
            s.rect(x + 5 + j, y + 4 + j, 1, 7 - 2 * j, YELLOW)
        s.text('PLAY', x + 12, y + 4, YELLOW, None)
    s.border(0, 0, s.w, s.h)
    assert k * CW * s.w >= CARD_W
    return s.image().resize(size, Image.LANCZOS)


LANGUAGES = ('en', 'de', 'ja', 'es', 'ar', 'ko', 'fr', 'ru', 'hi', 'pt', 'zh', 'da', 'bn', 'sv')


def card(args):
    i, look = args
    c = C['CARDS'][i]
    W, H, V = CARD_W * 2, CARD_H * 2, CARD_WINDOW * 2
    ms, box = round(1000 / FPS), None
    if c['take'] == 'lang':
        files, ms, box = [f for code in LANGUAGES for f in frames_of('lang_' + code, look)[:1]], 900, (560, 0, 1280, 405)
    else:
        files = frames_of(c['take'], look)
    if not files:
        return f'card-{c["key"]} {look} (no footage: left as it is)', 0
    top = card_plate(c, look)
    # (1994: the footage in its own pixels, except the languages' text, which is sharper than that)
    own = look != 'hd' and len(files) > 1 and ms < 200 and c['key'] != 'lan'
    # (where everything moves at once, a little softer: no card may weigh much more than the others)
    for q, soft in ((42, .75), (36, .68), (31, .62)):
        if own:
            shots = pixels(files, (W, V))
        elif c['key'] == 'lan':
            # (the same moment on two computers, one in each look)
            shots = [monitors(shrink(a, 380, 214, soft=1), shrink(b, 380, 214, soft=1), look) for a, b in zip(frames_of(c['take'], 'hd')[:36], frames_of(c['take'], 'vga'))]
        else:
            shots = [shrink(f, W, V, box, 1 if ms > 200 else soft) for f in files]
        out = []
        for shot in shots:
            im = Image.new('RGBA', (W, H), (5, 7, 24, 255))
            im.paste(shot, (0, 0))
            im.alpha_composite(top)
            out.append(flat(im, corners(W, H, 28)) if look == 'hd' else im.convert('RGB'))
        size = animation(os.path.join(folder(look), f'card-{c["key"]}.webp'), out, ms, q, lossless=own)
        if size < 560 * 1024:
            break
    return f'card-{c["key"]} {look}', size


def corners(w, h, n_):
    """The frame with two cut corners, as an alpha channel."""
    m = Image.new('L', (w * 2, h * 2), 0)
    n2 = n_ * 2
    ImageDraw.Draw(m).polygon([(n2, 0), (w * 2, 0), (w * 2, h * 2 - n2), (w * 2 - n2, h * 2), (0, h * 2), (0, n2)], fill=255)
    return m.resize((w, h), Image.LANCZOS)


def monitors(a, b, look):
    """Two screens beside each other, joined by a cable."""
    im = Image.new('RGB', (CARD_W * 2, CARD_WINDOW * 2), (7, 10, 34))
    d = ImageDraw.Draw(im)
    for x in range(0, im.width, 26):
        d.line([(x, 0), (x, im.height)], fill=(14, 20, 62))
    for y in range(0, im.height, 26):
        d.line([(0, y), (im.width, y)], fill=(14, 20, 62))
    y = 96
    d.line([(206, y + 250), (206, y + 316), (618, y + 316), (618, y + 250)], fill=(80, 255, 120), width=6)
    for x, p, light in ((16, a, (255, 180, 60)), (428, b, (85, 255, 85))):
        d.rounded_rectangle([x - 8, y - 8, x + 388, y + 230], 8 if look == 'hd' else 0, fill=(24, 28, 46), outline=(110, 122, 170), width=3)
        im.paste(p, (x, y))
        d.rectangle([x + 150, y + 232, x + 230, y + 256], fill=(40, 46, 74))
        d.rectangle([x + 100, y + 256, x + 280, y + 266], fill=(70, 80, 120))
        d.rectangle([x + 366, y + 220, x + 374, y + 225], fill=light)
    return im


# ---- the wide clips ------------------------------------------------------------------------------------------------

#: F2 in a real fight: from which of its frames on it is in which look.
F2_CUTS = [(0, 'hd'), (14, 'vga'), (28, 'hd'), (40, 'vga'), (51, 'hd')]


def clip_f2(_):
    W, H = 1048, 590                                      # (a quarter larger than shown)
    hd, old = frames_of('f2', 'hd'), frames_of('f2', 'vga')
    if not hd:
        return 'f2 (no footage: left as it is)', 0
    size = (650, 105)
    keys = {(look, down): plate(f'switch-{"now" if look == "hd" else "old"}{down}').resize(size, Image.LANCZOS) for look in LOOKS for down in ('', '-down')}
    frame = plate('frame-f2').resize((W, H), Image.LANCZOS)
    out = []
    for i in range(min(len(hd), 76)):
        at, look = [c for c in F2_CUTS if c[0] <= i][-1]
        im = Image.open((hd if look == 'hd' else old)[i]).convert('RGB').resize((W, H), Image.LANCZOS).convert('RGBA')
        im.alpha_composite(keys[look, '-down' if at and i - at < 2 else ''], ((W - size[0]) // 2, H - size[1] - 15))
        im.alpha_composite(frame)
        out.append(im.convert('RGB'))
    return 'f2', animation(os.path.join(OUT, 'f2.webp'), out, round(1000 / FPS), 38)


def clip_effects(suffix):
    """Four slanted windows onto fights, an effect each (on phones two by two, straight)."""
    phone = bool(suffix)
    k = 2 if phone else 1.5
    w, h = (324, 324) if phone else (838, 300)
    W, H = round(w * k), round(h * k)
    takes = [frames_of(e['take'], 'hd') for e in C['EFFECTS']]
    if not all(takes):
        return f'effects{suffix} (no footage: left as it is)', 0
    cells = []
    for i in range(4):
        if phone:
            x, y, cw, ch = (i % 2) * 163, (i // 2) * 163, 161, 161
            cells.append(((x, y, cw, ch), [(x, y), (x + cw, y), (x + cw, y + ch), (x, y + ch)]))
        else:
            x0, x1, s_ = i * w / 4, (i + 1) * w / 4, 26
            a, b = (0 if i == 0 else x0 + s_), (w if i == 3 else x1 + s_ - 4)
            c, d = (w if i == 3 else x1 - s_ - 4), (0 if i == 0 else x0 - s_)
            cells.append(((min(a, d), 0, max(b, c) - min(a, d), h), [(a, 0), (b, 0), (c, h), (d, h)]))
    masks = []
    for _, poly in cells:
        m = Image.new('L', (W * 2, H * 2), 0)
        ImageDraw.Draw(m).polygon([(x * k * 2, y * k * 2) for x, y in poly], fill=255)
        masks.append(m.resize((W, H), Image.LANCZOS))
    names = [plate(f'effect-{i}').resize((round(200 * k * (.8 if phone else 1)), round(40 * k * (.8 if phone else 1))), Image.LANCZOS) for i in range(4)]
    frame = plate('frame-effects' + suffix).resize((W, H), Image.LANCZOS)
    out = []
    for f in range(min(len(t) for t in takes)):
        im = Image.new('RGBA', (W, H), (240, 244, 255, 255))
        for i, ((x, y, cw, ch), poly) in enumerate(cells):
            sh = 560                                      # source pixels high, from under the HUD's place
            sw = sh * cw / ch
            left = min(max(C['EFFECTS'][i]['cx'] * 1280 - sw / 2, 0), 1280 - sw)
            layer = Image.new('RGBA', (W, H))
            layer.paste(shrink(takes[i][f], round(cw * k), round(ch * k), (left, 140, left + sw, 700)), (round(x * k), round(y * k)))
            im.paste(layer, (0, 0), masks[i])
            mid = sum(px for px, _ in poly) / 4 - (0 if phone else 8 if i else -8)
            im.alpha_composite(names[i], (max(0, round(mid * k - names[i].width / 2)), round((y + ch) * k - names[i].height - (4 if phone else 10))))
        im.alpha_composite(frame)
        out.append(im.convert('RGB'))
    return f'effects{suffix}', animation(os.path.join(OUT, f'effects{suffix}.webp'), out, round(1000 / FPS), 40)


def clip_credits(_):
    W, H = 1257, 570
    files = frames_of('credits', 'hd')
    if not files:
        return 'credits (no footage: left as it is)', 0
    frame = plate('frame-credits').resize((W, H), Image.LANCZOS)
    out = []
    for f in files:
        im = shrink(f, W, H, (0, 10, 1280, 590), .85).convert('RGBA')
        im.alpha_composite(frame)
        out.append(im.convert('RGB'))
    return 'credits', animation(os.path.join(OUT, 'credits.webp'), out, round(1000 / FPS), 42)


VICTORY = (130, 0, 1090, 720)


def clip_fight(args):
    """A clip of the fight inside the README (4:3, as in 1994), its last frame held."""
    i, look = args
    c = C['FIGHT'][i]
    files = frames_of('bs_' + c['key'], look)
    if not files:
        return f'fight-{c["key"]} {look} (no footage: left as it is)', 0
    parts = [[files[f] for f in range(a, b + 1, step)] for a, b, step in c['frames']]
    box, ms = (160, 0, 1120, 720), round(1000 / FPS)
    times = [ms * step for a, b, step in c['frames'] for _ in range(a, b + 1, step)]
    times[-1] = c['hold']
    file = os.path.join(folder(look), f'fight-{c["key"]}.webp')
    # (the victory screen, whose portrait stands further out, and whose colors are its own)
    end = files[c['victory']] if 'victory' in c else None
    if end:
        parts, times = parts + [[end]], times + [c['hold']]
        times[-2] = ms
    if look != 'hd':
        out = pixels([f for part in (parts[:-1] if end else parts) for f in part], (960, 720), box, (320, 200))
        out += pixels([end], (960, 720), VICTORY, (320, 200)) if end else []
        for im in out:
            ImageDraw.Draw(im).rectangle([0, 0, 959, 719], outline=EDGE, width=3)
        return f'fight-{c["key"]} {look}', animation(file, out, times, lossless=True)
    W, H = 702, 527
    frame, mask = plate('frame-fight').resize((W, H), Image.LANCZOS), corners(W, H, 19)
    out = []
    for f in sum(parts, []):
        im = shrink(f, W, H, VICTORY if f == end else box, .85).convert('RGBA')
        im.alpha_composite(frame)
        out.append(flat(im, mask))
    return f'fight-{c["key"]} {look}', animation(file, out, times, 38)


def clip_studio(_):
    """A tour of OMF Studio: a move's frames (three times over), a sprite drawn, and the test fight."""
    files = frames_of('studio', 'hd')
    if not files:
        return 'studio (no footage: left as it is)', 0
    times = json.load(open(os.path.join(FOOTAGE, 'studio', 'times.json')))
    W, H = 1257, 745
    frame = plate('frame-studio').resize((W, H), Image.LANCZOS)
    order = [0] + [1, 2, 3, 4, 5, 6] * 3 + list(range(7, len(files)))
    done, out = {}, []
    for i in order:
        if i not in done:
            im = Image.open(files[i]).convert('RGB').resize((W, H), Image.LANCZOS).convert('RGBA')
            im.alpha_composite(frame)
            done[i] = im.convert('RGB')
        out.append(done[i])
    return 'studio', animation(os.path.join(OUT, 'studio.webp'), out, [times[i] for i in order], 46)


def manual(_):
    """The game's manual: its cover and three of its pages' pairs, lying on top of each other."""
    import pymupdf
    pdf = pymupdf.open(os.path.join(art.ROOT, 'docs', 'manual', 'OMF-2097-Remastered-Manual.pdf'))
    k, W, H = 2, 838, 330
    im = Image.new('RGBA', (W * k, H * k))

    def page(i, h):
        px = pdf[i].get_pixmap(matrix=pymupdf.Matrix(h / pdf[i].rect.height, h / pdf[i].rect.height), alpha=False)
        return Image.frombytes('RGB', (px.width, px.height), px.samples)

    def pair(i, h):
        a, b = page(i, h), page(i + 1, h)
        both = Image.new('RGB', (a.width + b.width, a.height))
        both.paste(a, (0, 0))
        both.paste(b, (a.width, 0))
        shade = Image.new('L', both.size, 0)
        d = ImageDraw.Draw(shade)
        for x in range(26):
            d.line([(a.width - x, 0), (a.width - x, both.height)], fill=round(70 * (1 - x / 26) ** 2))
            d.line([(a.width + x, 0), (a.width + x, both.height)], fill=round(90 * (1 - x / 26) ** 2))
        return Image.composite(Image.new('RGB', both.size, (30, 22, 12)), both, shade)

    def lay(sheet, cx, cy, angle):
        s_ = Image.new('RGBA', (sheet.width + 80, sheet.height + 80))
        shadow = Image.new('L', s_.size, 0)
        ImageDraw.Draw(shadow).rectangle([40, 46, 40 + sheet.width, 46 + sheet.height], fill=170)
        s_.putalpha(shadow.filter(ImageFilter.GaussianBlur(13)))
        s_.paste(sheet, (40, 40))
        alpha = s_.getchannel('A')
        ImageDraw.Draw(alpha).rectangle([40, 40, 39 + sheet.width, 39 + sheet.height], fill=255)
        s_.putalpha(alpha)
        s_ = s_.rotate(angle, Image.BICUBIC, expand=True)
        im.alpha_composite(s_, (max(0, round(cx * k - s_.width / 2)), max(0, round(cy * k - s_.height / 2))))

    for i, cx, cy, angle in ((19, 655, 166, -5), (11, 398, 164, 2.5)):
        lay(pair(i, 262 * k), cx, cy, angle)
    lay(page(0, 288 * k), 126, 163, -4)
    file = os.path.join(OUT, 'manual.webp')
    os.makedirs(OUT, exist_ok=True)
    im.save(file, 'WEBP', quality=86, method=6)
    return 'manual', os.path.getsize(file)


# ---- how it works --------------------------------------------------------------------------------------------------

def pipeline(args):
    """The game's way onto the screen: its boxes, light running along the lines between them, and at their end one fight
    in both looks, frame for frame."""
    look, suffix = args
    P, phone = C['PIPE'], bool(suffix)
    g = P[suffix]
    a, b, step = P['frames']
    hd, old = ([f[i] for i in range(a, b + 1, step)] if f else [] for f in (frames_of(P['take'], 'hd'), frames_of(P['take'], 'vga')))
    if not hd:
        return f'pipe{suffix} {look} (no footage: left as it is)', 0
    s = Svg(g['w'], g['h'])
    count, (x0, y0, x1, y1) = len(hd), P['box']
    seconds = count * step / FPS * 1.35
    s.css.append(f'@keyframes film{{to{{transform:translateX(-100%)}}}}.film{{animation:film {n(seconds)}s steps({count}) infinite;transform-box:fill-box}}'
                 '@keyframes run{from{stroke-dashoffset:260}to{stroke-dashoffset:0}}.run{animation:run 2.4s linear infinite}')
    q = .7                                                # (a pixel of 1994 here, as banners count them)
    if look == 'hd':
        s.add(image(uri(plate(f'pipe{suffix}-back'), 80), 0, 0, g['w'], g['h']))
    else:
        c = screen_of(g['w'], g['h'], q)
        c.panel(0, 0, c.w, c.h)
        s.add(drawn(c, q))
    line, light, soft = ('#5a6cff', '#dfe8ff', '#ffb52e') if look == 'hd' else ('#2020ff', '#55ff55', '#ffff55')
    for paths, color, dash in ((g['lines'], line, ''), (g['soft'], soft, ' stroke-dasharray="3 5"')):
        for i, d in enumerate(paths):
            s.add(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="2.5"{dash} opacity=".9"/>')
            s.add(f'<path d="{d}" fill="none" stroke="{light if not dash else "#fff"}" stroke-width="2.5" stroke-dasharray="16 244" class="run" style="animation-delay:{n(-.4 * i)}s"/>')
            # (the arrow at its end, the way its last stretch goes)
            end = d.replace('M', ' ').replace('H', ' H').replace('V', ' V').split()
            x, y = (float(v) for v in d[1:].replace('H', ' ').replace('V', ' ').split()[:2])
            for part in end[2:]:
                x, y = (float(part[1:]), y) if part[0] == 'H' else (x, float(part[1:]))
            down = end[-1][0] == 'V'
            s.add(f'<path d="{f"M{n(x - 5)} {n(y)}h10l-5 7z" if down else f"M{n(x)} {n(y - 5)}v10l7 -5z"}" fill="{color}"/>')
    k = 1.5
    for (x, y, w, h), shot in zip(g['shots'], P['shots']):
        W, H = round(w * k), round(h * k)
        if shot['look'] == 'hd':
            film = [shrink(f, W, H, (x0, y0, x1, y1), 1) for f in hd]
        else:
            film = pixels(old, (W, H), (x0, y0, x1, y1), (round((x1 - x0) / 3), round((y1 - y0) / 3.6)))
        strip_ = Image.new('RGB', (W * count, H))
        for i, im in enumerate(film):
            strip_.paste(im, (i * W, 0))
        s.add(f'<svg x="{x}" y="{y}" width="{w}" height="{h}" overflow="hidden">' + image(uri(strip_, 58, lossless=shot['look'] != 'hd'), 0, 0, w * count, h, 'film') + '</svg>')
        edge = ('#ffb52e' if shot['look'] == 'hd' else '#55ff55') if look == 'hd' else ('#ffff55' if shot['look'] == 'hd' else '#55ff55')
        s.add(f'<rect x="{x + .75}" y="{y + .75}" width="{w - 1.5}" height="{h - 1.5}" fill="none" stroke="{edge}" stroke-width="1.5"/>')
    if look == 'hd':
        s.add(image(uri(plate('pipe' + suffix), 86), 0, 0, g['w'], g['h']))
    else:
        cell = lambda v, u: round(v / (u * q))  # noqa: E731
        c = screen_of(g['w'], g['h'], q)
        for (x, y, w, h), t in zip(g['boxes'], P['text']):
            X, Y, w_, h_ = cell(x, CW), cell(y, CH), cell(w, CW), cell(h, CH)
            c.panel(X, Y, w_, h_, grid=99)
            c.text(t['title'], X + 6, Y + (9 if not phone else 5), GREEN, GREEN_DARK)
            for j, text in enumerate(t['small'] if not phone else [' '.join(t['small'])]):
                c.text(text, X + 6, Y + (22 if not phone else 16) + j * 9, ICE, ICE_DARK, font='small')
        for (x, y, w, h), shot in zip(g['shots'], P['shots']):
            X, Y = cell(x, CW), cell(y + h, CH) + 2
            c.text(shot['title'], X, Y, YELLOW if shot['look'] == 'hd' else GREEN, YELLOW_DARK if shot['look'] == 'hd' else GREEN_DARK)
            words, lines = shot['line'].upper().split(), ['']
            for word in words:
                if (len(lines[-1]) + len(word) + 1) * 6 > cell(w, CW):
                    lines.append('')
                lines[-1] = f'{lines[-1]} {word}'.strip()
            for j, text in enumerate(lines):
                c.text(text, X, Y + 9 + 7 * j, ICE, ICE_DARK, font='small')
        if g['note']:
            c.text(P['soft'], cell(g['note'][0], CW), cell(g['note'][1], CH) + 1, YELLOW, YELLOW_DARK, font='small')
        s.add(drawn(c, q))
    return f'pipe{suffix} {look}', s.save(os.path.join(folder(look), f'pipe{suffix}.svg'), 'How it works: the files of 1994, the game, its draw list, and the two looks')


# ---- the arenas and the downloads ----------------------------------------------------------------------------------

def arena_tile(args):
    """An arena and the two robots its link lets fight there."""
    j, look = args
    a = C['ARENAS'][j]
    i, k = a['stage'], .36
    st = C['STAGES'][i]
    W, H = 163, 122
    s = Svg(W, H)
    name = f'arena-{i}'
    if look == 'hd':
        s.add(image(uri(plate(name + '-back'), 76), 0, 0, W, H))
    else:
        c = screen_of(W, H, k)
        c.picture(window(i, a['look'], c.w, c.h), 0, 0)
        s.add(drawn(c, k))
    s.defs.append(f'<clipPath id="b"><rect width="{W}" height="{H}"/></clipPath>')
    inside = []
    s.particles(st['fx'], look, 0, 0, W, H, seed=i + 40, into=inside, few=.45)
    for side, robot in zip((-1, 1), a['robots']):
        s.actor(look, robot, W / 2 + side * 36, 99, k * C['ROBOTS'][robot].get('size', 1), flip=side > 0, into=inside)
    s.add('<g clip-path="url(#b)">' + ''.join(inside) + '</g>')
    if look == 'hd':
        s.add(image(uri(plate(name + '-front'), 80), 0, 0, W, H))
    else:
        c = screen_of(W, H, .8)
        c.rect(0, c.h - 12, c.w, 12, NAVY)
        c.rect(0, c.h - 12, c.w, 1, EDGE)
        c.border(0, 0, c.w, c.h)
        c.text(st['name'], c.w // 2 + 1, c.h - 9, GREEN, GREEN_DARK, font='small', align='center')
        s.add(drawn(c, .8))
    return f'{name} {look}', s.save(os.path.join(folder(look), name + '.svg'), f'Arena: {st["name"].capitalize()}')


def system(args):
    """A download button."""
    i, look = args
    y = C['SYSTEMS'][i]
    name, W, H = f'get-{y["key"]}', 274, 104
    s = Svg(W, H)
    if look == 'hd':
        s.add(image(uri(plate(name), 92), 0, 0, W, H))
    else:
        c = screen_of(W, H, .8)
        c.panel(0, 0, c.w, c.h, edge=GREEN)
        c.text(y['label'], c.w // 2 + 1, 6, GREEN, GREEN_DARK, k=2, align='center')
        c.text(y['sub'].upper(), c.w // 2 + 1, 24, ICE, ICE_DARK, font='small', align='center')
        c.text(y['size'], c.w // 2 + 5, 33, YELLOW, YELLOW_DARK, font='small', align='center')
        x = c.w // 2 - 3 * len(y['size']) - 5
        for j in range(3):
            c.rect(x + j - 1, 36 + j, 5 - 2 * j, 1, YELLOW)
        c.rect(x + 1, 33, 1, 3, YELLOW)
        s.add(drawn(c, .8))
    return f'{name} {look}', s.save(os.path.join(folder(look), name + '.svg'), f'Download for {y["label"].capitalize()}: {y["sub"]}, {y["size"]}')


# ---- all of it -----------------------------------------------------------------------------------------------------

LOOKS = ('hd', 'vga')
MAKERS = {'social': social, 'card': card, 'f2': clip_f2, 'effects': clip_effects, 'credits': clip_credits, 'studio': clip_studio, 'fight': clip_fight, 'bonus': bonus, 'pipe': pipeline, 'manual': manual, 'arena': arena_tile, 'system': system, 'hero': hero, 'button': button, 'tile': tile, 'round': round_banner, 'robot': bot, 'pilot': pilot, 'stats': stats, 'doc': doc_header, 'continue': ending}


def jobs():
    """Every picture: (what it is called on the command line, its kind, what it is made of)."""
    out = [('social', 'social', None)] + [(f'hero{s}', 'hero', s) for s in HERO]
    out += [(f'btn-{b["key"]}', 'button', (i, look)) for i, b in enumerate(C['BUTTONS']) for look in LOOKS]
    out += [(f'tile-{r["key"]}', 'tile', (i, look)) for i, r in enumerate(C['ROUNDS']) for look in LOOKS]
    out += [(f'round-{r["key"]}' + ('-phone' if phone else ''), 'round', (i, look, phone)) for i, r in enumerate(C['ROUNDS']) for look in LOOKS for phone in (False, True)]
    out += [(f'robot-{r["name"].lower()}', 'robot', (i, look)) for i, r in enumerate(C['ROBOTS']) for look in LOOKS]
    out += [(f'pilot-{i}', 'pilot', (i, look)) for i in range(11) for look in LOOKS]
    out += [(f'stats-{i}{suffix}', 'stats', (i, look, suffix)) for i in range(11) for look in LOOKS for suffix in STATS]
    out += [('f2', 'f2', None), ('effects', 'effects', ''), ('effects-phone', 'effects', '-phone'), ('credits', 'credits', None), ('studio', 'studio', None), ('manual', 'manual', None)]
    out += [('pipe' + suffix, 'pipe', (look, suffix)) for look in LOOKS for suffix in ('', '-phone')]
    out += [('bonus' + ('-phone' if phone else ''), 'bonus', (look, phone)) for look in LOOKS for phone in (False, True)]
    out += [(f'fight-{c["key"]}', 'fight', (i, look)) for i, c in enumerate(C['FIGHT']) for look in LOOKS]
    out += [(f'get-{y["key"]}', 'system', (i, look)) for i, y in enumerate(C['SYSTEMS']) for look in LOOKS]
    out += [(f'arena-{a["stage"]}', 'arena', (i, look)) for i, a in enumerate(C['ARENAS']) for look in LOOKS]
    out += [(f'card-{c["key"]}', 'card', (i, look)) for i, c in enumerate(C['CARDS']) for look in LOOKS]
    out += [(f'doc-{d["key"]}' + ('-phone' if phone else ''), 'doc', (i, look, phone)) for i, d in enumerate(C['DOCS']) for look in LOOKS for phone in ((False, True) if 'short' in d else (False,))]
    out += [(f'continue{s}', 'continue', (look, s)) for look in LOOKS for s in ('', '-phone')]
    return [j for j in out if not ONLY or any(j[0] == o or j[0].startswith(o + '-') or j[1] == o for o in ONLY)]


def run(job):
    return MAKERS[job[1]](job[2])


def piece(args):
    """The arenas and the robots (standing) as pictures of their own, for the plates and for whoever draws one by hand."""
    kind, i = args
    if kind == 'arena':
        art.hd_arena(i).save(os.path.join(WORK, 'pieces', f'arena{i}.jpg'), quality=93)
    else:
        art.hd_frame(i, art.IDLE, 0, colors(i))[0].save(os.path.join(WORK, 'pieces', f'robot{i}.png'))


def main():
    if '--pieces' in ONLY:
        pieces = os.path.join(WORK, 'pieces')
        stamp = os.path.join(pieces, 'made-from.json')
        if os.path.exists(stamp) and json.load(open(stamp, encoding='utf8')) == art.made_from():
            return
        shutil.rmtree(pieces, ignore_errors=True)
        os.makedirs(pieces)
        with ProcessPoolExecutor(6) as pool:
            list(pool.map(piece, [('arena', i) for i in range(9)] + [('robot', i) for i in range(15)]))
        with open(stamp, 'w', encoding='utf8') as f:
            json.dump(art.made_from(), f)
        return
    todo = jobs()
    with ProcessPoolExecutor(6) as pool:
        total = 0
        for name, size in pool.map(run, todo):
            total += size
            print(f'  {name}: {size // 1024} KB')
    print(f'github: {len(todo)} pictures, {total / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
