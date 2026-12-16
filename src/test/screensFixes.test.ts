// Reports #27, #33, #34 and #35: Kreissack's warning on the VS screen fits the screen under a title no robot covers;
// the holding bay hums and its welder crackles, jets roar over the desert; the screens other than fights show their
// widescreen pictures where they have them, drawn through the palette entries that keep the artwork's colors; the
// newsroom's photos have pictures in the remastered look. And #39: no portrait covers the pilots' words on the VS screen.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { audio } from '../audio/audio';
import { HarId, HarState, OBJECT_FACE_LEFT, PilotId, SceneId } from '../game/constants';
import { setTextAudit } from '../game/gui/text';
import { arenaScreengrabWinner, harScreencapsCompress, SCREENCAP_POSE } from '../game/harScreencap';
import { harData } from '../game/objects/har';
import { setPlayerPilot } from '../game/quickFight';
import type { VsScene } from '../game/scenes/vs';
import { settings } from '../game/settings';
import { drawList, WIDE_ART, WIDE_MIRROR } from '../video/draw';
import { sideEntries } from '../video/hd/extend';
import { stillRequests } from '../video/hd/stills';
import { LANGUAGES } from '../i18n/languages';
import { createGame, hasGameData, HeadlessRunner, useLanguageFiles } from './harness';

afterEach(() => vi.restoreAllMocks());

describe.skipIf(!hasGameData)("Kreissack's warning (difficulty too low for him)", () => {
  function kreissack() {
    const gs = createGame(SceneId.MELEE);
    gs.setupAi(1);
    setPlayerPilot(gs, 0, 1, HarId.JAGUAR);
    setPlayerPilot(gs, 1, PilotId.KREISSACK, HarId.NOVA);
    settings().gameplay.difficulty = 1;
    gs.swapScene(SceneId.VS);
    new HeadlessRunner(gs).advance(200);
    const vs = gs.sc as VsScene;
    drawList.begin();
    gs.render();
    return { gs, vs, cmds: drawList.cmds.slice(0, drawList.count) };
  }

  it('ends on the screen', () => {
    const { vs, cmds } = kreissack();
    expect(vs.tooPatheticDialog.isVisible()).toBe(true);
    const words = cmds.filter((c) => c.surf.source?.kind === 'font' && c.y >= 100);
    expect(words.length).toBeGreaterThan(20);
    expect(Math.max(...words.map((c) => c.y + c.h))).toBeLessThanOrEqual(200);
  });

  it('comes under the title, which is drawn over the robots', () => {
    const { vs, cmds } = kreissack();
    expect(vs.vsText?.str).toMatch(/kreissack/i);
    const title = cmds.findIndex((c) => c.surf.source?.kind === 'font' && c.y < 12);
    const robot = cmds.findLastIndex((c) => c.surf.source?.key?.startsWith('VS.BK/5/'));
    expect(robot).toBeGreaterThanOrEqual(0);
    expect(title).toBeGreaterThan(robot);
  });
});

