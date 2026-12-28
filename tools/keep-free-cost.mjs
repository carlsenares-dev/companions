// Only for trying: what keeping text free costs a frame (JS alone, nothing is painted), with it off and on.
import { live, ids } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
const W = 1920, H = 1080, FLOOR_Y = 1050;
function windows(n, seed, max) {
  const r = randomFrom(seedOf(seed)), list = [];
  for (let i = 0; i < n; i++) { const w = 300 + r() * 500, h = 200 + r() * 400, l = r() * (W * 0.75 - w / 2), t = 60 + r() * (H * 0.6); list.push({ id: `w${i}`, z: i + 1, l, t, r: l + w, b: Math.min(H - 60, t + h) }); }
  if (max) list.push({ id: 'max', z: n + 1, l: 0, t: 0, r: W, b: H });
  return list;
}
const lines = list => list.slice(-12).flatMap(w => Array.from({ length: 12 }, (_, k) => ({ id: `${w.id}:${k}:top`, ownerId: w.id, kind: 'edge', x1: w.l + 20, x2: w.r - 20, y: w.t + 40 + k * 28, weight: 1, room: k % 3 ? 6 : 60 })).filter(q => q.y < w.b));
const icons = Array.from({ length: 24 }, (_, k) => ({ id: `icon${k}`, l: W - 90 - 90 * Math.floor(k / 9), r: W - 30 - 90 * Math.floor(k / 9), t: 60 + (k % 9) * 100, b: 120 + (k % 9) * 100 }));
const tops = list => list.filter(w => w.t > 60).map(w => ({ id: `${w.id}:top`, ownerId: w.id, kind: 'edge', x1: w.l + 4, x2: w.r - 4, y: w.t, weight: 2 }));
async function cost({ who, n, keepFree, moves, max = false, seconds = 40 }) {
  const list = windows(n, 'cost', max), inside = lines(list);
  const make = shift => { const now = shift === null ? list : list.map((w, i) => (i === 3 ? { ...w, l: w.l + shift, r: w.r + shift } : w));
    return { viewport: { width: W, height: H, dpr: 1 }, layered: true, ceiling: 24, floor: { x1: 0, x2: W, y: FLOOR_Y, z: 90, weight: 0.6 }, surfaces: [...tops(now), ...inside], occluders: now, over: [], icons, keepFree }; };
  let world = make(null), k = 0;
  const w = await live(ids.slice(0, who), { host: { world: { snapshot: () => world } }, alive: true, seed: 'cost' }), times = [];
  try {
    const step = async () => { if (moves) world = make(40 * Math.sin(k++ / 20)); await w.frame(16); };
    for (let i = 0; i < 15 * 60; i++) { if (i % 300 === 0) w.touch(); await step(); }
    for (let i = 0; i < seconds * 60; i++) { if (i % 300 === 0) w.touch(); const t = process.hrtime.bigint(); await step(); times.push(Number(process.hrtime.bigint() - t) / 1e6); }
    const away = ids.slice(0, who).filter(id => w.me(id)?.atHome).length, sorted = [...times].sort((a, b) => a - b), at = q => sorted[Math.floor(q * (sorted.length - 1))].toFixed(2);
    console.log(`${String(who).padStart(3)} companions ${String(n).padStart(3)} windows${max ? ' + one over all' : ''}${moves ? ', one moves' : ''}, ${keepFree ? 'ON ' : 'off'}: ${(times.reduce((a, b) => a + b) / times.length).toFixed(3)} ms a frame on average, half under ${at(0.5)}, 99 % under ${at(0.99)}, longest ${at(1)}; out of sight ${away}; errors ${w.errors.length}`);
    if (w.errors.length) console.log(String(w.errors[0]?.stack ?? w.errors[0]).slice(0, 400));
  } finally { await w.close(); }
}
for (const [who, n] of [[5, 8], [30, 40]]) for (const more of [{}, { moves: true }, { max: true }]) for (const keepFree of [false, true]) await cost({ who, n, keepFree, ...more });
