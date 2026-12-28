// How often a skin has its giant in a duel, with so many companions on a big screen: crowd.mjs <duels for each> <how many, ...>
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js'), { barred, roomFor } = await import('../engine/abilities/playergiantfight.js');
const skins = Object.keys(TEST_SKINS).map(testDesign);
for (const d of skins) designs[d.id] = d;
await loadAbilities(designs);
const OTHERS = ['bit', 'clawd', 'duck', 'cat', 'bee', 'frog', 'snowman', 'chrome', 'ghost', 'robot', 'owl', 'dino', 'mail', 'clock'].filter(id => designs[id]);
const win = (id, x1, x2, y, b, z) => ({ surface: { id: `${id}:top`, ownerId: id, kind: 'edge', x1: x1 + 4, x2: x2 - 4, y, weight: 2 }, occluder: { id, l: x1, r: x2, t: y, b, z } });
const WINDOWS = [win('browser', 58, 1018, 270, 890, 1), win('writer', 1056, 1862, 390, 930, 2)];
const n = Number(process.argv[2]), sizes = process.argv[3].split(',').map(Number);
for (const size of [4, 6]) for (const many of sizes) {
  let giants = 0, won = 0, asked = 0, free = 0, wide = 0, errors = 0, done = 0;
  for (let k = 0; k < n; k++) {
    const rnd = randomFrom(seedOf(`crowd${size}:${k}`)), rest = OTHERS.map(id => [rnd(), id]).sort((a, b) => a[0] - b[0]).map(q => q[1]), skin = skins[k % skins.length].id, here = [skin, ...rest.slice(0, many - 1)];
    const world = await live(here, { surfaces: WINDOWS.map(w => w.surface), occluders: WINDOWS.map(w => w.occluder), width: 1920, height: 1080, size, alive: many > 2, seed: `crowd:${size}:${many}:${k}`, options: { gatherings: 'never' } });
    try {
      for (const id of here) { const [on, lo, hi] = [['floor', 100, 1800], ['browser:top', 120, 960], ['writer:top', 1110, 1810]][Math.floor(rnd() * 3)]; world.place(id, on, lo + (hi - lo) * rnd()); }
      await world.play(4000);
      const pair = here.slice(0, 2).map(world.me), [me, foe] = pair;
      for (const o of pair) if (!o.anchor) await world.until(() => o.anchor, 20000);
      world.runtime.commands.startDuel(me, foe);
      let D = null, f = 0;
      const t0 = world.now;
      while (world.now - t0 < 90000) {
        await world.frame();
        D ??= duelOn();
        if (D && !duelOn()) break;
        if (!D && world.now - t0 > 6000) break;
        if (D && !D.ultra && ++f % 12 === 0 && D.live()) { asked++; if (!barred(D, { me })) free++; if (roomFor(me, foe)) wide++; }
      }
      if (!D) continue;
      done++;
      if (D.ultra?.by === me) giants++;
      if (D.result?.winner === me) won++;
      errors += world.errors.length;
    } finally { await world.close(); }
  }
  console.log(`CROWD size ${size}, ${many} on screen: ${done} duels, ${(100 * giants / done).toFixed(1)} % with a giant, ${(100 * won / done).toFixed(1)} % won by the skin; room for it ${(100 * free / asked).toFixed(1)} % of the time; ${errors} errors`);
}
process.exit(0);
