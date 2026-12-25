// Prints where two stand frame by frame as they are kept apart (engine/bodies.js): one walking into the other, one coming out on
// its far side, and every sixth frame of a duel in which they are drawn over each other.
const { live } = await import('../lib/live.mjs');
const { keeper } = await import('../../engine/bodies.js');
const { env } = await import('../../engine/core.js');
const { spanOf } = await import('../../engine/companion.js');
const WINDOWS = [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }];
for (const far of [false, true]) {
  const world = await live(['bit', 'chrome'], { surfaces: WINDOWS, width: 1920, height: 1080, size: 6, seed: 'keeper', options: { gatherings: 'never' } });
  world.place('bit', 'left', 400); world.place('chrome', 'left', 700);
  await world.play(500);
  const [A, B] = ['bit', 'chrome'].map(world.me), keep = keeper(A, B);
  console.log('S', env.S, 's', A.s, B.s, 'spans', spanOf(A), spanOf(B), 'x', A.x, B.x, 'anchor', B.anchor?.dx, B.moving, 'shape', B.shape);
  Object.assign(A, { moving: true, anchor: null, along: true });
  const one = x => { A.x = x; world.pass(16); keep(world.now); console.log(x, '->', A.x.toFixed(1), A.jump.toFixed(1), '|', B.x.toFixed(1), B.jump, A.bob, A.view); };
  for (let x = 560; x <= (far ? 640 : 700); x += 4) one(x);
  if (far) for (let k = 0; k < 20; k++) one(B.x + (Math.max(...spanOf(A).map(Math.abs)) + Math.max(...spanOf(B).map(Math.abs)) + 3) * env.S);
  await world.close();
}

const { overlap } = await import('./squares.mjs');
const { duelOn } = await import('../../engine/duel.js');
for (const [a, b, seed] of [['gopher', 'spider', 1]]) {
  const world = await live([a, b], { surfaces: WINDOWS, width: 1920, height: 1080, size: 6, seed: `apart:${seed}`, options: { gatherings: 'never' } });
  world.place(a, 'left', 300); world.place(b, 'left', 760);
  await world.play(200);
  const [A, B] = [a, b].map(world.me);
  world.runtime.commands.startDuel(A, B);
  let D = null, n = 0;
  const say = me => `${me.design.id} x ${me.x.toFixed(0)} y ${me.y.toFixed(0)} jump ${me.jump.toFixed(1)} sink ${me.sink} rot ${me.rot.toFixed(2)} alpha ${me.alpha} s ${me.s} moving ${me.moving} on ${me.anchor?.ledge?.id} ${me.anchor?.rest} held ${!!D.f.get(me).heldBy} view ${me.view} sit ${me.pose.sit} variant ${me.pose.variant}`;
  world.runtime.on('drawn', now => { D ??= duelOn(); if (!D) return; const o = overlap(A, B, now); if (o.n && n++ % 6 === 0) console.log(Math.round(now - D.start), o.n, o.wide, 'over', D.over, Object.keys(D.result ?? {}).join(), '|', say(A), '|', say(B)); });
  const t0 = world.now;
  await world.until(() => world.now - t0 > 1500 && A.idle && B.idle, 90000);
  await world.close();
}
