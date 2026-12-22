// node --expose-gc play.mjs <out prefix> <n companions> <marks in pretended minutes, comma> [frame ms] [seed] [snap|size]
import v8 from 'node:v8';
import os from 'node:os';
import { rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
v8.setFlagsFromString('--expose-gc'); const gc = vm.runInNewContext('gc');
import { readFileSync } from 'node:fs';
import { setImmediate as turn } from 'node:timers/promises';
const ROOT = process.env.TREE || new URL('../../', import.meta.url).pathname.replace(/\/$/, '');
const [, , out, n = '5', marks = '10,30,60', frameMs = '33.333333', seed = '1', what = 'snap'] = process.argv;
const at = p => import(`${ROOT}/${p}`), read = p => JSON.parse(readFileSync(`${ROOT}/${p}`, 'utf8'));
const { seedOf, randomFrom } = await at('preview/gallery/random.js');
const everyone = read('companions/index.json'), N = Math.min(Number(n) || 0, everyone.length);
const ids = N ? Array.from({ length: N }, (_, i) => everyone[Math.floor(i * everyone.length / N)]) : n.split(',');
class Context {
  constructor(c) { this.canvas = c; this.globalAlpha = 1; this.fillStyle = '#000'; this.strokeStyle = '#000'; this.filter = 'none'; }
  createLinearGradient() { return { addColorStop() {} }; } createRadialGradient() { return { addColorStop() {} }; }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(4 * w * h) }; }
  createImageData(w, h) { return this.getImageData(0, 0, w, h); } measureText(t) { return { width: 6 * t.length }; }
  getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; }
}
for (const k of ['save','restore','setTransform','resetTransform','transform','translate','scale','rotate','clearRect','fillRect','strokeRect','beginPath','closePath','moveTo','lineTo','rect','arc','ellipse','quadraticCurveTo','bezierCurveTo','fill','stroke','clip','drawImage','putImageData','fillText','setLineDash']) Context.prototype[k] = () => {};
class Canvas { constructor() { this.width = this.height = 300; this.style = {}; this.c = new Context(this); } getContext() { return this.c; } }
globalThis.document = { createElement: () => new Canvas() }; globalThis.window = { devicePixelRatio: 1 };
const realNow = performance.now.bind(performance);
Math.random = randomFrom(seedOf(`crowd:${seed}:${ids.length}`));
let now = 1000, next = null, input = null, timers = [], serial = 0;
Date.now = () => Date.UTC(2026, 0, 14, 10) + now;
const sT = globalThis.setTimeout, cT = globalThis.clearTimeout;
globalThis.setTimeout = (fn, ms = 0, ...a) => { timers.push({ id: ++serial, at: now + ms, fn: () => fn(...a) }); return serial; };
globalThis.clearTimeout = id => { timers = timers.filter(t => t.id !== id); };
const WINDOWS = [{ id: 'browser', l: 180, t: 210, r: 1080, b: 860, z: 1 }, { id: 'editor', l: 760, t: 420, r: 1560, b: 960, z: 2 }, { id: 'notes', l: 1240, t: 160, r: 1780, b: 520, z: 3 }, { id: 'files', l: 60, t: 640, r: 620, b: 1000, z: 4 }];
const icons = Array.from({ length: 8 }, (_, i) => ({ id: `icon${i}`, ownerId: 'desktop', kind: 'edge', x1: 1810, x2: 1890, y: 120 + 110 * i, weight: 0.6, room: 80 }));
const LINES = Number(process.argv[8] ?? process.env.LINES ?? 0), EVERY = Number(process.argv[9] ?? process.env.EVERY ?? 5) * 1000;   // LINES: a text with so many lines, scrolled every so often
const snap = { viewport: { width: 1920, height: 1080, dpr: 1 }, floor: { x1: 0, x2: 1920, y: 1032, z: 100 },
  surfaces: [...WINDOWS.flatMap(w => [{ id: `${w.id}:top`, ownerId: w.id, kind: 'edge', x1: w.l + 4, x2: w.r - 4, y: w.t, weight: 2 }, { id: `${w.id}:box`, ownerId: w.id, kind: 'edge', x1: w.l + 60, x2: w.r - 60, y: w.t + 120, weight: 1.2, room: 84 }]), ...icons],
  undersides: WINDOWS.map(w => ({ id: `${w.id}:under`, ownerId: w.id, x1: w.l + 4, x2: w.r - 4, y: w.b, room: 1032 - w.b })), occluders: WINDOWS.map(w => ({ ...w })) };
