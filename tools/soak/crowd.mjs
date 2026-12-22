// What companions cost, from one to all of them at once: milliseconds of work for each frame, apart by what it is, which
// functions take the most, memory, the start, and what happens only in a crowd (a party, a duel everyone watches, all of
// them asleep, a window closing under many). Nothing is checked, the numbers are for a person to read; with --against
// they come for another commit too, on the same machine.
//
//   node tools/soak/crowd.mjs [<id>,<id>...] [options]
//     (no id)              1, 5, 20, 50 and all of them, each time every so-manieth of companions/index.json: a mix
//     <id>,<id>...         only these, together
//     --steps 5,all        only these numbers of them
//     --parts a,b          only these: frames, functions, together, memory (default: all of them)
//     --for 60             seconds of the companions' time that `frames` plays for each number, after 10 to arrive
//     --long 300           seconds of the companions' time over which `memory` looks whether it keeps growing
//     --seed 1             another seed, another day in their lives
//     --against <commit>   the same for that commit, which is fetched when it isn't here
//
// The real runtime (runtime/index.js) runs in a headless Chrome, on a Full HD desktop with four windows, eight icons and a
// taskbar (crowd-page.js). Time is pretended, 30 frames a second, and every random number comes from the seed, so the same
// companions do the same again, however fast the machine is. The work of a frame is told apart by what it is:
//   runtime    its loop: the world, blinking, following windows, who starts something with whom, hit regions
//   moves      the companions' own actions, going on for one frame
//   drawing    working out how everyone looks and telling the canvas
//   painting   the canvas doing it, in software: a graphics chip takes most of this off the processor. (When there is
//              very much to paint, the canvas begins while it's still being told: that part counts as drawing.)
// At 30 frames a second a frame has 33 ms, and the person's own programs need the machine too.
//
// What it can't show: a machine at GitHub has no graphics chip, and another processor than a person's; the desktop app
// draws through WebView2 or WKWebView, draws fewer frames while nothing moves (desktop/app/pacing.js) and has more
// processes than this page.
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, serve, launchBrowser, openTarget } from '../../web/test/harness.mjs';
import { readOptions, refuse } from './options.mjs';

const USAGE = 'node tools/soak/crowd.mjs [<id>,<id>...] [--steps 1,5,all] [--parts frames,functions,together,memory] [--for <seconds>] [--long <seconds>] [--seed <number>] [--against <commit>]';
const STEPS = ['1', '5', '20', '50', 'all'], PARTS = ['frames', 'functions', 'together', 'memory'];
const TOGETHER = ['a party', 'a duel, the others watching', 'an evil one about', 'everyone asleep', 'a window closing'];
const FPS = 30, ARRIVE = 10 * FPS;
const WATCHED = 20 * FPS;                // frames the profile looks at
const LOOKS = 5;                         // times memory is looked at
const MOST = 14;                         // functions listed

// n of them, spread over the whole list: every (count / n)th.
export const mix = (ids, n) => Array.from({ length: Math.min(n, ids.length) }, (_, i) => ids[Math.floor(i * ids.length / Math.min(n, ids.length))]);

// ---------- numbers ----------
const sum = list => list.reduce((a, b) => a + b, 0);
export function spreadOf(list) {
  const sorted = [...list].sort((a, b) => a - b), at = q => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  return { mean: sum(list) / (list.length || 1), median: at(0.5), high: at(0.95), worst: sorted.at(-1) ?? 0 };
}
const ms = v => v.toFixed(v < 10 ? 2 : 1), mb = bytes => (bytes / 1048576).toFixed(1);
// Frames as crowd-page.js tells them: [runtime, drawing, moves, painting] each.
function told(frames) {
  const all = spreadOf(frames.map(sum)), [runtime, drawing, moves, painting] = [0, 1, 2, 3].map(k => ms(spreadOf(frames.map(f => f[k])).mean).padStart(6));
  const work = spreadOf(frames.map(f => f[0] + f[1] + f[2]));
  return `median ${ms(all.median).padStart(6)}  95 % ${ms(all.high).padStart(6)}  worst ${ms(all.worst).padStart(6)}   on average: runtime ${runtime}  moves ${moves}  drawing ${drawing}  painting ${painting}   without painting: median ${ms(work.median)}, 95 % ${ms(work.high)}`;
}

