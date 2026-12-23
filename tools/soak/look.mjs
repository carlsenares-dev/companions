import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { snowy, SHELF } from '../lib/snow-hits.mjs';
const { props } = await import('../../engine/stage.js');
const UNDER = { id: 'under', ownerId: null, x1: 250, x2: 750, y: 100, room: 290 };
for (const hit of [true, false]) for (const seed of ['3', '4', '5', '6', '7', '8', '9', '10']) {
  const w = await snowy({ ids: ['ares', 'duck'], surfaces: [{ ...SHELF }], undersides: [UNDER] }), { live } = w, me = w.me('ares');
  Math.random = randomFrom(seedOf(`ares:flinches:duel:${seed}`));
  w.place('ares', 'shelf', 500); w.place('duck', 'floor', 300);
  await live.step(3);
  if (hit) { w.throwAt('ares', 2); await live.until(() => w.log.includes('begins'), 60); }
  let over = null; live.runtime.showMe.play('ares', 'fight.duel', { with: 'duck' }).then(h => { over = h; });
  const free = () => over && me.idle;
  await live.until(free, 6000);
  if (!free()) for (let i = 0; i < 12; i++) { console.log(hit, seed, over, me.idle, me.gen, Math.round(me.x), Math.round(me.y), me.anchor?.ledge.id, me.dest?.ledge?.id, me.moving, me.rot.toFixed(2), me.pose.variant, [...props].map(p => p.kind).join()); await live.step(40); }
  else console.log(hit, seed, 'ends');
  console.log(live.errors.map(e => String(e?.stack ?? e).slice(0, 300)).join('\n'));
  await live.stop();
}
