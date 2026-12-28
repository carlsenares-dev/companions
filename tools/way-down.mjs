// Where the four of them are towards the end of a giant's attack, in the setting of ultra-apart.test.mjs: way-down.mjs <gap> <gap> ...
import { scene, steps } from './lib/ultra-bystanders.mjs';
import { overlap } from './fights/squares.mjs';
const { props } = await import('../engine/stage.js');
for (const gap of process.argv.slice(2).map(Number)) for (const side of [1, -1]) {
  const lines = [];
  await scene('skin-gardener', async ({ world, D, A, B, C, E }) => {
    const t0 = world.now, cast = [A, B, C, E];
    let ended = 0, n = 0, last = null;
    steps(world, cast, (me, far) => { if (ended && far > 12) lines.push(`JUMP ${me.design.id} ${far.toFixed(1)} px, ${Math.round(world.now - ended)} ms after`); });
    const stop = world.runtime.on('drawn', now => {
      if (!D.ultra.on) ended ||= now;
      const giant = [...props].find(p => p.kind === 'giant'), t = Math.round(now - t0), over = overlap(A, B, now).n;
      if (giant && !last) lines.push(`gap ${gap}, side ${side}: pixels ${giant.u}`);
      last ??= giant;
      if ((ended ? now - ended < 200 : t > 4300) && (n++ % 3 === 0 || ended || over)) lines.push(`${ended ? 'after ' : ''}${t}: ` + cast.map(o => `${o.design.id} ${o.x.toFixed(0)},${(o.y - o.jump).toFixed(0)}${o.alpha < .5 ? ' gone' : ''}${o.anchor ? '' : ' free'}`).join('  ') + (over ? `  over ${over}` : ''));
    });
    await world.until(() => ended && world.now - ended > 1500, 20000);
    stop();
  }, { during({ world, A, B, C, E }) {
    const x = 800 - side * gap / 2, at = { [A.design.id]: x, [B.design.id]: x + side * gap, [E.design.id]: x + side * (gap + 170), [C.design.id]: x - side * 190 };
    for (const who in at) world.place(who, 'floor', at[who]);
  } });
  console.log(lines.join('\n'));
}
process.exit(0);
