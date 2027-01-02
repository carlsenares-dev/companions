// Only for trying: whether an ordinary web view shows its canvas and its text on a Mac that GitHub lends out once some of WebKit's own
// switches are off: drawing the page and its canvases in the process for graphics, and drawing with the graphics card. Nothing of the app.
//
//   node desktop/tests/live/painted-try.mjs
//
// Two minutes. It writes report.md and a picture of the screen for each into the folder painted of the repository.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { freshFolder } from '../../../tools/lib/out-folder.mjs';
import { paintedHere } from './painted.mjs';
import { lentOut } from './unattended.mjs';

if (process.platform !== 'darwin' || !lentOut()) { console.error('This opens windows: it runs only on a Mac that GitHub lends out.'); process.exit(2); }
const PAGE = 'UseGPUProcessForDOMRenderingEnabled', CANVAS = 'UseGPUProcessForCanvasRenderingEnabled', CARD = ['AcceleratedDrawingEnabled', 'CanvasUsesAcceleratedDrawing'];
const WAYS = { 'as it is': [], 'the page not in the process for graphics': [PAGE], 'canvases not in the process for graphics': [CANVAS], 'neither in the process for graphics': [PAGE, CANVAS],
  'nothing drawn with the graphics card': CARD, 'neither there, and nothing with the graphics card': [PAGE, CANVAS, ...CARD], 'that, and no media there either': [PAGE, CANVAS, ...CARD, 'UseGPUProcessForMediaEnabled'] };
const out = freshFolder(path.resolve(import.meta.dirname, '../../../painted')), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-painted-')), lines = [];
for (const [i, [name, off]] of Object.entries(WAYS).entries()) {
  const { shown, why } = await paintedHere(tmp, off), file = path.join(tmp, 'painted.png');
  lines.push(`| ${i + 1}. ${name} | ${shown === null ? 'not known' : shown ? 'YES' : 'no'} | ${why} |`);
  console.log(lines.at(-1));
  if (fs.existsSync(file)) fs.renameSync(file, path.join(out, `${i + 1}.png`));
}
const text = [`### What an ordinary web view shows, on macOS ${execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim()}`, '', '| | canvas and text shown | |', '|---|---|---|', ...lines, ''].join('\n');
fs.writeFileSync(path.join(out, 'report.md'), text);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
fs.rmSync(tmp, { recursive: true, force: true });
