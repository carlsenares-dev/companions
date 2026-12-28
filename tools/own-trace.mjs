// Duels by chance, frame by frame: where both are, their whole pose, size and picture, and what has landed, as one number a duel.
import { live, ids, designs } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
const { duelOn } = await import('../engine/duel.js'), { possible } = await import('../engine/catalog.js');
const [part, of, count] = process.argv.slice(2).map(Number), all = ids.filter(id => possible(designs[id], 'fight.duel'));
const said = value => JSON.stringify(value, (key, v) => (typeof v === 'function' ? 'f' : typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));
for (let i = part - 1; i < count; i += of) {
  const rnd = randomFrom(seedOf(`pose ${i}`)), a = all[Math.floor(rnd() * all.length)], b = all.filter(id => id !== a)[Math.floor(rnd() * (all.length - 1))];
  const world = await live([a, b], { surfaces: [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }], width: 1920, height: 1080, size: 6, seed: `pose ${i}`, options: { gatherings: 'never' } });
  let hash = 0, frames = 0;
  try {
    world.place(a, 'left', 200 + 300 * rnd()); world.place(b, i % 3 ? 'left' : 'right', i % 3 ? 650 + 300 * rnd() : 1200 + 400 * rnd());
    await world.play(200);
    const [A, B] = [a, b].map(world.me), t0 = world.now;
    world.runtime.commands.startDuel(A, B);
    let D = null;
    while (world.now - t0 < 90000 && !(world.now - t0 > 1500 && A.idle && B.idle)) {
      await world.frame(); frames++;
      D ??= duelOn();
      const now = said([A, B].map(me => [me.x, me.y, me.jump, me.rot, me.bob, me.s, me.alpha, me.view, me.face, me.shape, me.pose, me.design.id])) + (D ? [...D.f.values()].map(f => `${f.hp}`).join() + D.hits : '');
      for (let k = 0; k < now.length; k++) hash = (Math.imul(hash, 31) + now.charCodeAt(k)) | 0;
    }
    console.log(`@pose ${i} ${a} ${b} ${frames} ${D?.hits} ${hash} ${world.errors.length}`);
  } finally { await world.close(); }
}
