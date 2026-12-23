const { snowy, SHELF, MIDDLE, leftOn } = await import('../../tools/lib/snow-hits.mjs');
const { env } = await import('../../engine/core.js');
const { props } = await import('../../engine/stage.js');
{ const w = await snowy({ ids: ['athena', 'duck'], surfaces: [SHELF] }), me = w.me('athena');
  w.place('athena', 'shelf', 500); await w.live.step(3);
  await w.letGo('athena', 1000, 160);
  console.log('athena', w.host.hittable(me), me.alpha, me.y, me.anchor?.ledge.id, me.along?.id, me.moving, me.s, JSON.stringify(me.dest?.rest), [...props].map(p => p.kind), Object.keys(me).filter(k => /hidden|gone|owl/.test(k)));
  await w.live.stop(); }
{ const w = await snowy({ ids: ['sloth', 'duck'], surfaces: [SHELF] }), me = w.me('sloth');
  w.place('sloth', 'shelf', 500); await w.live.step(3);
  console.log('sloth', me.bbox, me.x, me.y, me.shape, me.s, w.host.hittable(me));
  const l = w.drop('sloth', [6, 6, 6]);
  for (let i = 0; i < 60; i++) { await w.live.step(); if (i % 3 === 0) console.log(i, w.clumps.chunks.map(c => [c.lump.x | 0, c.y | 0]).join(' '), w.log.join(), [...props].map(p => p.kind).join(), w.landed.length); }
  const { rig, hit } = me; console.log(rig.L0, rig.R0, rig.top, rig.bottom, hit);
  await w.live.stop(); }
{ const w = await snowy({ ids: ['chrome', 'duck'], surfaces: [SHELF] }), me = w.me('chrome');
  w.place('chrome', 'shelf', 500); w.place('duck', 'floor', 300); await w.live.step(3);
  let over = null; w.live.runtime.showMe.play('chrome', 'fight.duel', { with: 'duck' }).then(h => { over = h; });
  await w.live.until(() => over && me.idle, 6000);
  for (let i = 0; i < 12; i++) { console.log('chrome', over, leftOn(me), [...props].filter(p => p.owner === me).map(p => [p.kind, p.until])); await w.live.step(30); }
  await w.live.stop(); }
