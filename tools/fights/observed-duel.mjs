// The same duel for the reach counts and the fixed examples. Only the named fighter's other moves are off.
import { live, designs } from '../lib/live.mjs';
import { watcher } from './blow-watch.mjs';
import { targets } from './targets.mjs';
import { attackMoves } from '../../engine/catalog.js';

const desk = { width: 1920, height: 1080, size: 6, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1620, y: 560 }] };

export async function observedDuel(kind, a, b, k, frame) {
  const world = await live([a, b], { ...desk, seed: `${a}:${b}:${k}`, options: { gatherings: 'never' } });
  try {
    const [id, move] = targets[kind] ?? [];
    if (move) {
      const moves = attackMoves(designs[id]);
      if (!moves.some(m => m.move.id === move)) throw new Error(`${id} has no ${move}`);
      world.runtime.forNow(id, { does: Object.fromEntries(moves.map(m => [m.id, m.move.id === move])) });
    }
    const on = (id ? Math.floor(k / 12) % 2 : k % 4 < 2) ? 'floor' : 'window';
    world.place(a, on, 760); world.place(b, on, 1130);
    await world.play(300);
    const pair = [world.me(a), world.me(b)], t0 = world.now, watch = watcher();
    world.runtime.commands.startDuel(...pair);
    let end = null;
    for (;;) {
      await world.frame(frame);
      watch.frame();
      const age = world.now - t0;
      if (watch.result() && !end) end = age;
      if ((age > 1500 && pair.every(me => me.idle)) || age > 90000) break;
    }
    const result = watch.result(), r = { kind, a, b, k, on, ms: Math.round((end ?? 90000) - watch.begun()), end: Object.keys(result ?? { never: 1 })[0], winner: result?.winner ? pair.indexOf(result.winner) : null, errors: world.errors.length, attacks: watch.attacks() };
    if (r.errors) r.error = String(world.errors[0]?.stack).split('\n').slice(0, 4).join(' | ');
    return r;
  } finally { await world.close(); }
}
