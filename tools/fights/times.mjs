// How long every attack takes in a duel to its first blow, and altogether (ms, at its own pace, without the wind-up before
// it), whether it goes over to the other by itself and whether it takes hold of it: engine/fight-times.js.
//   node tools/fights/times.mjs            prints that file
//   node tools/fights/times.mjs bit,snowman   only what these do
import { live, designs, ids } from '../lib/live.mjs';
const { attackOnce, rangeOf } = await import('../../engine/fights.js');
const { ability, loadAbilities } = await import('../../engine/abilities.js');
const { attackStyle } = await import('../../engine/catalog.js');
const { spanOf } = await import('../../engine/companion.js');
const S = 6, NEAR = 3, OFF = 30, SHOOTS = 38, times = {}, notes = [];
await loadAbilities(designs);

// That attack once, with the other so far away (pixels at screen size, between the two as they are drawn).
async function once(id, foe, move, gap) {
  const world = await live([id, foe], { surfaces: [{ id: 'w', kind: 'edge', x1: 100, x2: 1820, y: 700 }], width: 1920, height: 1080, size: S, seed: `times:${id}:${move}` });
  try {
    world.place(id, 'w', 800); await world.play(100);
    const [A, B] = [id, foe].map(world.me), wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
    world.place(foe, 'w', 800 + wide(A) + wide(B) + (gap ?? (rangeOf(A) === 'far' ? SHOOTS : NEAR)) * S);
    await world.play(100);
    let blow = null, over = false, end = null;
    world.runtime.commands.runPair(A, B, async (gA, gB) => { try { await attackOnce(gA, gB, { move, began: q => { blow = q; } }); } finally { over = true; } });
    for (const from = world.now; !over && world.now - from < 15000;) { await world.frame(); if (blow?.S.done && end === null) end = world.now; }
    if (world.errors.length) throw world.errors[0];
    const ms = t => (t == null ? null : Math.max(0, Math.round((t - blow.at) / blow.tempo / 10) * 10));
    return { far: rangeOf(A) === 'far', first: ms(blow.S.firstAt), all: ms(end), holds: blow.S.heldAt !== undefined, hits: blow.S.connected };
  } finally { await world.close(); }
}

const only = process.argv[2]?.split(',');
for (const id of ids.filter(one => !only || only.includes(one))) {
  const foe = id === 'bit' ? 'chrome' : 'bit', style = attackStyle(designs[id]);
  for (const move of ability(style)?.moves?.map(m => m.id) ?? [null]) {
    const name = move ? `${style}.${move}` : style;
    if (times[name]) continue;
    try {
      const one = await once(id, foe, move), goes = !one.far && (await once(id, foe, move, OFF)).hits;
      times[name] = [one.first ?? 900, one.all ?? 2000, `${goes ? 'g' : ''}${one.holds ? 'h' : ''}`];
      if (!one.hits) notes.push(`${name} doesn't hit (${id})`);
    } catch (e) { console.log('FAILED', name, id, e.stack?.split('\n').slice(0, 3).join(' | ')); process.exitCode = 1; }
  }
}
console.log(`// How long every attack takes in a duel (fights.js), so that whoever it's aimed at can answer in time: [ms to its first blow, ms
// altogether, how]. how: "g", it goes over to the other by itself; "h", it takes hold of it. A move of an attack made of several
// is "attack.move". Measured: node tools/fights/times.mjs prints this file.
export const TIMES = {`);
for (const [name, [first, all, how]] of Object.entries(times).sort(([a], [b]) => (a < b ? -1 : 1))) console.log(`  '${name}': [${first}, ${all}${how ? `, '${how}'` : ''}],`);
console.log('};');
for (const n of notes) console.log('note:', n);
console.log(Object.keys(times).length, 'attacks');
