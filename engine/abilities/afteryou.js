// After you (Gopher). One slice of cake, and two of it. "After you!" "No, after you!" The plate goes to and fro, a
// little faster every time, and they bow. Then each of them waits for the other. And waits. Both fall asleep standing
// up. The ground between them bulges, and up comes a third one with the plate on its head. It looks left, it looks
// right, it looks up. The clink of the empty plate wakes them, and each is glad that the other had it.
//
// With no room for two it looks round, and has the slice to itself.

import { may, env, tick, wait, animate, lerp, easeInOut, easeOut, isCurrent, rand } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { crumbs } from './burrow.js';
import { itsTurn } from './nowandthen.js';
import { backIn, bits, folkOf } from './gopherfolk.js';
import { sideFor } from './roomalong.js';

const APART = 28, MID = APART / 2;     // how far apart the two stand, and the middle between them (its pixels)
const NEAR = 4;                        // how far from the middle the plate is when it's in front of one of them
const INK = { r: '#E2374A', R: '#B7263A', p: '#FF9EC4', P: '#F07CAB', c: '#FFE3A6', C: '#F2C877', j: '#E2566B', w: '#F4F6FA', W: '#CBD3E0' };
// A slice of cake with a cherry, and its plate (its foot at (0, 0)).
const CAKE = sprite(`
...rr...
...rR...
.pppppp.
.PpPPpP.
.cccccc.
.jjjjjj.
.cccCCC.`, INK, -4, -8);
const PLATE = sprite(`
wwwwwwwwww
.WWWWWWWW.`, INK, -5, -1);
const CRUMBS = ['#FFE3A6', '#FF9EC4', '#F2C877'];

