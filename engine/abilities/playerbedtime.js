// The steps of a night in the player skins' own bed (playerbedparts.js): it has a bed in its pocket. That's a tiny one,
// until it's put down: plop. It hops onto it, lets itself fall back into the pillow and has the blanket over it. Its feet
// look out. In the morning it stands up and hops down, and the bed is small again and goes back into the pocket.
//
// Not an ability itself: playerbed.js, playerbedshare.js and playerbedgift.js put their nights together from these.
// The bed is there already (makeBed) and nothing of it is put away here when a step is cut short.

import { animate, wait, lerp, easeOut, easeInOut, isCurrent, stoppable, Cancelled } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import * as fx from '../particles.js';
import { props } from '../stage.js';
import { MATTRESS, TALL, LINE, NECK, FEET, makeBed } from './playerbedparts.js';
import { dust, look, handsOf, meanwhile } from './playerbox.js';
import { dreams } from './playerfort.js';

const IN = -0.3, UP = 1.9;       // an arm with its hand in the pocket, and held up with something on it
const LYING = Math.PI / 2 + 0.001;                    // on its back, a hair more than a quarter turn (its box on screen turns with it: companion.js)
export const armTo = d => (d < 0 ? 'armL' : 'armR');
const handOf = (me, arm) => () => handPoint(me, arm === 'armL' && me.view !== 'side' ? 'L' : 'R');       // (turned to a side it's the near one)
const pocketOf = (me, d) => () => ({ x: me.x + d * 3 * me.s, y: me.y - me.jump - 4 * me.s });
// Who is under its blanket, as makeBed has it.
export const underOf = (bed, me) => bed.under.find(q => q.who === me);

// The bed somebody has, its own or a place in another's (one bed for each, until it's gone or that one has left it).
const beds = new WeakMap();
export const bedOf = who => { const bed = beds.get(who); return bed && props.has(bed) ? bed : null; };
export const givesBed = (who, bed) => { beds.set(who, bed); return bed; };
export const leavesBed = (who, bed) => { if (beds.get(who) === bed) beds.delete(who); };
// me's own, where it stands.
export const ownBed = (me, ledge, plan) => givesBed(me, makeBed(me, { ledge, x: me.x }, plan));

// Who has been asked along to bed: that's settled at once, and good for as long as the run it was asked into goes on, however that ends.
const asked = new WeakMap();
export const book = (...all) => { for (const who of all) asked.set(who, who.gen); };
export const booked = who => asked.get(who) === who.gen;

// Steps of somebody who has that bed, on it or in it. When the bed goes from under it they end there, and it stands on its ground, as long as its
// run is still its own (else that is up to what comes next). A bed on its way into the pocket (packs) may go.
export async function inBed(g, bed, steps) {
  const lost = () => beds.get(g.me) === bed && !props.has(bed) && !bed.going;
  try { await steps(stoppable(g, lost)); } catch (e) {
    if (!(e instanceof Cancelled) || !isCurrent(g) || !lost()) throw e;
    standsUp(g.me);
  }
}

