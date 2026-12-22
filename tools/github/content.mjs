// What the GitHub pages' pictures show (tools/github/build.mjs draws the remastered edition's lettering and frames,
// compose.py the 1994 edition's and every robot). A page has two looks, as the game does: GitHub's dark theme shows
// docs/media/*, its light theme docs/media/1994/*. The two are the same picture, place by place.

/** The arenas: name, light, what moves in the air, and the window onto them (its left and top, in the original's pixels:
 * of the wide banners, the phones' and the stage select's tiles). */
export const STAGES = [
  { name: 'STADIUM', accent: '#9fe6ff', fx: 'flashes', at: [84, 30], phone: [150, 26], tile: [196, 22] },
  { name: 'DANGER ROOM', accent: '#7f97ff', fx: 'motes', at: [84, 26], phone: [170, 14], tile: [230, 20] },
  { name: 'POWER PLANT', accent: '#5fa8ff', fx: 'storm', at: [84, 44], phone: [180, 34], tile: [246, 40] },
  { name: 'FIRE PIT', accent: '#ff9a4a', fx: 'embers', at: [84, 62], phone: [170, 58], tile: [240, 56] },
  { name: 'DESERT', accent: '#ffd23c', fx: 'sand', at: [120, 57], phone: [191, 40], tile: [220, 50] },
  { name: 'ORBITAL', accent: '#ffc64a', fx: 'motes', at: [84, 58], phone: [190, 50], tile: [226, 56] },
  { name: 'ICE CAVE', accent: '#5ff2c0', fx: 'snow', at: [84, 30], phone: [200, 20], tile: [218, 26] },
  { name: 'ROOFTOP', accent: '#ff62d2', fx: 'rain', at: [84, 24], phone: [176, 14], tile: [180, 24] },
  { name: 'ABYSS', accent: '#46e0f0', fx: 'bubbles', at: [84, 50], phone: [170, 40], tile: [226, 44] },
];

/** The robots, as the game numbers them: whose they are, and the new ones' colors (main, second, third; as in the game);
 * `size`: the tall ones, smaller, to fit their picture. */
export const ROBOTS = [
  { name: 'JAGUAR', pilot: 'CRYSTAL', glow: '#2f6bff',
    door: [0, 5], style: 'All-rounder', about: 'The robot most pilots learn on, and the one many never leave. Quick on its feet and quicker to punish: it leaps across the arena, fires a concussion cannon and throws opponents clean over its head.' },
  { name: 'SHADOW', pilot: 'STEFFAN', glow: '#b9c6ff',
    door: [1, 9], style: 'Trickster', about: 'A lean ninja of a machine that projects translucent copies of itself. Its shadows strike, slide and grab from where the robot is not.' },
  { name: 'THORN', pilot: 'MILANO', glow: '#e0a050',
    door: [2, 5], style: 'Speed', about: 'Hunched and spindly, with long spikes on its elbows and knees. It lives on surprise: kicks out of nowhere, attacks off the arena walls, and a charge that leads with the spikes.' },
  { name: 'PYROS', pilot: 'CHRISTIAN', glow: '#ff8a2a', size: .86,
    door: [3, 1], style: 'Power flyer', about: 'It rides on jets of fire: a spinning ring of flame, a thrust that crosses the arena in an instant, and swoops from the air.' },
  { name: 'ELECTRA', pilot: 'SHIRRO', glow: '#ffe04a',
    door: [2, 0], style: 'Zoner', about: 'Lightning crackles in its hands. It keeps you at a distance with ball lightning, thunder rolling along the floor and a spray of electric shards.' },
  { name: 'KATANA', pilot: 'JEAN-PAUL', glow: '#ff3a4a',
    door: [4, 0], style: 'Swordsman', about: 'A samurai among robots, with long blades along its forearms. Whatever jumps at it meets the rising blade; whatever stays down gets its head stomped.' },
  { name: 'SHREDDER', pilot: 'IBRAHIM', glow: '#c0508a',
    door: [1, 2], style: 'Rushdown', about: 'Lean and agile, with clawed hands that can leave its arms and fly at you. Head-butts and flip kicks make it one of the most aggressive robots in the arena.' },
  { name: 'FLAIL', pilot: 'ANGEL', glow: '#35b6ff',
    door: [0, 3], style: 'Grappler', about: 'Top-heavy and unorthodox, on a spiked wheel, swinging chains with spiked balls. It spins you into throws and charges in fists first.' },
  { name: 'GARGOYLE', pilot: 'COSSETTE', glow: '#20e0c0',
    door: [4, 1], style: 'Air', about: 'A winged demon of steel. It owns the air: diving claws, flying talons and a charge on its wings.' },
  { name: 'CHRONOS', pilot: 'RAVEN', glow: '#ffc040',
    door: [1, 0], style: 'Technical', about: 'It bends the rules of space: it teleports across the arena, phases through solid matter and freezes its enemies in stasis.' },
  { name: 'NOVA', pilot: 'KREISSACK', glow: '#ff4050', size: .78,
    door: [4, 2], style: 'The final machine', about: 'Major Kreissack\'s own super-robot, with fists that launch grenades and missiles. It waits at the end of the road and isn\'t on the select screen, though pilots have been known to find it anyway.' },
  { name: 'GLACIER', pilot: 'NEW', glow: '#9fe8ff', colors: [15, 7, 0],
    door: [6, 12], style: 'Ice juggernaut', about: 'Slow, strong and tough, with a lance of ice for whoever keeps their distance and spikes of frost for whoever doesn\'t.' },
  { name: 'TEMPEST', pilot: 'NEW', glow: '#2fe0c0', colors: [2, 7, 4],
    door: [5, 13], style: 'Wind', about: 'Light and fast, with high, floating jumps, a gale it throws across the arena and a dive out of the sky.' },
  { name: 'HELIX', pilot: 'NEW', glow: '#ff9030', colors: [6, 7, 8],
    door: [8, 14], style: 'Industrial driller', about: 'A spiral drill on one arm, a claw on the other. It drills forward, upward and, if you like, at a distance.' },
  { name: 'SPECTRE', pilot: 'NEW', glow: '#b070ff', colors: [3, 8, 2],
    door: [7, 11], style: 'Phantom', about: 'Forearm lasers and a cloak of blades. It phases out of one place and strikes from another.' },
];

