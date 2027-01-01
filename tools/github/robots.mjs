// docs/ROBOTS.md: every robot and pilot, from the 1994 data (the moves' names and commands, the pilots' stories and
// strengths) and the mod with the new ones. `npm run github` writes it, and only it with `-- --robots`.
import { fight, ROBOTS } from './content.mjs';

const RAW = 'media';
/** A picture in its two looks. */
export const picture = (name, alt, width, side = '') =>
  `<picture><source media="(prefers-color-scheme: light)" srcset="${RAW}/1994/${name}.svg"><img${side && ` align="${side}"`} src="${RAW}/${name}.svg" alt="${alt}" width="${width}"></picture>`;
/** One that has another shape on phones. */
const both = (name, alt) =>
  `<picture><source media="(max-width: 600px) and (prefers-color-scheme: light)" srcset="${RAW}/1994/${name}-phone.svg"><source media="(max-width: 600px)" srcset="${RAW}/${name}-phone.svg"><source media="(prefers-color-scheme: light)" srcset="${RAW}/1994/${name}.svg"><img src="${RAW}/${name}.svg" alt="${alt}"></picture>`;
/** (\uFE0E: an arrow as text, not as an emoji) */
const ARROWS = { 1: '\u2199\uFE0E', 2: '\u2193', 3: '\u2198\uFE0E', 4: '\u2190', 5: '\u2022', 6: '\u2192', 7: '\u2196\uFE0E', 8: '\u2191', 9: '\u2197\uFE0E' };
/** A move's command, in one key: a line may break between two keys, even at a no-break space. */
const command = (m) => `<kbd>${m.inputs.map((i) => ARROWS[i]).join('&nbsp;')}&nbsp;&nbsp;<b>${m.button}</b></kbd>`;
const KIND = { THROW: 'Throw', SPECIAL: 'Special', AIR: 'In the air', SCRAP: 'Scrap', DESTRUCT: 'Destruction', 'FIRE & ICE': 'Fire &amp; Ice' };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** The line of links under the docs' headers (the other pages have it written out). */
const PAGES = [['README', '../README.md'], ['The robots', 'ROBOTS.md'], ['Modding', 'MODDING.md'], ['Building', 'BUILDING.md'], ['Architecture', 'ARCHITECTURE.md'], ['Blender sprites', 'BLENDER_SPRITES.md'], ['Contributing', '../CONTRIBUTING.md'], ['Notice', '../NOTICE.md']];
const pages = (here) => `<p align="center">${PAGES.map(([name, url]) => {
  const whole = name.replaceAll(' ', '&nbsp;');                       // (a name never breaks, and no line starts with a dot)
  return name === here ? `<b>${whole}</b>` : `<a href="${url}">${whole}</a>`;
}).join('&nbsp;&nbsp;·&nbsp; ')}</p>`;

function robot(i, facts) {
  const r = ROBOTS[i];
  const list = facts.robots[i].list;
  const mine = i > 10;
  const names = mine ? [] : facts.lang[492 + i].replace(/^SPECIAL MOVES:\s*/, '').split(/\n+/).filter(Boolean);
  const specials = list.filter((m) => m.kind === 'SPECIAL' || m.kind === 'AIR');
  const line = (label, moves) => (moves.length ? `<b>${label}</b> ${moves.join(' &nbsp; ')}` : '');
  // (the picture floats: on a phone the text goes on below it, over the whole width)
  return `### ${r.name}

<a href="${fight(...r.door.slice(0, 1), i, r.door[1])}">${picture(`robot-${r.name.toLowerCase()}`, `${r.name}: fight with it in your browser`, 134, 'left')}</a>**${r.style}.** ${esc(r.about)}

${[
    names.length ? `**${names.map(esc).join('** · **')}**` : '',
    mine
      ? specials.map((m) => `**${title(m.name ?? m.label)}**${m.kind === 'AIR' ? ' (in the air)' : ''} ${command(m)}`).join(' &nbsp; ')
      : [line('On the ground', specials.filter((m) => m.kind === 'SPECIAL').map(command)), line('In the air', specials.filter((m) => m.kind === 'AIR').map(command))].filter(Boolean).join(' &nbsp; '),
    ['THROW', 'SCRAP', 'DESTRUCT', 'FIRE & ICE'].map((k) => line(KIND[k], list.filter((m) => m.kind === k).map(command))).filter(Boolean).join(' &nbsp; '),
  ].filter(Boolean).join('\n\n')}<br clear="left">`;
}

const title = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

function pilot(i, facts) {
  const p = facts.pilots[i], L = facts.lang;
  const story = i === 10 ? 'The master of the W.A.R. tournament circuit, and its final opponent. He pilots NOVA, and he has never been told no.' : L[135 + i].replace('parents mysterious', "parents' mysterious");
  // (on a phone: the name and the strengths beside the portrait, the story below them)
  return `${picture(`pilot-${i}`, esc(L[20 + i]), 84, 'left')}**${esc(L[20 + i])}**<br>${both(`stats-${i}`, `Power ${p.power}, agility ${p.agility}, endurance ${p.endurance}, of 20`)}<br>${esc(story)}<br clear="left">`;
}

export function robotsPage(facts) {
  return `<!-- Written by tools/github/robots.mjs (npm run github -- --robots) from the game's own data: edit that, not this. -->

<p align="center"><a href="../README.md#the-original">${both('doc-robots', 'The robots')}</a></p>
${pages('The robots')}

<a id="the-robots"></a>

# One Must Fall 2097 robots: the full move list

Every special move and finisher of all fifteen robots, the eleven of 1994 and the remaster's four, with the pilots who
fly them. Click a robot, and your browser starts a fight with it. Its moves are written the way the game's own move lists
write them: the directions for a robot facing right (facing left, they swap sides), then <kbd>P</kbd> for punch or
<kbd>K</kbd> for kick. A dot is the stick let go for a moment. The finishing moves (scrap, destruction, Fire &amp; Ice)
are for a fight you've just won.

> [!TIP]
> The special button does any special with one press: alone, or with forward, back, down or up. In a fight, the pause
> menu's **Move list** shows all of this for both robots.

**The originals:** ${ROBOTS.slice(0, 11).map((r) => `[${r.name}](#${r.name.toLowerCase()})`).join('&nbsp;· ')}<br>
**The new ones:** ${ROBOTS.slice(11).map((r) => `[${r.name}](#${r.name.toLowerCase()})`).join('&nbsp;· ')}<br>
**[The pilots](#the-pilots)**

## The eleven of 1994

${ROBOTS.slice(0, 11).map((_, i) => robot(i, facts)).join('\n\n')}

## The four new ones

They come with the game as a mod: turn on *New robots and arenas* in **Extras › Mods** to have them on the select
screen. (The links here load them for that visit.)

${ROBOTS.slice(11).map((_, i) => robot(i + 11, facts)).join('\n\n')}

## The pilots

A pilot's power, agility and endurance shape every robot they fly, and the computer plays each of them their own way.

${facts.pilots.map((_, i) => pilot(i, facts)).join('\n\n')}

<p align="center"><a href="#the-robots">Back to the top</a>&nbsp;&nbsp;·&nbsp; <a href="../README.md">The README</a></p>
`;
}
