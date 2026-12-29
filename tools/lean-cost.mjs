// Only for trying: where a frame's time goes (JS alone, nothing is painted), with companions living and with all of them asleep.
import { Session } from 'node:inspector/promises';
import { live, ids } from './lib/live.mjs';
const LOOK = ['frame', 'clickable', 'lay', 'rectangles', 'clickBoxes', 'boxesOf', 'boxesLeft', 'regions', 'drawCompanion', 'paintLayers', 'blit', 'buildCompanion', 'artBody', 'draw', 'loop', 'refreshWorld', 'follow', 'freeze'];
async function cost(who, asleep, ms, seconds) {
  const names = ids.slice(0, who);
  const w = await live(names, { alive: true, seed: 'lean' }), session = new Session();
  try {
    for (let t = 0; t < (asleep ? 40 : 2) * 60000; t += 50) { if (!asleep && t % 5000 === 0) w.touch(); await w.frame(50); }
    const sleeps = () => names.filter(id => w.me(id)?.sleeping).length, before = sleeps();
    session.connect(); await session.post('Profiler.enable'); await session.post('Profiler.setSamplingInterval', { interval: 200 }); await session.post('Profiler.start');
    const n = Math.round(seconds * 1000 / ms);
    for (let i = 0; i < n; i++) { if (!asleep && i % 150 === 0) w.touch(); w.regions?.(); w.runtime.regions?.(); await w.frame(ms); }
    const { profile } = await session.post('Profiler.stop');
    const nodes = new Map(profile.nodes.map(node => [node.id, node])), parent = new Map();
    for (const node of profile.nodes) for (const c of node.children ?? []) parent.set(c, node.id);
    const whole = {}, own = {};
    profile.samples.forEach((id, i) => {
      const dt = profile.timeDeltas[i] / 1000, seen = new Set(), key = node => `${node.callFrame.functionName || '(anon)'} ${node.callFrame.url.split('/').slice(-2).join('/')}`;
      own[key(nodes.get(id))] = (own[key(nodes.get(id))] ?? 0) + dt;
      for (let at = id; at !== undefined; at = parent.get(at)) { const k = key(nodes.get(at)); if (!seen.has(k)) { seen.add(k); whole[k] = (whole[k] ?? 0) + dt; } }
    });
    const per = ms => (ms / n).toFixed(3);
    console.log(`\n${who} companions, ${asleep ? `left alone (asleep: ${before} at the start, ${sleeps()} at the end)` : 'living'}, ${n} frames of ${ms} ms. ms a frame:`);
    console.log('  with what they call: ' + Object.entries(whole).filter(([k]) => LOOK.includes(k.split(' ')[0])).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, t]) => `${k} ${per(t)}`).join(' | '));
    console.log('  on their own: ' + Object.entries(own).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, t]) => `${k} ${per(t)}`).join(' | '));
    if (w.errors.length) console.log('  ' + String(w.errors[0]?.stack ?? w.errors[0]).slice(0, 300));
  } finally { session.disconnect(); await w.close(); }
}
for (const who of [5, 30]) { await cost(who, false, 33, 60); await cost(who, true, 66, 120); }
