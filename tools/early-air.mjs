import { live, designs } from './lib/live.mjs';
import { duelOn } from '../engine/duel.js';
import { loadAbilities, ability } from '../engine/abilities.js';
import { props } from '../engine/stage.js';
await loadAbilities(designs);
const surfaces = [{ id: 'left', kind: 'edge', x1: 60, x2: 760, y: 330 }, { id: 'right', kind: 'edge', x1: 860, x2: 1540, y: 520 }];
for (const remove of [false, true]) {
  const world = await live(['cupid', 'zeus'], { surfaces, size: 4, seed: 'clash:cupid:zeus', options: { gatherings: 'never' } });
  const a = world.me('cupid'), b = world.me('zeus'), calls = [];
  let start;
  for (const me of [a, b]) for (const name of ['ultra', 'comes', 'through']) {
    const it = ability(me.design.fight.ultra), method = it[name];
    it[name] = (...args) => { calls.push([world.now - start, me.design.id, name]); return method(...args); };
  }
  try {
    world.place('cupid', 'left', 200); world.place('zeus', 'left', 620);
    await world.play(200);
    world.runtime.commands.startDuel(a,b);
    await world.until(() => duelOn()?.endAt < Infinity);
    const d = duelOn(), f = d.f.get(a);
    f.hp = 2; d.f.get(b).hp = 1; d.gods.last = null;
    start = d.endAt = world.now;
    const log = () => console.log('Air', JSON.stringify({remove, t: world.now - start, x:a.x, y:a.y, jump:a.jump, feet:f.feet, moving:a.moving, doing:f.doing, settled:!!d.settled, result:!!d.result, props:[...props].map(p=>p.kind), calls}));
    await world.play(1689);
    log();
    if (remove) world.runtime.setOnScreen('zeus', false);
    for(let i=0;i<8;i++){await world.frame(); log();}
    if (!remove) { await world.until(()=>calls.length); log(); }
    else { await world.play(1800); log(); }
  } finally { await world.close(); }
}