let turned = -1, scrolledSnap = null;
function scrolled() {
  const k = Math.floor(now / EVERY);
  if (k !== turned) { turned = k; scrolledSnap = { ...snap, surfaces: [...snap.surfaces, ...Array.from({ length: LINES }, (_, i) => ({ id: `editor:d0g${k}l${i}:t`, ownerId: 'editor', kind: 'text', x1: 1200 + 7 * i, x2: 1260 + 7 * i, y: 450 + 24 * i, weight: 0.8, s: undefined, scale: 3, inside: true, at: 'x1', room: 20, app: 'editor' }))] }; }
  return scrolledSnap;
}
const { createRuntime } = await at('runtime/index.js');
const designs = Object.fromEntries(ids.map(id => [id, read(`companions/${id}/design.json`)]));
const { registerDesigns } = await at('engine/abilities.js');
registerDesigns(Object.fromEntries(everyone.map(id => [id, read(`companions/${id}/design.json`)])));
const runtime = await createRuntime({ canvas: new Canvas(), designs, world: { snapshot: () => LINES ? scrolled() : snap }, options: { companions: ids, size: 5, startOn: 'surfaces', language: 'en' },
  input: { subscribe(fn) { input = fn; return () => {}; } }, clock: { now: () => now, requestFrame: cb => { next = cb; return 1; }, cancelFrame: () => { next = null; } } });
runtime.on('change', c => { if (c.type === 'failed') console.log('FAILED', c.id, c.text); });
runtime.start();
const FRAME = Number(frameMs), t0 = realNow();
let frames = 0, before = null;
console.log(ids.join(', '));
for (const mark of marks.split(',').map(Number)) {
  while (now < 1000 + mark * 60000) {
    now += FRAME; frames++;
    for (const t of timers.filter(t => t.at <= now)) { timers = timers.filter(o => o !== t); t.fn(); }
    if (frames % 30 === 0) input({ type: 'activity' });
    const cb = next; next = null; cb?.();
    await turn();
  }
  for (let i = 0; i < 4; i++) { gc(); await turn(); }
  const m = v8.getHeapStatistics();
  console.log(`min ${mark}: used ${(m.used_heap_size / 1048576).toFixed(2)} MB, ${frames} frames, ${((realNow() - t0) / 1000).toFixed(0)} s real, code ${JSON.stringify(v8.getHeapCodeStatistics())}`);
  console.log('  ' + v8.getHeapSpaceStatistics().map(s => `${s.space_name.replace('_space', '')} ${(s.space_used_size / 1048576).toFixed(2)}`).join('  '));
  if (what === 'snap') v8.writeHeapSnapshot(`${out}-${mark}.heapsnapshot`);
  if (what === 'told') {
    const file = v8.writeHeapSnapshot(`${os.tmpdir()}/life-${process.pid}-${mark}.heapsnapshot`);
    console.log(spawnSync(process.execPath, ['--max-old-space-size=4000', new URL('./heap-read.mjs', import.meta.url).pathname, file, ...(before ? [before] : [])], { encoding: 'utf8', maxBuffer: 1e8 }).stdout);
    if (before) rmSync(before);
    before = file;
  }

}
if (before) rmSync(before);
process.exit(0);
