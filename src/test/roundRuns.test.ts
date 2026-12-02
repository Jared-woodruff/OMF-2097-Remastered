// Reports #28 and #32: a robot with less than one percent of its health left still shows a sliver of its bar, and a
// run of consecutive hits (or a combo) ends with the round it was made in: scored at the knockout, not in the next
// round, where the first hit taken or recovery scored it ("16 consecutive hits" while the opponent was unharmed).
import { afterEach, describe, expect, it } from 'vitest';
import type { HarEvent } from '../controller/controller';
import { setKeyState } from '../controller/input';
import { HarEventType, SceneId } from '../game/constants';
import { ARENA_STATE_FIGHTING, harData } from '../game/objects/har';
import type { ArenaScene } from '../game/scenes/arena';
import { ChrScore } from '../game/score';
import { createGame, hasGameData, HeadlessRunner } from './harness';

const KEYS = ['ArrowRight', 'Enter', 'ShiftRight'];
afterEach(() => { for (const k of KEYS) setKeyState(k, false); });

function fight() {
  const gs = createGame(SceneId.MENU);
  gs.setupKeyboard(0, 0);
  gs.setupKeyboard(1, 1);
  gs.matchSettings.rounds = 1;
  gs.swapScene(SceneId.ARENA0);
  const run = new HeadlessRunner(gs);
  const arena = gs.sc as ArenaScene;
  for (let t = 0; t < 10000 && arena.state !== ARENA_STATE_FIGHTING; t += 50) run.advance(50);
  return { gs, run, arena };
}

describe.skipIf(!hasGameData)('a run of hits', () => {
  it('is scored when the round is won, and a new round starts without it', () => {
    createGame(SceneId.MENU);
    const s = new ChrScore();
    for (let i = 0; i < 5; i++) s.hit(100);
    s.endRound(160);
    expect(s.consecutiveHits).toBe(0);
    expect(s.comboHits).toBe(0);
    const texts = s.texts.map((t) => t.text.str.toLowerCase());
    expect(texts.some((t) => t.startsWith('5 hit combo'))).toBe(true);
    expect(texts.some((t) => t.startsWith('5 consecutive hits'))).toBe(true);
    // (what is left of a round is dropped)
    for (let i = 0; i < 5; i++) s.hit(100);
    s.clearRuns();
    expect(s.interrupt(160)).toBe(false);
    expect(s.endCombo(160)).toBe(false);
  });

  it("is scored at the knockout, in its round, and the next round starts from none", () => {
    const { gs, run, arena } = fight();
    const score = gs.getPlayer(0).score;
    // A run of hits in round one (as player 1 lands them), then the knockout blow.
    for (let i = 0; i < 6; i++) score.hit(100);
    harData(gs.findObject(gs.getPlayer(1).harObjId)!).health = 1;
    for (let i = 0; i < 60 && score.rounds === 0; i++) {
      setKeyState('ArrowRight', true);
      run.advance(150);
      setKeyState('ArrowRight', false);
      const k = i % 2 ? 'ShiftRight' : 'Enter';
      setKeyState(k, true);
      run.advance(60);
      setKeyState(k, false);
    }
    expect(score.rounds).toBe(1);
    // (scored on the arena's next tick, once the knockout's hit pause is over)
    for (let i = 0; i < 40 && score.consecutiveHits > 0; i++) run.advance(50);
    expect(score.consecutiveHits).toBe(0);
    expect(score.texts.some((t) => /^7 consecutive hits/i.test(t.text.str))).toBe(true);
    // On to round two: nothing of round one's runs.
    for (let t = 0; t < 20000 && arena.round === 0; t += 50) run.advance(50);
    expect(arena.round).toBe(1);
    const p2 = gs.getPlayer(1).score;
    expect([score.consecutiveHits, score.comboHits, p2.consecutiveHits, p2.comboHits]).toEqual([0, 0, 0, 0]);
  });

  it("counts a projectile's knockout hit, which is told after the knockout", () => {
    const { gs, run, arena } = fight();
    const score = gs.getPlayer(0).score;
    for (let i = 0; i < 3; i++) score.hit(100);
    // A projectile's knockout, in the order the robots tell it: the defeat, then the hit that dealt it.
    const hook = (e: HarEvent) => (arena as unknown as { harHook(e: HarEvent): void }).harHook(e);
    harData(gs.findObject(gs.getPlayer(1).harObjId)!).health = 0;
    hook({ type: HarEventType.DEFEAT, playerId: 1 });
    hook({ type: HarEventType.TAKE_HIT_PROJECTILE, playerId: 1, move: { points: 100 } as never });
    for (let i = 0; i < 40 && score.consecutiveHits > 0; i++) run.advance(50);
    expect(score.texts.some((t) => /^4 consecutive hits/i.test(t.text.str))).toBe(true);
    expect(score.texts.some((t) => /^4 hit combo/i.test(t.text.str))).toBe(true);
    expect([score.consecutiveHits, score.comboHits]).toEqual([0, 0]);
  });
});

describe.skipIf(!hasGameData)('the health bar', () => {
  it('shows a sliver while any health is left', () => {
    const { gs, run, arena } = fight();
    const p2 = harData(gs.findObject(gs.getPlayer(1).harObjId)!);
    p2.health = 1;
    expect(p2.health / p2.healthMax).toBeLessThan(0.01);
    run.advance(50);
    expect(arena.healthBars[1].percentage).toBe(1);
    p2.health = 0;
    run.advance(50);
    expect(arena.healthBars[1].percentage).toBe(0);
  });
});
