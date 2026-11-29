// The fight's sounds end with it (issue #21): Electra's victory and defeat crackle with a static over a second long,
// again and again to the end of the fight, and the last ones went on over the next screen. The arena fades out the
// sounds still playing as it closes.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { audio } from '../audio/audio';
import { setKeyState } from '../controller/input';
import { HarId, SceneId } from '../game/constants';
import { ARENA_STATE_FIGHTING, harData } from '../game/objects/har';
import type { ArenaScene } from '../game/scenes/arena';
import { getFile } from '../resources/files';
import { soundBank } from '../resources/resources';
import { createGame, hasGameData, HeadlessRunner, installBrowserShims, loadGameData } from './harness';

const KEYS = ['ArrowRight', 'Enter', 'ShiftRight'];
afterEach(() => { for (const k of KEYS) setKeyState(k, false); });

/** Seconds until the last sound effect playing now ends (the mixer's own reckoning, in real time). */
function soundLeft(): number {
  const now = performance.now() / 1000;
  return Math.max(0, ...(audio as unknown as { channels: { endTime: number }[] }).channels.map((c) => c.endTime - now));
}

describe.skipIf(!hasGameData)("a fight's sounds", () => {
  beforeAll(async () => {
    // (the sounds loaded and the channels kept, without Web Audio: see audiopath.test.ts)
    installBrowserShims();
    loadGameData();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await audio.init(soundBank(), (name) => getFile(name));
  });

  for (const electraWins of [false, true]) {
    it(`fade out as the arena closes (Electra ${electraWins ? 'wins' : 'loses'})`, () => {
      const gs = createGame(SceneId.MENU, [0, 1], electraWins ? [HarId.ELECTRA, HarId.JAGUAR] : [HarId.JAGUAR, HarId.ELECTRA]);
      gs.setupKeyboard(0, 0);
      gs.setupKeyboard(1, 1);
      gs.matchSettings.rounds = 0;
      gs.swapScene(SceneId.ARENA0);
      const run = new HeadlessRunner(gs);
      const arena = gs.sc as ArenaScene;
      for (let t = 0; t < 10000 && arena.state !== ARENA_STATE_FIGHTING; t += 50) run.advance(50);
      // Player 1 knocks player 2 out.
      harData(gs.findObject(gs.getPlayer(1).harObjId)!).health = 1;
      for (let i = 0; i < 150 && arena.arenaIsOver() < 0; i++) {
        setKeyState('ArrowRight', true);
        run.advance(150);
        setKeyState('ArrowRight', false);
        const k = i % 2 ? 'ShiftRight' : 'Enter';
        setKeyState(k, true);
        run.advance(60);
        setKeyState(k, false);
      }
      expect(arena.arenaIsOver()).toBe(0);
      // To the end of the fight: the static crackles on.
      let last = 0;
      for (let t = 0; t < 20000 && gs.sc === arena; t += 20) {
        last = soundLeft();
        run.advance(20);
      }
      expect(gs.sc).not.toBe(arena);
      expect(last).toBeGreaterThan(0.5);
      expect(soundLeft()).toBeLessThanOrEqual(0.25 + 0.05);
    });
  }
});
