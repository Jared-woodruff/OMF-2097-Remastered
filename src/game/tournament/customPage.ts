// MORE MODES > MY TOURNAMENTS: make custom tournaments (tournament/custom.ts). The list shows the six slots; a tournament is
// edited in place: its name (type it), the tournament it is made from, how many opponents, their robots and the prize
// money. They are played from TOURNAMENT PLAY like the others. E / SAVE FILE shares one as a .omftrn file, I loads them.
import type { PointerKind } from '../../controller/mouse';
import { localizedLocale } from '../../formats/tournament';
import { pickFiles, saveFile } from '../../platform/files';
import { loadTournament } from '../../resources/resources';
import { video } from '../../video/draw';
import { Surface } from '../../video/surface';
import { ACT_DOWN, ACT_KICK, ACT_LEFT, ACT_PUNCH, ACT_RIGHT, ACT_UP, type CtrlType } from '../constants';
import { FontSize, HAlign } from '../gui/text';
import { Page, PC } from '../gui/page';
import { playMenuSound } from '../gui/widgets';
import { typedChar, type TypedKey } from '../scenes/mainmenu/keyNames';
import {
  baseTournaments, cleanTitle, CUSTOM_SLOTS, customTournaments, defaultTitle, defaultTournament, fileNameOf, newRobotsAvailable,
  PRIZE_NAMES, readTournamentSpec, ROBOT_NAMES, setCustomTournament, SIZE_NAMES, type CustomTournamentSpec,
} from './custom';
import { sgEnrolledIn } from '../../resources/sgmanager';
import { tr, trn, trKey } from '../../i18n/i18n';

type Row = 'name' | 'base' | 'size' | 'robots' | 'prize' | 'file';
const ROWS: Row[] = ['name', 'base', 'size', 'robots', 'prize', 'file'];
const LABELS: Record<Row, string> = { name: trKey('NAME'), base: trKey('MADE FROM'), size: trKey('OPPONENTS'), robots: trKey('THEIR ROBOTS'), prize: trKey('PRIZE MONEY'), file: trKey('SAVE FILE') };
/** The list's rows (native pixels): the first one's top, and their height (a name, and under it what it is). */
const LIST_Y = 40;
const LIST_ROW = 21;

/** A tournament's title in the game's language. */
function baseTitle(file: string): string {
  try {
    return (localizedLocale(loadTournament(file))?.title || file).toUpperCase();
  } catch {
    return file;
  }
}

export class CustomTournamentsPage extends Page {
  private slot = -1;
  private sel = 0;
  private row = 0;
  private spec: CustomTournamentSpec = defaultTournament();
  private dot: Surface | null = null;
  private confirmDelete = false;
  private status = '';
  /** The tournament being edited has a saved pilot in it. */
  private locked = false;

  override back(): boolean {
    if (this.confirmDelete) {
      this.confirmDelete = false;
      this.status = '';
      return true;
    }
    if (this.slot >= 0) {
      this.slot = -1;
      this.status = '';
      return true;
    }
    return false;
  }

  private open(slot: number): void {
    const s = customTournaments()[slot];
    this.slot = slot;
    this.spec = s ? { ...s } : { ...defaultTournament(), name: defaultTitle(slot) };
    if (!s) this.store();
    // (a saved pilot is in it: its opponents and prizes must stay as they are, only its name can change)
    this.locked = !!s && sgEnrolledIn(fileNameOf(slot));
    this.row = 0;
    this.status = this.locked ? tr('A SAVED PILOT IS IN IT: ONLY ITS NAME CAN CHANGE') : '';
    playMenuSound(20);
  }

  private store(): void {
    if (!setCustomTournament(this.slot, { ...this.spec, name: cleanTitle(this.spec.name) })) {
      this.status = tr('ITS TOURNAMENT IS NOT INSTALLED');
    }
  }

  private step(d: number): void {
    const s = this.spec;
    if (this.locked && ROWS[this.row] !== 'name') {
      this.status = tr('A SAVED PILOT IS IN IT: ONLY ITS NAME CAN CHANGE');
      return;
    }
    const wrap = (v: number, n: number) => (v + d + n) % n;
    switch (ROWS[this.row]) {
      case 'base': {
        const list = baseTournaments();
        if (!list.length) return;
        s.base = list[wrap(Math.max(0, list.indexOf(s.base)), list.length)];
        break;
      }
      case 'size': s.size = wrap(s.size, SIZE_NAMES.length); break;
      case 'robots':
        if (!newRobotsAvailable()) {
          this.status = tr('TURN ON THE NEW ROBOTS AND ARENAS FIRST (EXTRAS > MODS)');
          return;
        }
        s.robots = wrap(s.robots, ROBOT_NAMES.length);
        break;
      case 'prize': s.prize = wrap(s.prize, PRIZE_NAMES.length); break;
      default: return;
    }
    this.store();
    playMenuSound(19);
  }

