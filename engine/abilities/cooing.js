// Bowing and cooing (Coo). She walks up to a friend, puffs out her neck until it shimmers in every color of the
// rainbow, bows, coos, turns round once and bows again. The friend has no idea what this is about, and after a while
// bows back, to be polite. Nobody has ever bowed back. She's so startled that she goes straight up in the air.
//
// With nobody about she bows to whoever is on the other side of the screen.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a
// squash). courting is the meeting with both run tokens (hers first).

import { clockNow } from '../clock.js';
import { may, wait, animate, rand, chance, isCurrent, easeInOut, clamp } from '../core.js';
import { cast, setShape, pulse, pointOf } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { blendHex } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import { NOTES } from '../props.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, besideBy, sameSurface } from './company.js';
import { startle, hover, settleDown, foldUp } from './nothingthere.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;
const RAINBOW = '123456';        // the letters of her palette that are only for this
const SPARKLE = ['#FFFFFF', '#FFF3B0'];

// Her neck, every color going down it.
const shimmer = () => { const k = Math.floor(clockNow() / 95), at = i => RAINBOW[(k + i) % 6]; return { g: at(5), G: at(4), p: at(2), P: at(1) }; };

// Puffed up, bowing `times` times with a coo each, sparkles off her neck.
async function bow(g, times) {
  const me = g.me, p = me.pose;
  for (let i = 0; i < times; i++) {
    await animate(260, g, t => { p.nod = easeInOut(t); });
    const q = pointOf(me, [11, 6]);
    for (let k = 0; k < 2; k++) fx.star(q.x + rand(-3, 3) * me.s, q.y + rand(-3, 2) * me.s, 420, { color: SPARKLE[k] });
    await wait(150, g);
    await animate(240, g, t => { p.nod = 1 - easeInOut(t); });
    p.nod = 0;
    await wait(110, g);
  }
}
async function puffUp(g, dir) {
  const me = g.me, p = me.pose;
  setShape(me, 'side', 'side', dir);
  await wait(260, g);
  p.variant = 'puff';
  p.swap = shimmer;
  pulse(me, 'sideSquash');
  await wait(260, g);
}
// Once round on the spot.
async function turnRound(g, dir) {
  const me = g.me;
  setShape(me, 'side', 'side', -dir);
  await wait(430, g);
  setShape(me, 'side', 'side', dir);
  await wait(430, g);
}
// (Cut short, too, the shimmer has to go: a new move's fresh pose keeps "swap" as it is.)
function calmDown(g) {
  const p = g.me.pose;
  if (p.swap === shimmer) p.swap = null;
  if (isCurrent(g)) Object.assign(p, { variant: null, nod: 0 });
}

export async function courting([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const toward = (o, x) => { o.pose.eyes = x < o.x ? 'left' : 'right'; };
  try {
    const spot = beside(F, Math.sign(me.x - F.x) || 1, me), more = Math.abs(me.x - F.x) - besideBy(F, me);
    if (spot && (!sameSurface(me, F) || more > 4 * me.s || more < -3 * me.s)) await travelTo(spot, g, sameSurface(me, F) ? 'walk' : undefined);
    if (!me.anchor || !F.anchor || !sameSurface(me, F)) return;
    const dir = Math.sign(F.x - me.x) || 1;
    toward(F, me.x);
    await puffUp(g, dir);
    await bow(g, 2);
    F.pose.eyes = 'center';
    await turnRound(g, dir);
    toward(F, me.x);
    await bow(g, 1);
    await say(g, 'Coo-roo!', 900);
    // What does one do now?
    F.pose.eyes = dir > 0 ? 'right' : 'left';
    await wait(520, gF);
    F.pose.eyes = 'up';
    await wait(420, gF);
    toward(F, me.x);
    await wait(260, gF);
    // The friend bows, to be polite.
    F.pose.eyes = 'closed';
    F.rotAround = 'feet';
    await animate(300, gF, t => { F.rot = -dir * 0.3 * easeInOut(t); });
    p.eyes = 'wide';
    await wait(260, gF);
    // Nobody has ever done that.
    calmDown(g);
    const back = animate(300, gF, t => { F.rot = -dir * 0.3 * (1 - easeInOut(t)); });
    back.catch(() => {});
    await startle(g, 18);
    await back;
    F.rot = 0;
    toward(F, me.x);
    await hover(g, 700, dir > 0 ? 'right' : 'left');
    F.pose.eyes = 'up';
    await settleDown(g);
    toward(F, me.x);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(300, g);
    if (me.bbox) fx.heart(me.x, me.bbox.t - 2 * me.s, me.s);
    await wait(700, g);
  } finally {
    calmDown(g);
    foldUp(g);
    if (isCurrent(gF)) { F.rot = 0; F.pose.eyes = 'center'; }
  }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

async function toYou(g) {
  const dir = chance(0.5) ? 1 : -1;
  try {
    await puffUp(g, dir);
    await bow(g, 1);
    await turnRound(g, dir);
    await bow(g, 2);
    await say(g, 'Coo-roo!', 900);
  } finally { calmDown(g); }
  setShape(g.me, 'normal', 'front');
  await wait(500, g);
}

// Two little bows, a coo, and a light passing down her neck.
async function quiet(g) {
  const me = g.me, p = me.pose, { nod } = p, { target } = me;
  if (!me.anchor) return;
  setShape(me, 'side', 'side');
  let glow = 0;
  const neck = { g: 0, G: 0.15, p: 0.3, P: 0.45 };
  const sheen = { make(under) {
    return Object.assign(Object.create(under), { moves: true, color(tag, c, r, now, ink) {
      const color = under.color(tag, c, r, now, ink), delay = neck[tag.slice(1)];
      if (tag[0] !== '@' || delay === undefined) return color;
      const t = clamp((glow - delay) / 0.55, 0, 1);
      return blendHex(color, under.color('@' + RAINBOW[2], c, r, now), 0.45 * Math.sin(Math.PI * t) ** 2) + color.slice(7);
    } });
  } };
  const color = me.look.color('@p', 0, 0, clockNow()), art = NOTES[0].map(([c, r]) => [c, r, color]);
  const note = { kind: 'sprite', owner: me, alpha: 0, drawFront(now) {
    if (!me.bbox || note.alpha <= 0) return;
    blit(art, me.x + (me.face > 0 ? 4 : -9) * me.s, me.y - (me.shapes.side.bh + me.shapes.side.leg + 7) * me.s, me.s, now, null);
  } };
  try {
    await wait(650, g);
    layOver(me, sheen);
    props.add(note);
    await animate(5400, g, t => {
      glow = t;
      p.nod = 0.48 * Math.sin(2 * Math.PI * t) ** 2;
      note.alpha = Math.sin(Math.PI * clamp((t - 0.13) / 0.34, 0, 1)) ** 2;
    });
  } finally {
    props.delete(note);
    takeOff(me, sheen);
    p.nod = nod;
    me.target = target;
  }
}

export default {
  label: 'Pigeon dance',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.cooAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], courting)) { me.cooAt = clockNow(); return; }   // together from here
    await toYou(g);
  },
};
