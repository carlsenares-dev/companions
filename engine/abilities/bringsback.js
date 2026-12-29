// What a basket brings back (Binny). It has a rummage in itself: a sheet, another sheet, and an odd sock. Whose is that?
// Then it rumbles, and out climbs a dodo. The dodo has a look at things, the one way and the other. Then it picks up its
// sock and gets back in.
//
// It's long, so it has a time of its own (nowandthen.js). With no room beside it the dodo stays in there, and only looks
// over the rim.

import { clockNow } from '../clock.js';
import { may, wait, animate, tick, clamp, easeInOut, easeOut } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { inkAt } from '../ink.js';
import * as fx from '../particles.js';
import { CRUMPLE, PAPER_BITS } from './burp.js';
import { itsTurn } from './nowandthen.js';
import { roomBeside } from './roombeside.js';
import { DODO, NOTE, SOCK, inside, rim, thing, toss } from './binparts.js';
import { asLongAs, unmoved } from './footing.js';

// The lid goes up a little, on the head of the dodo in there. It peeks left and right and sinks back in.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const { eyes, variant, patch } = p;
  const worn = me.look.design?.body;
  const body = worn?.variants?.open ? worn : me.design.body;
  const lidRow = body.variants.open.art[1];
  const lidArt = [...lidRow].flatMap((ch, c) => ch === '.' ? [] : [[c - 6, -1, '@' + ch, inkAt(body, 'front.open', c, 1)]]);
  let up = 0;
  const lid = thing(me, lidArt, me.x, me.y, { front: false, at: () => {
    const q = rim(me);
    return { x: q.x, y: q.y - Math.max(1, Math.round(up)) * me.s };
  } });
  lid.alpha = 0;
  const head = DODO.up.filter(([c]) => c >= 0);                 // (its tail would stick out beside the basket)
  const views = [-1, 1].map(dir => {
    const bird = thing(me, head, me.x, me.y, { front: false, at: () => {
      const q = rim(me), s = me.s;
      return { x: q.x - dir * 3 * s, y: q.y + (16 - Math.round(up)) * s };
    } });
    bird.dir = dir;
    bird.clip = inside(me);
    bird.alpha = dir === -1 ? 1 : 0;
    return bird;
  });
  const rise = t => { up = 6 * easeInOut(t); };
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'up';
    await wait(650, g);
    lid.alpha = 1;
    p.variant = 'open'; p.patch = { col: 0, row: 1, rows: [body.variants.open.art[0]] };
    await animate(1600, g, rise);
    await wait(1700, g);
    await animate(400, g, t => { up = 6 - 3 * Math.sin(Math.PI * t); if (t > 0.5) { views[0].alpha = 0; views[1].alpha = 1; } });   // it ducks and turns
    await wait(2100, g);
    await animate(1550, g, t => rise(1 - t));
    lid.alpha = 0;
    Object.assign(p, { variant, patch, eyes: 'closed' });
    await wait(650, g);
  } finally {
    props.delete(lid);
    for (const bird of views) props.delete(bird);
    Object.assign(p, { eyes, variant, patch });
  }
}