// ---------- the bed out of the pocket ----------
// The tiny bed on its hand, on the side d.
export async function takesOut(g, bed, d) {
  const me = g.me, p = me.pose, arm = armTo(d);
  look(me, d); p.armsFront = true; p[arm] = IN;
  await wait(230, g);
  bed.held = handOf(me, arm);
  await animate(260, g, t => { p[arm] = lerp(IN, UP, easeOut(t)); bed.size = bed.tiny * Math.min(1, t * 1.6); });
  bed.size = bed.tiny; p.armsFront = false;
}
// It's thrown to where it belongs, `over` so high, and lies there, still tiny.
export async function putsDown(g, bed, d, { ms = 260, over = 5 } = {}) {
  const me = g.me, arm = armTo(d), from = bed.held?.() ?? { x: me.x, y: me.y };
  let k = 0;
  bed.held = () => { const o = bed.middle(); return { x: lerp(from.x, o.x, k), y: lerp(from.y, o.y, k * k) - 4 * over * me.s * k * (1 - k) }; };
  await animate(ms, g, t => { k = t; me.pose[arm] = lerp(UP, 0.5, easeOut(t)); });
  bed.held = null; me.pose[arm] = 'side';
  dust(me, bed.at, (bed.l + bed.r) / 2, 2);
}
// How high off its ground it can be there and still be below what is over that, its hands up (its pixels).
function highest(me, bed) {
  const q = bed.ledge.geom(), { bh, leg } = me.shapes.normal;
  return q ? Math.min(q.room ?? Infinity, q.y) / me.s - bh - leg - 1 : Infinity;
}
// In a jump to `to()` on screen, `up` of its pixels over its ground at the end, `over` so high, or lower where there's little room.
export async function hops(g, bed, to, up, { ms = 380, over: most = 7 } = {}) {
  const me = g.me, p = me.pose, x0 = me.x, from = me.jump / me.s, far = Math.abs(up - from) / 2, room = Math.max(far, highest(me, bed) - (from + up) / 2);
  const over = Math.min(most, (room + Math.sqrt(room * room - far * far)) / 2);          // (the highest point of that jump is just as high as it can be)
  handsOf(me, 'up');
  me.moving = true;
  try { await animate(ms, g, t => { me.x = lerp(x0, to(), t); me.jump = (lerp(from, up, t) + 4 * over * t * (1 - t)) * me.s; p.legs = t < 0.9 ? 'spread' : 'stand'; }); } finally { me.moving = false; staysAt(me, bed); }
  me.jump = up * me.s; p.legs = 'stand';
  handsOf(me, 'side'); pulse(me, 'squash');
}
const standsAt = bed => () => bed.at().x + bed.xOf(FEET) * bed.s;

// Out of the pocket, down, and plop: it stands on it afterwards.
export async function build(g, bed) {
  const me = g.me, d = bed.dir;
  await takesOut(g, bed, d);
  await wait(380, g);
  await putsDown(g, bed, d);
  look(me, d);
  await wait(170, g);
  look(me, 0); pulse(me, 'squash');
  const grows = meanwhile((async () => { await wait(60, g); await bed.grow(g); })());
  await hops(g, bed, standsAt(bed), MATTRESS, { ms: 420, over: 7 });
  const springs = Math.min(5, 4 * Math.max(0, highest(me, bed) - MATTRESS));
  await Promise.all([grows, bed.bounce(g, 0.8, 260), animate(260, g, t => { me.jump = (MATTRESS + springs * t * (1 - t)) * me.s; })]);
  me.jump = MATTRESS * me.s;
}
// Turned to its foot end it lets itself fall back, all of it as it is, and has the blanket over it.
async function liesDown(g, bed) {
  const me = g.me, p = me.pose, d = bed.dir, q = underOf(bed, me) || bed.under[bed.under.push({ who: me, k: 0, lies: true, tail: 1, down: false, out: 0, kick: [0, 0] }) - 1];
  setShape(me, 'normal', 'side', d); look(me, 0);
  await wait(240, g);
  p.eyes = 'closed';
  await animate(380, g, t => { const e = t * t; me.rot = -d * LYING * e; me.jump = lerp(MATTRESS, LINE, e) * me.s; });
  me.rot = -d * LYING; q.down = true;
  const bounces = meanwhile(bed.bounce(g));
  dust(me, bed.at, bed.xOf(2), 3);
  await animate(170, g, t => { me.jump = (LINE + 5 * t * (1 - t)) * me.s; });
  me.jump = LINE * me.s;
  p.eyes = 'center';
  await animate(420, g, t => { q.k = easeInOut(t); });
  await bounces;
}
// Its feet come out at the other end, and it shuts its eyes.
async function feetOut(g, bed) {
  const q = underOf(bed, g.me);
  await wait(110, g);
  await animate(190, g, t => { feet(bed, q, easeOut(t)); });
  await animate(420, g, t => { const k = 0.32 * Math.sin(t * 19) * (1 - t); q.kick = [k, k]; });
  q.kick = [0, 0];
  g.me.pose.eyes = 'closed';
  await wait(200, g);
}
export async function feetIn(g, bed) { const q = underOf(bed, g.me); Object.assign(q, { dream: null, kick: [0, 0] }); if (q.out) await animate(150, g, t => { feet(bed, q, 1 - t); }); }
// The blanket ends where they look out.
function feet(bed, q, out) { q.out = out; bed.blanket.to = lerp(bed.inside, bed.toes, out); }