  private exportSpec(spec: CustomTournamentSpec): void {
    const name = `${spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.omftrn`;
    saveFile(name, new TextEncoder().encode(JSON.stringify(spec, null, 2)), 'application/json').then(
      () => (this.status = tr('SAVED')),
      () => (this.status = tr('THE FILE COULD NOT BE SAVED')),
    );
    playMenuSound(20);
  }

  private async importFiles(): Promise<void> {
    const files = await pickFiles('.omftrn,.json');
    this.confirmDelete = false;
    let n = 0;
    for (const f of files) {
      try {
        const spec = readTournamentSpec(JSON.parse(await f.text()));
        const free = customTournaments().findIndex((s) => !s);
        if (!spec || free < 0) continue;
        setCustomTournament(free, spec);
        n++;
      } catch {
        // not a tournament file
      }
    }
    this.status = n ? trn(n, 'LOADED {n} TOURNAMENT', 'LOADED {n} TOURNAMENTS') : files.length ? tr('NOTHING COULD BE LOADED (OR NO FREE SLOT)') : '';
  }

  override action(action: number, _source: CtrlType): number {
    if (this.slot < 0) {
      if (action & ACT_UP) this.sel = (this.sel + CUSTOM_SLOTS - 1) % CUSTOM_SLOTS;
      else if (action & ACT_DOWN) this.sel = (this.sel + 1) % CUSTOM_SLOTS;
      else if (action & (ACT_PUNCH | ACT_KICK)) this.open(this.sel);
      if (action & (ACT_UP | ACT_DOWN)) {
        this.confirmDelete = false;
        playMenuSound(19);
      }
      return 1;
    }
    if (action & ACT_UP) this.row = (this.row + ROWS.length - 1) % ROWS.length;
    else if (action & ACT_DOWN) this.row = (this.row + 1) % ROWS.length;
    else if (action & ACT_LEFT) this.step(-1);
    else if (action & ACT_RIGHT) this.step(1);
    else if (action & ACT_PUNCH && ROWS[this.row] === 'file') this.exportSpec(this.spec);
    if (action & (ACT_UP | ACT_DOWN)) playMenuSound(19);
    return 1;
  }

  override key(code: string, e?: TypedKey): boolean {
    if (this.slot < 0) {
      if (code === 'Delete' || code === 'Backspace') {
        if (!customTournaments()[this.sel]) return true;
        if (sgEnrolledIn(fileNameOf(this.sel))) {
          this.status = tr('A SAVED PILOT IS IN THIS TOURNAMENT: DELETE THE PILOT FIRST');
          return true;
        }
        if (!this.confirmDelete) {
          this.confirmDelete = true;
          this.status = tr('PRESS DELETE AGAIN TO DELETE THIS TOURNAMENT');
        } else {
          setCustomTournament(this.sel, null);
          this.confirmDelete = false;
          this.status = tr('DELETED');
          playMenuSound(20);
        }
        return true;
      }
      if (code === 'KeyE') {
        const s = customTournaments()[this.sel];
        if (s) this.exportSpec(s);
        return true;
      }
      if (code === 'KeyI') {
        void this.importFiles();
        return true;
      }
      return false;
    }
    if (ROWS[this.row] !== 'name') return false;
    const s = this.spec;
    if (code === 'Backspace') {
      s.name = s.name.slice(0, -1);
    } else {
      // (what the player's keyboard types: a name holds A-Z, 0-9 and spaces, - types a space)
      const ch = typedChar(code, e, (c) => /^[A-Z0-9-]$/.test(c));
      if (!ch) return false;
      s.name = (ch === '-' ? `${s.name} ` : s.name + ch).slice(0, 24);
    }
    this.store();
    return true;
  }

