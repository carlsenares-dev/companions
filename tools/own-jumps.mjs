// The largest step anybody makes in one frame while one attack is shown, and when: drawn ones beside plain ones.
import { live, designs } from './lib/live.mjs';
import { fightOf, nameOf } from './lib/drawn-fights.mjs';
const { env } = await import('../engine/core.js'), { spanOf } = await import('../engine/companion.js'), { attackOnce } = await import('../engine/fights.js'), { duelOn } = await import('../engine/duel.js');
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s, files = [{ arm: 14 }, {}].map((one, i) => fightOf(designs.bit, { n: i + 1, ...one }));
for (const move of [...files.map(file => nameOf(designs.bit, file)), 'shove', 'headbutt', 'own']) for (const foe of ['dino', 'clawd']) for (const side of [1, -1]) for (const far of [2, 20]) {
  const world = await live(['bit', foe], { surfaces: [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }], width: 1920, height: 1080, size: 6, seed: `${foe} ${far}`, options: { gatherings: 'never' } });
  try {
    world.runtime.setOwn('bit', { animations: files });
    await world.play(100); await world.until(() => ['bit', foe].every(id => world.me(id).idle), 5000);
    const [A, B] = ['bit', foe].map(world.me), x = side > 0 ? 330 : 700;
    world.place('bit', 'left', x); world.place(foe, 'left', x + side * (wide(A) + wide(B) + far * env.S));
    await world.play(150);
    let over = false, hits = null, was = [A.x, B.x], most = { by: 0 }, hitAt = null;
    const t0 = world.now;
    world.runtime.commands.runPair(A, B, async (gA, gB) => { try { hits = await attackOnce(gA, gB, { move, after: 700 }); } finally { over = true; } });
    for (let more = 0; more < 40 && world.now - t0 < 9000; more += over ? 1 : 0) {
      await world.frame();
      const S = duelOn()?.f.get(A).attack;
      if (S?.firstAt !== undefined) hitAt ??= world.now - t0;
      [A, B].forEach((me, i) => { const by = Math.abs(me.x - was[i]) / env.S; if (by > most.by) most = { by: Math.round(by * 10) / 10, who: me.design.id, at: world.now - t0, over, act: S ? 'attacks' : 'after' }; was[i] = me.x; });
    }
    console.log('@jump', move, foe, side, far, `hits ${hits} at ${hitAt}`, JSON.stringify(most), world.errors.length);
  } finally { await world.close(); }
}
