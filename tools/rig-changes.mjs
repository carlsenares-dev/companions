// Which companions a change to the engine draws differently: every companion with its looks and the
// skins that change its drawing, from the front and the side, facing both ways, in every shape it
// takes and in a few poses, with where a mark on it is and the room it asks for. The engine of another
// commit and the one checked out draw the same designs (the other commit's), here, without a browser.
//
//   node tools/rig-changes.mjs --base <commit>
//
// A changed drawing is information, not a failure: the summary and a warning name the companions.
// Exit code 1 when the checked-out engine can't be loaded, or can't work out a drawing, a mark or the
// room (named with the companion and the pose), also when the other commit's can't either. When that
// one can't be loaded, or none is given (--base ''), nothing is compared, and the summary and a warning
// say so.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const POSES = { '': {}, sitting: { sit: true, blink: true, breath: true }, 'walking in a suit': { nod: 1, glasses: true, legs: 'walk', stride: 1, outfit: { head: 'tophat', body: 'suit' } },
  'with a jetpack': { armR: 'up', eyes: 'left', pack: 'jetNew', flame: 2, outfit: { head: 'nightcap', body: 'cape' } } };
const CELLS = [[0, 0], [3, 2.5], [7.5, 9], [-1, 20]];

export async function loadEngine(root) {
  const load = file => import(pathToFileURL(path.join(root, 'engine', file)).href);
  const [rig, companion, heads, skins, clock] = await Promise.all(['rig.js', 'companion.js', 'abilities/heads.js', 'skins.js', 'clock.js'].map(load));
  clock.useClock({ now: () => 700 });                                // (where a mark is depends on the time, too: one that hovers, a drawing that changes by itself)
  return { ...rig, ...companion, ...heads, ...skins };
}

// What came out, or why nothing did.
const outcome = make => { try { return make(); } catch (e) { return { threw: e.message }; } };

// Compares two engines on these designs: { drawings, marks, changed: Map(id → what differs, each once),
// broken: Map(id → what the second engine can't work out and why, each once) }.
// The time stands still meanwhile: one that hovers or bobs is somewhere else a few milliseconds later, and clocks go on.
export function compareEngines(before, after, designs) {
  const clocks = [performance, Date], were = clocks.map(clock => clock.now);
  performance.now = () => 1000;
  Date.now = () => 1.7e12;
  try { return compared(before, after, designs); } finally { clocks.forEach((clock, i) => { clock.now = were[i]; }); }
}
function compared(before, after, designs) {
  const changed = new Map(), broken = new Map(), count = { drawings: 0, marks: 0 };
  const note = (list, id, what) => list.set(id, (list.get(id) || new Set()).add(what));
  // (Only what the engine before gave counts: something new beside it changes no drawing by itself.)
  const compare = (id, what, make) => {
    const [old, own] = [before, after].map((engine, i) => outcome(() => make(engine, i)));
    if ('threw' in own) note(broken, id, `${what} (${own.threw})`);
    else if ('threw' in old || Object.keys(old).some(key => JSON.stringify(old[key]) !== JSON.stringify(own[key]))) note(changed, id, what);
  };
  for (const design of designs) {
    const { id, body } = design, shapes = before.shapesOf(design);
    const skins = [null, ...before.skinsFor(design).filter(key => design.skins?.[key]?.body || design.skins?.[key]?.extra)];
    const variants = [null, ...new Set([...Object.keys(body.variants || {}), ...Object.keys(body.side?.variants || {})])];
    for (const skin of skins) {
      const look = skin ? before.lookFor(design, skin) : {}, drawn = look.design || design;
      const pair = [before, after].map(engine => Object.assign(engine.makeCompanion(design, 4), { x: 100.3, y: 50.7 }, skin && { look }));
      for (const variant of variants) for (const view of ['front', 'side']) for (const face of [1, -1]) for (const [name, shape] of Object.entries(shapes)) {
        const what = [skin && `${skin} skin`, variant, view, face < 0 && 'facing left', name].filter(Boolean).join(', ');
        for (const [doing, extra] of Object.entries(variant || skin ? { '': {} } : POSES)) for (const now of body.cycle && !variant ? [0, body.cycle.every * 1.5] : [700]) {
          const pose = { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', outfit: { body: 'none', head: 'none' }, extra: look.extra, ...shape, view, face, variant, ...extra };
          count.drawings++;
          compare(id, doing ? `${what}, ${doing}` : what, engine => engine.buildCompanion(drawn, pose, now));
        }
        if (!body.art) continue;                                   // (a block has no drawing to name a pixel of)
        for (const me of pair) { Object.assign(me, { view, face, shape: { ...shape } }); me.pose.variant = variant; }
        for (const where of ['pointOf', 'cellPoint']) for (const cell of CELLS) {
          count.marks++;
          compare(id, `a mark: ${what}`, (engine, i) => engine[where](pair[i], cell));
        }
      }
      for (const room of ['reachOf', 'heightOf']) compare(id, 'the room it asks for', (engine, i) => ({ room: engine[room](pair[i]) }));
    }
  }
  return { ...count, changed, broken };
}

function say(lines) {
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}
function warn(title, text, kind = 'warning') { if (process.env.GITHUB_ACTIONS) console.log(`::${kind} title=${title}::${text}`); }
// One line per companion, with the first few of what there is to say about it.
const listed = list => [...list].map(([id, what]) => `- ${id}: ${[...what].slice(0, 4).join('; ')}${what.size > 4 ? ` and ${what.size - 4} more` : ''}`);

async function main() {
  const at = process.argv.indexOf('--base'), base = at > 0 ? process.argv[at + 1] : undefined;
  if (base === undefined) { console.error('Usage: node tools/rig-changes.mjs --base <commit>'); process.exitCode = 2; return; }
  globalThis.document = { createElement: () => new BoundsCanvas() };
  globalThis.window = { devicePixelRatio: 1 };
  const after = await loadEngine(ROOT);
  const git = (...args) => execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-rig-changes-')), folder = path.join(tmp, 'before');
  try {
    let before, designs, why = 'there is no commit before to compare with';
    if (base) {
      try {
        git('worktree', 'add', '--quiet', '--detach', '--force', folder, base);
        before = await loadEngine(folder);
        const read = file => JSON.parse(fs.readFileSync(path.join(folder, 'companions', file), 'utf8'));
        designs = read('index.json').map(id => read(`${id}/design.json`));
      } catch (e) { before = null; why = `the engine of the commit before could not be loaded (${e.message.split('\n')[0]})`; }
    }
    if (!before) {
      say(['### Drawings: NOT COMPARED', '', `This says nothing about which companions are drawn differently: ${why}.`]);
      warn('Drawings not compared', why);
      return;
    }
    const { drawings, marks, changed, broken } = compareEngines(before, after, designs);
    const looked = `${designs.length} companions, ${drawings} drawings and ${marks} marks compared with ${git('rev-parse', '--short', base)}.`;
    if (broken.size) {
      say([`### Drawings: ${broken.size} companions can't be drawn`, '', looked, '', ...listed(broken), '']);
      warn('Drawings broken', `${broken.size} companions can't be drawn, see the summary`, 'error');
      process.exitCode = 1;
    }
    if (changed.size) {
      say([`### Drawings: ${changed.size} companions are drawn differently`, '', looked, '', ...listed(changed)]);
      warn('Drawings changed', `${changed.size} companions are drawn differently, see the summary`);
    }
    if (!broken.size && !changed.size) say(['### Drawings: all the same', '', looked]);
  } finally {
    if (fs.existsSync(folder)) git('worktree', 'remove', '--force', folder);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) await main();
