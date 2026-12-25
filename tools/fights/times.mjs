// How long every attack takes in a duel to its first blow, and altogether (ms, at its own pace, without the wind-up before
// it), and whether it takes hold of the other: what engine/fight-times.js holds.
//   node tools/fights/times.mjs            prints them as that file has them
import { live, designs, ids } from '../lib/live.mjs';
const { attackOnce, rangeOf } = await import('../../engine/fights.js');
const { ability, loadAbilities } = await import('../../engine/abilities.js');
const { attackStyle } = await import('../../engine/catalog.js');
const S = 6, times = {};
await loadAbilities(designs);
for (const id of ids) {
  const foe = id === 'bit' ? 'chrome' : 'bit', style = attackStyle(designs[id]);
  for (const move of ability(style)?.moves?.map(m => m.id) ?? [null]) {
    const name = move ? `${style}.${move}` : style;
    if (times[name]) continue;
    const world = await live([id, foe], { surfaces: [{ id: 'w', kind: 'edge', x1: 100, x2: 1820, y: 700 }], width: 1920, height: 1080, size: S, seed: `times:${name}` });
    try {
      world.place(id, 'w', 800); await world.play(100);
      const A = world.me(id), B = world.me(foe);
      world.place(foe, 'w', 800 + (A.shape.bw + B.shape.bw) / 2 * S + (rangeOf(A) === 'far' ? 38 : 5) * S);
      await world.play(100);
      let blow = null, over = false, end = null;
      world.runtime.commands.runPair(A, B, async (gA, gB) => { try { await attackOnce(gA, gB, { move, began: q => { blow = q; } }); } finally { over = true; } });
      for (const from = world.now; !over && world.now - from < 15000;) { await world.frame(); if (blow?.S.done && end === null) end = world.now; }
      const ms = t => (t == null ? null : Math.max(0, Math.round((t - blow.at) / blow.tempo / 10) * 10));
      if (!blow) console.log('nothing', name); else times[name] = [ms(blow.S.firstAt), ms(end), blow.S.heldAt === undefined ? 0 : 1, blow.S.connected ? '' : 'NO HIT'];
    } catch (e) { console.log('FAILED', name, e.message); process.exitCode = 1; } finally { await world.close(); }
  }
}
for (const [name, [first, all, held, not]] of Object.entries(times).sort(([a], [b]) => (a < b ? -1 : 1))) console.log(`  '${name}': [${first}, ${all}${held ? ', 1' : ''}],${not ? `   // ${not}` : ''}`);
console.log(Object.keys(times).length, 'attacks');