// A CPU profile as time for each function: by itself, and with all it calls. [{ name, self, all }], ms for each frame.
export function functionsOf({ nodes, samples, timeDeltas }, frames, base = '') {
  const byId = new Map(nodes.map(n => [n.id, n])), parent = new Map(), spent = new Map(), out = new Map();
  for (const n of nodes) for (const c of n.children || []) parent.set(c, n.id);
  samples.forEach((id, i) => spent.set(id, (spent.get(id) || 0) + timeDeltas[i] / 1000));
  const nameOf = ({ callFrame: f }) => (f.url ? `${f.functionName || '(nameless)'}  ${f.url.replace(`${base}/`, '')}:${f.lineNumber + 1}` : f.functionName || '(nameless)');
  const entry = name => { if (!out.has(name)) out.set(name, { name, self: 0, all: 0 }); return out.get(name); };
  for (const [id, took] of spent) {
    entry(nameOf(byId.get(id))).self += took / frames;
    const seen = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) { const name = nameOf(byId.get(at)); if (!seen.has(name)) { seen.add(name); entry(name).all += took / frames; } }
  }
  return [...out.values()];
}
// What the browser does by itself, and the measuring.
const NOT_OURS = /^\((root|program|idle)\)|^getImageData$|tools\/soak\//;

