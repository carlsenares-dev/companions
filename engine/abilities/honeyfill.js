// Filling her honey jar: out it comes, empty, and she's off for some pollen, a loop through the air
// and she's yellow with it, back over the jar, and a good shake: down it runs as honey. Three times,
// and the jar is full. Not bad! She has a taste, only to make sure.

import { may, env, wait, animate, lerp, rand, pick, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { turnTo } from './jump.js';
import { trailProp, loop } from './buzztrail.js';
import { jarProp, drips, HONEY, JAR_W, JAR_H } from './honeyjar.js';
import { roomierSide, nowhereToPut } from './endsof.js';

const OVER = 9;                      // how high she hovers to fill it, her pixels
const POLLEN = ['#FF9A1F', '#FFC83D', '#FFE98A'];

// She watches the honey rise, leans over the rim for one taste and straightens up.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  if (nowhereToPut(me)) return lookAround(g);
  const { pace, eyes } = p, { steady, rot, target } = me, side = roomierSide(me);
  const jar = jarProp(me, () => ({ x: me.x + side * 5 * me.s, y: me.y }), { level: 0, shaded: true });
  jar.alpha = 0;
  const taste = k => { me.rot = side * 0.36 * k; me.target.leg = me.shapes.normal.leg - Math.round(k); };
  try {
    me.steady = true;
    setShape(me, 'normal', 'front');
    p.pace = 0;
    p.eyes = side > 0 ? 'right' : 'left';
    await animate(900, g, t => { jar.alpha = t; });
    p.eyes = 'down';
    await animate(4800, g, t => { jar.level = t; });
    p.eyes = 'closed';
    await animate(1100, g, t => taste(easeInOut(t)));
    await wait(800, g);
    await animate(1100, g, t => taste(1 - easeInOut(t)));
    p.eyes = 'center';
    await animate(900, g, t => { jar.alpha = 1 - t; });
  } finally {
    props.delete(jar);
    Object.assign(p, { pace, eyes });
    Object.assign(me, { steady, rot, target });
  }
}

export default {
  label: 'Makes honey',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const room = me.anchor && roomBeside(me, JAR_W, { gap: 1 });
    if (!room) return lookAround(g);
    const { side, ledge, x: jx } = room, x0 = me.x, ground = () => ledge.geom()?.y ?? me.y;
    let jar = null, trail = null, honey = null;
    try {
      jar = jarProp(me, () => ({ x: jx, y: ground() }), { behind: true, level: 0 });
      fx.star(jx + 3 * s, ground() - (JAR_H + 1) * s, 450);
      p.eyes = side > 0 ? 'right' : 'left';
      await wait(550, g);
      p.pace = 1.4;
      me.moving = true;
      // The honey running down from her into the jar.
      honey = { kind: 'honey', owner: me, on: false, drawFront(now) { if (honey.on) runs(me, jx, ground(), now); } };
      props.add(honey);
      for (let k = 1; k <= 3; k++) {
        // Off for pollen: a loop, away from the jar.
        turnTo(me, -side);
        trail = trailProp(me);
        await animate(260, g, t => { me.x = lerp(k > 1 ? jx : x0, x0, easeInOut(t)); me.jump = lerp(k > 1 ? OVER * s : 0, 3 * s, t); });
        const round = loop(g, -side, { r: 7, ms: 620 });
        round.catch(() => {});
        await wait(310, g);
        p.variant = 'pollen';
        fx.burst(me.x, me.y - me.jump - 7 * s, s, POLLEN, 10, 12, 20, 420);
        await round;
        // And over the jar.
        turnTo(me, side);
        await animate(330, g, t => { me.x = lerp(x0, jx, easeInOut(t)); me.jump = (3 + (OVER - 3) * easeOut(t)) * s; });
        trail.stop();
        turnTo(me, 0);
        p.eyes = 'closed';
        honey.on = true;
        const had = jar.level;
        me.rotAround = 'center';
        await animate(760, g, t => { me.rot = 0.12 * Math.sin(t * Math.PI * 10); jar.level = lerp(had, k / 3, t); });
        honey.on = false;
        me.rot = 0;
        p.variant = null;
        p.eyes = 'center';
      }
      // Full! Back down beside it, and a taste.
      await animate(420, g, t => { me.x = lerp(jx, x0, easeInOut(t)); me.jump = OVER * s * (1 - easeInOut(t)) + 4 * s * Math.sin(Math.PI * t); });
      Object.assign(me, { x: x0, jump: 0, moving: false, rotAround: 'feet' });
      for (const d of [-3, 3]) fx.star(jx + d * s, ground() - (JAR_H + 2) * s, 500);
      await wait(350, g);
      p.eyes = 'closed';
      await animate(260, g, t => { me.rot = side * 0.3 * easeOut(t); });
      drips({ x: jx, y: ground() - JAR_H * s }, s);
      await wait(350, g);
      await animate(260, g, t => { me.rot = side * 0.3 * (1 - easeOut(t)); });
      me.rot = 0;
      pulse(me, 'squash');
      fx.heart(me.x, me.y - 17 * s, s);
      await wait(800, g);
      fx.star(jx + 2 * s, ground() - (JAR_H + 1) * s, 400);
    } finally {
      trail?.stop();
      props.delete(jar);
      props.delete(honey);
      Object.assign(p, { variant: null, eyes: 'center', pace: 1 });
      Object.assign(me, { x: x0, jump: 0, rot: 0, rotAround: 'feet', moving: false });
      setShape(me, 'normal', 'front');
    }
  },
};

// A string of honey from under her down to the jar's rim, thick and thin by turns.
function runs(me, x, ground, now) {
  const s = me.s, top = me.y - me.jump - 3 * s, end = ground - (JAR_H - 1) * s;
  if (Math.random() < 0.25) fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: end, vx: rand(-6, 6) * s, vy: -rand(3, 8) * s, g: 60 * s, life: 260, size: 0.5, color: pick([HONEY.Y, HONEY.H]), fade: 1 });
  const ctx = env.ctx;
  for (let y = top; y < end; y += s) {
    const wave = Math.sin(y / s / 1.7 - now / 90);
    ctx.fillStyle = wave > 0.6 ? HONEY.H : HONEY.Y;
    ctx.fillRect(Math.round(x - s / 2), Math.round(y), wave > -0.2 ? 2 * s : s, s);
  }
}
