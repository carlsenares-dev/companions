// The player skins share their bed (playerbed.js): it has only just closed its eyes when somebody comes and looks. It
// lifts its head, and plop, the bed is one for two. The other one hops in and has the blanket. It has it back.
// They both have it, and pull, until it is big enough for two. Then they sleep side by side.
//
// Up to there it's a meeting of two. Then each has a nap run of its own (napApart in runtime/index.js),
// so either can wake, or be taken away, by itself. The bed belongs to neither: it looks who still sleeps
// in it. One that is left alone has the whole blanket, and with the last one it goes.

import { modeOf, screenMode } from '../modes.js';
import { clockNow } from '../clock.js';
import { env, animate, tick, wait, lerp, easeOut, easeInOut, stoppable } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { airborne, can, possible } from '../catalog.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { working } from '../pointer.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { OWN, bedOfOne, bedOfTwo, sizeOn, sitsIn, roomOf, roomFor, takenIn } from './playerbedparts.js';
import { letGoOf, meanwhile, look, handsOf } from './playerbox.js';
import { inBed, goToBed, hops, lies, sitsUp, standsUp, staysAt, getUp, snoresAt, underOf, bedOf, ownBed, givesBed, leavesBed, book, booked } from './playerbedtime.js';
import { sitDown } from './playerfort.js';
import { undress } from './playerarmor.js';
import { walkOver } from './pond.js';

const NEAR = 80;                 // it shares with nobody farther off (its pixels)
const GATHER = 320;              // ms in which the blanket sinks down where somebody got up
const TOGETHER = 4000;           // ms they sleep on at least once they both do

// ---------- with whom ----------
// Not too big for it, and none that hovers: that one has no use for a bed. Nor one whose person has switched naps or beds off for it. Free, or just
// going to sleep itself, and nobody has asked it yet.
const small = ({ half, body, legs }) => half <= 9 && body + legs <= 22;
const goes = (me, o) => o !== me && (modeOf(o) !== 'wild' || !import.meta.companionsEmbed && screenMode.verdict) && o.anchor && small(sizeOn(me, o, baseOf(me.anchor))) && !airborne(o.design) && !o.evil && o.anchor.rest !== 'hang'
  && Math.hypot(o.x - me.x, o.y - me.y) <= NEAR * me.s && can(o, 'nap') && !(possible(o.design, 'bed') && !can(o, 'bed'))
  && !bedOf(o) && !booked(o) && (o.napping ? !o.sleeping : !!hooks.joins?.(o, me));
// Where it waits until there's room for it, beyond the end of the bed as that will be: its middle, from the bed's x.
const outside = (plan, half) => Math.max(plan.r * plan.dir, plan.l * plan.dir) + half + 1;
// Where a bed for both goes, with the other one on its side d (1 right, -1 left), and room for that one to stand there first: { ledge, x, d } or null.
export function roomForTwo(me, o) {
  const near = Math.sign(o.x - me.x) || 1, size = sizeOn(me, o, baseOf(me.anchor)), { half } = size, high = sitsIn(size).up + size.legs + size.body + 2;          // (it lands there on its legs)
  for (const d of [near, -near]) {
    const plan = bedOfTwo(half, d), [l, r, tall] = roomOf(plan), stands = outside(plan, half) + half + 1, spot = roomFor(me, d > 0 ? l : stands, d > 0 ? stands : r, Math.max(tall, high), [o]);
    if (spot) return { ...spot, d };
  }
  return null;
}
// The nearest one it could share with, and where: { o, ledge, x, d }. Null where companions don't get together (a host's choice).
export function guestFor(me) {
  if (gatherings().wait === Infinity || !me.anchor) return null;
  const far = o => Math.hypot(o.x - me.x, o.y - me.y);
  for (const o of cast.filter(o => goes(me, o)).sort((a, b) => far(a) - far(b))) { const spot = roomForTwo(me, o); if (spot) return { o, ...spot }; }
  return null;
}

// They're both in it from here on, whatever becomes of that. back(): whether somebody is back at the computer. True when they are.
export function asks(me, guest, back) {
  if (!hooks.takeAlong?.(me, [guest.o], tokens => share(tokens, guest, back), { what: { id: 'shareBed', turn: true } })) return false;
  book(me, guest.o);
  return true;
}

