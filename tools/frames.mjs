// Every frame of some companions' lives with parties, games and a dance somebody made: a sum of all they are drawn with, minute by minute.
//   node tools/frames.mjs <seed>...
import { createHash } from 'node:crypto';
import { live, designs } from './lib/live.mjs';
import { partyOn } from '../engine/together.js';
import { leaningOf } from './lib/our-plays.mjs';
const LONG = { id: 'window', kind: 'edge', x1: 60, x2: 1840, y: 500 };
for (const seed of process.argv.slice(2)) {
  const world = await live(['clawd', 'explorer', 'terminal', 'bit', 'zeus'], { surfaces: [LONG], width: 1900, alive: true, seed }), { runtime } = world, { inspect } = runtime, { clocks, cast, props } = inspect;
  let asked = 0; const random = Math.random; Math.random = () => { asked++; return random(); };
  const dance = leaningOf(designs.bit, 'dance', { view: 'front', n: 1 });
  runtime.setOwn('bit', { animations: [dance] });
  Object.assign(clocks, { fightDue: Infinity, evilDue: Infinity, playDue: 60000 });
  let sum = createHash('sha256'), frames = 0; const began = []; let was = null;
  runtime.on('drawn', now => {
    frames++;
    for (const me of cast) { const { holdArm, ...pose } = me.pose; sum.update(JSON.stringify([me.design.id, me.x, me.y, me.s, me.alpha, me.jump, me.bob, me.rot, me.idle, me.dancing, me.sleeping, pose])); }
    for (const p of props) sum.update(JSON.stringify([p.kind, p.x, p.y, p.dx, p.rot, p.reveal, p.lit]));
    const P = partyOn(), file = [...props].find(p => p.kind === 'file'), kind = P ? 'party' : file ? 'ball' : null;
    if (kind && kind !== was) { began.push(kind); clocks.playDue = Math.min(clocks.playDue, 150000); }
    if (kind) was = kind;
  });
  for (let m = 0; m < 16; m++) {
    if (m === 9) runtime.showMe.play('bit', `bit.${dance.play.id}`);
    if (m === 11) runtime.showMe.play('terminal', 'dance.step');
    if (m === 12) runtime.showMe.play('explorer', 'party.join');
    if (m === 14) runtime.commands.startParty(world.me('clawd'));
    for (let k = 0; k < 30; k++) { await world.play(2000); world.touch(); }
    console.log(`${seed} minute ${m + 1}: ${sum.copy().digest('hex').slice(0, 16)} frames ${frames} chances ${asked} began ${began.join(' ')}`);
  }
  console.log(`${seed}: errors ${world.errors.length} ${world.errors[0]?.stack ?? ''}`);
  Math.random = random; await world.close();
}
