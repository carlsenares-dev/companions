// How long each god's own ways to travel take to have it off its place, and there: on level ground, in a hurry.
import { live, designs } from './lib/live.mjs';
const { travelTo } = await import('../engine/travel.js'), { FLOOR } = await import('../engine/world.js'), { ownTravel } = await import('../engine/catalog.js');
const gods = Object.keys(designs).filter(id => designs[id].fight?.god || designs[id].fight?.godmode);
for (const id of gods) for (const way of ownTravel(designs[id])) {
  const world = await live([id], { surfaces: [], seed: id + way, options: { gatherings: 'never' } });
  try {
    world.place(id, 'floor', 600); await world.play(300);
    const me = world.me(id), from = { ...me.bbox }, t0 = world.now;
    let off = null, there = null, error = null;
    world.runtime.commands.run(me, async g => {
      me.hurry = true;
      try { await travelTo({ ledge: FLOOR, dx: 900, rest: 'stand' }, Object.create(g, { tempo: { value: 0.5, writable: true } }), way); there = world.now - t0; } catch (e) { error = String(e); } finally { me.hurry = false; }
    });
    while (there === null && !error && world.now - t0 < 9000) {
      await world.frame();
      const b = me.bbox, clear = me.alpha < 0.3 || b.l > from.r || b.r < from.l || b.b < from.t - 4;
      if (clear) off ??= world.now - t0;
    }
    console.log(`WAY ${id} ${way}: off its place after ${off}, there after ${there} ms ${error ?? ''}`);
  } catch (e) { console.log(`WAY ${id} ${way}: ${e.message}`); } finally { await world.close(); }
}
