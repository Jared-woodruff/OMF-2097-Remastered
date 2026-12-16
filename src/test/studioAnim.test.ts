// OMF Studio's animation string tokens (studio/anim.ts): every animation string of the game's files is written back
// exactly as it was, and reads as the same frames and tags the engine plays.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseAF } from '../formats/af';
import { parseBK } from '../formats/bk';
import { decodeScript } from '../script/script';
import { tagName } from '../script/tags';
import { formatAnim, newFrame, newTag, parseAnim, setFrame } from '../studio/anim';
import { extrasPackage, GAMEDATA_DIR, hasExtras, hasGameData } from './harness';

/** Every animation and extra string of the original game's files and the new robots and arenas' mod. */
async function allStrings(): Promise<string[]> {
  const out: string[] = [];
  const add = (anims: ({ animString: string; extraStrings: string[] } | null | undefined)[]) => {
    for (const a of anims) if (a) out.push(a.animString, ...a.extraStrings);
  };
  for (const f of fs.readdirSync(GAMEDATA_DIR)) {
    const data = new Uint8Array(fs.readFileSync(path.join(GAMEDATA_DIR, f)));
    if (/\.AF$/i.test(f)) add(parseAF(data).moves.map((m) => m?.animation));
    else if (/\.BK$/i.test(f)) add(parseBK(data).anims.map((a) => a?.animation));
  }
  if (hasExtras) {
    const pkg = await extrasPackage();
    for (const r of pkg.robots) add(parseAF(r.af).moves.map((m) => m?.animation));
    for (const a of pkg.arenas) add(parseBK(a.bk).anims.map((x) => x?.animation));
  }
  return out.filter((s) => s.length > 0);
}

const strings = hasGameData ? await allStrings() : [];

describe.skipIf(!hasGameData)('animation string tokens', () => {

  it('write every string of the game back exactly', () => {
    expect(strings.length).toBeGreaterThan(1000);
    for (const s of strings) expect(formatAnim(parseAnim(s))).toBe(s);
  });

  it('read as the frames and tags the engine plays', () => {
    for (const s of strings) {
      const t = parseAnim(s);
      const script = decodeScript(s);
      expect(t.frames.length, s).toBe(script.frames.length);
      t.frames.forEach((f, i) => {
        const e = script.frames[i];
        expect([f.sprite, f.ticks], s).toEqual([e.sprite, e.tickLen]);
        // (skipped text and stray letters carry no tag)
        const tags = f.tags.filter((g) => g.name).map((g) => `${g.name}${g.value ?? ''}`);
        const engine = e.tags.filter((g) => g.key !== 0xff).map((g) => `${tagName(g.key)}${g.hasParam ? g.value : ''}`);
        expect(tags, s).toEqual(engine);
      });
    }
  });
});

describe('animation strings that are hard to read', () => {
  const engine = (s: string) => decodeScript(s).frames.map((f) => `${f.tags.map((g) => `${tagName(g.key)}${g.hasParam ? g.value : ''}`).join(' ')} ${f.sprite}:${f.tickLen}`.trim());
  const studio = (s: string) => parseAnim(s).frames.map((f) => `${f.tags.filter((g) => g.name).map((g) => `${g.name}${g.value ?? ''}`).join(' ')} ${f.sprite}:${f.ticks}`.trim());

  it('read with shorter tags where the longest one leaves text over', () => {
    for (const [s, frames] of [
      // Shredder's scrap: not "uj" and a stray "f2".
      ['beujf2jfE3-beA1', ['be u jf2 jf 4:3', 'be 0:1']],
      // (what reads at once stays as it is)
      ['bujA5', ['b uj 0:5']],
      // Nothing helps: the frame is left out, its text kept; the ones around it play.
      ['beA1-uj?f2B2-sf4rC3', ['be 0:1', 'sf4 r 2:3']],
    ] as [string, string[]][]) {
      expect(engine(s), s).toEqual(frames);
      expect(studio(s), s).toEqual(frames);
      expect(formatAnim(parseAnim(s)), s).toBe(s);
    }
  });

  it('do not hold the game up, however long and garbled', () => {
    // ("be" also reads as b and e: more ways to read the text than could be tried one by one)
    for (const s of [`A1-${'be'.repeat(30000)}?B2-C3`, `A1-${'be'.repeat(30000)}f2B2-C3`]) {
      const from = performance.now();
      expect(engine(s)).toEqual(['0:1', '2:3']);
      expect(studio(s)).toEqual(['0:1', '2:3']);
      expect(performance.now() - from).toBeLessThan(2000);
    }
  });
});

describe('editing animation strings', () => {
  it('changes only what is edited', () => {
    const t = parseAnim('sp7sf10l20s5A1-x+5B2-cpC2');
    setFrame(t.frames[1], 3, 4);
    expect(formatAnim(t)).toBe('sp7sf10l20s5A1-x+5D4-cpC2');
    t.frames[2].tags.push(newTag('s', 12));
    expect(formatAnim(t)).toBe('sp7sf10l20s5A1-x+5D4-cps12C2');
  });

  it('new frames and tags read back as they were made', () => {
    const t = parseAnim('');
    t.frames.push(newFrame(0, 3, [newTag('x+', -4), newTag('n', null)]), newFrame(25, 12, [], true));
    const s = formatAnim(t);
    expect(s).toBe('x+-4nA3-Z12');
    const script = decodeScript(s);
    expect(script.frames.map((f) => [f.sprite, f.tickLen])).toEqual([[0, 3], [25, 12]]);
  });
});
