// Anything a person and a host can do, in a random order for a while; then all is as usual again, and both a party and a game have to come.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { partyOn } from '../engine/together.js';
const LONG = { id: 'window', kind: 'edge', x1: 60, x2: 1840, y: 500 }, HIGH = { id: 'high', kind: 'edge', x1: 300, x2: 1100, y: 250 };
const fileIn = world => [...world.runtime.inspect.props].find(p => p.kind === 'file');
const IDS = ['clawd', 'spotify', 'explorer', 'recycle-bin', 'terminal', 'duke'];
for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) test(`random orders, ${seed}`, async t => {
  const world = await live(IDS, { surfaces: [LONG, HIGH], width: 1900, alive: true, seed: `orders ${seed}` }), { runtime } = world, { inspect, commands, showMe } = runtime, { clocks, cast } = inspect;
  let a = seed * 7919; const r = () => ((a = (a * 1103515245 + 12345) % 2147483648) / 2147483648), one = list => list[Math.floor(r() * list.length)];
  let drop = null, stopped = false; const log = [];
  const does = {
    off: async () => { const id = one(IDS); await runtime.setOnScreen(id, false); return id; },
    on: async () => { const id = one(IDS); await runtime.setOnScreen(id, true); return id; },
    level: () => { const id = one(IDS), activity = one(['still', 'background', 'lively', null]); runtime.setCompanion(id, { activity }); return `${id} ${activity}`; },
    host: () => { const id = one(IDS), on = r() < 0.5; runtime.setCompanion(id, { does: { 'party.host': on } }); return `${id} ${on}`; },
    pick: () => { if (drop) { drop(); drop = null; return 'drop'; } const id = one(IDS); try { if (cast.includes(world.me(id)) && world.me(id).bbox) drop = world.pickUp(id); } catch { return 'nobody'; } return id; },
    show: () => { const id = one(IDS), { key } = one(showMe.list(id)); showMe.run(id, key).catch(() => {}); return `${id} ${key}`; },
    evil: () => { const me = one(cast); if (me) commands.turnEvil(me); return me?.design.id; },
    duel: () => { if (cast.length > 1) commands.startDuel(cast[0], cast[1]); },
    alive: () => { const alive = r() < 0.6; runtime.setOptions({ alive }); return alive; },
    gatherings: () => { const gatherings = one(['never', 'normal', 'rarely', 'often']); runtime.setOptions({ gatherings }); return gatherings; },
    activity: () => { const activity = one(['background', 'normal', 'lively']); runtime.setOptions({ activity }); return activity; },
    hidden: () => { world.pass(3600000 * (1 + 5 * r())); },
    stop: () => { if (stopped) runtime.start(); else runtime.stop(); stopped = !stopped; return stopped; },
    surfaces: () => { world.screen.surfaces = one([[LONG, HIGH], [LONG], [HIGH], []]); return world.screen.surfaces.length; },
    due: () => { clocks.playDue = 0; },
    babies: () => { const me = one(cast); if (me) showMe.run(me.design.id, 'babies').catch(() => {}); return me?.design.id; },
  };
  try {
    await world.play(1500);
    for (let phase = 0; phase < 4; phase++) {
      const from = log.length;
      for (let step = 0, touching = r() < 0.7; step < 45; step++) {
        const what = one(Object.keys(does)); log.push(`${what} ${await does[what]() ?? ''}`);
        for (const until = world.now + 1000 + 60000 * r() * r(); world.now < until;) { await world.play(1000, 200); if (touching) world.touch(); }
      }
      if (stopped) { runtime.start(); stopped = false; }
      drop?.(); drop = null;
      runtime.setOptions({ alive: true, gatherings: 'normal', activity: 'normal' }); world.screen.surfaces = [LONG, HIGH];
      for (const id of IDS) { runtime.setCompanion(id, { activity: null, does: {} }); await runtime.setOnScreen(id, true); }
      const start = world.now, at = {};
      const before = JSON.stringify(clocks);
      for (const end = start + 60 * 60000; world.now < end && !(at.party && at.ball);) { await world.play(500, 100); world.touch(); if (r() < 0.1) world.send({ type: 'key' }); if (partyOn()) at.party ??= world.now - start; if (fileIn(world)) at.ball ??= world.now - start; }
      const min = ms => (ms === undefined ? 'NEVER' : (ms / 60000).toFixed(1));
      console.log(`seed ${seed} phase ${phase}: party after ${min(at.party)} min, game after ${min(at.ball)} min; clocks ${before}; errors ${world.errors.splice(0).map(e => e.stack?.split('\n').slice(0, 3).join(' | ')).slice(0, 3).join(' ;; ')}; who ${cast.map(m => `${m.design.id}${m.idle ? '' : '*'}${m.sleeping ? 'z' : ''}`)}`);
      if (!at.party || !at.ball) console.log(`   orders: ${log.slice(from).join('; ')}`);
      assert.ok(at.party && at.ball, `phase ${phase}`);
    }
  } finally { await world.close(); }
});
