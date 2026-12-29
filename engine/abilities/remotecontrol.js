// What a friend does next (Termi): it looks over at one and types their name and HOP. They hop, and don't know
// why. SPIN: they spin in the air. They look at Termi, and Termi looks at the sky, its line wiped clean. So they
// come over and type something themselves: TERMI: SPIN 9.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (walking, its
// arms and eyes). remote() is the scene with both run tokens (its own first). With nobody about it types for
// itself (typeaway).

import { during } from '../records.js';
import { wait, animate, chance, clockNow, isCurrent, easeInOut, rand } from '../core.js';
import { setShape, pulse, groundLift } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { canWrite } from '../pixelfont.js';
import * as fx from '../particles.js';
import { friendNear, nextTo } from './gentlefive.js';
import typeaway from './typeaway.js';
import { commandLine, putAway } from './commandline.js';

const AGAIN = 3 * 60000;                               // a friend at most once in this long (ms), at normal activity
const LONG = 12;                                       // letters of a name, at most
const TURNS = 9;

// Their name as the line can write it (commands and names stay the same in every language).
export function calledOn(o) {
  const name = [...o.design.name].filter(canWrite).join('').trim();
  return (name.length > LONG ? name.slice(0, LONG - 1).trim() + '.' : name || 'YOU').toUpperCase();
}
const toward = (me, o) => (o.x < me.x ? 'left' : 'right');
const upright = o => Object.assign(o, { rot: 0, rotAround: 'feet', jump: 0 });

// A hop with a full turn in the air.
async function twirl(g, dir) {
  const me = g.me;
  pulse(me, 'squash');
  await wait(110, g);
  me.rotAround = 'center';
  await animate(560, g, t => { me.jump = 4 * 11 * me.s * t * (1 - t); me.rot = dir * 2 * Math.PI * easeInOut(t); });
  upright(me);
  pulse(me, 'squash');
}

export async function remote([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, f = F.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  setShape(me, 'normal', 'front');
  const line = commandLine(me), name = calledOn(F);
  const order = async what => {
    p.eyes = 'up';
    line.write('');
    await wait(150, g);
    await line.type(g, `${name}: ${what}`, 85);
    p.eyes = toward(me, F);
    await wait(260, g);
    await line.enter(g);
  };
  try {
    p.eyes = toward(me, F);
    await wait(400, g);
    await line.open(g);
    await order('HOP');
    f.eyes = 'wide';
    await animate(330, gF, t => { F.jump = 4 * 5 * F.s * t * (1 - t); });
    F.jump = 0;
    pulse(F, 'squash');
    // What was that?
    p.eyes = 'closed';
    for (const eyes of ['down', 'left', 'right']) { f.eyes = eyes; await wait(300, gF); }
    f.eyes = 'center';
    await order('SPIN');
    f.eyes = 'wide';
    await twirl(gF, Math.sign(F.x - me.x) || 1);
    f.eyes = 'center';
    await wait(350, gF);
    f.eyes = toward(F, me);
    // It wasn't Termi.
    line.write('');
    p.eyes = 'up';
    await wait(900, g);
    p.eyes = toward(me, F); await wait(260, g);
    p.eyes = 'up';
    if (!(await nextTo(gF, me))) return;
    setShape(F, 'normal', 'front');
    await wait(250, gF);
    // Now it's their turn.
    p.eyes = 'wide';
    f.eyes = 'up';
    line.by = F;
    const order9 = n => `${calledOn(me)}: SPIN ${n}`;
    await line.type(gF, order9(TURNS), 105);
    f.eyes = toward(F, me);
    await wait(350, gF);
    await line.enter(gF);
    line.by = me;
    p.armL = p.armR = 'up';
    me.rotAround = 'center';
    let done = 0;
    await animate(2500, g, t => {
      const turn = TURNS * easeInOut(t);
      me.rot = turn * 2 * Math.PI;
      me.jump = (groundLift(me, me.rot) + 1) * me.s;
      if (Math.floor(turn) > done && done < TURNS) { done = Math.floor(turn); line.write(done < TURNS ? order9(TURNS - done) : ''); }
      f.eyes = done > 1 ? 'closed' : toward(F, me);
    });
    upright(me);
    p.armL = p.armR = 'hold';
    // It sees stars, and they're even.
    const s = me.s, x = me.x;
    if (me.bbox) for (const d of [-1, 0, 1]) fx.star(x + d * 5 * s, me.bbox.t - rand(1, 3) * s, 700 + d * 90);
    const sway = animate(1100, g, t => {
      me.rot = 0.16 * Math.sin(t * Math.PI * 5) * (1 - t);
      p.eyes = ['left', 'up', 'right', 'down'][Math.floor(t * 9) % 4];
    });
    sway.catch(() => {});
    await happyHop(gF, 2);
    await sway;
    upright(me);
    p.armL = p.armR = 'side'; p.eyes = toward(me, F); f.eyes = toward(F, me);
    await line.close(g);
    await wait(500, g);
    p.eyes = f.eyes = 'closed';
    await wait(450, g);
  } finally {
    putAway(g, line);
    if (isCurrent(g)) { upright(me); Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' }); setShape(me, 'normal', 'front'); }
    if (isCurrent(gF)) { upright(F); Object.assign(f, { armL: 'side', armR: 'side', eyes: 'center' }); setShape(F, 'normal', 'front'); }
  }
}

export default {
  label: 'Remote control',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.remoteAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? friendNear(me) : null;
    if (friend && hooks.playWith?.(me, [friend], remote)) { me.remoteAt = clockNow(); return; }   // together from here
    await during(g, 'typeaway', () => typeaway.idle(g));
  },
};
