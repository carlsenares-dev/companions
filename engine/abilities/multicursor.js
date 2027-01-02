// Doing it everywhere at once (Codi). A text cursor blinks beside it, and one beside everybody else who is about; from
// then on what it does they all do, at the same moment: a hop, a bow to the left and to the right, arms up. Then its
// nose tickles. They all wait for it with it. They all sneeze, and they all fall over. It gets up, and so does
// everybody, only the last one a little late.
//
// With nobody about the cursors blink in empty places along its surface, and at each of them there's another one of it.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has (its shape, its eyes, a
// turn of its whole drawing). everywhere() is that part, with everybody's run tokens (Codi's first).

import { clockNow } from '../clock.js';
import { env, wait, animate, chance, isCurrent, easeOut, easeInOut } from '../core.js';
import { cast, setShape, snapShape, standingReach, heightOf as dressedHeight } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { endsOf } from './endsof.js';
import { lookalike, placesFor } from './lookalikes.js';
import { tip } from './straighten.js';

const AGAIN = 4 * 60000;         // everybody together at most once in this long (ms), at normal activity
const NEAR = 190, FRIENDS = 3;   // how far off somebody may be (its pixels), and how many join in
const PLACES = [25, -25, 50, -50];
const CURSOR = '#1F9CF0';
const LYING = Math.PI / 2;

const heightOf = o => (o.shape.bh + o.shape.leg) * o.s;
// Whether it can fall over to a side: all of it still over its surface there.
function roomToFall(o, dir) {
  const q = endsOf(o);
  if (!q) return false;
  const x = o.x + dir * (heightOf(o) + 3 * o.s);
  return x >= q.x1 && x <= q.x2;
}

// The cursors, blinking together, one beside each of `at()` ({ x, y, h }), as many as `shown`.
function cursorsProp(me, at) {
  const cursors = { kind: 'cursors', owner: me, shown: 0, since: clockNow(), draw(now) {
    if ((now - cursors.since) % 640 > 400) return;
    const u = Math.max(1, Math.round(env.S * 0.6)), ctx = env.ctx;
    ctx.fillStyle = CURSOR;
    for (const q of at().slice(0, cursors.shown)) if (q) ctx.fillRect(Math.round(q.x), Math.round(q.y - q.h), u, Math.round(q.h));
  } };
  props.add(cursors);
  return cursors;
}

