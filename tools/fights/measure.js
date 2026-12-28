// Time per frame of a big attack on a large screen (hidden WebKit). ?who=ares&w=2560&h=1440&size=5&scale=1&all=1&windows=1 (&foe=zeus: against that one; &clash=1: both big attacks against each other)
import { createRuntime } from '/runtime/index.js';
import { loadDesigns } from '/engine/designs.js';
import { createPreviewWorld } from '/preview/world.js';
import { randomFrom, seedOf } from '/preview/gallery/random.js';
import * as fights from '/engine/fights.js';
const { ultraOnce } = fights;
import { ability, loadAbilities } from '/engine/abilities.js';
import { testDesign } from '/tools/skin/test-design.mjs';
import * as fx from '/engine/particles.js';

const q = new URLSearchParams(location.search), n = (k, d) => Number(q.get(k) ?? d);
const W = n('w', 2560), H = n('h', 1440), who = q.get('who'), old = q.get('duel');
const foes = q.get('foe') ? [q.get('foe')] : ['bit', 'chrome', 'duck', 'terminal', 'dino', 'bee', 'neko', 'tux'].filter(id => id !== who).slice(0, n('all', 1));
const ids = [who, ...foes];
Math.random = randomFrom(seedOf(`${who}:${q.get('seed') ?? 1}`));
const scene = document.getElementById('scene'), canvas = document.getElementById('stage');
scene.style.width = `${W}px`; scene.style.height = `${H}px`;
let at = 100000, date = Date.UTC(2026, 5, 22, 10), serial = 0, frames = new Map();
Date.now = () => date;
const desktop = createPreviewWorld(scene);
const world = q.get('windows') ? desktop : { ...desktop, snapshot: (...all) => ({ ...desktop.snapshot(...all), layered: false }) };
const failed = [], isSkin = id => id.startsWith('skin-'), skins = Object.fromEntries(ids.filter(isSkin).map(id => [id, testDesign(id.slice(5))]));
await loadAbilities(skins);
const runtime = await createRuntime({ canvas, designs: { ...await loadDesigns(ids.filter(id => !isSkin(id))), ...skins }, world,
  input: { subscribe: () => () => {} }, storage: { get: () => null, set() {} },
  clock: { now: () => at, requestFrame: fn => { frames.set(++serial, fn); return serial; }, cancelFrame: id => frames.delete(id) },
  options: { companions: ids, size: n('size', 5), pixelScale: n('scale', 1), alive: false, gatherings: 'never', language: 'en',
    initialSpots: Object.fromEntries(ids.map((id, i) => [id, { surfaceId: 'floor', at: 0.12 + 0.76 * i / Math.max(1, ids.length - 1) * (ids.length === 2 ? 0.5 : 1), rest: 'stand' }])) } });
runtime.on('change', c => { if (c.type === 'failed') failed.push(`${c.id}: ${c.text}`); });
runtime.start();
const settle = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
const ctx = canvas.getContext('2d'), hz = n('hz', 60);
const real = performance.now.bind(performance);
async function frame() {
  at += 1000 / hz; date += 1000 / hz;
  const due = frames; frames = new Map();
  const t0 = real();
  for (const fn of due.values()) fn(at);
  const t1 = real();
  ctx.getImageData(0, 0, 1, 1);                 // (waits for the process that draws)
  ctx.getImageData(0, 0, 1, 1);
  const t2 = real();
  await settle();
  return [t1 - t0, t2 - t0];
}
globalThis.FAST = n('fast', 0);
const { all } = runtime.inspect, pair = [who, foes[0]].map(id => all[id]);
const sum = (rows, k) => {
  const v = rows.map(r => r[k]).sort((a, b) => a - b), p = f => +v[Math.min(v.length - 1, Math.floor(v.length * f))].toFixed(1);
  return { mean: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1), p50: p(0.5), p95: p(0.95), p99: p(0.99), max: p(1) };
};
window.measure = async () => {
  for (let k = 0; k < 60; k++) await frame();
  const calm = [];
  for (let k = 0; k < 120; k++) calm.push(await frame());
  let over = false, wrong = null;
  const began = at;
  if (old) runtime.commands.startDuel(...pair);
  else if (foes.length > 1) {
    const struck = target => { fx.burst(target.x, target.y - 30, target.s, '#ffd75e', 16, 14, 0, 420); };
    runtime.commands.run(pair[0], async g => { try { await ability(g.me.design.fight.ultra).ultra(g, foes.map(id => all[id]), struck); } catch (e) { wrong = String(e); throw e; } finally { over = true; } });
  } else runtime.commands.runPair(...pair, async (gA, gB) => { try { await (q.get('clash') ? fights.clashOnce : ultraOnce)(gA, gB); } catch (e) { wrong = String(e); throw e; } finally { over = true; } });
  const rows = [];
  while (rows.length < hz * 30 && (old ? at - began < 9000 : !over)) { const r = await frame(); rows.push([...r, Math.round(at - began)]); }
  const worst = [...rows].sort((a, b) => b[1] - a[1]).slice(0, 5).map(r => `${r[1].toFixed(0)} ms at ${r[2]}`);
  const slow = ms => +(100 * rows.filter(r => r[1] > ms).length / rows.length).toFixed(1);
  return JSON.stringify({ fast: globalThis.FAST, who, foes: q.get('foe') ?? foes.length, clash: !!q.get('clash'), canvas: `${canvas.width}x${canvas.height}`, S: n('size', 5) * n('scale', 1), windows: !!q.get('windows'), duel: !!old, seconds: +((at - began) / 1000).toFixed(1), frames: rows.length,
    calm: sum(calm, 1), script: sum(rows, 0), whole: sum(rows, 1), 'over16.7%': slow(16.7), 'over33%': slow(33.4), worst, wrong, failed, every300: Array.from({ length: Math.ceil(rows.at(-1)[2] / 300) }, (_, i) => rows.filter(r => Math.floor(r[2] / 300) === i)).map(some => some.length ? [0, 1].map(k => +(some.reduce((s, r) => s + r[k], 0) / some.length).toFixed(1)).join('/') : '-').join(' ') });
};
window.ready = true;
