// Checks the pixel editor (maker/editor/) in the engines people see it in: WebKit (the Mac app's windows; macOS with
// Xcode's tools) and Chrome (Windows; CHROME can name its path). An engine this computer doesn't have is skipped, and
// with none the check fails. Nothing shows on the screen. The parts are in tools/webkit/editor.js:
//   mouse, finger, keyboard   from the first question to a companion that moves, and what each hand does
//   eyes, marks, mouth, ready   clicking its eyes, frames around its arms, legs and mouth, adding some, and where its hat sits
//   sides    "Both sides at once": the switch, the button and the key are one, and off, each arm goes alone
//   figures  the five drawings of tools/maker/, made from an empty grid
//   shapes   starting from one of them (maker/shapes.json)
//   strokes, undo, tools, copying, colors, side, words   what somebody does with it, and what it says
//   squishy  the switch: the companion beside it hops, flatter and taller only while it's on, for each kind of body
//   moves    the tab "Animations": its rows and their small pictures, picking a move, and what happens without them
//   meanwhile   everything that can happen in the middle of a stroke     late   checks that answer late
//   held     a real mouse, and in Chrome real fingers: what only the browser itself can do
//   sizes    every size of the window, light and dark: nothing cut off, nothing covered
//   speed    the work for a frame on the largest grid
//   other    another editor on the same screen, a list of squares and colors without a companion
//   grid     the grid by itself     close   opened and closed ten times, and in a ShadowRoot
// and in tools/webkit/skin-editor.js, for the editor of a companion's skin: skin, poses, others, opened, skinSizes, skinSpeed, skinClose
// and in tools/webkit/hat-editor.js, for the editor of a hat: hat, hatSizes, hatClose
// and in tools/webkit/play-editor.js, for the editor of an animation: playStart, plays, playRow, playTime, playSame, playSide, playClawd,
// playKeys, playOpened, playSizes, playSpeed, playClose; and in tools/webkit/itself.js, for how the companion does it by itself, seen from
// there: itself, itselfCold, itselfColors, itselfSizes
// and in tools/webkit/own-moves.js, for the animations somebody draws for a companion of their own: ownMoves, ownDances,
// ownDrafts, ownKeys, ownSizes, ownCarry, ownClose
//   node tools/check-editor.mjs [part ...] [--engine WebKit|Chrome]      SLOW=6: Chrome runs that many times slower
import { execFile, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { browserHere } from '../web/test/browser.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../..'), run = promisify(execFile);
const LIMIT = 1200000;                        // ms: a slow computer takes more than ten minutes for all of it
const PAGE = '/tools/webkit/editor.html', PARTS = ['mouse', 'shapes', 'eyes', 'marks', 'mouth', 'ready', 'sides', 'figures', 'strokes', 'undo', 'finger', 'keyboard', 'tools', 'copying', 'colors', 'side', 'squishy', 'moves', 'words', 'meanwhile', 'late', 'held', 'sizes', 'speed', 'other', 'grid', 'close', 'skin', 'poses', 'others', 'opened', 'skinSizes', 'skinSpeed', 'skinClose', 'hat', 'hatSizes', 'hatClose', 'playStart', 'plays', 'forced', 'playRow', 'playTime', 'playSame', 'playSide', 'playClawd', 'playKeys', 'playOpened', 'playSizes', 'playSpeed', 'playClose', 'itself', 'itselfCold', 'itselfColors', 'itselfSizes', 'ownMoves', 'ownDances', 'ownDrafts', 'ownKeys', 'ownSizes', 'ownCarry', 'ownClose'];
const { values, positionals } = parseArgs({ options: { engine: { type: 'string' } }, allowPositionals: true });
const engines = ['WebKit', 'Chrome'], wanted = values.engine && engines.find(one => one.toLowerCase() === values.engine.toLowerCase());
if (values.engine && !wanted) { console.error(`No engine called ${values.engine}: ${engines.join(', ')}.`); process.exit(2); }
const unknown = positionals.filter(part => !PARTS.includes(part));
if (unknown.length) { console.error(`No part called ${unknown.join(', ')}: ${PARTS.join(', ')}.`); process.exit(2); }
const CHROME = browserHere();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };

