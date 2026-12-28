// How often a miss of the mace turns into a hit because the other one has nowhere to go, by the width of the window.
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js'), { applySettings } = await import('../engine/settings.js');
const skins = ['gardener', 'keeper', 'knight'].map(testDesign);
for (const design of skins) designs[design.id] = design;
await loadAbilities(designs);
const foes = ['bit', 'duck', 'clawd', 'terminal', 'dino', 'chrome', 'skin-keeper', 'skin-knight'], t0 = Date.now(), share = (n, all) => `${n} of ${all}, ${(100 * n / Math.max(1, all)).toFixed(1)} %`;
for (const [size, widths] of [[3, [70, 100, 140, 200, 300, 600]], [6, [70, 100, 140, 200, 300]]]) for (const units of widths) {
  const width = 1920, x1 = Math.round(960 - units * size / 2), all = [];
  let fights = 0, errors = 0;
  globalThis.landing = one => { if (one.id === 'mace') all.push(one); };
  for (let k = 0; k < 48; k++) {
    const a = skins[k % 3].id, b = foes[k % 8] === a ? 'bit' : foes[k % 8], world = await live([a, b], { width, height: 1080, size, surfaces: [{ id: 'window', kind: 'edge', x1, x2: x1 + units * size, y: 620 }], seed: `edge:${size}:${units}:${k}`, options: { gatherings: 'never' } });
    try {
      applySettings(world.me(a), { does: Object.fromEntries(['bow', 'rod', 'blocks'].map(m => [`attack.playerfight.${m}`, false])) });
      world.place(a, 'window', 960 - units * size * 0.25); world.place(b, 'window', 960 + units * size * 0.25);
      await world.play(200);
      world.runtime.commands.startDuel(world.me(a), world.me(b));
      let D = null;
      await world.until(() => { D ??= duelOn(); return D && !duelOn(); }, 120000);
      fights++; errors += world.errors.length;
    } catch (e) { errors++; console.log(String(e)); } finally { await world.close(); }
  }
  const at = all.filter(q => q.base === 'window'), stuck = q => q.rolled === 'out' && q.fate === 'hit', first = at.filter(q => !q.again), again = at.filter(q => q.again);
  console.log(`size ${size}, a window of ${units}: ${fights} fights, ${errors} errors; landings there ${at.length}, a miss without a way out ${share(at.filter(stuck).length, at.length)}; first ones ${share(first.filter(stuck).length, first.length)}; later ones ${share(again.filter(stuck).length, again.length)}; of the misses rolled ${share(at.filter(stuck).length, at.filter(q => q.rolled === 'out').length)}, later ones ${share(again.filter(stuck).length, again.filter(q => q.rolled === 'out').length)}; ways ${JSON.stringify(at.reduce((n, q) => (q.fate === 'out' ? { ...n, [q.way]: (n[q.way] ?? 0) + 1 } : n), {}))}`);
}
console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