// ---------- the bed of two that sleep by themselves ----------
// sleepers: who's in it -> { gen: its run, d: the side it gets out on, awake }
function bedOfBoth(bed) {
  const { sleepers } = bed;
  // One is out of it: the blanket sinks down there, and the other one has all of it. The last one leaves nothing behind.
  // (Without whoever made it, it stays as big as it is, wherever that one goes and whatever size it has there.)
  bed.leaves = (who, broken = false) => {
    if (!sleepers.delete(who)) return;
    leavesBed(who, bed);
    if (who === bed.by) bed.staysSo();
    const q = underOf(bed, who);
    if (q) Object.assign(q, { gone: clockNow(), was: q.k });
    if (!sleepers.size) { if (broken) bed.breaks(); else bed.packs(); }
  };
  // One of them is of another size now: as wide as they need it, with a place for each.
  const theirs = bed.under.at(-1), o = theirs.who, size = () => sizeOn(bed.by, o, bed.ledge, bed.s);
  let { k } = size();
  function fitsAnew() {
    const is = size(), plan = bedOfTwo(is.half, bed.dir);
    k = is.k;
    bed.becomes(plan);
    Object.assign(theirs, { c: plan.guest, half: is.half }, sitsIn(is));
  }
  bed.each = now => {
    if (bed.sleepers.has(o) && size().k !== k) fitsAnew();
    for (const [who, q] of sleepers) if (who.gen !== q.gen) bed.leaves(who, true);
    for (const q of bed.under) if (q.gone) q.k = q.was * (1 - easeOut(Math.min(1, (now - q.gone) / GATHER)));
    bed.under = bed.under.filter(q => !q.gone || q.k > 0);
    bed.calm = sleepers.size > 0 && [...sleepers].every(([who, q]) => who.sleeping && !q.awake);
  };
}
// How one of them sleeps in it (`way` in acts.js).
const inIt = bed => ({
  zeds: me => (me === bed.by ? snoresAt(bed) : { x: me.x + 5 * me.s, y: me.y - me.jump - (me.shapes.normal.bh + 4) * me.s }),
  sleeping(me) { lies(me, props.has(bed) && bed.sleepers.has(me) ? bed : null); },
  async wakeUp(g) {
    const me = g.me, q = bed.sleepers.get(me);
    if (!q || !props.has(bed)) { standsUp(me); return; }
    q.awake = true;
    await inBed(g, bed, async g => {
      await tick(g);                                      // (woken by the same: the other one knows by now)
      const others = () => [...bed.sleepers.values()].filter(o => o !== q), last = others().every(o => o.awake);
      if (!me.napState && me === bed.by && last) {
        for (const t0 = clockNow(); others().length && clockNow() - t0 < 1600;) await tick(g);
        // (It has its place in it until all of that is through: taken away meanwhile, it leaves no bed behind.)
        if (!others().length) { await getUp(g, bed); bed.leaves(me); return; }
      }
      await getOut(g, bed, q);
    });
  },
  cutShort(me) { bed.leaves(me, true); },
});
// Out on its own side; without room there, or with somebody or something in the way, over the other one, and without any it's up where it is.
async function getOut(g, bed, { d }) {
  const me = g.me, u = bed.s, { half, body, legs } = sizeOn(bed.by, me, bed.ledge, u), mine = me === bed.by;
  if (mine) await sitsUp(g, bed);
  else {
    me.pose.eyes = 'center';
    await wait(260, g);
    look(me, -d);
    await wait(320, g);
  }
  const q = bed.ledge.geom(), at = way => bed.at().x + way * ((way > 0 ? bed.r : -bed.l) + 1 + half) * u, x0 = me.x;
  const free = x => cast.every(o => o === me || bed.sleepers.has(o) || !o.anchor || baseOf(o.anchor) !== bed.ledge || Math.abs(o.x - x) >= half * u + o.shape.bw / 2 * o.s)
    && !takenIn({ l: x - half * u, r: x + half * u, t: q.y - (body + legs) * u, b: q.y }, bed).length;
  const way = [d, -d].find(way => q && at(way) - half * u > Math.max(q.x1, 0) && at(way) + half * u < Math.min(q.x2, env.W) && free(at(way))), far = way === -d;
  look(me, way ?? 0); if (!mine) { sitDown(me, false); setShape(me, 'stretch'); }
  // Keep the place until touchdown, even if both get up on this frame.
  const timed = me.napState;
  if (!timed) bed.leaves(me);
  await hops(g, bed, () => (way ? at(way) : x0), 0, { ms: far ? 640 : mine ? 520 : 420, over: (far ? 19 : mine ? 14 : 11) * u / me.s });
  standsUp(me); pulse(me, 'squash');
  if (timed) bed.leaves(me);
}

