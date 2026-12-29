// A long arm right beside the other one: how far both have moved, frame by frame, until the blow. WITHOUT=1: without the step back.
import { registerHooks } from 'node:module';
if (process.env.WITHOUT) registerHooks({ load(url, context, next) { const got = next(url, context); if (!url.endsWith('/engine/plays.js')) return got; const text = String(got.source), out = text.replace('from < 0 ? most * (last - now) : 0', '0'); if (out === text) throw new Error('not found'); return { ...got, source: out }; } });
const { live, designs } = await import('./lib/live.mjs'), { fightOf, nameOf } = await import('./lib/drawn-fights.mjs');
const { env } = await import('../engine/core.js'), { spanOf } = await import('../engine/companion.js'), { attackOnce } = await import('../engine/fights.js'), { duelOn } = await import('../engine/duel.js'), { airBeside, outline } = await import('../engine/bodies.js');
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
for (const foe of ['dino', 'clawd']) for (const right of [true, false]) {
  const file = fightOf(designs.bit, { arm: 14 }), world = await live(['bit', foe], { surfaces: [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }], width: 1920, height: 1080, size: 6, seed: `close ${foe}`, options: { gatherings: 'never' } });
  world.runtime.setOwn('bit', { animations: [file] });
  await world.play(100); await world.until(() => ['bit', foe].every(id => world.me(id).idle), 5000);
  const [A, B] = ['bit', foe].map(world.me), x = right ? 330 : 700, side = right ? 1 : -1;
  world.place('bit', 'left', x); world.place(foe, 'left', x + side * (wide(A) + wide(B) + 2 * env.S));
  await world.play(150);
  let over = false, hits = null, rows = [], after = 0;
  const x0 = [A.x, B.x];
  world.runtime.commands.runPair(A, B, async (gA, gB) => { try { hits = await attackOnce(gA, gB, { move: nameOf(designs.bit, file), after: 700 }); } finally { over = true; } });
  await world.until(() => {
    const S = duelOn()?.f.get(A).attack;
    if (S && after < 3) { const P = outline(A, world.now), Q = outline(B, world.now); rows.push([A, B].map((me, i) => Math.round(side * (me.x - x0[i]) / env.S * 10) / 10).join('/') + ':' + Math.round((side > 0 ? airBeside(P, Q) : airBeside(Q, P)) / env.S * 10) / 10 + (S.firstAt !== undefined ? '!' : '')); if (S.firstAt !== undefined) after++; }
    return over; }, 9000);
  console.log(process.env.WITHOUT ? 'WITHOUT' : 'WITH', foe, right, 'hits', hits, 'moved A/B : air ', rows.filter((r, i) => r !== rows[i - 1]).join(' '));
  await world.close();
}