/** The web version. Its addresses can name a scene, a language or a fight, and it starts right there. */
export const WEB = 'https://jared-woodruff.github.io/OMF-2097-Remastered/';

/** Who flies a robot in the pages' fights: the new ones borrow a pilot. */
const PILOT_OF = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 7, 5, 4, 9];

/** The address (as HTML) of a fight on the web version: the player's robot against the computer's, in an arena. */
export const fight = (arena, robot, other) =>
  `${WEB}?fight=${arena}&amp;h1=${robot}&amp;p1=${PILOT_OF[robot]}&amp;h2=${other}&amp;p2=${PILOT_OF[other]}&amp;ai`;

/** The README's rounds: a section each, with its arena and its robot. `short`: the title on phones. `dx`: how far to the right a robot stands of where one alone would (pixels of 1994). */
export const ROUNDS = [
  { key: 'play', title: ['PLAY'], nav: 'PLAY', stage: 0, cast: [{ robot: 0 }] },
  { key: 'f2', title: ['PRESS F2'], nav: 'PRESS F2', stage: 3, cast: [{ robot: 9 }] },
  { key: 'original', title: ['THE', 'ORIGINAL'], nav: 'ORIGINAL', stage: 2, cast: [{ robot: 5 }] },
  { key: 'new', title: ['NEW WAYS', 'TO PLAY'], nav: 'NEW WAYS', stage: 1, cast: [{ robot: 1 }] },
  { key: 'challengers', title: ['NEW', 'CHALLENGERS'], short: ['NEW', 'ROBOTS'], nav: 'NEW ROBOTS', stage: 6, cast: [{ robot: 14, dx: 21 }, { robot: 11, dx: -29 }] },
  { key: 'mods', title: ['MODS &', 'OMF STUDIO'], short: ['MODS &', 'STUDIO'], nav: 'MODDING', stage: 7, cast: [{ robot: 3 }] },
  { key: 'hood', title: ['UNDER', 'THE HOOD'], nav: 'BUILD IT', stage: 5, cast: [{ robot: 13 }] },
  { key: 'credits', title: ['CREDITS'], nav: 'CREDITS', stage: 8, cast: [{ robot: 2 }] },
];

/**
 * The feature cards: footage of the game (`take`: its frames, see compose.py), a title (16 letters at most) and a line.
 * `door`: the card opens the game right there (the README links it), so it says so.
 */
