"""The repository's picture where its link is shared (docs/media/social-preview.jpg, 1280 x 640, GitHub's own size; the
web version's pages name it as theirs, too): JAGUAR in front of the Desert's sunset, one half as 1994 drew it, the other
remastered, and so are the years above.

It has to work small: feeds and chats show it a few hundred pixels wide, and some cut it to 1.91:1 or to the square in its
middle. So there is one robot, its face in the middle, and the name in letters that can still be read at 120 pixels.

npm run github -- social
"""
import os
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'brand'))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import art  # noqa: E402
import logo  # noqa: E402

W, H, S = 1280, 640, 2                          # the picture, drawn at twice its size
JAGUAR, MOVE, SPRITE = 0, 25, 7                 # facing you, arms out (its scrap finisher)
# The artwork as it was painted, three times as large as in the game (hd-pack isn't in the repository: without it, the
# game's own frame does, a little softer).
MASTER = os.path.join(ROOT, 'hd-pack', 'tier2_fighters', 'JAGUAR', 'm25_scrap_finisher_P85252', 'f007.hd.png')
ROBOT = (12.5, 15)                              # one of 1994's pixels on the robot...
MIDDLE, HEAD = 45.9, 20                         # its middle (in its own pixels), and how far down its head begins
ARENA, AT = (5, 6), (138, 61)                   # ...and in the Desert, which begins at this one
SUN = (750, 178)
SLANT = 16                                      # how far the line between the two leans, up and down
NIGHT = (.013, .017, .075)
SNOW = [(0, (235, 245, 255)), (1, (235, 245, 255))]
AMBER = [(0, (255, 226, 130)), (.5, (255, 190, 62)), (1, (255, 142, 34))]


def floats(im):
    return np.asarray(im).astype(np.float32) / 255


