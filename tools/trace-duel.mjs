// One report every few frames during a quiet passage or a high tumble.
if (process.argv[2] === 'earlier') await import('./earlier-motion.mjs');
const L = await import('./lib/bedfights.mjs'), { bedFight, read } = await import('./fights/beds.mjs');
const { live } = await import('./lib/live.mjs'), { overlap } = await import('./fights/squares.mjs');
const { skins, duelOn, props } = L, one = x => Math.round(x * 10) / 10;
async function see(a, b, seed, on, size, from, to) {
  let prev = '', last = -Infinity;
  const r = await bedFight({ live, duelOn, props, overlap }, a, b, seed, { on, size, each({ D, t }) {
    if (!D?.beds?.sides || t < from || t > to) return;
    const { sides, place, live } = D.beds, states = sides.map(q => q.f.doing).join(' ');
    if (states === prev && t - last < (seed === 22 ? 48 : 240)) return;
    prev = states;
    last = t;
    console.log('frame', seed, t, ...sides.map(({ me, b, f, state }) => {
      const y = me.y - me.jump, high = (place.base.geom().y - y) / me.s;
      return [me.design.id, f.doing, state, 'x', one(me.x / me.s), 'high', one(high), 'jump', one(me.jump / me.s), 'screenY', one(y), 'alpha', me.alpha, 'feet', +b.on, 'air', +b.air, 'roll', +!!b.rolls, 'vy', one(b.vy)].join(' ');
    }), live()?.kind ?? '');
  } });
  if (from < Infinity) console.log('summary', seed, read(r).quiet, r.still, r.highest, r.told.filter(q => q.t >= from - 500 && q.t < to).map(q => [q.t, q.what, q.who]));
}
for (let k = 0; k <= 22; k++) await see(skins[k % 6].id, skins[(k + 1 + (k >> 2) % 4) % 6].id, k, k % 3 ? 'floor' : 'window', 3 + k % 4, k === 22 ? 47500 : Infinity, 53600);
await see('skin-keeper', 'skin-courier', 30122, 'floor', 6, 7350, 14200);
await see('skin-keeper', 'skin-knight', 30023, 'floor', 6, 7800, 13500);
await see('skin-gardener', 'skin-keeper', 40011, 'window', 6, 18500, 25600);
