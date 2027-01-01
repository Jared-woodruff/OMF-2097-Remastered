// The GitHub pages' pictures (docs/media), each in two looks, as the game itself has two: GitHub's dark theme shows
// them remastered, its light theme as in 1994 (docs/media/1994). `npm run github` makes them all from the repository's
// own files: the 1994 data, the HD artwork and the mod package with the new robots and arenas.
//
//   1. facts.test.ts   what the 1994 data holds (moves, sprites, palettes, fonts), as JSON
//   2. compose.py      the arenas and robots as pictures to work with ("pieces")
//   3. this script     the remastered lettering, frames and buttons ("plates"): HTML, shot by Microsoft Edge (Windows)
//   4. compose.py      the finished pictures: plates, robots' film strips and particles in one SVG; the 1994 edition
//
// `npm run github -- hero play` makes only those; `-- --facts` reads the 1994 data anew; `-- --html` writes the
// plates' page only (its path is printed, to look at in a browser); `-- --robots` writes docs/ROBOTS.md only;
// `-- --out <folder>` leaves docs/media alone.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as content from './content.mjs';
import { platesPage } from './plates.mjs';
import { robotsPage } from './robots.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const WORK = path.join(os.tmpdir(), 'omf-github');
const FACTS = path.join(WORK, 'facts.json');
const EDGE = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));

const args = process.argv.slice(2).flatMap((a) => (a.startsWith('--out=') ? ['--out', a.slice(6)] : [a]));
const FLAGS = ['--facts', '--html', '--robots', '--plates', '--out'];
for (const a of args) if (a.startsWith('--') && !FLAGS.includes(a)) throw new Error(`${a}? The options are ${FLAGS.join(', ')}.`);
const outAt = args.indexOf('--out');
if (outAt >= 0 && !args[outAt + 1]) throw new Error('--out <folder>: which folder?');
const OUT = outAt >= 0 ? path.resolve(args[outAt + 1]) : path.join(ROOT, 'docs/media');
const only = args.filter((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1));
fs.mkdirSync(OUT, { recursive: true });

function run(cmd, argv, env = {}) {
  const r = spawnSync(cmd, argv, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, OMF_GITHUB_FACTS: FACTS, PYTHONIOENCODING: 'utf8', ...env } });
  if (r.status !== 0) throw new Error(`${argv.slice(0, 2).join(' ')} failed (${r.error?.message ?? `exit code ${r.status}`})`);
}

fs.mkdirSync(WORK, { recursive: true });
fs.writeFileSync(path.join(WORK, 'content.json'), JSON.stringify(content));
if (args.includes('--facts') || !fs.existsSync(FACTS)) run(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', 'tools/github/facts.test.ts']);
if (outAt < 0 || args.includes('--robots')) fs.writeFileSync(path.join(ROOT, 'docs/ROBOTS.md'), robotsPage(JSON.parse(fs.readFileSync(FACTS, 'utf8'))));
if (args.includes('--robots')) process.exit(0);
run(process.execPath, ['tools/python.mjs', 'tools/github/compose.py', WORK, OUT, '--pieces']);

// The plates, shot again when their page has changed: its text, or what the pieces in it are made from.
const page = path.join(WORK, 'plates.html');
const PLATES = path.join(WORK, 'plates');
const text = `${platesPage(content, pathToFileURL(ROOT).href, pathToFileURL(path.join(WORK, 'pieces')).href)}
<!-- ${fs.readFileSync(path.join(WORK, 'pieces/made-from.json'), 'utf8')} -->`;
fs.writeFileSync(page, text);
if (args.includes('--html')) {
  console.log(`github: ${page}`);
  process.exit(0);
}
const shotOf = path.join(PLATES, 'page.html');
if (!fs.existsSync(shotOf) || fs.readFileSync(shotOf, 'utf8') !== text) {
  if (!EDGE) throw new Error('Microsoft Edge was not found (it shoots the plates, in headless mode).');
  fs.rmSync(PLATES, { recursive: true, force: true });
  await shoot(page, PLATES);
  fs.writeFileSync(shotOf, text);                                         // (last: an interrupted run's plates don't count)
}
if (!args.includes('--plates')) run(process.execPath, ['tools/python.mjs', 'tools/github/compose.py', WORK, OUT, ...only]);

/** Every element with a `data-plate` name as a PNG of twice its size, transparent where nothing is drawn. */
async function shoot(file, folder) {
  const profile = path.join(WORK, `profile-${process.pid}`);
  spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--allow-file-access-from-files',
    '--hide-scrollbars', '--disable-sync', '--disable-extensions', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-features=msImplicitSignin,msEdgeSyncConsent,EdgeCollections,msEdgeShopping', '--inprivate', 'about:blank'], { stdio: 'ignore' });
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  let target;
  for (let i = 0; i < 200 && !target; i++) {
    try {
      const port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];   // (a free one, its own choice)
      target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    } catch { /* not up yet */ }
    if (!target) await sleep(100);
  }
  if (!target) throw new Error('Microsoft Edge did not start.');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res) => (ws.onopen = res));
  let id = 0;
  const pending = new Map();
  let loaded = false;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === 'Page.loadEventFired') loaded = true;
  };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  try {
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1800, height: 1000, deviceScaleFactor: 2, mobile: false });
    await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    await send('Page.navigate', { url: pathToFileURL(file).href });
    for (let i = 0; i < 300 && !loaded; i++) await sleep(100);
    const problems = await evaluate(`(async () => { await document.fonts.ready;
      return (await Promise.all([...document.images].map((i) => i.decode().then(() => null, () => i.src)))).filter(Boolean); })()`);
    if (problems?.length) throw new Error(`Pictures missing in the plates: ${problems.join(', ')}`);
    await sleep(300);
    const plates = await evaluate(`[...document.querySelectorAll('[data-plate]')].map((e) => { const r = e.getBoundingClientRect();
      return { name: e.dataset.plate, x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })`);
    fs.rmSync(folder, { recursive: true, force: true });
    fs.mkdirSync(folder, { recursive: true });
    for (const { name, ...clip } of plates) {
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...clip, scale: 1 } });
      fs.writeFileSync(path.join(folder, `${name}.png`), Buffer.from(shot.result.data, 'base64'));
    }
    console.log(`github: ${plates.length} plates`);
  } finally {
    // (the browser is asked to close: the process started here has long handed over to another one)
    await Promise.race([send('Browser.close'), sleep(5000)]);
    ws.close();
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); } catch { console.warn(`github: ${profile} is still in use; it can be deleted.`); }
  }
}