// Alone, from its hand in the pocket to its eyes shut. `first`: what it still does before it lies down, once its bed stands. (In inBed, like getUp.)
export async function goToBed(g, bed, first = null) {
  await build(g, bed);
  await first?.(g);
  await liesDown(g, bed);
  await feetOut(g, bed);
}

// It has moved along the bed's surface by hand: that's its place there now.
export function staysAt(me, bed, dx = me.x - bed.at().x + bed.dx) {
  if (me.anchor?.ledge === bed.ledge && Math.abs(me.anchor.dx - dx) > 0.01) me.anchor = { ...me.anchor, dx };
}
// Asleep in it, in every frame: it's where its place in the bed is, whatever its size, and dreams with its feet. Without a bed there
// is no such place: it's up, and wakes as soon as it may.
export function lies(me, bed, now) {
  me.pose.breath = false;            // (the blanket breathes)
  const q = bed && underOf(bed, me);
  if (!q) { if (me.rot || me.jump) standsUp(me); me.wakeRequest = true; return; }
  me.jump = (q.lies ? LINE : q.up) * bed.s;
  staysAt(me, bed, bed.dx + bed.xOf(q.lies ? FEET : q.c) * bed.s);
  if (q.lies && q.out) dreams(q, now);
}
// Where its z's come from.
export const snoresAt = bed => ({ x: bed.x + bed.xOf(NECK - 1) * bed.s, y: bed.y - (TALL + 2) * bed.s });
// At once, as it stands on the ground.
export function standsUp(me) { Object.assign(me, { rot: 0, jump: 0 }); me.pose.legs = 'stand'; me.pose.armsFront = false; handsOf(me, 'side'); setShape(me, 'normal', 'front'); }

// Awake: its feet go in, the blanket goes down, and it stands on the bed.
export async function sitsUp(g, bed) {
  const me = g.me, d = bed.dir, q = underOf(bed, me);
  bed.calm = false; Object.assign(q, { dream: null, kick: [0, 0] });
  me.pose.eyes = 'center';
  await wait(280, g);
  if (q.out) await animate(330, g, t => { const k = 0.3 * Math.sin(t * 19) * (1 - t); q.kick = [k, k]; });
  await feetIn(g, bed);
  await animate(190, g, t => { q.k = 1 - easeInOut(t); });
  await animate(360, g, t => { const e = easeInOut(t); me.rot = -d * LYING * (1 - e); me.jump = lerp(LINE, MATTRESS, e) * me.s; if (e > 0.1) q.down = false; });
  me.rot = 0; me.jump = MATTRESS * me.s;
  bed.under.splice(bed.under.indexOf(q), 1);
  setShape(me, 'normal', 'front');
  await wait(230, g);
}
// Up, down from it, and the bed goes into its pocket.
export async function getUp(g, bed) {
  const me = g.me, p = me.pose, d = bed.dir, arm = armTo(-d);
  await sitsUp(g, bed);
  bed.packs({ to: pocketOf(me, -d) });
  await hops(g, bed, () => me.x, 0, { ms: 400, over: 6 });
  look(me, -d); p.armsFront = true;
  await animate(200, g, t => { p[arm] = lerp(0.9, IN, easeInOut(t)); });
  await animate(260, g, t => { p[arm] = IN + 0.3 * Math.abs(Math.sin(t * Math.PI * 2)); });          // (pat, pat)
  p.armsFront = false; handsOf(me, 'side'); look(me, 0);
  fx.star(me.x + 4 * me.s, me.y - 17 * me.s, 340);
}