// ---------- how they get there ----------
export async function share([mine, other], { ledge, x, d }, back = () => false) {
  const me = mine.me, o = other.me, p = me.pose, s = me.s, size = sizeOn(me, o, ledge), plan = bedOfTwo(size.half, d), { up, high } = sitsIn(size);
  let bed = null, asleep = false, woken = false;
  // (Somebody is back before they both lie in it, or the bed goes from under them: no bedtime, for either. back() hears a key
  // only for those who sleep already.)
  // With individual wake times a signal during preparation waits for
  // the two nap runs. Either sleeper can then get up immediately.
  const timed = me.napState;
  const [g, h] = [mine, other].map(one => stoppable(one, () => (!timed && (woken ||= back() || working())) || !!bed && !props.has(bed)));
  try {
    for (const m of [me, o]) { standHere(m); setShape(m, 'normal', 'front'); }
    if (me.over) await undress(g);
    // The other one comes along and looks on, while it goes to bed.
    const dx = x - (ledge.geom()?.x1 ?? 0);
    const comes = meanwhile((async () => {
      await wait(260, h);
      await travelTo({ ledge, dx: dx + d * outside(plan, size.half) * s, rest: 'stand' }, h);
      setShape(o, 'normal', 'front'); look(o, -d);
    })());
    if (!await walkOver(g, ledge, x)) return;
    setShape(me, 'normal', 'front');
    bed = ownBed(me, ledge, bedOfOne(d));
    await goToBed(g, bed);
    await comes;
    if (!o.anchor || o.anchor.ledge !== ledge) return;
    // A nice bed, that. It opens its eyes, and lifts its head.
    pulse(o, 'stretch');
    await wait(260, g);
    p.eyes = 'center';
    await wait(200, g);
    look(me, d);
    const lifts = (a, b, ms) => animate(ms, g, t => { me.jump = (OWN.up + lerp(a, b, easeInOut(t))) * s; });
    await lifts(0, 2, 260);
    await wait(420, g);
    // Well, then: there's a bed for two.
    const b = bed.blanket, one = bed.inside;
    const wider = meanwhile(bed.widen(g, plan));
    await wait(150, h);
    pulse(o, 'squash');
    await wait(180, h);
    await wider;
    look(o, -d);
    const theirs = { who: o, k: 0, c: plan.guest, half: size.half, high, up };
    await hops(h, bed, () => bed.at().x + bed.xOf(plan.guest) * s, up * s / o.s, { ms: 440, over: 12 * s / o.s });
    bed.under.push(theirs);
    sitDown(o); handsOf(o, 'none'); pulse(o, 'squash');
    givesBed(o, bed);
    // It all bounces, and its owner with it.
    await Promise.all([bed.bounce(g, 1, 300), animate(300, g, t => { const k = (1 - t) * Math.abs(Math.sin(t * Math.PI * 2)); me.jump = (OWN.up + 2 * (1 - t) + 2 * k) * s; o.jump = (up + 1.5 * k) * s; })]);
    me.jump = OWN.up * s; o.jump = up * s;
    // The other one has the blanket. Mm.
    const pull = (from, to, ms) => { const { from: a, to: z } = b; return animate(ms, g, t => { const e = easeOut(t); b.from = lerp(a, from, e); b.to = lerp(z, to, e); }); };
    handsOf(me, 'side');
    await Promise.all([animate(260, g, t => { theirs.k = easeInOut(t); }), pull(one - 1, bed.inside, 260)]);
    o.pose.eyes = 'closed';
    await wait(420, g);
    // Cold. It has it back.
    p.eyes = 'center';
    await animate(420, g, t => { me.jump = (OWN.up + 0.7 * Math.abs(Math.sin(t * 24))) * s; });
    me.jump = OWN.up * s;
    handsOf(o, 'side');
    await pull(0, one + 1, 170);
    handsOf(me, 'none');
    p.eyes = 'closed';
    look(o, 0);
    await wait(320, g);
    look(o, -d);
    await wait(280, g);
    // Both of them, now. It gives, and gives.
    p.eyes = 'center';
    look(me, d);
    await pull(3, one + 3, 170);
    await animate(660, g, t => { const k = Math.sin(t * 36) * 1.3 * (1 - 0.4 * t); b.from = lerp(3, 2, t) + k; b.to = lerp(one + 3, bed.inside - 4, t) + k; o.x = bed.at().x + (bed.xOf(plan.guest) + 0.35 * k * d) * s; });
    await pull(0, bed.inside, 110);
    handsOf(o, 'none');
    o.x = bed.at().x + bed.xOf(plan.guest) * s; staysAt(o, bed);
    pulse(o, 'squash'); sitDown(o);
    fx.star(bed.x + bed.xOf(one) * s, bed.y - 19 * s, 440);
    // Oh. Well, then.
    look(me, 0); look(o, 0);
    await wait(420, g);
    look(o, -d);
    await wait(320, g);
    p.eyes = 'closed';
    await wait(260, g);
    o.pose.eyes = 'closed';
    await wait(340, g);
    // From here on each sleeps by itself.
    bed.sleepers = new Map([[me, { d: -d }], [o, { d }]]);
    asleep = !!hooks.napApart?.([mine, other], () => ({ way: inIt(bed), minMs: TOGETHER }));
    if (!asleep) return;
    for (const [who, q] of bed.sleepers) q.gen = who.gen;
    bedOfBoth(bed);
  } finally {
    if (!asleep) { if (woken) bed?.packs(); else bed?.breaks(); await letGoOf([mine, other]); }
  }
}
