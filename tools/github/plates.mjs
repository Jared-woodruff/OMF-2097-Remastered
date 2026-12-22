// The remastered edition's plates: everything in the GitHub pages' pictures that is lettering, frame or button, as one
// HTML page (build.mjs shoots each element with a `data-plate` name; compose.py puts the robots and what moves between
// them). A picture has a plate behind its robot and one in front of it; the sizes are compose.py's.

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Line icons, 24 x 24. */
const ICONS = {
  play: '<path d="M7 4v16l13-8z" fill="currentColor" stroke="none"/>',
  window: '<path d="M3 5l8-1.2V11H3zM13 3.5L21 2.3V11h-8zM3 13h8v7.2L3 19zM13 13h8v8.7l-8-1.2z" fill="currentColor" stroke="none"/>',
  laptop: '<path d="M5 5h14v10H5zM2 19h20"/>',
  terminal: '<path d="M3 4.5h18v15H3zM7 9l3 3-3 3M12.5 15H17"/>',
  download: '<path d="M12 3v11.5M7 10l5 5 5-5M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
};
const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square">${ICONS[name]}</svg>`;

export function platesPage(c, root, pieces) {
  const out = [];
  const plate = (name, cls, w, h, html, style = '') =>
    out.push(`<div class="plate ${cls}" data-plate="${name}" style="width:${w}px;height:${h}px;${style}">${html}</div>`);
  /** A window onto an arena: `at` in the original's pixels, one of them `k` x 2.5 wide and `k` x 3 high. */
  const arena = (stage, [x, y], k) =>
    `background-image:url(${pieces}/arena${stage}.jpg);background-size:${1440 * k}px ${600 * k}px;background-position:${-x * 2.5 * k}px ${-y * 3 * k}px`;
  /** The panel with two corners cut off: its outline as a path. */
  const cut = (w, h, top, n, o = 0.75) => `M${n + o} ${top + o}H${w - o}V${h - n - o}L${w - n - o} ${h - o}H${o}V${top + n + o}Z`;
  const outline = (w, h, top, n, color) =>
    `<svg class="edge" width="${w}" height="${h}"><path d="${cut(w, h, top, n)}" fill="none" stroke="${color}" stroke-width="1.5"/></svg>`;

  // ---- the rounds' banners, and the other pages' headers ----
  const banner = (name, b, g) => {
    const { w, h, top, n } = g;
    plate(`${name}-back`, `banner ${g.cls}`, w, h,
      `<div class="pane" style="top:${top}px;${arena(b.stage, b.at, g.k)};--n:${n}px"></div>${outline(w, h, top, n, b.accent)}`, `--a:${b.accent}`);
    const lines = b.title;
    plate(`${name}-front`, `banner ${g.cls}`, w, h,
      `<div class="tag">${esc(b.tag)}</div>${b.health === undefined ? '' : `<div class="health"><i style="width:${b.health * 100}%"></i></div>`}` +
      `<div class="title ${lines.length === 1 ? 'one' : ''}">${lines.map((l) => `<span>${esc(l)}</span>`).join('')}</div><div class="cap">${esc(b.caption)}</div>`,
      `--a:${b.accent}`);
  };
  const WIDE = { w: 838, h: 240, top: 42, n: 16, k: 1, cls: 'wide' };
  const PHONE = { w: 324, h: 176, top: 34, n: 12, k: 2 / 3, cls: 'phone' };
  const DOC = { w: 838, h: 176, top: 42, n: 16, k: 1, cls: 'wide doc' };
  c.ROUNDS.forEach((r, i) => {
    const s = c.STAGES[r.stage];
    const b = { stage: r.stage, accent: s.accent, tag: `ROUND ${i + 1}`, health: (c.ROUNDS.length - i) / c.ROUNDS.length, title: r.title, caption: s.name };
    banner(`round-${r.key}`, { ...b, at: s.at }, WIDE);
    banner(`round-${r.key}-phone`, { ...b, title: r.short ?? r.title, at: s.phone }, PHONE);
  });
  const bonus = { stage: c.BONUS.stage, accent: '#ffb52e', tag: c.BONUS.tag, title: c.BONUS.title, caption: c.BONUS.caption };
  banner('bonus', { ...bonus, at: c.BONUS.at }, WIDE);
  banner('bonus-phone', { ...bonus, title: c.BONUS.short, caption: c.BONUS.phoneCaption, at: c.BONUS.phone }, PHONE);
  plate('coin', 'coin', 190, 38, '<b>INSERT COIN</b>');
  for (const d of c.DOCS) {
    const s = c.STAGES[d.stage];
    banner(`doc-${d.key}`, { stage: d.stage, accent: s.accent, tag: 'ONE MUST FALL 2097 REMASTERED', title: [d.title], caption: d.line, at: [s.at[0], s.at[1] + (d.dy ?? 14)] }, DOC);
    if (d.short) banner(`doc-${d.key}-phone`, { stage: d.stage, accent: s.accent, tag: 'ONE MUST FALL 2097', title: d.short, caption: s.name, at: s.phone }, PHONE);
  }

  plate('social', 'social', 640, 24, '<b>THE 1994 ROBOT FIGHTER, REBUILT IN HD</b><i>FREE</i><b>WINDOWS, MAC, LINUX, WEB</b>');

  // ---- the title picture: the F2 key, and what is on either side of its line ----
  for (const [suffix, w, h] of [['', 78, 72], ['-phone', 58, 54]]) {
    plate(`key${suffix}`, `keycap ${suffix ? 'small' : ''}`, w, h, '<div class="cap3d"><b>F2</b></div>');
  }
  for (const [suffix, w, h] of [['', 110, 36], ['-phone', 82, 30]]) {
    plate(`year-old${suffix}`, `years one ${suffix ? 'small' : ''}`, w, h, '<b class="old">1994</b>');
    plate(`year-now${suffix}`, `years one ${suffix ? 'small' : ''}`, w, h, '<b class="now">NOW</b>');
  }

  // ---- the two big buttons ----
  for (const b of c.BUTTONS) {
    plate(`btn-${b.key}`, `btn ${b.key}`, 412, 92, `<div class="face">${icon(b.icon)}<div><b>${b.label}</b><small>${b.sub}</small></div></div>`);
  }

  for (const y of c.SYSTEMS) {
    plate(`get-${y.key}`, 'btn get', 274, 104, `<div class="face">${icon(y.icon)}<div><b>${y.label}</b><small>${esc(y.sub)}</small><small class="size">${icon('download')}${y.size}</small></div></div>`);
  }

  // ---- F2 pressed in a real fight: the key, and which look is on ----
  for (const look of ['old', 'now']) {
    for (const down of ['', '-down']) {
      plate(`switch-${look}${down}`, `years switch is-${look} ${down ? 'down' : ''}`, 520, 84,
        '<b class="old">1994</b><b class="now">REMASTERED</b><div class="keycap"><div class="cap3d"><b>F2</b></div></div>');
    }
  }

  // (cut corners only where each look has its own picture: these would be dark in GitHub's light theme)
  for (const [name, w, h, color, n = 0] of [['f2', 838, 471, '#ff9a4a'], ['effects', 838, 300, '#ffe08a'], ['effects-phone', 324, 324, '#ffe08a'], ['credits', 838, 380, '#46e0f0'], ['studio', 838, 497, '#4a5cff'], ['fight', 600, 450, '#ffb52e', 16]]) {
    plate(`frame-${name}`, '', w, h, outline(w, h, 0, n, color));
  }

  // ---- the effects' strip ----
  c.EFFECTS.forEach((e, i) => plate(`effect-${i}`, 'effect', 200, 40, `<b>${e.title}</b>`, `--a:${e.accent}`));

  // ---- the original's arenas ----
  for (const { stage: i, look } of c.ARENAS) {
    const s = c.STAGES[i];
    plate(`arena-${i}-back`, 'tile', 163, 122, `<div class="pane" style="${arena(i, look, 0.36)}"></div>`, `--a:${s.accent}`);
    plate(`arena-${i}-front`, 'tile arena', 163, 122, `<div class="bar">${esc(s.name)}</div><i class="frame"></i>`, `--a:${s.accent}`);
  }

  // ---- the stage select ----
  c.ROUNDS.forEach((r, i) => {
    const s = c.STAGES[r.stage];
    plate(`tile-${r.key}-back`, 'tile', 204, 132, `<div class="pane" style="${arena(r.stage, s.tile, 2 / 3)}"></div>`, `--a:${s.accent}`);
    plate(`tile-${r.key}-front`, 'tile', 204, 132, `<div class="no">${i + 1}</div><div class="bar">${esc(r.nav)}</div><i class="frame"></i>`, `--a:${s.accent}`);
  });

  // ---- the robots, as on the pilot select ----
  c.ROBOTS.forEach((r) => {
    const key = r.name.toLowerCase();
    plate(`robot-${key}-back`, 'bot', 134, 186, '<div class="pane"></div>', `--a:${r.glow}`);
    plate(`robot-${key}-front`, 'bot', 134, 186, `<div class="who"><b>${r.name}</b><small>${r.pilot}</small></div><i class="frame"></i>`, `--a:${r.glow}`);
  });

  // ---- the pilots' strengths: their names, beside the bars that compose.py draws ----
  plate('stats', 'stats line', 552, 18, '<b>POWER</b><b style="left:174px">AGILITY</b><b style="left:364px">ENDURANCE</b>');
  plate('stats-phone', 'stats', 190, 66, '<b>POWER</b><b style="top:22px">AGILITY</b><b style="top:44px">ENDURANCE</b>');

  // ---- the feature cards (the footage goes behind them) ----
  for (const card of c.CARDS) {
    const s = c.STAGES[card.stage];
    plate(`card-${card.key}`, 'card', 412, 318, `<div class="foot"></div><div class="name">${esc(card.title)}</div><div class="line">${esc(card.line)}</div>` +
      `${card.door ? '<div class="door"><i></i>PLAY</div>' : ''}${outline(412, 318, 0, 14, s.accent)}`, `--a:${s.accent}`);
  }

  // ---- how it works ----
  for (const suffix of ['', '-phone']) {
    const g = c.PIPE[suffix];
    const at = ([x, y, w, h]) => `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    plate(`pipe${suffix}-back`, 'pipe', g.w, g.h, `<div class="desk"></div>${outline(g.w, g.h, 0, suffix ? 12 : 16, '#4a5cff')}`);
    plate(`pipe${suffix}`, `pipe ${suffix ? 'phone' : ''}`, g.w, g.h,
      g.boxes.map((b, i) => `<div class="box" style="${at(b)}"><b>${c.PIPE.text[i].title}</b><small>${c.PIPE.text[i].lines.map(esc).join(suffix ? ' ' : '<br>')}</small></div>`).join('') +
      g.shots.map(([x, y, w, h], i) => `<div class="under ${c.PIPE.shots[i].look}" style="${at([x, y + h, w, 38])}"><b>${c.PIPE.shots[i].title}</b><small>${esc(c.PIPE.shots[i].line)}</small></div>`).join('') +
      (g.note ? `<div class="note" style="${at(g.note)}">${c.PIPE.soft}</div>` : ''));
  }

  // ---- the end: CONTINUE? ----
  const end = c.STAGES[c.CONTINUE.stage];
  for (const [suffix, w, h, k, at] of [['', 838, 250, 1, end.at], ['-phone', 324, 230, 2 / 3, end.phone]]) {
    const cls = `cont ${suffix ? 'phone' : 'wide'}`;
    plate(`continue${suffix}-back`, cls, w, h, `<div class="pane" style="${arena(c.CONTINUE.stage, at, k)}"></div>`, `--a:${end.accent}`);
    plate(`continue${suffix}-front`, cls, w, h, `<div class="q">CONTINUE?</div><div class="go">${esc(c.CONTINUE.line)}</div><i class="frame"></i>`, `--a:${end.accent}`);
  }
  for (let d = 9; d >= 0; d--) plate(`digit-${d}`, 'digit', 130, 130, `<b>${d}</b>`);

  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(root)}</style></head><body>${out.join('\n')}</body></html>`;
}

const css = (root) => `
@font-face { font-family: OMF; src: url(${root}/public/fonts/Orbitron.ttf); font-weight: 400 900; }
* { box-sizing: border-box; }
html, body { background: transparent; }
body { margin: 0; padding: 30px; display: flex; flex-wrap: wrap; gap: 30px; align-items: flex-start; }
.plate { position: relative; flex: none; overflow: hidden; font-family: OMF; }
.plate > * { position: absolute; }

/* a round: the arena in a frame with two cut corners, dark where the title stands */
.banner .pane { left: 0; right: 0; bottom: 0; clip-path: polygon(var(--n) 0, 100% 0, 100% calc(100% - var(--n)), calc(100% - var(--n)) 100%, 0 100%, 0 var(--n)); background-repeat: no-repeat; }
.pane::before, .pane::after { content: ''; position: absolute; inset: 0; }
.banner .pane::before { background: linear-gradient(90deg, rgba(2, 3, 14, .96) 0, rgba(2, 3, 14, .84) 26%, rgba(2, 3, 14, .4) 48%, transparent 66%), linear-gradient(180deg, transparent 62%, rgba(2, 3, 14, .55)); }
.banner .pane::after { background: radial-gradient(60% 120% at 82% 60%, color-mix(in srgb, var(--a) 26%, transparent), transparent 70%); mix-blend-mode: screen; }
.banner.phone .pane::before { background: linear-gradient(90deg, rgba(2, 3, 14, .95) 0, rgba(2, 3, 14, .8) 34%, rgba(2, 3, 14, .35) 60%, transparent 80%), linear-gradient(180deg, transparent 62%, rgba(2, 3, 14, .55)); }
.edge { left: 0; top: 0; }
.tag { left: 26px; top: 24px; height: 28px; padding: 0 14px 0 13px; display: flex; align-items: center; font-weight: 900; font-size: 15px; letter-spacing: .1em; color: #1c0a00;
  background: linear-gradient(180deg, #ffe88f, #ffb52e 50%, #ff7a18); clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); }
.health { left: 166px; top: 31px; width: 250px; height: 15px; border-radius: 3px; overflow: hidden; background: repeating-linear-gradient(115deg, #2a1230 0 4px, #351a3e 4px 8px);
  border: 1.5px solid #b400c8; border-top-color: #4b004b; border-left-color: #4b004b; }
.health i { position: absolute; right: 0; top: 0; bottom: 0; background: linear-gradient(180deg, #ff9c9c 0, #f4486c 34%, #ee2d59 58%, #9b0a14); }
.title { left: 26px; top: 0; bottom: 0; padding-top: 43px; display: flex; flex-direction: column; justify-content: center; white-space: nowrap; font-weight: 900; font-size: 56px; line-height: 54px; letter-spacing: .035em; }
.title.one { font-size: 74px; line-height: 74px; }
.title span, .q { background: linear-gradient(180deg, #fff 8%, #eef3ff 34%, #b9c6e2 49%, #5d6b8d 52%, #9fb0d3 70%, #f4f8ff 96%); -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 2px 0 #070a18) drop-shadow(0 0 1px #000) drop-shadow(0 0 16px color-mix(in srgb, var(--a) 75%, transparent)); }
.cap { left: 27px; bottom: 13px; font-weight: 800; font-size: 11px; letter-spacing: .2em; color: #b8f2f2; text-shadow: 1px 1px 0 #1d4b5a, 0 0 8px rgba(80, 220, 240, .4); }
.phone .tag { left: 14px; top: 23px; height: 23px; font-size: 12.5px; padding: 0 11px 0 10px; clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); }
.phone .health { left: 122px; top: 28px; width: 88px; height: 12px; }
.phone .title { left: 14px; padding-top: 32px; font-size: 27px; line-height: 29px; letter-spacing: .02em; }
.phone .title.one { font-size: 38px; line-height: 40px; }
.phone .cap { left: 15px; bottom: 11px; font-size: 10px; }
.banner.doc .pane::before { background: linear-gradient(90deg, rgba(2, 3, 14, .96) 0, rgba(2, 3, 14, .86) 30%, rgba(2, 3, 14, .62) 48%, transparent 70%), linear-gradient(180deg, transparent 62%, rgba(2, 3, 14, .55)); }
.doc .tag { font-size: 11px; height: 24px; top: 30px; }
.doc .title { font-size: 46px; line-height: 46px; padding-top: 34px; }
.doc .cap { font: 500 14px/1.3 'Segoe UI', system-ui, sans-serif; letter-spacing: .01em; color: #d3dcf2; text-shadow: 0 1px 2px #000; bottom: 17px; }

/* the bonus stage */
.coin { display: grid; place-items: center; }
.coin b { position: static; font-weight: 900; font-size: 20px; letter-spacing: .08em; color: #ffe06a; text-shadow: 0 2px 0 #5a2600, 0 0 14px rgba(255, 170, 40, .9); }

.stats b { left: 0; top: 0; font-weight: 800; font-size: 10.5px; line-height: 22px; letter-spacing: .06em; color: #b9c8ff; }
.stats.line b { line-height: 18px; }

.social { display: flex; align-items: center; justify-content: center; gap: 12px; background: rgba(3, 4, 18, .88); border-top: 1px solid #2b43c8; }
.social b, .social i { position: static; white-space: nowrap; font-weight: 700; font-size: 11px; font-style: normal; letter-spacing: .05em; color: #cfe0ff; }
.social i { font-weight: 800; color: #14100a; background: linear-gradient(#ffd97a, #ff9a2c); padding: 1px 9px; }

/* how it works */
.pipe .desk { inset: 0; clip-path: polygon(16px 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%, 0 16px);
  background: linear-gradient(rgba(74, 92, 255, .1) 1px, transparent 1px) 0 0 / 22px 22px, linear-gradient(90deg, rgba(74, 92, 255, .1) 1px, transparent 1px) 0 0 / 22px 22px, radial-gradient(70% 90% at 70% 40%, #0d1444, #05071c); }
.pipe .box { display: flex; flex-direction: column; justify-content: center; padding: 0 0 0 16px; background: linear-gradient(180deg, #131c55, #080c30); box-shadow: inset 0 0 0 1.5px #4a5cff, inset 0 0 26px rgba(80, 110, 255, .22);
  clip-path: polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px); }
.pipe .box b { font-weight: 900; font-size: 16px; line-height: 22px; letter-spacing: .04em; color: #fff; white-space: nowrap; }
.pipe small { font: 600 12.5px/16px 'Segoe UI', system-ui, sans-serif; color: #c3cff2; }
.pipe .under b { display: block; font-weight: 900; font-size: 14px; line-height: 19px; padding-top: 3px; letter-spacing: .06em; color: #ffd76a; }
.pipe .under.vga b { color: #7dff7d; }
.pipe .under small { display: block; font-size: 12px; line-height: 15px; color: #8b95b5; }
.pipe .note { font: 800 10px/20px OMF; letter-spacing: .1em; color: #ffb52e; }
.pipe.phone .box { flex-direction: row; align-items: center; justify-content: flex-start; gap: 10px; }
.pipe.phone .box b { width: 104px; font-size: 14px; flex: none; }
.pipe.phone small { font-size: 12px; line-height: 15px; }
.pipe.phone .under b { font-size: 12.5px; }
.pipe.phone .under small { font-size: 11px; line-height: 13px; }

/* the F2 key and the two names beside its line */
.keycap { overflow: visible; }
.cap3d { position: absolute; inset: 0 0 5px; border-radius: 11px; display: grid; place-items: center; background: linear-gradient(180deg, #ffffff, #c9d1e6 88%, #8b96b8); box-shadow: 0 5px 0 #59638a, inset 0 0 0 1.5px #f8faff; }
.cap3d::before { content: ''; position: absolute; inset: 5px 8px 11px; border-radius: 8px; background: linear-gradient(180deg, #dbe2f3, #f7f9ff); box-shadow: inset 0 0 0 1px rgba(80, 95, 140, .35); }
.cap3d b { position: relative; margin-top: -7px; font-weight: 900; font-size: 25px; color: #101630; letter-spacing: .02em; }
.keycap.small .cap3d b { font-size: 18px; }
.years > b { top: 0; font-weight: 900; font-size: 17px; line-height: 22px; letter-spacing: .14em; padding: 6px 11px 6px 14px; background: rgba(3, 5, 20, .86); }
.years .old { right: calc(50% + 47px); color: #7dff7d; box-shadow: inset 0 0 0 1.5px #0000f3; }
.years .now { left: calc(50% + 47px); color: #ffe6a0; box-shadow: inset 0 0 0 1.5px #ffb52e; }
.years.one .old { right: 0; }
.years.one .now { left: 0; }
.years.small > b { font-size: 13px; line-height: 18px; padding: 5px 8px 5px 10px; }

/* the two big buttons */
.btn .face { inset: 4px 4px 8px; display: flex; align-items: center; justify-content: center; gap: 18px; clip-path: polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px); }
.btn .ico { width: 38px; height: 38px; }
.btn b { display: block; font-weight: 900; font-size: 29px; line-height: 31px; letter-spacing: .06em; }
.btn small { display: block; margin-top: 3px; font: 600 14px/17px 'Segoe UI', system-ui, sans-serif; }
.btn.play { filter: drop-shadow(0 4px 0 #7a2c00); }
.btn.play .face { color: #240c00; background: linear-gradient(180deg, #fff0a8 0, #ffcf4a 30%, #ff9d20 62%, #ff6a10); text-shadow: 0 1px 0 rgba(255, 255, 255, .4); }
.btn.download { filter: drop-shadow(0 4px 0 #0b1a66); }
.btn.download .face { color: #fff; background: linear-gradient(180deg, #8fb4ff 0, #3f6cff 34%, #2443dd 66%, #162a9c); text-shadow: 0 2px 0 rgba(0, 0, 40, .45); }

.btn.get .face { inset: 3px 3px 7px; justify-content: flex-start; padding-left: 22px; gap: 17px; color: #eaf0ff; background: linear-gradient(180deg, #33418c 0, #1c2766 45%, #121a4a); }
.btn.get { filter: drop-shadow(0 4px 0 #0a0f33); }
.btn.get .ico { width: 42px; height: 42px; color: #ffcf4a; flex: none; }
.btn.get b { font-size: 21px; line-height: 24px; }
.btn.get small { font-size: 13px; line-height: 16px; margin-top: 2px; color: #c3cff2; white-space: nowrap; }
.btn.get .size { display: flex; align-items: center; gap: 5px; margin-top: 5px; font: 800 12px/14px OMF; letter-spacing: .06em; color: #ffe08a; }
.btn.get .size .ico { width: 14px; height: 14px; color: #ffe08a; }

/* F2 in a real fight */
.switch .keycap { left: 50%; top: 2px; width: 78px; height: 72px; margin-left: -39px; }
.switch.down .keycap { top: 7px; height: 67px; }
.switch.down .cap3d { bottom: 0; box-shadow: 0 0 0 #59638a, inset 0 0 0 1.5px #f8faff, 0 0 18px rgba(143, 220, 255, .9); }
.switch > b { top: 21px; }
.switch .cap3d b { font-size: 25px; }
.switch.is-now .old, .switch.is-old .now { opacity: .45; }
.switch.is-now .now { box-shadow: inset 0 0 0 2px #ffb52e, 0 0 16px rgba(255, 170, 50, .8); }
.switch.is-old .old { box-shadow: inset 0 0 0 2px #5fff5f, 0 0 16px rgba(80, 255, 80, .7); }

/* the effects' strip */
.effect { display: grid; place-items: center; }
.effect b { position: static; font-weight: 900; font-size: 16px; letter-spacing: .06em; color: #fff; text-shadow: 0 1px 0 #000, 0 0 3px #000, 0 0 12px var(--a); }

/* the stage select, and the arenas */
.tile.arena .bar { height: 27px; padding-left: 0; justify-content: center; font-size: 13.5px; }
.frame { inset: 0; box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--a) 80%, #000), inset 0 0 18px color-mix(in srgb, var(--a) 26%, transparent); }
.tile .pane { inset: 0; }
.tile .pane::before { background: linear-gradient(180deg, rgba(2, 3, 14, .1) 40%, rgba(2, 3, 14, .7)); }
.tile .pane::after { background: radial-gradient(70% 90% at 62% 60%, color-mix(in srgb, var(--a) 26%, transparent), transparent 72%); mix-blend-mode: screen; }
.tile .no { left: 0; top: 0; min-width: 30px; height: 27px; padding: 0 12px 0 9px; display: grid; place-items: center; font-weight: 900; font-size: 16px; color: #1c0a00; background: linear-gradient(180deg, #ffe88f, #ffb52e 50%, #ff7a18); clip-path: polygon(0 0, 100% 0, calc(100% - 8px) 100%, 0 100%); }
.tile .bar { left: 0; right: 0; bottom: 0; height: 34px; padding: 1px 0 0 11px; display: flex; align-items: center; font-weight: 900; font-size: 17px; letter-spacing: .05em; color: #fff; background: linear-gradient(180deg, rgba(3, 5, 20, .72), rgba(3, 5, 20, .94)); box-shadow: inset 0 1.5px 0 var(--a); text-shadow: 0 0 10px color-mix(in srgb, var(--a) 80%, transparent); }

/* the robots */
.bot .pane { inset: 0; background: radial-gradient(75% 55% at 50% 46%, color-mix(in srgb, var(--a) 58%, #050718), transparent 78%),
  linear-gradient(90deg, rgba(120, 140, 255, .13) 1px, transparent 1px) 0 0 / 13.4px 13.4px, linear-gradient(180deg, rgba(120, 140, 255, .13) 1px, transparent 1px) 0 0 / 13.4px 13.4px, #050718; }
.bot .who { left: 0; right: 0; bottom: 0; height: 43px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; background: rgba(3, 5, 20, .88); box-shadow: inset 0 1.5px 0 var(--a); }
.bot b { font-weight: 900; font-size: 15px; letter-spacing: .05em; color: #fff; }
.bot small { font-weight: 700; font-size: 9.5px; letter-spacing: .15em; color: #b8f2f2; }

/* the feature cards */
.card { clip-path: polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px); }
.card .foot { left: 0; right: 0; top: 231px; bottom: 0; background: linear-gradient(180deg, color-mix(in srgb, var(--a) 15%, #070a1c), #050716); box-shadow: inset 0 1.5px 0 var(--a); }
.card .name { left: 16px; top: 240px; white-space: nowrap; font-weight: 900; font-size: 19px; line-height: 25px; letter-spacing: .05em; color: #fff; text-shadow: 0 0 12px color-mix(in srgb, var(--a) 80%, transparent); }
.card .line { left: 16px; right: 14px; top: 266px; font: 500 14.5px/19.5px 'Segoe UI', system-ui, sans-serif; color: #c9d3ea; }
.card .door { right: 14px; top: 240px; height: 25px; padding: 0 14px 0 13px; display: flex; align-items: center; gap: 7px; font-weight: 900; font-size: 13px; letter-spacing: .08em; color: #240c00; background: linear-gradient(180deg, #fff0a8 0, #ffcf4a 30%, #ff9d20 62%, #ff6a10); clip-path: polygon(7px 0, 100% 0, calc(100% - 7px) 100%, 0 100%); }
.card .door i { width: 0; height: 0; border-left: 10px solid #240c00; border-top: 6px solid transparent; border-bottom: 6px solid transparent; }

/* CONTINUE? */
.cont .pane { inset: 0; }
.cont .pane::before { background: linear-gradient(180deg, rgba(2, 3, 14, .66), rgba(2, 3, 14, .34) 50%, rgba(2, 3, 14, .84)); }
.cont .q { left: 0; right: 0; top: 34px; text-align: center; font-weight: 900; font-size: 62px; line-height: 66px; letter-spacing: .06em; }
.cont .go { left: 50%; transform: translateX(-50%); bottom: 22px; white-space: nowrap; font-weight: 800; font-size: 14px; letter-spacing: .16em; color: #ffe08a; text-shadow: 0 1px 0 #000; }
.cont.phone .q { top: 20px; font-size: 34px; line-height: 38px; }
.cont.phone .go { font-size: 10.5px; bottom: 15px; letter-spacing: .1em; }
.digit b { inset: 0; display: grid; place-items: center; font-weight: 900; font-size: 112px; background: linear-gradient(180deg, #fff6c8, #ffc23a 46%, #ff7a18 54%, #ffd873); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 3px 0 #3a1000) drop-shadow(0 0 14px rgba(255, 140, 30, .6)); }
`;