describe.skipIf(!hasGameData)("the pilots' words on the VS screen", () => {
  const difficulty0 = settings().gameplay.difficulty;
  afterEach(() => {
    useLanguageFiles('en');
    setTextAudit(null);
    settings().gameplay.difficulty = difficulty0;
  });

  // (the widest portraits: Major Kreissack's, whose shoulders covered the ends of his own lines, and Raven's)
  const OPPONENTS: [number, number, number][] = [
    [PilotId.KREISSACK, HarId.NOVA, 3], [PilotId.KREISSACK, HarId.NOVA, 1], [PilotId.RAVEN, HarId.SHADOW, 3],
  ];

  it.each(LANGUAGES.map((l) => l.code))('stay clear of the portraits, all of them shown (%s)', (code) => {
    createGame(SceneId.MENU);
    useLanguageFiles(code);
    const cut: string[] = [];
    setTextAudit((h) => {
      if (h.kind === 'clipped') cut.push(h.text);
    });
    for (const [b, har, difficulty] of OPPONENTS) {
      for (let a = 0; a < 10; a++) {
        const gs = createGame(SceneId.MELEE);
        gs.setupAi(1);
        setPlayerPilot(gs, 0, a, HarId.JAGUAR);
        setPlayerPilot(gs, 1, b, har);
        settings().gameplay.difficulty = difficulty;
        gs.swapScene(SceneId.VS);
        new HeadlessRunner(gs).advance(60);
        const vs = gs.sc as VsScene;
        // The screen's pixels the two portraits cover (VS.BK animation 4).
        const covered = new Set<number>();
        for (const { obj } of gs.objects) {
          if (obj.curAnimation?.id !== 4) continue;
          const at = obj.renderBounds()!;
          const { surf } = at;
          for (let y = 0; y < surf.h; y++) {
            for (let x = 0; x < surf.w; x++) {
              const i = obj.direction === OBJECT_FACE_LEFT ? surf.w - 1 - x : x;
              if (surf.data[y * surf.w + i] !== surf.transparent) covered.add((Math.trunc(at.y) + y) * 320 + Math.trunc(at.x) + x);
            }
          }
        }
        expect(covered.size).toBeGreaterThan(2000);
        const hidden = vs.insults.flatMap((text, i) => {
          const [x0, y0] = vs.insultPos[i];
          return (text?.glyphs() ?? []).filter((g) => {
            expect(y0 + g.y + g.h).toBeLessThanOrEqual(200);
            for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (covered.has((y0 + g.y + y) * 320 + x0 + g.x + x)) return true;
            return false;
          });
        });
        expect(hidden.length, `pilot ${a} against pilot ${b}, difficulty ${difficulty}`).toBe(0);
      }
    }
    expect(cut).toEqual([]);
  });

  it('keep their places where nothing covers them', () => {
    const gs = createGame(SceneId.MELEE);
    gs.setupAi(1);
    setPlayerPilot(gs, 0, PilotId.CRYSTAL, HarId.JAGUAR);
    setPlayerPilot(gs, 1, PilotId.STEFFAN, HarId.SHADOW);
    gs.swapScene(SceneId.VS);
    expect((gs.sc as VsScene).insultPos).toEqual([[77, 150], [110, 170]]);
  });
});

describe.skipIf(!hasGameData)("the places' sounds", () => {
  it('the holding bay hums while the VS screen shows, and its welder crackles', () => {
    const hum = vi.spyOn(audio, 'startHum');
    const stop = vi.spyOn(audio, 'stopHum');
    const weld = vi.spyOn(audio, 'weld');
    const gs = createGame(SceneId.MELEE);
    gs.setupAi(1);
    gs.swapScene(SceneId.VS);
    expect(hum).toHaveBeenCalledTimes(1);
    new HeadlessRunner(gs).advance(20000);
    expect(weld).toHaveBeenCalled();
    expect(Math.abs(weld.mock.calls[0][0])).toBeLessThanOrEqual(100);
    gs.swapScene(SceneId.MENU);
    expect(stop).toHaveBeenCalled();
  });

  it('jets roar over the desert', () => {
    const jet = vi.spyOn(audio, 'jet');
    const gs = createGame(SceneId.MENU);
    gs.matchSettings.hazards = true;
    gs.swapScene(SceneId.ARENA4);
    const run = new HeadlessRunner(gs);
    for (let t = 0; t < 120000 && jet.mock.calls.length === 0; t += 500) {
      // (nobody gets hurt: only the jets matter)
      for (let i = 0; i < 2; i++) harData(gs.findObject(gs.getPlayer(i).harObjId)!).health = 200;
      run.advance(500);
    }
    expect(jet).toHaveBeenCalled();
  });
});

