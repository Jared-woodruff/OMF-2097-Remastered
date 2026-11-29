// Chronos' stasis (issue #20): the hit that freezes the enemy has its sound. The impact plays it only when the move
// landed (the 't' tag: the enemy hurt or blocking, or a hit pause), and stasis leaves the enemy frozen in whatever it
// was doing, without damage or a hit pause.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setKeyState } from '../controller/input';
import { HarId, SceneId } from '../game/constants';
import { harData } from '../game/objects/har';
import { fighterFile } from '../resources/resources';
import { createGame, hasGameData, HeadlessRunner } from './harness';

afterEach(() => setKeyState('Slash', false));

describe.skipIf(!hasGameData)("Chronos' stasis", () => {
  it('sounds as it freezes the enemy', () => {
    const gs = createGame(SceneId.MENU, [0, 1], [HarId.CHRONOS, HarId.KATANA]);
    gs.setupKeyboard(0, 0);
    gs.setupKeyboard(1, 1);
    gs.swapScene(SceneId.ARENA0);
    const run = new HeadlessRunner(gs);
    run.advance(3000);
    const enemy = harData(gs.findObject(gs.getPlayer(1).harObjId)!);
    // (the impact's sound: animation 37's 's23', through Chronos' sound table)
    const impact = fighterFile(HarId.CHRONOS).soundTable[23] - 1;
    const sounds: number[] = [];
    vi.spyOn(gs, 'playSound').mockImplementation((id: number) => void sounds.push(id));
    // The special button with no direction: the stasis ball.
    setKeyState('Slash', true);
    run.advance(60);
    setKeyState('Slash', false);
    for (let t = 0; t < 100 && !enemy.inStasisTicks; t++) run.advance(10);
    expect(enemy.inStasisTicks).toBeGreaterThan(0);
    expect(sounds).not.toContain(impact);
    run.advance(100);
    expect(sounds).toContain(impact);
  });
});