// ---------- one crowd ----------
async function measure(browser, base, ids, { parts, seconds, long, seed }, say) {
  const target = await openTarget(browser.cdp), { send, logs } = target;
  const ask = async expression => {
    const r = await send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const heap = async () => { await send('HeapProfiler.collectGarbage'); const { usedSize, backingStorageSize = 0 } = await send('Runtime.getHeapUsage'); return usedSize + backingStorageSize; };
  const play = frames => ask(`return __crowd.play(${frames});`), got = {};
  try {
    await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    const loaded = new Promise(done => { target.on(method => { if (method === 'Page.loadEventFired') done(); }); });
    await send('Page.navigate', { url: `${base}/tools/soak/crowd.html` });
    await loaded;
    const { start, empty } = await ask(`const { crowd } = await import('/tools/soak/crowd-page.js');
      window.__crowd = await crowd(${JSON.stringify({ ids, seed })}); return { start: __crowd.start, empty: await __crowd.empty() };`);
    const arriving = await play(ARRIVE);
    say(`  start      files ${ms(start.files)}  runtime ${ms(start.runtime)}  first frame ${ms(start.first)}  the slowest of the next ten seconds ${ms(spreadOf(arriving.map(sum)).worst)}   (a frame with nothing in it: ${ms(empty)})`);
    { const q = await ask('return __crowd.alike(900);'); say(`  alike      ${(100 * q.same).toFixed(0)} % drawn as the frame before, ${(100 * q.moved).toFixed(0)} % as then but maybe elsewhere`); }
    say('  levels     ' + JSON.stringify(await ask('return __crowd.levels(9000);')));
    if (parts.includes('frames')) {
      say(`  frames     ${told(got.frames = await play(seconds * FPS))}`);
      say(`  painted    ${(await ask(`return __crowd.rectangles(${5 * FPS});`)).toFixed(0)} rectangles for each frame`);
    }
    if (parts.includes('functions')) {
      await send('Profiler.enable');
      await send('Profiler.setSamplingInterval', { interval: 250 });
      await send('Profiler.start');
      await play(WATCHED);
      const { profile } = await send('Profiler.stop'), list = functionsOf(profile, WATCHED, base), ours = list.filter(f => !NOT_OURS.test(f.name));
      const show = (title, key) => { say(`  functions  ${title}`); for (const f of [...ours].sort((a, b) => b[key] - a[key]).slice(0, MOST)) say(`    ${ms(f[key]).padStart(7)}  ${f.name}`); };
      show('that take the most by themselves, ms for each frame', 'self');
      show('with all they call', 'all');
      await send('HeapProfiler.startSampling', { samplingInterval: 65536, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
      await play(5 * FPS);
      const { profile: { head } } = await send('HeapProfiler.stopSampling'), made = n => n.selfSize + sum(n.children.map(made));
      say(`  garbage    ${mb(made(head) / (5 * FPS))} MB made and thrown away for each frame`);
    }
    if (parts.includes('together')) for (const what of TOGETHER) {
      const frames = await ask(`return __crowd.together(${JSON.stringify(what)});`);
      say(`  ${frames ? `${what}, ${(frames.length / FPS).toFixed(0)} s:\n             ${told(frames)}` : `${what}: didn't come about`}`);
    }
    if (parts.includes('memory')) {
      const sizes = [await heap()];
      for (let i = 1; i < LOOKS; i++) { await play(Math.round(long * FPS / (LOOKS - 1))); sizes.push(await heap()); }
      say(`  memory     ${sizes.map(mb).join(', ')} MB in the page, over ${long} s of their time`);
    }
    for (const text of await ask('return __crowd.failed;')) say(`  TAKEN OFF  ${text}`);
    for (const { level, text } of logs) if (level === 'error') say(`  ERROR      ${text}`);
    got.wrong = logs.some(l => l.level === 'error');
  } finally { await target.close().catch(() => {}); }
  return got;
}

// ---------- another commit ----------
// Its files in a folder of their own, with this tree's measuring page. { root, remove }
async function treeOf(commit) {
  const git = (...args) => execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try { git('cat-file', '-e', `${commit}^{commit}`); } catch { git('fetch', '--quiet', '--depth', '1', 'origin', commit); }
  const root = path.join(await mkdtemp(path.join(os.tmpdir(), 'companions-crowd-')), 'tree');
  git('worktree', 'add', '--detach', '--quiet', root, commit);
  for (const file of ['crowd.html', 'crowd-page.js']) await cp(path.join(ROOT, 'tools/soak', file), path.join(root, 'tools/soak', file));
  return { root, async remove() { git('worktree', 'remove', '--force', root); await rm(path.dirname(root), { recursive: true, force: true }); } };
}

async function main() {
  const { names, steps = STEPS, parts = PARTS, for: seconds = 60, long = 300, seed = 1, against } = readOptions(USAGE,
    { steps: 'list', parts: 'list', for: 'seconds', long: 'seconds', seed: 'seed', against: 'commit' }, process.argv.slice(2), { names: true });
  const everyone = JSON.parse(await readFile(path.join(ROOT, 'companions/index.json'), 'utf8'));
  for (const id of names) if (!everyone.includes(id)) refuse(`No companion called ${id}.`, USAGE);
  for (const n of steps) if (n !== 'all' && !/^[1-9]\d{0,3}$/.test(n)) refuse(`--steps ${n}: numbers, or all.`, USAGE);
  for (const p of parts) if (!PARTS.includes(p)) refuse(`--parts ${p}: there are ${PARTS.join(', ')}.`, USAGE);
  const crowds = names.length ? [names] : [...new Set(steps.map(n => (n === 'all' ? everyone.length : Math.min(everyone.length, Number(n)))))].map(n => mix(everyone, n));
  const other = against ? await treeOf(against) : null, trees = [...(other ? [{ name: `at ${against.slice(0, 10)}`, root: other.root }] : []), { name: 'this tree', root: ROOT }];
  const servers = [];
  let browser, wrong = false;
  try {
    for (const tree of trees) servers.push(Object.assign(tree, { server: await serve({ root: tree.root, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'" }) }).server);
    browser = await launchBrowser({ more: ['--lang=en-US'] });
    console.log(`${os.cpus()[0]?.model.trim()}, ${(await browser.cdp.send('Browser.getVersion')).product}, seed ${seed}. ms for each frame.`);
    const typical = new Map();
    for (const ids of crowds) {
      console.log(`\n${ids.length} on screen${ids.length <= 20 ? `: ${ids.join(', ')}` : ''}`);
      for (const { name, server } of trees) {
        if (other) console.log(` ${name}`);
        const got = await measure(browser, server.base, ids, { parts, seconds, long, seed }, console.log);
        wrong ||= got.wrong;
        if (got.frames) typical.set(name, [...typical.get(name) ?? [], [ids.length, got.frames]]);
      }
    }
    // How it grows: what one more of them adds, from each number to the next. About the same everywhere is a line.
    for (const [name, list] of typical) if (list.length > 1) {
      const middle = frames => [frames.map(f => f[0] + f[2]), frames.map(f => f[1]), frames.map(f => f[3])].map(part => spreadOf(part).mean);
      console.log(`\nEach further companion adds, in \u00b5s for each frame${other ? ` (${name})` : ''}: runtime and moves, drawing, painting`);
      list.slice(1).forEach(([n, frames], i) => {
        const [m, was] = list[i], a = middle(was), b = middle(frames);
        console.log(`  from ${String(m).padStart(3)} to ${String(n).padStart(3)}: ${b.map((v, k) => (1000 * (v - a[k]) / (n - m)).toFixed(0).padStart(5)).join(' ')}`);
      });
    }
  } finally {
    await browser?.close();
    for (const server of servers) server.close();
    await other?.remove();
  }
  process.exitCode = wrong ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