// A browser whose page is asked over a pipe (Chrome's DevTools protocol, messages end with a zero).
function talkTo(child) {
  const [, , , out, back] = child.stdio, waiting = new Map();
  let n = 0, text = '';
  for (const pipe of [out, back]) pipe.on('error', () => {});   // (closed: the run is over)
  back.setEncoding('utf8').on('data', part => {
    const all = (text + part).split('\0');
    text = all.pop();
    for (const one of all) { const { id, result, error } = JSON.parse(one), [done, fail] = waiting.get(id) ?? []; waiting.delete(id); if (error) fail?.(new Error(error.message)); else done?.(result); }
  });
  return (method, params = {}, sessionId) => new Promise((done, fail) => { waiting.set(++n, [done, fail]); out.write(`${JSON.stringify({ id: n, method, params, sessionId })}\0`); });
}
// What the page asks for with a mouse or fingers: { type, x, y } or { type, fingers: [[x, y], ...] }. To end, no finger
// means all of them, and [x, y, which] only that one (1: the second). A list of these comes one right after the other: on a
// slow computer each answer can take so long that a finger that is about to move counts as one that rests.
let use = null;
// { key }: a key of the keyboard, pressed and let go.
async function hand({ type, x, y, fingers, key, code, forced, touch }) {
  if (touch !== undefined) return use('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 5 });
  if (forced) return use('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: forced }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
  if (key) for (const way of ['rawKeyDown', 'keyUp']) await use('Input.dispatchKeyEvent', { type: way, key, code: key, windowsVirtualKeyCode: code });
  else if (fingers) await use('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: fingers.map(([left, top, which], i) => ({ x: left, y: top, id: which ?? i })) });
  else await use('Input.dispatchMouseEvent', { type: { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[type], x, y, button: 'left', buttons: type === 'up' ? 0 : 1, clickCount: 1 });
}
let handIn, heard = null;                        // heard: the last the page told of where it is (editor.js: tellWhere)
const fromChrome = new Promise(done => { handIn = done; });
const server = createServer(async (request, response) => {
  if (request.method === 'POST') {
    let body = '';
    for await (const part of request.setEncoding('utf8')) body += part;
    if (request.url === '/hand') { await Promise.all([JSON.parse(body)].flat().map(hand)).then(() => response.writeHead(204).end(), error => response.writeHead(500).end(String(error))); return; }
    response.writeHead(204).end();
    if (request.url === '/at') { heard = { where: body, when: Date.now() }; return; }
    handIn(body);
    return;
  }
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replaceAll('\\', '/');
  try {
    const body = await readFile(join(root, path));
    response.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const pageOf = parts => `http://127.0.0.1:${server.address().port}${PAGE}?${new URLSearchParams([...parts.map(part => ['part', part]), ...(process.env.CI ? [['slow', '']] : [])])}`;   // slow: a computer that is shared
// The parts that go through every size of the window, WebKit does twice: with scroll bars that lie over the page, and with
// those that take room of it, as on a Mac with a mouse.
const SIZED = ['sizes', 'skinSizes', 'playSizes', 'itselfSizes', 'ownSizes', 'ownCarry'], sized = SIZED.filter(part => !positionals.length || positionals.includes(part));
async function inWebKit(work, parts, env = process.env) {
  await run('swiftc', [join(root, 'tools/webkit/page.swift'), '-o', join(work, 'page')]);
  await writeFile(join(work, 'run.js'), "return (await import('/tools/webkit/editor.js')).default();");
  return (await run(join(work, 'page'), [pageOf(parts), join(work, 'run.js')], { timeout: LIMIT, env })).stdout;
}

const ENGINES = {
  WebKit: process.platform === 'darwin' && (work => inWebKit(work, positionals)),
  ...(process.platform === 'darwin' && sized.length && { 'WebKit, with scroll bars that take room': work => inWebKit(work, sized, { ...process.env, BARS: 'always' }) }),
  Chrome: CHROME && (async work => {
    const child = spawn(CHROME, ['--headless=new', '--mute-audio', '--disable-audio-output', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      ...(process.env.COMPANIONS_NO_SANDBOX ? ['--no-sandbox'] : []), `--user-data-dir=${join(work, 'profile')}`,
      '--window-size=1040,840', '--remote-debugging-pipe', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
    const ended = new Promise(done => { child.on('exit', done); child.on('error', done); });
    let timer;
    const drive = async () => {
      const ask = talkTo(child);
      let tab;
      while (!tab) tab = (await ask('Target.getTargets')).targetInfos.find(({ type }) => type === 'page');
      const { sessionId } = await ask('Target.attachToTarget', { targetId: tab.targetId, flatten: true });
      use = (method, params) => ask(method, params, sessionId);
      await use('Emulation.setFocusEmulationEnabled', { enabled: true });   // (else it hears of no focus; in WebKit too the window counts as the one in use)
      await use('Emulation.setDeviceMetricsOverride', { width: 1040, height: 840, deviceScaleFactor: 0, mobile: false });   // (some take their own bars off the window's size)
      await use('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });   // (Windows on a server asks for less)
      if (process.env.SLOW) await use('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOW) });
      await use('Page.navigate', { url: `${pageOf(positionals)}&run` });
      return fromChrome;
    };
    try {
      return await Promise.race([drive(), new Promise((_, fail) => {
        child.on('error', fail);
        ended.then(() => fail(new Error('Chrome quit')));
        timer = setTimeout(() => fail(new Error('no result from the page in time')), LIMIT);
      })]);
    } finally { clearTimeout(timer); child.kill(); await ended; for (const pipe of child.stdio) pipe?.destroy(); }
  }),
};
let ran = 0, bad = 0;
for (const [engine, look] of Object.entries(ENGINES)) {
  if (wanted && wanted !== engine.split(',')[0]) continue;
  console.log(engine);
  if (!look) { console.log('  skipped: not on this computer'); continue; }
  const work = await mkdtemp(join(tmpdir(), 'check-editor-'));
  heard = null;
  ran++;
  try {
    const results = JSON.parse(await look(work));
    if (!results.length) throw new Error('no results');
    for (const { what, ok, ...seen } of results) { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok && !seen.ms ? '' : `: ${JSON.stringify(seen)}`}`); if (!ok) bad++; }
  } catch (error) { bad++; console.log(`  FAIL ${error.stderr || error.message}`, heard ? `\n       last heard ${Math.round((Date.now() - heard.when) / 1000)} s before that: ${heard.where}` : '\n       nothing was heard from the page'); }
  await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
server.close(); server.closeAllConnections();
if (!ran) console.error('Neither WebKit nor Chrome was found.');
process.exitCode = ran && !bad ? 0 : 1;
