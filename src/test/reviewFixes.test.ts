// Fixes of the December 2026 review that need no fight: a DELETE waiting for its second press belongs to the entry it
// was pressed on, voices that failed to load are tried again, unreadable picture zips are named.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SceneId } from '../game/constants';
import { CustomTournamentsPage } from '../game/tournament/customPage';
import { customTournaments, resetCustomTournaments, setCustomTournament } from '../game/tournament/custom';
import { picturesFromFiles } from '../studio/hd';
import { encodePng } from '../util/png';
import { settings } from '../game/settings';
import { overwriteQuestion } from '../game/scenes/mechlab';
import { FontSize, Text } from '../game/gui/text';
import { LANGUAGES } from '../i18n/languages';
import { createGame, hasGameData, installBrowserShims, useLanguageFiles } from './harness';

describe.skipIf(!hasGameData)('MY TOURNAMENTS', () => {
  beforeEach(() => resetCustomTournaments());
  afterEach(() => resetCustomTournaments());

  it('asks again before it deletes another entry than the one DELETE was pressed on', () => {
    createGame(SceneId.MENU);
    for (let i = 0; i < 2; i++) setCustomTournament(i, { v: 1, name: `CUP ${i}`, base: 'NORTH_AM.TRN', size: 1, robots: 0, prize: 0 });
    const page = new CustomTournamentsPage();
    const p = page as unknown as { sel: number; confirmDelete: boolean };
    page.render();
    page.key('Delete');
    expect(p.confirmDelete).toBe(true);
    // The second entry clicked (the list's rows: 21 pixels from line 40 on).
    page.pointer(160, 65, 'click');
    expect(p.sel).toBe(1);
    page.key('Delete');
    expect(customTournaments()[1]?.name).toBe('CUP 1');
    page.key('Delete');
    expect(customTournaments()[1]).toBeNull();
    expect(customTournaments()[0]?.name).toBe('CUP 0');
  });
});

describe('HD pictures brought into OMF Studio', () => {
  it('name a zip that cannot be read, and take the others', async () => {
    const unread: string[] = [];
    const files = [new File([new Uint8Array([80, 75, 3, 4, 9, 9, 9])], 'broken.zip'), new File([(await encodePng(2, 2, new Uint8Array(16).fill(255))).slice()], '11-A.png')];
    const pictures = await picturesFromFiles(files, unread);
    expect(pictures.size).toBe(1);
    expect(unread).toHaveLength(1);
    expect(unread[0]).toMatch(/^broken\.zip: it cannot be read/);
  });
});

describe('the remaster\'s announcer', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tries a line again that could not be loaded', async () => {
    installBrowserShims();
    const { announce, loadAnnouncer } = await import('../audio/announcer');
    const { audio } = await import('../audio/audio');
    settings().sound.announcer = 'male';
    let online = false;
    const fetched: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      fetched.push(url);
      if (!online) throw new TypeError('no connection');
      return new Response(new Uint8Array(4));
    });
    const decode = vi.spyOn(audio, 'decode').mockResolvedValue({} as AudioBuffer);
    const play = vi.spyOn(audio, 'playBuffer').mockReturnValue(undefined as never);
    const settle = () => new Promise((r) => setTimeout(r, 5));
    loadAnnouncer('male');
    await settle();
    const before = fetched.length;
    expect(before).toBeGreaterThan(0);
    online = true;
    announce('fight'); // (not there yet: loaded for the next time)
    await settle();
    expect(fetched.length).toBe(before + 1);
    announce('fight');
    expect(play).toHaveBeenCalledTimes(1);
    decode.mockRestore();
    play.mockRestore();
  });
});

describe.skipIf(!hasGameData)('the question before a new pilot replaces a saved one', () => {
  afterEach(() => useLanguageFiles('en'));

  it('fits its box in every language, with the longest name', () => {
    createGame(SceneId.MENU);
    const tall: string[] = [];
    for (const code of LANGUAGES.map((l) => l.code)) {
      useLanguageFiles(code);
      const str = overwriteQuestion('W'.repeat(16));
      const text = new Text(FontSize.SMALL, 200, 0x1000, str);
      if (text.height() > 48) tall.push(`${code} ${text.height()}`);
    }
    expect(tall).toEqual([]);
  });
});
