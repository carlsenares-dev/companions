// How often two are drawn over each other in a duel, and what they are doing then: node tools/apart-look.mjs clawd,cerberus 12
import { designs, live } from './lib/live.mjs';
import { overlap } from './fights/squares.mjs';
const { duelOn } = await import('../engine/duel.js');
const WINDOWS = [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }];
const [a, b] = process.argv[2].split(','), most = Number(process.argv[3]), own = designs[a].fight.ultra;
for (const ultra of ['ultracode', 'ultrathink', own]) {
  designs[a].fight.ultra = ultra;
  for (let seed = 1; seed <= most; seed++) {
    const world = await live([a, b], { surfaces: WINDOWS, width: 1920, height: 1080, size: 6, seed: `apart:${seed}`, options: { gatherings: 'never' } }), over = [];
    let frames = 0, D = null, had = null;
    try {
      world.place(a, 'left', 300); world.place(b, 'left', 760);
      await world.play(200);
      const [A, B] = [a, b].map(world.me);
      world.runtime.commands.startDuel(A, B);
      world.runtime.on('drawn', now => {
        D ??= duelOn();
        if (!D) return;
        frames++;
        if (D.ultra) had ??= Math.round(now - D.start);
        if (!D.over && D.fighters.some(me => D.f.get(me).heldBy)) return;
        const o = overlap(A, B, now);
        if (o.n) over.push(`${Math.round(now - D.start)} ms ${o.n}/${o.wide} ultra ${D.ultra ? (D.ultra.on ? 'on' : 'done') : '-'} over ${D.over} | ${[A, B].map(me => { const f = D.f.get(me); return `${me.design.id} ${f.doing} x${Math.round(me.x)} y${Math.round(me.y)} jump${Math.round(me.jump)} s${me.s} ${me.pose.legs}`; }).join(' | ')}`);
      });
      const t0 = world.now;
      await world.until(() => world.now - t0 > 1500 && A.idle && B.idle, 90000);
      console.log(`${JSON.stringify(ultra)} seed ${seed}: ${over.length} of ${frames}, picked ${D.f.get(A).ultra}, ultra at ${had}`);
      for (const line of over.slice(0, 9)) console.log(`   ${line}`);
    } finally { await world.close(); }
  }
}