def picture(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def screen(a, b):
    return 1 - (1 - a) * (1 - b)


def robot(look):
    """JAGUAR on a layer of its own."""
    old, x, y = art.classic_frame(JAGUAR, MOVE, SPRITE)
    im, pad = old, 0
    if look == 'hd':
        pad = 4
        im = Image.open(MASTER).convert('RGBA') if os.path.exists(MASTER) else art.hd_frame(JAGUAR, MOVE, SPRITE)[0]
    kw, kh = ROBOT[0] * S, ROBOT[1] * S
    im = im.resize((round((old.width + 2 * pad) * kw), round((old.height + 2 * pad) * kh)), Image.LANCZOS if pad else Image.NEAREST)
    layer = Image.new('RGBA', (W * S, H * S))
    layer.paste(im, (round(W * S / 2 - (MIDDLE - 4 + pad) * kw), round(HEAD * S - pad * kh)))
    return layer


def desert(look):
    im, k = (art.hd_arena(4), (art.SX, art.SY)) if look == 'hd' else (art.classic_arena(4), (1, 1))
    x, y = AT
    box = (x * k[0], y * k[1], (x + W / ARENA[0]) * k[0], (y + H / ARENA[1]) * k[1])
    return im.resize((W * S, H * S), Image.LANCZOS if look == 'hd' else Image.NEAREST, box=box)


def sunbeams(sky, solid):
    """What is bright around the sun, smeared away from it; the robot stands in its way."""
    w, h = W // 2, H // 2
    sx, sy = SUN[0] / 2, SUN[1] / 2
    yy, xx = np.mgrid[0:h, 0:w]
    bright = np.clip((floats(sky.resize((w, h), Image.BILINEAR)).mean(2) - .55) / .4, 0, 1)
    bright *= np.exp(-(((xx - sx) / 150) ** 2 + ((yy - sy) / 95) ** 2)) * (1 - floats(solid.resize((w, h), Image.BILINEAR)))
    light, steps, out = picture(bright), 70, np.zeros((h, w), np.float32)
    for i in range(steps):
        z = 1 / (1 + i * .034)
        out += floats(light.transform((w, h), Image.AFFINE, (z, 0, sx * (1 - z), 0, z, sy * (1 - z)), Image.BILINEAR)) * (1 - i / steps) ** 1.3
    soft = picture(out / steps * 1.3).filter(ImageFilter.GaussianBlur(1.5)).resize((W * S, H * S), Image.BICUBIC)
    return floats(soft)[..., None] * np.array([1, .74, .36])


def remastered():
    sky, bot = desert('hd').filter(ImageFilter.GaussianBlur(S / 2)), robot('hd')
    solid = bot.getchannel('A')
    beams = sunbeams(sky, solid)
    body = floats(bot.convert('RGB'))
    body = (body + body * body * (3 - 2 * body)) / 2                        # deeper shadows, brighter metal
    grey = body.mean(2, keepdims=True)
    body = np.clip((grey + (body - grey) * 1.1) * 1.1, 0, 1)
    # the sunset on its edges, the brighter the nearer
    far = np.hypot(np.arange(W * S)[None, :] / S - SUN[0], np.arange(H * S)[:, None] / S - SUN[1])
    rim = floats(solid) * (1 - floats(solid.filter(ImageFilter.GaussianBlur(5 * S))))
    rim = (np.clip(rim * 1.5 - .12, 0, 1) * np.clip(1.15 - far / 420, .12, 1))[..., None]
    body = body * (1 - rim * .8) + np.array([1, .8, .42]) * rim
    sky = floats(sky)
    a = floats(solid)[..., None]
    return screen(screen(sky * .2 + sky ** 1.6 * .8, beams) * (1 - a) + body * a, beams * .2)


def original():
    bot = robot('vga')
    a = floats(bot.getchannel('A'))[..., None]
    return floats(desert('vga')) * (1 - a) + floats(bot.convert('RGB')) * a


def put(im, what, x, y):
    """Lettering with its middle at (x, y): its glow reaches further than its letters, evenly."""
    im.alpha_composite(what, (round(x - what.width / 2), round(y - what.height / 2)))


def chunky(text, rows=15, kw=5, kh=6):
    """The title's lettering as 1994 would have had to draw it: so many rows of pixels, and a few colors."""
    m = logo.text_mask(text, logo.font(400), 26)
    on = np.pad(np.asarray(m.resize((round(m.width * rows / m.height * kh / kw), rows), Image.BOX)) > 118, 2)
    near = np.zeros_like(on)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            near |= np.roll(on, (dy, dx), (0, 1))
    chrome = [(236, 240, 252)] * 3 + [(196, 206, 228)] * 2 + [(252, 252, 255)] * 2 + [(76, 88, 124)] * 2 + [(132, 146, 184)] * 2 + [(184, 196, 222)] * 2 + [(224, 230, 246)] * 2
    out = np.zeros((*on.shape, 4), np.uint8)
    out[near] = (14, 16, 30, 255)
    for r in range(rows):
        out[r + 2][on[r + 2]] = (*chrome[r * len(chrome) // rows], 255)
    return Image.fromarray(out).resize((on.shape[1] * kw * S, on.shape[0] * kh * S), Image.NEAREST)


def button(text):
    """An amber button, two of its corners cut off like the game's panels: (button, its outline)."""
    words = logo.text_mask(text, logo.font(40 * S, 'Bold SemiCondensed'), 2 * S)
    h, play, cut = 58 * S, 22 * S, 14 * S
    w = words.width + play + 66 * S
    shape = Image.new('L', (w, h))
    ImageDraw.Draw(shape).polygon([(cut, 0), (w, 0), (w, h - cut), (w - cut, h), (0, h), (0, cut)], fill=255)
    out = Image.fromarray(np.broadcast_to(logo.gradient(h, AMBER)[:, None], (h, w, 3)).astype(np.uint8)).convert('RGBA')
    out.putalpha(shape)
    x, y, ink = 26 * S, h // 2, (22, 12, 4, 255)
    ImageDraw.Draw(out).polygon([(x, y - 13 * S), (x + play, y), (x, y + 13 * S)], fill=ink)
    out.paste(ink, (x + play + 14 * S, y - words.height // 2), words)
    return out, shape


def draw(file):
    line = [((W / 2 + SLANT) * S, 0), ((W / 2 - SLANT) * S, H * S)]
    side = Image.new('L', (W * S, H * S))
    ImageDraw.Draw(side).polygon([line[0], (W * S, 0), (W * S, H * S), line[1]], fill=255)
    side = floats(side)[..., None]
    im = original() * (1 - side) + remastered() * side
    # night comes in from below, for the title to stand in, and a little from the sides
    down = np.arange(H * S)[:, None, None] / S
    night = np.clip((down - 352) / 105, 0, 1) ** 1.25 * .955
    im = im * (1 - night) + np.array(NIGHT) * night
    out = np.abs(np.arange(W * S)[None, :, None] / S - W / 2) / (W / 2)
    im = picture(im * (1 - .54 * np.clip(out - .55, 0, 1) ** 1.2)).convert('RGBA')
    beam = Image.new('RGBA', im.size)
    ImageDraw.Draw(beam).line(line, fill=(120, 210, 255, 190), width=22 * S)
    beam = beam.filter(ImageFilter.GaussianBlur(11 * S))
    ImageDraw.Draw(beam).line(line, fill=(255, 255, 255, 255), width=5 * S)
    fade = picture(np.broadcast_to(1 - (down[..., 0] - 380) / 60, (H * S, W * S)))
    beam.putalpha(ImageChops.multiply(beam.getchannel('A'), fade))
    im.alpha_composite(beam)

    # the name, in one line
    size, gap = logo.font(156 * S), 34 * S
    name = logo.text_mask('ONE MUST FALL', size, 4 * S).width
    year = logo.text_mask('2097', size, 7 * S).width
    left = (W * S - name - gap - year) / 2
    right = W * S - left
    put(im, logo.styled('ONE MUST FALL', size, logo.CHROME, tracking=4 * S, outline=5 * S, glow=(40, 90, 255),
                        glow_radius=18 * S, glow_strength=.5), left + name / 2, 474 * S)
    put(im, logo.styled('2097', size, logo.HOT, tracking=7 * S, outline=5 * S, outline_color=(40, 6, 2), glow=(255, 60, 10),
                        glow_radius=20 * S, glow_strength=.85), right - year / 2, 474 * S)
    # below it, what it is and what to do
    size = logo.font(46 * S, 'SemiBold')
    put(im, logo.styled('REMASTERED', size, SNOW, tracking=19 * S, outline=0, glow=(90, 170, 255), glow_radius=10 * S,
                        glow_strength=.8, bevel=False), left + logo.text_mask('REMASTERED', size, 19 * S).width / 2, 574 * S)
    play, shape = button('PLAY FREE IN YOUR BROWSER')
    glow = Image.new('RGBA', im.size)
    glow.paste((255, 150, 40, 170), (round(right - play.width), 574 * S - play.height // 2), shape)
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(12 * S)))
    put(im, play, right - play.width / 2, 574 * S)
    # and above, when
    old, size = chunky('1994'), logo.font(125 * S)
    put(im, old, left + old.width / 2 - 5 * S, 86 * S)
    put(im, logo.styled('NOW', size, logo.CHROME, tracking=5 * S, outline=5 * S, glow=(20, 30, 90), glow_radius=12 * S,
                        glow_strength=.55), right - logo.text_mask('NOW', size, 5 * S).width / 2, 86 * S)
    im.convert('RGB').resize((W, H), Image.LANCZOS).save(file, quality=92, optimize=True, progressive=True)
