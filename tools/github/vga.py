"""The 1994 edition of the GitHub pages' pictures, drawn the way the original draws its screens: whole pixels (one is 5 x 6
of the finished picture's), the game's two fonts, its 256 colors, dithered shades, the fight's HUD and the menus' frames."""
import numpy as np
from PIL import Image

import art

PX, PY = 5, 6                       # a pixel of the original in the finished picture (twice the size it is shown at)
CW, CH = PX / 2, PY / 2             # ... and as shown (CSS pixels)

NAVY, GRID, EDGE = (4, 6, 31), (0, 0, 89), (0, 0, 243)
GREEN, GREEN_DIM, GREEN_DARK = (85, 255, 85), (0, 170, 0), (0, 68, 0)
YELLOW, YELLOW_DARK = (255, 255, 85), (110, 70, 0)
ICE, ICE_DARK = (178, 243, 243), (69, 130, 154)
WHITE, BLACK, GREY = (255, 255, 255), (0, 0, 0), (170, 178, 200)

BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 + 1 / 32


class Screen:
    """A picture of w x h of the original's pixels, transparent until drawn on."""

    def __init__(self, w, h):
        self.a = np.zeros((h, w, 4), dtype=np.uint8)
        self.w, self.h = w, h

    def rect(self, x, y, w, h, color):
        x0, y0, x1, y1 = max(0, x), max(0, y), min(self.w, x + w), min(self.h, y + h)
        if x1 > x0 and y1 > y0:
            self.a[y0:y1, x0:x1] = (*color, 255)

    def picture(self, im, x, y):
        """An RGB(A) picture at its own size, its transparent pixels left out."""
        p = np.asarray(im.convert('RGBA'))
        x0, y0, x1, y1 = max(0, x), max(0, y), min(self.w, x + p.shape[1]), min(self.h, y + p.shape[0])
        if x1 <= x0 or y1 <= y0:
            return
        src = p[y0 - y:y1 - y, x0 - x:x1 - x]
        on = src[..., 3] > 127
        self.a[y0:y1, x0:x1][on] = np.dstack([src[..., :3], np.full(src.shape[:2], 255, np.uint8)])[on]

    def dither(self, x, y, w, h, color, amount):
        """A shade as 256 colors do it: `amount(u, v)` (0..1 over the area) of its pixels in the color, in a pattern."""
        v, u = np.mgrid[0:h, 0:w]
        k = np.clip(amount(u / max(1, w - 1), v / max(1, h - 1)), 0, 1)
        on = k > BAYER[(v + y) % 4, (u + x) % 4]
        area = self.a[y:y + h, x:x + w]
        on = on[:area.shape[0], :area.shape[1]] & (area[..., 3] > 0)
        area[on] = (*color, 255)

    def text(self, s, x, y, color, shadow=None, font='big', k=1, align='left', drop=1):
        """A line in one of the game's fonts, `k` times its size, with the game's shadow (`drop` letter pixels off)."""
        m = art.pixel_text(s, font)
        # (the last column of a letter's cell is empty)
        m = np.kron(m, np.ones((k, k), dtype=np.uint8)).astype(bool)
        w = m.shape[1] - k
        x -= {'left': 0, 'center': w // 2, 'right': w}[align]
        for color_, d in ((shadow, round(drop * k)), (color, 0)):
            if color_ is None:
                continue
            ys, xs = np.nonzero(m)
            ys, xs = ys + y + d, xs + x + d
            ok = (ys >= 0) & (ys < self.h) & (xs >= 0) & (xs < self.w)
            self.a[ys[ok], xs[ok]] = (*color_, 255)
        return w

    def panel(self, x, y, w, h, fill=NAVY, grid=8, edge=EDGE):
        """A menu's frame: the blue grid on dark blue in its bright border."""
        self.rect(x, y, w, h, fill)
        for gx in range(x + grid, x + w, grid):
            self.rect(gx, y, 1, h, GRID)
        for gy in range(y + grid, y + h, grid):
            self.rect(x, gy, w, 1, GRID)
        self.border(x, y, w, h, edge)

    def border(self, x, y, w, h, edge=EDGE):
        self.rect(x, y, w, 1, edge)
        self.rect(x, y + h - 1, w, 1, edge)
        self.rect(x, y, 1, h, edge)
        self.rect(x + w - 1, y, 1, h, edge)

    def health(self, x, y, w, h, full):
        """The fight's health bar, `full` (0..1) of it left, emptying from the left as the first player's does."""
        self.rect(x, y, w, h, (60, 0, 50))
        self.rect(x + 1, y + 1, w - 1, h - 1, (178, 0, 219))
        self.rect(x + 1, y + 1, w - 2, h - 2, (90, 42, 95))
        n = round((w - 2) * full)
        if n > 2:
            x1 = x + w - 1 - n
            self.rect(x1, y, n + 1, h, (255, 0, 0))
            self.rect(x1 + 1, y + 1, n, h - 1, (150, 0, 0))
            self.rect(x1 + 1, y + 1, n - 1, h - 2, (255, 60, 110))

    def image(self, kx=PX, ky=PY):
        return Image.fromarray(self.a, 'RGBA').resize((self.w * kx, self.h * ky), Image.NEAREST)
