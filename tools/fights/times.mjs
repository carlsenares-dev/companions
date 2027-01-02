// How long every attack takes in a duel to its first blow, and altogether (ms, at its own pace, without the wind-up before
// it), and whether it goes over to the other by itself: engine/fight-times.js.
//   node tools/fights/times.mjs --write       writes that file (all of them: some minutes)
//   node tools/fights/times.mjs bit,snowman   only prints what these do
import { writeFileSync } from 'node:fs';
import { live, designs, ids } from '../lib/live.mjs';
import { testDesign } from '../skin/test-design.mjs';
const { attackOnce, rangeOf } = await import('../../engine/fights.js');
const { TIMES } = await import('../../engine/fight-times.js');
const { ability, loadAbilities } = await import('../../engine/abilities.js');
const { attackStyle } = await import('../../engine/catalog.js');
const { spanOf } = await import('../../engine/companion.js');
const S = 6, NEAR = 3, OFF = 30, SHOOTS = 38, times = {}, notes = [];
// (A player skin, for what those do: one of the test skins.)
const skin = testDesign('gardener'), all = [...ids, skin.id];
designs[skin.id] = skin;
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
    world.runtime.commands.runPair(A, B, async (gA, gB) => { try { await attackOnce(gA, gB, { move, began: q => { blow ??= q; } }); } finally { over = true; } });
    for (const from = world.now; !over && world.now - from < 15000;) { await world.frame(); if (blow?.S.done && end === null) end = world.now; }
    if (world.errors.length) throw world.errors[0];
    const ms = t => (t == null ? null : Math.max(0, Math.round((t - blow.at) / blow.tempo / 10) * 10));
    return { far: rangeOf(A) === 'far', first: ms(blow.S.firstAt), all: ms(end), hits: blow.S.connected };
  } finally { await world.close(); }
}

const write = process.argv[2] === '--write', only = write ? null : process.argv[2]?.split(',');
for (const id of all.filter(one => !only || only.includes(one))) {
  const foe = id === 'bit' ? 'chrome' : 'bit', style = attackStyle(designs[id]);
  for (const move of ability(style)?.moves?.filter(m => m.duel !== 0).map(m => m.id) ?? [null]) {
    const name = move ? `${style}.${move}` : style;
    if (times[name]) continue;
    try {
      const one = await once(id, foe, move), goes = !one.far && (await once(id, foe, move, OFF)).hits;
      times[name] = [one.first ?? 900, one.all ?? 2000, `${goes ? 'g' : ''}${(TIMES[name]?.[2] ?? '').replace('g', '')}`];
      if (!one.hits) notes.push(`${name} doesn't hit (${id})`);
    } catch (e) { console.log('FAILED', name, id, e.stack?.split('\n').slice(0, 3).join(' | ')); process.exitCode = 1; }
  }
}
const rows = Object.entries(times).sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, [first, all, how]]) => `  '${name}': [${first}, ${all}${how ? `, '${how}'` : ''}],`);
const file = `// How long every attack takes in a duel (fights.js), so that whoever it's aimed at can answer in time: [ms to its first blow, ms
// altogether, how]. how: "g", it goes over to the other by itself; "l", it comes along the ground (or out of it) or down over the
// other, so ducking is no way out; "s", several shots one after the other, or something that stays there: leaping forward goes right into
// it; "n", it strikes only right in front of it, with what it has in its hand, its claw or its head: whoever goes back stays just out of
// that. A move of an attack made of several is "attack.move". Measured: node tools/fights/times.mjs --write (all but "l", "s" and
// "n", which it keeps: put them there by hand).
export const TIMES = {
${rows.join('\n')}
};
`;
if (!write) console.log(file);
else if (!process.exitCode) {   // (never write one with something missing)
  writeFileSync(new URL('../../engine/fight-times.js', import.meta.url), file);
  for (const [name, [first, all, how]] of Object.entries(times)) {
    const [was, end, letters = ''] = TIMES[name] ?? [];
    if (was !== first || end !== all || letters !== how) console.log('@time', name, first, all, how);
  }
}
for (const n of notes) console.log('note:', n);
console.log(Object.keys(times).length, 'attacks');
