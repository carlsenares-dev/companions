// Holding court (Bastet), now and then: she sits up like her statue and shakes her sistrum, rings
// of golden sound going out all round her, and the little animals on screen (the cats first, Pudding
// and Neko, then the foxes, the dog, the raccoon, the hamster, the hedgehog, the otter, the duck, the
// bunny, the hen, the frog and the bee) look up and come over, and gather round her a moment, facing
// her, those that can sitting down. Hearts float up, and she purrs with her eyes shut. Then they go
// about their business again. With none of them on screen, three of her own kittens come running
// instead, sit round her a moment, and trot off. Between courts (they're rare) she only shakes her
// sistrum a little and purrs.
//
// Playing with the others needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, turning, a hop); one with a sitting drawing of its own sits
// down (sitdown.js). court() is the court itself, with every run token (hers first), for the gallery.

import { clockNow } from '../clock.js';
import { may, wait, animate, rand, still, isCurrent } from '../core.js';
import { cast, setShape, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { sitDown, standUp } from './sitdown.js';
import { sistrumProp, soundRings, rattle, beforeHer } from './sistrum.js';
import { kittenProp, runTo, threeCoats } from './kittens.js';
import { motes } from './sunlight.js';
import { free } from './company.js';

// The little animals that come to her court, the cats first.
const CATS = ['cat', 'neko'];
const ANIMALS = [...CATS, 'fox', 'kitsune', 'dog', 'raccoon', 'hamster', 'hedgehog', 'otter', 'duck', 'easter-bunny', 'chicken', 'frog', 'bee'];
const AGAIN = 4 * 60000;         // on her own, at most one court in this long (ms), at normal activity
const MOST = 4;                  // at most this many come
const NEAR = 16, APART = 16;     // the first places round her, and the next ones further out (her pixels)

// Places round her on her surface, both sides by turns (her front first), where there's room:
// x positions, nearest first.
function placesRound(me, face, n) {
  const base = baseOf(me.anchor), q = base.geom(), s = me.s;
  if (!q) return [];
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s, xs = [];
  for (let k = 0; xs.length < n && k < 10; k++) {
    const x = me.x + (k % 2 ? -face : face) * (NEAR + APART * Math.floor(k / 2)) * s;
    if (x >= lo && x <= hi && visibleOn(base, x, q.y, s)) xs.push(x);
  }
  return xs;
}

// A guest turns to her and sits down if it can, else bobs a little bow.
async function payRespects(gg, queen) {
  const o = gg.me, dir = Math.sign(queen.x - o.x) || 1;
  setShape(o, 'side', 'side', dir);
  await wait(300, gg);
  if (await sitDown(gg, dir)) return;
  await animate(300, gg, t => { o.jump = Math.sin(Math.PI * t) * 1.5 * o.s; });
  o.jump = 0;
}

// The court, with every run token: hers first, then the guests'. With no guests, her kittens come.
export async function court(gs) {
  const [g, ...guests] = gs, me = g.me, s = me.s, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const tokenOf = o => guests.find(gg => gg.me === o), here = () => guests.filter(isCurrent).map(gg => gg.me);
  const face = guests.length ? (Math.sign(guests[0].me.x - me.x) || 1) : 1;
  const base = baseOf(me.anchor), xs = placesRound(me, face, guests.length || 3);
  // The first guest (the cat, if it's here) takes the place right in front of her; each of the
  // others the free place nearest to it.
  const open = [...xs], coming = [];
  for (const o of guests.map(gg => gg.me).filter(o => fits(o, base))) {
    if (!open.length) break;
    const x = open.splice(coming.length ? open.reduce((b, x, i) => (Math.abs(x - o.x) < Math.abs(open[b] - o.x) ? i : b), 0) : 0, 1)[0];
    coming.push([o, { ledge: base, dx: x - base.geom().x1, rest: 'stand' }]);
  }
  let st = null, rings = null;
  const kits = [];
  try {
    // She sits up like her statue and shakes her sistrum: rings of gold go out all round.
    await sitDown(g, face);
    st = sistrumProp(me, beforeHer(me, face));
    await animate(300, g, t => { st.alpha = t; });
    const ringAt = st.top();
    rings = soundRings(me, () => ringAt, { n: 4, every: 340, speed: 30, reach: 34 });
    for (const o of here()) { o.pose.eyes = o.x < me.x ? 'right' : 'left'; fx.heart(o.x, (o.bbox ? o.bbox.t : o.y - 12 * o.s) - 2 * o.s, o.s); }
    await rattle(g, st, 1400);
    await animate(400, g, t => { st.alpha = 1 - t; });
    props.delete(st); st = null;
    // They come and gather round her (with none on screen, her kittens come running).
    if (guests.length) {                                       // (any without a place stay where they are)
      await Promise.allSettled(coming.filter(([o]) => here().includes(o)).map(([o, spot]) => travelTo(spot, tokenOf(o))));
      still(g);
      await Promise.allSettled(here().map(o => payRespects(tokenOf(o), me)));
      still(g);
    } else {
      const ground = base.geom()?.y ?? me.y;
      threeCoats().forEach((coat, k) => {
        const x = xs[k] ?? me.x + (k % 2 ? -1 : 1) * (NEAR + 6 * k) * s, from = Math.sign(x - me.x) || 1;
        const kit = kittenProp(me, { x: x + from * 40 * s, y: ground, dir: -from, coat });
        kit.alpha = 0; kit.goal = x;
        kits.push(kit);
      });
      await runTo(g, kits, k => ({ x: kits[k].goal, y: ground }), 1300, t => kits.forEach(o => { o.alpha = Math.min(1, t * 3); }));
      kits.forEach(o => { o.look = 'sit'; o.dir = Math.sign(me.x - o.x) || 1; });
    }
    // Her court round her: she purrs, eyes shut, hearts floating up over them.
    props.delete(rings); rings = null;
    p.eyes = 'closed';
    for (let k = 0; k < 4; k++) {
      const guestsNow = [...here(), ...kits];
      const o = guestsNow[k % Math.max(1, guestsNow.length)];
      if (o) fx.heart(o.x, (o.bbox ? o.bbox.t : o.y - 8 * s) - 2 * s, s);
      motes(me, me.x, me.y - 12 * s, { n: 3, spread: 5, rise: 4, life: 900 });
      await wait(420, g);
    }
    p.eyes = 'center';
    await wait(500, g);
    // And off they go about their business.
    await Promise.allSettled(here().filter(o => o.pose.variant === 'sit').map(o => standUp(tokenOf(o))));
    still(g);
    if (kits.length) {
      kits.forEach(o => { o.dir = Math.sign(o.x - me.x) || 1; });
      const away = kits.map(o => o.x + o.dir * 45 * s);
      await runTo(g, kits, k => ({ x: away[k], y: kits[k].y }), 1200, t => kits.forEach(o => { o.alpha = 1 - Math.max(0, (t - 0.55) / 0.45); }));
    }
  } finally {
    if (st) props.delete(st);
    if (rings) props.delete(rings);
    for (const o of kits) props.delete(o);
  }
  await standUp(g);
}

// Between courts: a little shake of her sistrum, and a purr.
async function jingle(g) {
  const me = g.me, p = me.pose, face = me.view === 'side' ? me.face : (Math.random() < 0.5 ? 1 : -1);
  standHere(me);
  if (!me.anchor || !await sitDown(g, face)) return;
  let st = null;
  try {
    st = sistrumProp(me, beforeHer(me, face));
    await animate(300, g, t => { st.alpha = t; });
    await rattle(g, st, 900);
    p.eyes = 'closed';
    motes(me, st.top().x, st.top().y, { n: 5, spread: 3, rise: 4, life: 800 });
    await animate(400, g, t => { st.alpha = 1 - t; });
    await wait(rand(500, 900), g);
    p.eyes = 'center';
  } finally {
    if (st) props.delete(st);
  }
  await standUp(g);
}

export default {
  label: 'Calls animals',
  size: 'small',
  async idle(g) {
    // On her own a court only now and then (and less often, or never, as the screen's pace for
    // getting together says); asked to, always: her guests, and asked again her kittens, or else only the sistrum.
    const me = g.me, due = !me.idle || clockNow() - (me.courtAt ?? -Infinity) > AGAIN * gatherings().wait;
    const others = cast.filter(o => ANIMALS.includes(o.design.id) && free(me, o))
      .sort((a, b) => CATS.includes(b.design.id) - CATS.includes(a.design.id) || Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, MOST);
    const comes = another(me, 'catcourt', { guests: 1, kittens: 0, sistrum: 0 }, who => who === 'sistrum' || (due && (who === 'kittens' || others.length > 0) && may(g, 'big')));
    if (comes === 'sistrum') { await jingle(g); return; }
    me.courtAt = clockNow();
    if (comes === 'guests' && hooks.playWith?.(me, others, court)) return;   // the court takes over from here
    await court([g]);
  },
};
