// Where two are, frame by frame, that are put beside each other right after the start and once they rest: x y jump bob rot alpha idle moving ...
import { live, designs } from './lib/live.mjs';
const { env } = await import('../engine/core.js'), { airBeside, outline } = await import('../engine/bodies.js');
const at = me => [me.x, me.y, me.jump, me.bob, me.rot, me.alpha, me.idle, me.moving, me.pose.variant, me.shape.leg, me.atHome, me.anchor?.id ?? me.anchor?.kind].map(v => typeof v === 'number' ? Math.round(v * 10) / 10 : v).join(' ');
for (const [a, b, move] of [['sloth', 'bit', 'swipe'], ['bit', 'dino', 'flick'], ['sloth', 'bit', 'yawn']]) {
  const world = await live([a, b], { surfaces: [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }], width: 1920, height: 1080, size: 6, seed: `named:${a}`, options: { gatherings: 'never' } });
  const [A, B] = [a, b].map(world.me);
  const say = what => { const P = outline(A, world.now), Q = outline(B, world.now); console.log(a, b, what, 't', world.now, '| A', at(A), 'rows', Math.min(...P.rows.keys()), Math.max(...P.rows.keys()), '| B', at(B), 'rows', Math.min(...Q.rows.keys()), Math.max(...Q.rows.keys()), 'air', airBeside(P, Q) / env.S, airBeside(Q, P) / env.S); };
  say('new');
  world.place(a, 'left', 500); world.place(b, 'left', 500 + 4 * env.S);
  say('placed');
  for (let i = 0; i < 4; i++) { await world.frame(); say('frame ' + i); }
  await world.until(() => A.idle && B.idle, 5000); say('idle');
  world.place(a, 'left', 500); world.place(b, 'left', 500 + 4 * env.S);
  for (let i = 0; i < 3; i++) { await world.frame(); say('again ' + i); }
  await world.close();
}