export async function everywhere([g, ...others]) {
  const me = g.me, p = me.pose, s = me.s, x0 = me.x;
  standHere(me);
  for (const gF of others) if (isCurrent(gF)) standHere(gF.me);
  if (!me.anchor) return;
  const here = () => others.filter(gF => isCurrent(gF) && gF.me.anchor);
  const all = () => [me, ...here().map(gF => gF.me)];
  // The other ones of it, when nobody else is there: they do what it does by themselves.
  const falls = [1, -1].filter(dir => all().every(o => roomToFall(o, dir)));
  const dir = falls.length ? falls[Math.floor(Math.random() * falls.length)] : chance(0.5) ? 1 : -1;
  const places = others.length ? [] : placesFor(me, PLACES, dir, me.shape.bh + me.shape.leg + 3).slice(0, FRIENDS).sort((a, b) => Math.abs(a) - Math.abs(b));
  const copies = [];
  const besides = o => ({ x: o.x + (o.shape.bw / 2 + 2.5) * o.s, y: o.y, h: heightOf(o) });
  const cursors = cursorsProp(me, () => [besides(me), ...others.map(gF => (isCurrent(gF) ? besides(gF.me) : null)), ...places.map(dx => ({ ...besides(me), x: me.x + dx + (copies.length ? (me.shape.bw / 2 + 2.5) * s : 0) }))]);
  // Everybody at once: do(o) for each who's still there; the last one's fall can be `late`.
  const each = fn => { for (const o of all()) fn(o); };
  const pose = more => each(o => Object.assign(o.pose, more));
  const shape = name => each(o => setShape(o, name));
  const last = () => (here().at(-1)?.me ?? null);
  let late = null;                // how far the last one of its copies is still tipped over
  try {
    setShape(me, 'normal', 'front');
    each(o => setShape(o, 'normal', 'front'));
    // A cursor here, and there, and there.
    p.eyes = 'center';
    cursors.shown = 1;
    await wait(420, g);
    for (let i = 0; i < Math.max(places.length, others.length); i++) {
      const x = places.length ? me.x + places[i] : others[i].me.x;
      p.eyes = x > me.x ? 'right' : 'left';
      cursors.shown = i + 2; cursors.since = clockNow();
      await wait(240, g);
    }
    await wait(260, g);
    for (const dx of places) {
      const twin = lookalike(me, c => { c.x = me.x + dx; if (late !== null && twin === copies.at(-1)) tip(Object.assign(c, { rig: c.rig || me.rig }), late); });
      copies.push(twin);
      fx.puff(x0 + dx, me.y - 6 * s, s, CURSOR);
    }
    p.eyes = 'wide';
    await wait(420, g);
    // What it does, they all do.
    pose({ eyes: 'center' });
    for (let i = 0; i < 2; i++) await animate(260, g, t => each(o => { o.jump = 4 * 3.2 * o.s * t * (1 - t); }));
    each(o => { o.jump = 0; });
    await wait(120, g);
    for (const side of [-1, 1, -1, 1]) {
      pose({ eyes: side < 0 ? 'left' : 'right', armL: side < 0 ? 'up' : 'side', armR: side < 0 ? 'side' : 'up' });
      await animate(230, g, t => each(o => tip(o, side * 0.17 * Math.sin(t * Math.PI))));
      each(o => tip(o, 0));
    }
    shape('squash'); pose({ armL: 'down', armR: 'down', eyes: 'center' });
    await wait(260, g);
    shape('tall'); pose({ armL: 'up', armR: 'up', eyes: 'closed' });
    await wait(480, g);
    shape('normal'); pose({ armL: 'side', armR: 'side', eyes: 'center' });
    await wait(420, g);
    // Its nose tickles.
    for (const [k, eyes] of ['wide', 'closed', 'closed'].entries()) {
      pose({ eyes });
      await animate(210, g, t => each(o => tip(o, dir * (0.06 + 0.07 * k) * easeOut(t))));
      await wait([260, 200, 620][k], g);
      if (k < 1) await animate(140, g, t => each(o => tip(o, dir * 0.06 * (1 - t))));
    }
    const nose = o => ({ x: o.x - dir * (o.shape.bw / 2 - 1) * o.s, y: o.y - o.jump - heightOf(o) * 0.5 });
    const sneeze = q => fx.burst(q.x, q.y, s, ['#FFFFFF', '#DCEBF5', '#B9D6EA'], 9, 11, -dir * 14, 420);
    await animate(80, g, t => each(o => tip(o, dir * (0.2 - 0.42 * t))));
    each(o => sneeze(nose(o)));
    for (const dx of places) { const q = nose(me); sneeze({ x: q.x + dx, y: q.y }); }
    pose({ eyes: 'closed', armL: 'up', armR: 'up' });
    await wait(130, g);
    // And over they go, as far as there's room for it.
    const over = falls.length ? LYING : 0.4;
    await animate(300, g, t => each(o => tip(o, dir * (-0.22 + (over + 0.22) * t * t))));
    each(o => fx.burst(o.x + dir * heightOf(o) / 2, o.y, o.s, ['#EDE7DF', '#D8CFC2'], 5, 5, 0, 300));
    for (const bounce of [0.14, 0.05]) await animate(130, g, t => each(o => tip(o, dir * (over - bounce * Math.sin(t * Math.PI)))));
    pose({ eyes: 'wide', armL: 'side', armR: 'side' });
    await wait(720, g);
    pose({ eyes: 'center' });
    await wait(420, g);
    // Up again, all but one.
    const slow = last();
    late = dir * over;
    await animate(300, g, t => each(o => { if (o !== slow) tip(o, dir * over * (1 - easeInOut(t))); }));
    each(o => { if (o !== slow) tip(o, 0); });
    const x = slow ? slow.x : places.length ? me.x + places.at(-1) : null;
    if (x !== null) {
      await wait(260, g);
      p.eyes = x > me.x ? 'right' : 'left';
      await wait(620, g);
      if (slow && here().some(gF => gF.me === slow)) await animate(130, g, t => { if (here().some(gF => gF.me === slow)) tip(slow, dir * over * (1 - t)); });
      else if (!slow) await animate(130, g, t => { late = dir * over * (1 - t); });
      await wait(300, g);
    }
    late = null;
    // The cursors go, and the others of it with them.
    pose({ eyes: 'center' });
    while (copies.length) { const twin = copies.pop(); places.pop(); props.delete(twin); cursors.shown--; fx.puff(twin.c.x, me.y - 6 * s, s, CURSOR); await wait(130, g); }
    cursors.shown = Math.min(cursors.shown, 1);
    await wait(350, g);
  } finally {
    props.delete(cursors);
    for (const twin of copies) props.delete(twin);
    for (const h of [g, ...others]) if (isCurrent(h)) {
      Object.assign(h.me, { rot: 0, jump: 0 });
      Object.assign(h.me.pose, { armL: 'side', armR: 'side', eyes: 'center' });
      setShape(h.me, 'normal', 'front'); snapShape(h.me);
    }
  }
}

export default {
  label: 'All together',
  size: ['big', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // With others only now and then (less often, or never, as the screen's pace for getting together says); asked to
    // (a Show me), whenever somebody is about.
    const due = !me.idle || clockNow() - (me.everywhereAt ?? -Infinity) > AGAIN * gatherings().wait;
    // The friends copy the squash (one column wider) and tip over about their feet.
    const friends = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s
      && Math.min(o.x, env.W - o.x) >= Math.hypot((standingReach(o) + 1) * o.s, dressedHeight(o)))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x)).slice(0, FRIENDS) : [];
    if (friends.length && hooks.playWith?.(me, friends, everywhere)) { me.everywhereAt = clockNow(); return; }      // together from here
    await everywhere([g]);
  },
};
