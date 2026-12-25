// How a game looks in numbers: sizes, distances, up in the air, and what stays on the thrower when it is over.
import test from 'node:test';
import { live, designs } from './lib/live.mjs';
import { basketball } from '../engine/together.js';
import { possible } from '../engine/catalog.js';
import * as fx from '../engine/particles.js';
const LONG = { id: 'window', kind: 'edge', x1: 60, x2: 1840, y: 700 };
const fileIn = world => [...world.runtime.inspect.props].find(p => p.kind === 'file');
async function shots(id, to, { size = 0, toSize = 0, at = [700, 1100], n = 12, S = 4, where = ['window', 'window'] } = {}) {
  const world = await live([id, to], { surfaces: [LONG], width: 1900, height: 1000, size: S, seed: `${id} ${to} ${size} ${toSize} ${at}` }), me = world.me(id), B = world.me(to);
  let files = 0, gone = 0, caught = 0, longest = 0;
  try {
    if (size) world.runtime.setCompanion(id, { size }); if (toSize) world.runtime.setCompanion(to, { size: toSize });
    await world.play(1500); world.place(id, where[0], at[0]); world.place(to, where[1], at[1]); await world.play(400);
    const gap = Math.abs(me.x - B.x) - (me.shapes.normal.bw / 2 * me.s + B.shapes.normal.bw / 2 * B.s);
    const t0 = world.now; let file = null, began = 0, near = 0;
    world.runtime.commands.runPair(me, B, (a, b) => basketball(a, b, n));
    await world.until(() => !me.idle, 3000);
    while (!me.idle && world.now - t0 < 400000) {
      await world.play(16);
      const f = fileIn(world);
      if (f && f !== file) { files++; file = f; began = world.now; if (Math.abs(me.x - B.x) < 12 * 4) near++; }
      if (!f && file) { longest = Math.max(longest, world.now - began); const top = B.rig ? B.rig.top : 0; if (Math.hypot(file.x - B.x, file.y - (B.y + (top + 2) * B.s)) < 9 * B.s + 6) caught++; else gone++; file = null; }
    }
    return `${id} ${size} (s ${me.s}) to ${to} ${toSize} (s ${B.s}), gap ${Math.round(gap)}: ${files} files, ${caught} ended at the mouth, longest ${longest} ms, all ${Math.round((world.now - t0) / 1000)} s, idle ${me.idle}, too near ${near}, errors ${world.errors.slice(0, 1)}`;
  } finally { await world.close(); }
}
test('sizes', async () => {
  for (const [id, to] of [['terminal', 'explorer'], ['clawd', 'recycle-bin'], ['leprechaun', 'kappa'], ['zeus', 'mail'], ['medusa', 'axolotl'], ['discord', 'kasa-obake']])
    for (const [size, toSize] of [[0, 0], [-2, -2], [2, 2], [-2, 2], [2, -2]]) console.log(await shots(id, to, { size, toSize }));
});
test('distances', async () => { for (const at of [[700, 720], [700, 760], [700, 800], [700, 1700], [1750, 100]]) for (const size of [0, 2]) console.log(at.join(), await shots('terminal', 'explorer', { at, size, toSize: size })); });
test('small screens\' scale', async () => { for (const S of [2, 3, 8]) for (const size of [-2, 0, 2]) console.log('S', S, await shots('terminal', 'explorer', { S, size, toSize: size })); });

// The arm that carries: what it holds is back in the hand it was in as soon as it's put back, and after the game.
test('what is carried', async () => {
  for (const id of ['leprechaun', 'krampus', 'sherlock', 'zeus', 'hermes', 'ares', 'athena', 'artemis', 'ratatoskr', 'anubis', 'apollo', 'lisp-alien', 'cupid']) for (const at of [400, 1300]) {
    const world = await live([id, 'explorer'], { surfaces: [LONG], width: 1900, height: 1000, seed: id }), me = world.me(id);
    try {
      await world.play(1500); world.place(id, 'window', 850); world.place('explorer', 'window', at); await world.play(400);
      const before = JSON.stringify([me.pose.grip, me.pose.holdArm, me.pose.hold]);
      world.runtime.commands.runPair(me, world.me('explorer'), (a, b) => basketball(a, b, 1));
      await world.until(() => fileIn(world), 9000); await world.until(() => !fileIn(world), 20000);
      const seen = new Map();
      while (!me.idle) { const k = JSON.stringify([me.pose.grip, me.pose.holdArm, me.pose.hold]); seen.set(k, (seen.get(k) ?? 0) + 16); await world.play(16); }
      console.log(id, at < 850 ? 'left' : 'right', 'before', before, 'after the shot', [...seen].map(([k, ms]) => `${k} ${ms} ms`).join(' '), 'end', JSON.stringify([me.pose.grip, me.pose.holdArm, me.pose.hold]));
    } finally { await world.close(); }
  }
});
// Everybody on one screen: what the clock asks costs each frame.
test('what asking costs', async () => {
  const ids = Object.keys(designs), world = await live(['clawd'], {});
  const { can } = await import('../engine/catalog.js');
  try {
    for (const some of [ids.slice(0, 10).concat('explorer'), ids.filter(id => possible(designs[id], 'basketball.throw')).slice(0, 20), ids]) {
      const cast = some.map(id => ({ design: designs[id], does: {}, babies: [] })), t0 = performance.now(); let n = 0;
      for (let k = 0; k < 2000; k++) { const able = cast.filter(me => !me.babies.length), c = able.filter(me => can(me, 'basketball.catch')); n += c.length ? able.filter(me => can(me, 'basketball.throw')).flatMap(a => c.filter(b => b !== a).map(b => [a, b])).length : 0; }
      console.log(`${some.length} on screen: ${((performance.now() - t0) / 2000).toFixed(4)} ms a frame, ${n / 2000} pairs`);
    }
  } finally { await world.close(); }
});