// The plate as a prop, `at` its place from its middle (its pixels), `up` over the ground; the cake on it sinks by
// `sunk` rows (into whoever is under it).
function plateProp(me) {
  const prop = { kind: 'cakeplate', owner: me, at: MID, up: 0, full: true, sunk: 0, size: 1, turn: 0, drawFront(now) {
    const s = me.s, x = me.x + prop.at * s, y = me.y - prop.up * s;
    if (prop.size <= 0) return;
    const ctx = env.ctx;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(prop.size, prop.size);
    if (prop.full) {
      ctx.save();
      if (prop.sunk) { ctx.beginPath(); ctx.rect(-10 * s, -20 * s, 20 * s, 19 * s); ctx.clip(); }
      drawTurned(CAKE, s / 2, prop.sunk * s, s, prop.turn * 0.6, null, now);
      ctx.restore();
    }
    drawTurned(PLATE, s / 2, 0, s, prop.turn, null, now);
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}
// Pushed over to `at` with a wobble.
const slide = (g, plate, at, ms) => { const from = plate.at; return animate(ms, g, t => { plate.at = lerp(from, at, easeInOut(t)); plate.turn = 0.12 * Math.sin(t * Math.PI * 3) * (1 - t); }); };
// A bow, as deep as `deep` (radians), toward `dir`.
const bow = (g, c, dir, deep, ms = 520) => animate(ms, g, t => { c.rot = dir * deep * Math.sin(Math.PI * t); });

export async function politely(g) {
  const me = g.me, s = me.s, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const side = sideFor(me, APART + 8);
  if (!side || !may(g, 'big')) { await onlyOne(g); return; }
  const folk = folkOf(g), plate = plateProp(me);
  plate.at = side * MID; plate.size = 0;
  try {
    // A slice of cake!
    setShape(me, 'side', 'side', side);
    p.eyes = 'wide';
    await animate(260, g, t => { plate.size = easeOut(t); });
    fx.star(me.x + side * MID * s, me.y - 12 * s, 600);
    await wait(420, g);
    // Two of it see that.
    const two = folk.add({ x: side * APART, view: -side, eyes: 'wide', on: false }), c = two.c, q = c.pose;
    folk.pop(two);
    await wait(360, g);
    // Both reach for it, and both take their hands back.
    p.armR = q.armR = 'forward';
    await animate(180, g, t => { me.rot = side * 0.12 * t; c.rot = -side * 0.12 * t; });
    await wait(200, g);
    p.armR = q.armR = 'side'; p.eyes = q.eyes = 'center';
    await animate(160, g, t => { me.rot = side * 0.12 * (1 - t); c.rot = -side * 0.12 * (1 - t); });
    await wait(160, g);
    const mine = side * (MID - NEAR), yours = side * (MID + NEAR);
    const push = async (who, dir, to, deep, ms) => { who.pose.armR = 'forward'; await Promise.all([slide(g, plate, to, ms * 0.7), bow(g, who, dir, deep, ms)]); who.pose.armR = 'side'; };
    const first = say(g, 'After you!', 650); first.catch(() => {});
    await push(me, side, yours, 0.22, 620);
    await first;
    const then = say(two.g, 'No, after you!', 700); then.catch(() => {});
    await push(c, -side, mine, 0.3, 620);
    await then;
    // To and fro, faster.
    for (const [who, dir, to, ms] of [[me, side, yours, 320], [c, -side, mine, 260], [me, side, yours, 210], [c, -side, side * MID, 230]]) await push(who, dir, to, 0.2, ms);
    // A last bow together, as deep as they can. Then it's the other one's turn, quite clearly.
    p.eyes = q.eyes = 'closed';
    await Promise.all([bow(g, me, side, 0.42, 760), bow(g, c, -side, 0.42, 760)]);
    p.eyes = q.eyes = 'center';
    await wait(480, g);
    p.blink = true; await wait(130, g); p.blink = false;
    await wait(380, g);
    q.blink = true; await wait(130, g); q.blink = false;
    await wait(320, g);
    // They wait so politely that they nod off.
    p.eyes = 'closed';
    await animate(700, g, t => { me.rot = side * 0.13 * easeInOut(t); if (t > 0.5) q.eyes = 'closed'; c.rot = -side * 0.13 * easeInOut(Math.max(0, t * 2 - 1)); });
    let next = clockNow(), k = 0, asleep = true;
    const sleep = (async () => {
      while (asleep) {
        await tick(g);
        const now = clockNow(), sway = 0.02 * Math.sin(now / 380);
        me.rot = side * (0.13 + sway); c.rot = -side * (0.13 + sway);
        if (now >= next) { next = now + 620; const w = k++ % 2 ? c : me; fx.zed(w.x, w.y - 14 * s, s); }
      }
    })();
    sleep.catch(() => {});
    await wait(950, g);
    // Between them the ground bulges, and up comes the plate, on somebody's head.
    const third = folk.add({ x: side * MID, on: false });
    crumbs(me.x + side * MID * s, me.y, s, 8, 0.7);
    plate.up = 1;
    let up = true;
    const ride = (async () => { while (up) { await tick(g); plate.up = Math.max(1, (1 - third.c.sink) * 13 - 0.5); } })();
    ride.catch(() => {});
    await folk.up(g, third, { to: 0.42, ms: 420 });
    for (const [eyes, ms] of [['left', 340], ['right', 340], ['up', 420]]) { third.c.pose.eyes = eyes; await wait(ms, g); }
    // Gone. Only the plate is left, and it clinks.
    third.c.pose.eyes = 'closed';
    await animate(260, g, t => { plate.sunk = 9 * t * t; });
    plate.full = false;
    bits(me.x + side * MID * s, me.y - 12 * s, s, CRUMBS, 9);
    for (let i = 0; i < 2; i++) await animate(150, g, t => { third.up = 0.8 * Math.sin(Math.PI * t); });
    up = false;
    const from = plate.up;
    await Promise.all([folk.down(g, third, 150), animate(260, g, t => { plate.up = from * (1 - t * t); })]);
    asleep = false;
    await sleep;
    p.eyes = q.eyes = 'wide';
    for (let i = 0; i < 2; i++) fx.star(me.x + side * (MID - 4 + i * 8) * s, me.y - 3 * s, 360 + i * 120);
    pulse(me, 'sideSquash'); pulse(c, 'sideSquash');
    await animate(420, g, t => { me.rot = c.rot = 0; plate.turn = 0.25 * Math.sin(t * Math.PI * 6) * (1 - t); });
    // An empty plate. They look at it, and at each other. The other one had it!
    p.eyes = q.eyes = 'down';
    await wait(480, g);
    p.eyes = q.eyes = 'center';
    await wait(320, g);
    p.eyes = q.eyes = 'closed';
    fx.heart(me.x, me.y - 14 * s, s);
    const glad = say(two.g, 'Enjoyed it?', 700); glad.catch(() => {});
    await Promise.all([bow(g, me, side, 0.25, 800), bow(g, c, -side, 0.25, 800)]);
    await glad;
    p.eyes = 'center';
    await animate(180, g, t => { plate.size = 1 - t; });
    fx.heart(c.x, me.y - 14 * s, s);
    await backIn(g, two, folk);
    p.eyes = 'closed';
    await wait(300, g);
  } finally {
    folk.done();
    props.delete(plate);
    if (isCurrent(g)) { me.rot = 0; Object.assign(p, { eyes: 'center', armR: 'side', blink: false }); setShape(me, 'normal', 'front'); }
  }
  await wait(220, g);
}

// There's only room for one, so nobody is asked.
async function onlyOne(g) {
  const me = g.me, s = me.s, p = me.pose, plate = plateProp(me);
  Object.assign(plate, { at: 0, up: 1, size: 0 });
  try {
    setShape(me, 'normal', 'front');
    p.armL = p.armR = 'hold';
    await animate(240, g, t => { plate.size = easeOut(t); });
    p.eyes = 'down';
    await wait(700, g);
    for (const eyes of ['left', 'right']) { p.eyes = eyes; await wait(420, g); }
    p.eyes = 'closed';
    await animate(420, g, t => { plate.sunk = 4 * t; });
    bits(me.x, me.y - 6 * s, s, CRUMBS, 8);
    await animate(700, g, t => { me.jump = 0.7 * s * Math.abs(Math.sin(t * 9)); plate.sunk = 4 + 5 * t; });
    plate.full = false; me.jump = 0;
    fx.heart(me.x + rand(-2, 2) * s, me.y - 14 * s, s);
    await wait(700, g);
    await animate(200, g, t => { plate.size = 1 - t; });
  } finally {
    props.delete(plate);
    if (isCurrent(g)) { me.jump = 0; Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' }); }
  }
  await wait(200, g);
}

export default {
  label: 'After you!',
  size: 'small',
  async idle(g) {
    if (itsTurn(g.me, 'cake', 8, 16)) await politely(g);
  },
};