export const CARDS = [
  { key: 'select', stage: 2, take: 'select', title: 'PICK A PILOT', line: 'Ten pilots, each with a grudge, and Major Kreissack waiting at the end.', door: true },
  { key: 'mechlab', stage: 2, take: 'mechlab', title: 'THE MECH LAB', line: 'The tournament career: prize money, upgrades, training, and a rank to climb.' },
  { key: 'news', stage: 2, take: 'news', title: 'ON THE NEWS', line: 'Every fight makes the news. Now you can hear it read out, names and all.' },
  { key: 'fireice', stage: 2, take: 'fireice', title: 'FIRE & ICE', line: 'The two secret opponents, hidden exactly where the 1994 game hides them.' },
  { key: 'lan', stage: 1, take: 'f2', title: 'LAN FIGHTS', line: 'You on your computer, a friend on theirs: the very same fight, tick for tick.' },
  { key: 'lab', stage: 1, take: 'lab', title: 'TRAINING LAB', line: 'Hitboxes, frame data, a dummy that plays back what you taught it, and combo trials.', door: true },
  { key: 'replay', stage: 1, take: 'replay', title: 'REPLAYS & CLIPS', line: 'Every fight is saved. Step through it frame by frame, export a video or a GIF.' },
  { key: 'workshop', stage: 1, take: 'workshop', title: 'ROBOT WORKSHOP', line: 'Bolt a frame, a head and a set of moves together, then fight in what you built.' },
  { key: 'modes', stage: 1, take: 'modes', title: 'THREE NEW MODES', line: 'Arcade, survival and time attack, with records and 20 achievements.' },
  { key: 'tournaments', stage: 1, take: 'tournaments', title: 'YOUR TOURNAMENT', line: 'Pick the opponents, their robots and the prize money, and share it as a file.' },
  { key: 'languages', stage: 1, take: 'lang', title: '14 LANGUAGES', line: 'All of it: the menus, the news, the pilots\' trash talk and the endings.' },
  { key: 'pads', stage: 1, take: 'pads', title: 'ANY CONTROLLER', line: 'Xbox, PlayStation, Switch and Steam Deck, with rumble. Touch controls on phones.' },
  { key: 'orbital', stage: 5, take: 'na_orbital', title: 'ORBITAL', line: 'TEMPEST against HELIX in a hangar high above the Earth, turning slowly below.', door: true },
  { key: 'icecave', stage: 6, take: 'na_ice', title: 'ICE CAVE', line: 'GLACIER at home under the aurora, with snow in the air.', door: true },
  { key: 'rooftop', stage: 7, take: 'na_rooftop', title: 'ROOFTOP', line: 'Rain, neon, a skyline full of lights, and SPECTRE, who fades into all of it.', door: true },
  { key: 'abyss', stage: 8, take: 'na_abyss', title: 'ABYSS', line: 'A glass dome on the sea floor. HELIX brought a drill.', door: true },
];

/** The original's arenas (STAGES' numbers), each a door into a fight there: player 1's robot against the computer's. */
export const ARENAS = [
  { stage: 0, robots: [5, 0], look: [197, 40] },
  { stage: 1, robots: [1, 9], look: [214, 44] },
  { stage: 2, robots: [2, 5], look: [197, 44] },
  { stage: 3, robots: [3, 1], look: [197, 46] },
  { stage: 4, robots: [10, 2], look: [197, 50] },
];

/** The effects' strip: four slanted windows onto fights. `cx`: where the middle of a window is in the footage (0..1). */
export const EFFECTS = [
  { take: 'fx_fire', title: 'FIRELIGHT', cx: 0.5, accent: '#ff9a4a' },
  { take: 'fx_fence', title: 'SPARKS', cx: 0.78, accent: '#7fb2ff' },
  { take: 'fx_ko', title: 'SHOCKWAVES', cx: 0.72, accent: '#ffe08a' },
  { take: 'na_rooftop', title: 'WEATHER', cx: 0.36, accent: '#ff62d2' },
];

/** The downloads most people want, a button each (the others are in a table below them). */
export const SYSTEMS = [
  { key: 'windows', label: 'WINDOWS', sub: '10 or 11, 64-bit', size: '245 MB', icon: 'window' },
  { key: 'macos', label: 'MACOS', sub: 'Apple silicon', size: '240 MB', icon: 'laptop' },
  { key: 'linux', label: 'LINUX', sub: 'x64 AppImage', size: '330 MB', icon: 'terminal' },
];

/** The two big buttons. */
export const BUTTONS = [
  { key: 'play', label: 'PLAY NOW', sub: 'In your browser, for free', icon: 'play' },
  { key: 'download', label: 'DOWNLOAD', sub: 'Windows, macOS, Linux', icon: 'download' },
];

/** The bonus stage: a fight inside the README, in nested folds. Its banner. */
export const BONUS = { stage: 4, tag: 'BONUS STAGE', title: ['FIGHT', 'RIGHT HERE'], caption: 'NO DOWNLOAD, NO SCRIPT: JUST THIS PAGE', short: ['FIGHT', 'HERE'], phoneCaption: 'NO SCRIPT, JUST THIS PAGE', at: [96, 57], phone: [150, 44],
  cast: [{ robot: 5, dx: 17, flip: true }, { robot: 0, dx: -43 }], phoneCast: [{ robot: 5, dx: 21, flip: true }, { robot: 0, dx: -25 }] };

