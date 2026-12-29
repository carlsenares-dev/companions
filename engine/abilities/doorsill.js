// The trouble with doorsills: a jiangshi can't bend his knees, so a raised sill keeps him out, which is
// why old houses have them. One stands in his way here, low and red with brass studs. He hops into it:
// bonk. He hops a little higher: bonk. He takes three big bounces and lands on top of it, flat as a
// plank, seesaws there on his belly, and tips over to the other side. Very proud, till he looks back.
//
// It needs room beside him; without it he loses his paper slip instead (paperslip.js).

import { during } from '../records.js';
import { wait, animate, lerp, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { roomBeside } from './roombeside.js';
import { stiffJump, quiver, tok, dip } from './stiffhop.js';
import { loseSlip } from './paperslip.js';

const WOOD = { a: '#E05A44', b: '#C23B2E', c: '#8E2420', g: '#F2B630' };
// The sill seen from its end, on two feet: (0, 0) at its middle on the ground.
const SILL = sprite('aaaaaa\nbgbbgb\nbbbbbb\nbbbbbc\n.cccc.', WOOD, -3, -5);
const HIGH = 5;                      // its height, his pixels
const NEAR = 9, FAR = 18;            // from where he stands to the sill, and to where he comes down
const QUARTER = Math.PI / 2;
const STARS = ['#FFE27A', '#FFFFFF'];

export async function overSill(g, room) {
  const me = g.me, s = me.s, p = me.pose, { side } = room, base = baseOf(me.anchor);
  const x0 = me.x, bonkX = x0 + side * s, sill = { kind: 'doorsill', owner: me, ledge: base, dx: me.anchor.dx + side * NEAR * s, x: 0, y: 0, alpha: 0 };
  sill.draw = now => { if (sill.alpha > 0) blit(SILL, Math.round(sill.x), Math.round(sill.y), s, now, null); };
  props.add(sill);
  // Into it with his toes, and back: how high he got, his pixels.
  const bonk = async over => {
    await stiffJump(g, { x: bonkX, y: me.y }, { over, ms: 170 + over * 14 });
    fx.burst(me.x + side * 5 * s, me.y - 4 * s, s, STARS, 5, 7, 0, 260);
    await animate(130, g, t => { me.x = lerp(bonkX, x0, t); me.rot = -side * 0.12 * Math.sin(Math.PI * t); });
    me.rot = 0;
    await quiver(g, 0.07, 420);
  };
  me.moving = true;
  try {
    fx.puff(x0 + side * NEAR * s, me.y - 3 * s, s);
    sill.alpha = 1;
    p.eyes = side > 0 ? 'right' : 'left';
    await wait(420, g);
    turnTo(me, side);
    me.rotAround = 'feet';
    await wait(200, g);
    await bonk(2);
    p.eyes = 'down';
    await wait(420, g);
    p.eyes = 'center';
    await bonk(4);
    await wait(300, g);
    // Once more, with a run-up.
    for (const over of [4, 8, 12]) { await stiffJump(g, { x: x0, y: me.y }, { over, ms: 150 + over * 20 }); dip(me, 0.4); await wait(60, g); dip(me, 0); }
    // Up, tipping forward, and down across it on his belly.
    const y = me.y, off = (me.shapes.side.bh / 2 + me.shapes.side.leg) * s, belly = (me.shapes.side.bw / 2) * s;
    const mid = (x, up, rot) => { me.x = x; me.y = y - up + off; me.rot = side * rot; };   // his middle, that high up
    const over = x0 + side * NEAR * s, flat = HIGH * s + belly;
    me.rotAround = 'center';
    await animate(430, g, t => mid(lerp(x0, over, t), lerp(off, flat, t) + 4 * 9 * s * t * (1 - t), QUARTER * easeInOut(t)));
    fx.burst(over, y - HIGH * s, s, STARS, 8, 8, 0, 300);
    p.eyes = 'wide';
    // Seesaw.
    await animate(1500, g, t => mid(over + side * 1.5 * s * t, flat, QUARTER + 0.26 * Math.sin(t * Math.PI * 5) * (0.4 + 0.6 * t)));
    // And over: his arms come down first, and round he goes onto his feet.
    const end = x0 + side * FAR * s, tip = me.rot * side;
    await animate(560, g, t => mid(lerp(over + side * 1.5 * s, end, t), lerp(flat, off, t) + 4 * 5 * s * t * (1 - t), lerp(tip, 4 * QUARTER, easeInOut(t))));
    Object.assign(me, { x: end, y, rot: 0, rotAround: 'feet' });
    tok(me, 5);
    await quiver(g, 0.08, 460);
    // Ta-da!
    turnTo(me, 0);
    p.eyes = 'center';
    await say(g, 'Easy!', 900);
    p.eyes = side > 0 ? 'left' : 'right';                             // and there it is, between him and where he was
    await wait(600, g);
    await say(g, 'Oh no.', 1000);
    fx.puff(over, y - 3 * s, s);
    sill.alpha = 0;
  } finally {
    props.delete(sill);
    Object.assign(me, { moving: false, jump: 0, rot: 0, rotAround: 'feet' });
    dip(me, 0);
    p.eyes = 'center';
    const q = base.geom();
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
  }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'Door trouble',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const room = roomBeside(me, FAR + 1, { gap: 0 });
    if (room) await overSill(g, room); else await during(g, 'paperslip', () => loseSlip(g));
  },
};
