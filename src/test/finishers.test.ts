// The finishing moves connect: AI fights played through their scrap and destruction (src/test/finisherPlay.ts), one
// per robot as the winner plus the situations that once broke: a robot driven into the right wall by Flail's finishers
// (reported as the left wall, it was moved across the arena), Shadow's corner walk with the beaten robot at a wall (it
// never arrived and the fight never ended), the new robots' finishers (their victim scripts never held on to the
// beaten robot). And a destruction leaves nothing of the beaten robot, or a heap of scrap (issue #40: Electra's left it
// lying there whole, Flail's by the computer stopped at the wall, others brought it back for a moment).
import { beforeAll, describe, expect, it } from 'vitest';
import { HarId } from '../game/constants';
import { loadAf } from '../resources/resources';
import { getScript } from '../script/script';
import { playFinish } from './finisherPlay';
import { hasExtras, hasGameData, loadExtras } from './harness';

/** [winner, loser, arena, seed] */
const FIGHTS: [number, number, number, number][] = [
  ...Array.from({ length: 15 }, (_, w): [number, number, number, number] => [w, (w + 5) % 15, w % 9, 1]),
  [HarId.FLAIL, HarId.JAGUAR, 0, 1],
  [HarId.SHADOW, HarId.KATANA, 1, 2],
  [HarId.GLACIER, HarId.JAGUAR, 1, 2],
];

describe.skipIf(!hasGameData || !hasExtras)('finishing moves', () => {
  // (the new robots and arenas take part: their mod is on)
  beforeAll(() => loadExtras());

  it.each(FIGHTS)('robot %i beats robot %i in arena %i (seed %i) and finishes it', (w, l, arena, seed) => {
    const r = playFinish(w, l, arena, seed);
    expect(r.over, 'the fight ends').toBe(true);
    expect(r.winner).toBe(0);
    expect(r.finishers.length, 'a finishing move').toBeGreaterThan(0);
    for (const f of r.finishers) {
      expect(f.caught, `${f.kind} catches the beaten robot`).toBeGreaterThanOrEqual(0);
      expect(f.maxJump, `${f.kind} keeps the beaten robot in place`).toBeLessThan(150);
      // (Shadow's shadows do the catching, from the corner it walks to first)
      if (w !== HarId.SHADOW) expect(f.minGap, `${f.kind} touches the beaten robot`).toBeLessThanOrEqual(1);
      else expect(f.winnerJump, 'Shadow walks to its corner').toBeLessThan(30);
    }
    const destruction = r.finishers.findLast((f) => f.kind === 'DESTRUCTION');
    if (destruction) {
      expect(destruction.whole, 'the beaten robot never comes back whole').toBe(0);
      expect(r.left, 'nothing is left of it (Z), or a heap of scrap (W)').toMatch(/^[ZW]$/);
    }
  });

  it("every robot's destruction was seen (but Pyros', which the computer never does)", () => {
    const seen = new Set<number>();
    for (const [w, l, arena, seed] of FIGHTS) if (playFinish(w, l, arena, seed).finishers.some((f) => f.kind === 'DESTRUCTION')) seen.add(w);
    expect([...Array(15).keys()].filter((w) => !seen.has(w))).toEqual([HarId.PYROS]);
  });

  it("Shredder's scrap shows all its frames", () => {
    // ("beujf2jfE3" is be, u, jf2, jf: read as uj and a stray f2, 15 of the 26 were left out)
    const script = getScript(loadAf(HarId.SHREDDER).moves[34]!.ani.animationString);
    expect(script.frames.map((f) => String.fromCharCode(65 + f.sprite)).join('')).toBe('AABCDEFGHDEFGHDEFGHDEFGHIJ');
  });
});