/**
 * Its clips (.captures/readme-media/rec/fight4.mjs): the frames to show, [from, to, every nth], 12 a second; `victory`: the
 * frame with the victory screen, after them; `hold`: how long the last one stays (ms).
 */
export const FIGHT = [
  { key: 'intro', frames: [[14, 33, 1]], hold: 2000 },
  { key: 'leap', frames: [[0, 20, 1], [22, 28, 2]], hold: 3000 },
  { key: 'wait', frames: [[0, 22, 1], [24, 30, 2]], hold: 3000 },
  { key: 'cannon', frames: [[0, 21, 1]], hold: 2000 },
  { key: 'punch', frames: [[0, 24, 1], [26, 30, 2]], hold: 3000 },
  { key: 'sweep', frames: [[0, 27, 1]], hold: 2000 },
  { key: 'scrap', frames: [[0, 12, 1], [18, 36, 3], [37, 57, 1]], victory: 111, hold: 6000 },
  { key: 'destruction', frames: [[0, 17, 1], [28, 44, 3], [45, 51, 1], [58, 68, 1], [72, 80, 4]], victory: 115, hold: 6000 },
];

/**
 * "How it works": the boxes, the two pictures that come out of them, and the lines in between (SVG paths; `soft`: what
 * only the remaster's effects read), for computers and for phones. The pictures: one moment of a fight in both looks.
 */
export const PIPE = {
  take: 'bs_sweep', frames: [0, 13, 1], box: [330, 372, 922, 705],
  text: [
    { title: '1994', lines: ['The original files:', 'robots, arenas, music'], small: ['THE ORIGINAL', 'FILES'] },
    { title: 'THE GAME', lines: ['Scenes, scripts, AI,', 'tick by tick as in 1994'], small: ['SCENES, AI,', 'SCRIPTS, RULES'] },
    { title: 'DRAW LIST', lines: ['What is where', 'in this frame'], small: ['WHAT GOES', 'WHERE'] },
  ],
  shots: [
    { look: 'vga', title: '1994', line: '320 x 200, 256 colors' },
    { look: 'hd', title: 'REMASTERED', line: 'HD art, light, bloom' },
  ],
  soft: 'SPARKS, LIGHT, CAMERA',
  '': {
    w: 838, h: 394, boxes: [[18, 112, 154, 100], [200, 112, 178, 100], [406, 112, 144, 100]], shots: [[580, 16, 240, 135], [580, 208, 240, 135]], note: [300, 296, 270, 20],
    lines: ['M174 162H192', 'M380 162H398', 'M552 162H564V84H572', 'M552 162H564V276H572'], soft: ['M288 214V320H572'],
  },
  '-phone': {
    w: 324, h: 416, boxes: [[10, 10, 304, 60], [10, 94, 304, 60], [10, 178, 304, 60]], shots: [[10, 270, 147, 83], [167, 270, 147, 83]], note: null,
    lines: ['M162 72V87', 'M162 156V171', 'M162 240V253H84V263', 'M162 240V253H240V263'], soft: [],
  },
};

/** The other pages' headers. */
export const DOCS = [
  { key: 'robots', title: 'THE ROBOTS', short: ['THE', 'ROBOTS'], stage: 4, robot: 10, size: .82, line: 'Every robot, its pilot and its moves, and how to do them' },
  { key: 'modding', title: 'MODDING', stage: 7, robot: 12, line: 'Robots, arenas and pilots in the game\'s own formats, pixel for pixel' },
  { key: 'building', title: 'BUILDING', stage: 5, robot: 13, line: 'The web version, the desktop app and the remaster\'s own content' },
  { key: 'architecture', title: 'ARCHITECTURE', stage: 2, robot: 9, line: 'How the code is organized, and how the C reference maps to it' },
  { key: 'contributing', title: 'CONTRIBUTING', stage: 0, robot: 1, line: 'How to work on the remaster: setup, tests and conventions' },
  { key: 'notice', title: 'NOTICE', stage: 8, robot: 5, line: 'The game\'s freeware terms, the remastered artwork and the licenses' },
  { key: 'blender', title: 'BLENDER SPRITES', stage: 6, robot: 11, line: 'The new robots\' HD frames, rendered from their 3D models' },
];

/** The end of the README. */
export const CONTINUE = { stage: 4, left: 0, right: 5, line: 'INSERT NO COINS: IT IS FREE' };