export default {
  label: 'Finds dodo',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor || !itsTurn(me, 'bringsback', 4, 9)) return;
    const room = roomBeside(me, 19, { gap: 3, prefer: me.face || 1 }), side = room ? room.side : 1;
    standHere(me);
    if (room) [g] = asLongAs([g], unmoved(baseOf(me.anchor)));          // (its visitor walks on it: over when it's moved)
    const things = [];
    const put = (...args) => { const it = thing(me, ...args); things.push(it); return it; };
    const gone = it => props.delete(it);
    try {
      // It rummages. (There are arms in there somewhere.)
      p.variant = 'open'; p.eyes = 'up';
      for (let i = 0; i < 2; i++) {
        p.armL = i ? 'up' : 'down'; p.armR = i ? 'down' : 'up';
        const sheet = put(i ? NOTE : CRUMPLE, rim(me).x, rim(me).y, { front: false });
        await Promise.all([toss(g, sheet, () => ({ x: rim(me).x + (i ? 2 : -2) * s, y: rim(me).y + 2 * s }), 520, 8, i ? 1 : -1), animate(520, g, t => { me.rot = 0.07 * Math.sin(t * 6 * Math.PI) * (1 - t); })]);
        gone(sheet);
      }
      p.armL = p.armR = 'up';
      pulse(me, 'stretch');
      const lies = room ? { x: me.x + side * 21 * s, y: me.y } : null;
      const sock = put(SOCK, rim(me).x, rim(me).y);
      const over = () => ({ x: rim(me).x + 4 * s, y: rim(me).y + 3 * s });
      await toss(g, sock, () => lies || over(), 560, 9, side);
      p.variant = null; p.armL = p.armR = 'side';
      p.eyes = room ? (side > 0 ? 'right' : 'left') : 'up';
      await wait(850, g);
      p.eyes = 'center';
      await wait(500, g);
      // It rumbles.
      p.eyes = 'wide';
      await animate(700, g, t => { me.rot = 0.05 * Math.sin(t * 46) * Math.min(1, t * 3); if (Math.random() < 0.15) fx.burst(rim(me).x, rim(me).y, s, PAPER_BITS, 2, 6, 20, 300); });
      me.rot = 0;
      p.variant = 'open'; p.eyes = 'up';
      // And out comes somebody who hasn't been seen for a while.
      const dodo = put(DODO.up, rim(me).x, rim(me).y + 16 * s, { front: false });
      dodo.dir = side; dodo.clip = inside(me);
      const y = up => rim(me).y + (16 - up) * s;
      const rises = async (a, b, ms) => animate(ms, g, t => { dodo.x = rim(me).x - side * s; dodo.y = y(a + (b - a) * easeOut(t)); });
      const looks = async (dir, ms) => { dodo.dir = dir; await wait(ms, g); };
      await rises(0, 9, 520);
      await wait(450, g);
      await looks(-side, 550);
      await looks(side, 450);
      if (room) {
        gone(dodo);
        const bird = put(DODO.up, dodo.x, dodo.y);
        bird.dir = side;
        const legs = async (x, ms) => { const x0 = bird.x; await animate(ms, g, t => { bird.x = x0 + (x - x0) * t; bird.turn = 0.07 * Math.sin(t * ms / 60); }); bird.turn = 0; };
        await toss(g, bird, () => ({ x: me.x + side * 13 * s, y: me.y }), 480, 6);
        fx.puff(bird.x, me.y, s);
        p.variant = null; p.eyes = side > 0 ? 'right' : 'left';
        await wait(500, g);
        // So that's how things are now.
        for (const [dir, ms] of [[-side, 480], [side, 520]]) { bird.dir = dir; await wait(ms, g); }
        await wait(500, g);
        // It takes its sock.
        bird.px = DODO.down;
        await wait(420, g);
        const beak = () => ({ x: bird.x + bird.dir * 7 * s, y: bird.y - 5 * s });
        const held = { done: false };
        (async () => { while (!held.done) { Object.assign(sock, beak()); sock.dir = bird.dir; await tick(g); } })().catch(() => {});
        bird.px = DODO.up;
        await wait(250, g);
        bird.dir = -side;
        await wait(350, g);
        await legs(me.x + side * 12 * s, 260);
        p.variant = 'open'; p.eyes = 'up';
        await toss(g, bird, () => ({ x: rim(me).x, y: y(9) }), 460, 5);
        gone(bird);
        dodo.dir = -side; dodo.x = rim(me).x; dodo.y = y(9);
        props.add(dodo);
        const t0 = clockNow();
        await animate(420, g, () => { const k = easeInOut(clamp((clockNow() - t0) / 420, 0, 1)); dodo.y = y(9 - 9 * k); if (dodo.y > rim(me).y + 12 * s) gone(sock); });
        held.done = true;
        gone(sock); gone(dodo);
      } else {
        // Only over the rim, and the sock's in reach from there.
        await looks(-side, 600);
        await looks(side, 500);
        dodo.px = DODO.down;
        await wait(420, g);
        dodo.px = DODO.up;
        await animate(480, g, t => { dodo.y = y(9 - 9 * t); sock.y = rim(me).y + (3 - 3 * t) * s; sock.x = rim(me).x + 4 * s * (1 - t); if (t > 0.7) gone(sock); });
        gone(sock); gone(dodo);
      }
      p.variant = null;
      pulse(me, 'squash');
      p.eyes = 'closed';
      await wait(420, g);
      for (const eyes of ['center', 'up', 'center']) { p.eyes = eyes; await wait(420, g); }
    } finally {
      for (const it of things) props.delete(it);
      if (p.variant === 'open') p.variant = null;
      Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
      me.rot = 0;
    }
  },
};