describe.skipIf(!hasGameData)('the screens around the fights', () => {
  it('show their widescreen pictures where they have them (fights extend the arena)', () => {
    const gs = createGame(SceneId.MENU);
    drawList.begin();
    gs.render();
    expect(drawList.wideStyle).toBe(WIDE_ART);
    gs.swapScene(SceneId.ARENA0);
    drawList.begin();
    gs.render();
    expect(drawList.wideStyle).toBe(WIDE_MIRROR);
  });

  it("the newsroom's photos ask for their pictures in the remastered look", () => {
    stillRequests.length = 0;
    const gs = createGame(SceneId.MENU);
    gs.swapScene(SceneId.ARENA0);
    const run = new HeadlessRunner(gs);
    run.advance(4000);
    const o1 = gs.findObject(gs.getPlayer(0).harObjId)!;
    harData(o1).state = HarState.VICTORY;
    arenaScreengrabWinner(gs);
    const caps = gs.getPlayer(0).screencaps;
    const raw = caps.raw[SCREENCAP_POSE]!;
    expect(raw.hdStill).toBeTruthy();
    expect(stillRequests).toContain(raw.hdStill);
    expect([raw.hdStill!.w, raw.hdStill!.h]).toEqual([raw.w, raw.h]);
    // (the newsroom's grey copy shows the same picture)
    harScreencapsCompress(caps, (gs.sc as unknown as { bk: { palettes: never[] } }).bk.palettes[0], SCREENCAP_POSE);
    expect(caps.cap[SCREENCAP_POSE]!.hdStill).toBe(raw.hdStill);
  });
});

describe("the places' sounds with the sound volume at 0", () => {
  it('play no jet or welder (a jet cannot ramp its volume to 0, and would throw in the fight)', () => {
    const made: string[] = [];
    // (Web Audio's exponential ramps reject a target of 0, like browsers do)
    const param = () => ({
      value: 0, setValueAtTime() {}, linearRampToValueAtTime() {},
      exponentialRampToValueAtTime(v: number) { if (v === 0) throw new RangeError('target 0'); },
    });
    const node = (kind: string) => () => {
      made.push(kind);
      return { connect: (n: unknown) => n, start() {}, stop() {}, gain: param(), frequency: param(), Q: param(), pan: param(), type: '', buffer: null, loop: false };
    };
    const ctx = { currentTime: 10, createBufferSource: node('source'), createBiquadFilter: node('filter'), createGain: node('gain'), createStereoPanner: node('panner') };
    const a = audio as unknown as Record<string, unknown>;
    const keys = ['ctx', 'mix', 'noiseBuffer', 'ambience', 'soundVolume', 'jetQuietUntil', 'weldUntil'];
    const saved = Object.fromEntries(keys.map((k) => [k, a[k]]));
    try {
      Object.assign(a, { ctx, mix: {}, noiseBuffer: { duration: 2 }, ambience: true, soundVolume: 0, jetQuietUntil: 0, weldUntil: 0 });
      expect(() => {
        audio.jet(40);
        audio.weld(-20);
      }).not.toThrow();
      expect(made).toEqual([]);
      a.soundVolume = 0.5;
      audio.jet(40);
      expect(made.length).toBeGreaterThan(0);
    } finally {
      Object.assign(a, saved);
    }
  });
});

describe("a screen's painted widescreen sides", () => {
  // END1's: its artwork has entry 0 dark blue (its shadow), the game makes it black; entry 106 is a grey VGA's 6 bits
  // round one apart; entry 40 is a robot color of the player's on the tournaments' screens.
  const base = new Uint8Array(256 * 4);
  const live = new Uint8Array(256 * 3);
  const set = (i: number, b: number[], l: number[]) => {
    base.set([...b, 255], i * 4);
    live.set(l, i * 3);
  };
  set(0, [0, 12, 32], [0, 0, 0]);
  set(6, [0, 40, 97], [0, 40, 97]);
  set(106, [36, 36, 36], [35, 35, 35]);
  set(40, [60, 60, 60], [252, 220, 0]);
  const used = [0, 6, 40, 106];

  it('leave out the entries the live palette has made something else than the artwork', () => {
    const e = sideEntries(used, base, live, 8);
    expect([e[0], e[6], e[40], e[106]]).toEqual([2, 1, 2, 1]);
    expect(e.reduce((n, v) => n + (v ? 1 : 0), 0)).toBe(4);
  });

  it("fights keep them all (the arenas' palette effects are their own)", () => {
    const e = sideEntries(used, null, live, 8);
    expect([e[0], e[6], e[40], e[106]]).toEqual([1, 1, 1, 1]);
  });
});