  override pointer(x: number, y: number, kind: PointerKind): boolean {
    if (kind !== 'click') return false;
    if (this.slot < 0) {
      const i = Math.floor((y - LIST_Y + 3) / LIST_ROW);
      if (i >= 0 && i < CUSTOM_SLOTS && x > 20 && x < 300) {
        if (i === this.sel) this.open(i);
        else {
          this.sel = i;
          this.confirmDelete = false;
        }
        return true;
      }
      return false;
    }
    const i = Math.floor((y - 44) / 16);
    if (i >= 0 && i < ROWS.length) {
      if (i === this.row) {
        if (ROWS[i] === 'file') this.exportSpec(this.spec);
        else this.step(x > 200 ? 1 : -1);
      } else {
        this.row = i;
      }
      return true;
    }
    return false;
  }

  private box(x: number, y: number, w: number, h: number, color: number): void {
    this.dot ??= new Surface(1, 1, new Uint8Array([1]), 0);
    video.drawFull(this.dot, x, y, w, h, 0, 0, color - 1, 255, 255, 0, 0);
  }

  override render(): void {
    if (this.slot < 0) this.renderList();
    else this.renderEditor();
  }

  private renderList(): void {
    this.drawFrame(tr('TOURNAMENTS'));
    this.drawText('st', this.status || tr('PLAY YOUR OWN TOURNAMENTS FROM TOURNAMENT PLAY'), 160, 25, FontSize.SMALL,
      this.confirmDelete ? PC.red : PC.dim, HAlign.CENTER);
    const list = customTournaments();
    for (let i = 0; i < CUSTOM_SLOTS; i++) {
      const s = list[i];
      const y = LIST_Y + i * LIST_ROW;
      const sel = i === this.sel;
      if (sel) this.box(22, y - 3, 276, LIST_ROW - 1, PC.select);
      this.drawText(`n${i}`, `${i + 1}`, 30, s ? y + 1 : y + 4, FontSize.SMALL, PC.dim);
      if (s) {
        // (the name, and under it what it is: side by side they ran into each other)
        this.drawText(`s${i}`, s.name, 44, y, FontSize.BIG, sel ? PC.white : PC.grey);
        this.drawText(`d${i}`, `${tr(SIZE_NAMES[s.size])}, ${tr(ROBOT_NAMES[s.robots])}`, 44, y + 10, FontSize.SMALL, sel ? PC.gold : PC.dim);
      } else {
        this.drawText(`s${i}`, tr('EMPTY: ENTER MAKES A NEW TOURNAMENT'), 44, y + 4, FontSize.SMALL, sel ? PC.grey : PC.dark);
      }
    }
    this.drawText('h1', tr('ENTER MAKE / EDIT   E SAVE FILE   I LOAD FILES'), 160, 172, FontSize.SMALL, PC.dim, HAlign.CENTER);
    this.drawText('h2', tr('DEL DELETE   ESC BACK'), 160, 182, FontSize.SMALL, PC.dim, HAlign.CENTER);
  }

  private renderEditor(): void {
    const s = this.spec;
    this.drawFrame(tr('TOURNAMENT {n}', { n: this.slot + 1 }));
    const value = (r: Row): string => {
      switch (r) {
        case 'name': return s.name || '_';
        case 'base': return baseTitle(s.base);
        case 'size': return tr(SIZE_NAMES[s.size]);
        case 'robots': return tr(ROBOT_NAMES[s.robots]);
        case 'prize': return tr(PRIZE_NAMES[s.prize]);
        default: return '';
      }
    };
    ROWS.forEach((r, i) => {
      const y = 44 + i * 16;
      const sel = i === this.row;
      if (sel) this.box(14, y - 3, 292, 13, PC.select);
      this.drawText(`l${i}`, tr(LABELS[r]), 22, y, FontSize.SMALL, r === 'file' ? (sel ? PC.gold : PC.orange) : sel ? PC.white : PC.grey);
      if (r !== 'file') this.drawText(`v${i}`, r === 'name' ? value(r) : `< ${value(r)} >`, 110, y, FontSize.SMALL, sel ? PC.gold : PC.white);
    });
    const hint = this.status || (ROWS[this.row] === 'name' ? tr('TYPE A NAME (- FOR A SPACE)   ESC LIST') : tr('< > CHANGE   ESC LIST'));
    this.drawText('h', hint, 160, 150, FontSize.SMALL, this.status ? PC.gold : PC.dim, HAlign.CENTER);
    this.drawText('h2', tr('JOIN IT FROM THE LIST IN TOURNAMENT PLAY'), 160, 172, FontSize.SMALL, PC.dim, HAlign.CENTER);
  }
}
