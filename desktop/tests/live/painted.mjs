// Whether this Mac brings painted web content onto its screen at all: the control for a check that misses something of the app in a
// picture of the screen. GitHub's machines with macOS 27 show no canvas and no text, in no web view, and say nothing of it; an
// element with a color for its background they show. So an ordinary window with an ordinary web view (painted.swift) shows all three.
//
// What a web view draws without the graphics card those machines do show. So before the app starts:
//
//   const card = await cardHere(tmp);
//   startApp({ env: { ...card.env } });                  the app draws without it where that is needed (src-tauri/src/macos/no_card.rs)
//   if (card.note) ...                                   to be said in the report: what is seen was drawn in another way than on other Macs
//   const painted = await paintedHere(tmp, card.off);    once something is missing
//   if (painted.shown === false) throw new NotJudged(painted.why);
//
// { shown: true }, { shown: false, why } or, where that can't be told, { shown: null, why }. Each look opens a window over the others for
// some seconds. macOS only.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { decodePng } from '../../../web/test/png.mjs';
import { shareOf } from './log.mjs';
import { take } from './picture.mjs';

export const NO_PAINTED = 'this machine shows no painted web content: not judged';
// WebKit's own switches for it, off. The app has the same two.
export const CARD = ['AcceleratedDrawingEnabled', 'CanvasUsesAcceleratedDrawing'];
export const NO_CARD = 'drawn without the graphics card, as this machine shows nothing otherwise';
// Where each is on the page, and how much of its middle is in its color at least. (Of letters that is less: between them is white.)
const COLOR = [255, 128, 0], PLACES = { element: { l: 20, r: 60, least: 0.5 }, canvas: { l: 80, r: 120, least: 0.5 }, text: { l: 140, r: 380, least: 0.1 } }, TOP = 20, BOTTOM = 60;
const PAGE = `<!doctype html><meta charset="utf-8"><title>Painted</title><style>
body { margin: 0; background: #fff; } body > * { position: fixed; top: ${TOP}px; height: ${BOTTOM - TOP}px; width: 40px; }
div { left: ${PLACES.element.l}px; background: rgb(${COLOR}); } canvas { left: ${PLACES.canvas.l}px; }
p { left: ${PLACES.text.l}px; margin: 0; width: auto; font: 900 40px/40px sans-serif; color: rgb(${COLOR}); white-space: pre; }</style>
<div></div><canvas width="40" height="40"></canvas><p>HHHHHHHHHHHH</p>
<script>const pen = document.querySelector('canvas').getContext('2d'); pen.fillStyle = 'rgb(${COLOR})'; pen.fillRect(0, 0, 40, 40);</script>`;

// What a picture of the screen says: `at` is what painted.swift said of its page.
export function judgePainted(picture, { left, top, screen }) {
  const scale = picture.width / screen;
  const seen = Object.entries(PLACES).map(([name, { l, r, least }]) => {
    const box = { l: left + l + 8, t: top + TOP + 8, r: left + r - 8, b: top + BOTTOM - 8 }, share = shareOf(picture, Object.fromEntries(Object.entries(box).map(([side, v]) => [side, v * scale])), [COLOR], 60);
    return { name, share, ok: share >= least };
  });
  const text = `in an ordinary web view: ${seen.map(({ name, share }) => `${name} ${Math.round(share * 100)} %`).join(', ')}`, [element, ...painted] = seen;
  if (!element.ok) return { shown: null, why: `the test's own web view is not in the picture (${text})` };
  return painted.every(one => one.ok) ? { shown: true, why: text } : { shown: false, why: `${NO_PAINTED} (${text})` };
}

// `look` is paintedHere(), or a test's own. { env, off, note, shown, why }: the last two of how it is drawn then.
export async function cardHere(tmp, look = paintedHere) {
  const as = await look(tmp), without = as.shown === false ? await look(tmp, CARD) : null;
  return without?.shown ? { env: { COMPANIONS_DEBUG_NO_CARD: '1' }, off: CARD, note: NO_CARD, ...without } : { env: {}, off: [], note: null, ...as };
}

// `off`: WebKit's switches that are off in that web view.
export async function paintedHere(tmp, off = []) {
  if (process.platform !== 'darwin') return { shown: null, why: 'nothing of a web view is tried here' };
  let child = null;
  const along = () => child?.kill('SIGKILL');
  process.once('exit', along);
  try {
    const program = path.join(tmp, 'painted'), file = path.join(tmp, 'painted.png');
    if (!fs.existsSync(program)) execFileSync('xcrun', ['swiftc', '-O', '-swift-version', '5', '-suppress-warnings', '-o', program, path.join(import.meta.dirname, 'painted.swift')], { stdio: ['ignore', 'inherit', 'inherit'] });
    child = spawn(program, [PAGE, ...off], { stdio: ['pipe', 'pipe', 'inherit'] });
    child.stdin.on('error', () => {});
    const end = new AbortController(), lines = readline.createInterface({ input: child.stdout });
    const at = await Promise.race([new Promise(done => lines.once('line', line => done(JSON.parse(line)))), new Promise(done => { child.once('exit', () => done(null)); child.once('error', () => done(null)); }),
      sleep(30000, null, { signal: end.signal }).catch(() => null)]);
    end.abort();
    if (!at) return { shown: null, why: "the test's own web view did not come" };
    const problem = take(file);
    return problem ? { shown: null, why: problem } : judgePainted(decodePng(fs.readFileSync(file)), at);
  } catch (e) { return { shown: null, why: `the test's own web view: ${e.message.split('\n')[0]}` }; } finally { child?.stdin.end(); along(); process.off('exit', along); }
}
