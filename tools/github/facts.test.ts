// Step 1 of `npm run github`: what the GitHub pages' pictures are made of, straight from the game's own files, as JSON for
// tools/github/art.py: every robot's sprites (their palette indices, where they stand, the fingerprint their HD version
// goes by) and animations, the pilots' colors, the arenas' backgrounds, the original's fonts and texts.
import { it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadExtras } from '../../src/test/harness';
import { altPalettes, fonts, harName, langCount, langGet, loadAf, loadBk } from '../../src/resources/resources';
import { harMoveList } from '../../src/game/gui/moveList';
import { PILOT_INFO } from '../../src/game/constants';
import { extendedBackground } from '../../src/video/hd/extend';
import { pixelHash } from '../../src/video/hd/pixelHash';
import { decodeScript } from '../../src/script/script';
import type { Animation } from '../../src/resources/animation';

const OUT = process.env.OMF_GITHUB_FACTS;
const b64 = (data: ArrayLike<number>) => Buffer.from(Uint8Array.from(data)).toString('base64');

/** An animation: its script's frames (sprite, ticks) and its sprites. */
function dump(ani: Animation) {
  const script = decodeScript(ani.animationString);
  return {
    script: ani.animationString,
    start: [ani.startX, ani.startY],
    frames: script.frames.map((f) => [f.sprite, f.tickLen]),
    sprites: ani.sprites.map((s) => (s.surface ? {
      x: s.posX, y: s.posY, w: s.surface.w, h: s.surface.h, hash: pixelHash(s.surface.w, s.surface.h, s.surface.data), px: b64(s.surface.data),
    } : null)),
  };
}

it.runIf(!!OUT)('dumps what the pictures are made of', async () => {
  await loadExtras();
  const lang: string[] = [];
  for (let i = 0; i < langCount(); i++) lang.push(langGet(i));
  const robots = [];
  for (let id = 0; id < 15; id++) {
    const af = loadAf(id);
    robots.push({
      id, name: harName(id),
      moves: Object.fromEntries(af.moves.flatMap((m, i) => (m ? [[i, dump(m.ani)]] : []))),
      list: harMoveList(af).map((m) => ({ label: m.label, kind: m.kind, inputs: m.inputs, button: m.button })),
    });
  }
  const scenes: Record<string, unknown> = {};
  for (const name of ['ARENA0', 'ARENA1', 'ARENA2', 'ARENA3', 'ARENA4', 'ARENA5', 'ARENA6', 'ARENA7', 'ARENA8', 'MAIN', 'INTRO', 'MELEE', 'VS']) {
    const bk = loadBk(`${name}.BK`);
    const ext = name.startsWith('ARENA') ? extendedBackground(bk.background) : bk.background;
    scenes[name] = {
      w: ext.w, h: ext.h, px: b64(ext.data), palettes: bk.palettes.map((p) => b64(p.colors)),
      anims: Object.fromEntries([...bk.infos].map(([i, info]) => [i, dump(info.ani)])),
    };
  }
  const { small, big } = fonts();
  fs.mkdirSync(path.dirname(OUT!), { recursive: true });
  fs.writeFileSync(OUT!, JSON.stringify({
    robots, scenes, pilots: PILOT_INFO, lang, colors: b64(altPalettes()[0].colors),
    fonts: { small: small.glyphs.map(b64), big: big.glyphs.map(b64) },
  }));
});
