// Raiding the bin (the raccoon): with Binny about and free, it tiptoes over, has a quick look round,
// hops up onto Binny's rim (Binny opens wide, eyes wide) and dives in head first. Binny rocks and
// rattles while out it all comes, flying over the rim: crumpled paper, an apple core, a fish bone.
// Then up it pops, a banana peel on its head, very pleased with itself, and hops down. Binny looks
// at the mess. With no Binny about, it raids a trash can of its own (trashcan.js) the same way.
//
// raid() is the raid itself, with both run tokens (the raccoon's first), for the gallery.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, lerp, rand, chance, easeInOut, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { hopTo, travelTo } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { friendNow } from './bitride.js';
import { holding } from './footing.js';
import { canMeet, comeBeside } from './gatherflowers.js';
import { roomBeside } from './roombeside.js';
import { mouthOf, paperBall, CRUMPLE, PAPER_BITS } from './burp.js';
import { APPLE } from './snack.js';
import { peelOn } from './bananapeel.js';
import { canProp, rimOf, clatter, rattle, lidOff, lidOn } from './trashcan.js';
import { turnTo } from './jump.js';
import { roomierSide, nowhereToPut, tight } from './endsof.js';

const AGAIN = 3 * 60000;         // a raid on Binny at most once in this long (ms), at normal activity
const BONE = [[-2, -1, '#E9E4D8'], [-1, -1, '#E9E4D8'], [0, -1, '#E9E4D8'], [1, -1, '#E9E4D8'], [-1, -2, '#E9E4D8'], [0, -2, '#E9E4D8'],
  [-1, 0, '#E9E4D8'], [0, 0, '#E9E4D8'], [2, -2, '#D9D2C2'], [2, 0, '#D9D2C2'], [3, -1, '#D9D2C2'], [-3, -2, '#D9D2C2'], [-3, 0, '#D9D2C2']];
const TRASH = [null, null, 'core', null, 'bone'];   // what flies out, in turn (null: crumpled paper)

// Out it flies, from the rim (x, y), over to land on the ground beside it (side), and lies there.
function toss(me, from, ground, side, kind) {
  const art = kind === 'core' ? APPLE[3] : kind === 'bone' ? BONE : CRUMPLE;
  const ball = paperBall(me, from.x, from.y, art), x1 = from.x + side * rand(9, 16) * me.s, t0 = clockNow(), ms = rand(520, 700);
  ball.draw = now => {
    const t = Math.min(1, (now - t0) / ms), ctx = env.ctx, keep = ctx.globalAlpha;
    ball.x = lerp(from.x, x1, t); ball.y = lerp(from.y, ground(), t) - 10 * me.s * Math.sin(Math.PI * t);
    ctx.globalAlpha = keep * ball.alpha;
    blit(art, ball.x, ball.y, me.s, now, null);
    ctx.globalAlpha = keep;
  };
  props.add(ball);
  return ball;
}

// The raid on a bin: `bin` has top() (where it goes in), open(on) and rock(t), its ground and
// the friend that it is, if it's one.
async function rummage(g, bin) {
  const me = g.me, p = me.pose, s = me.s, mess = [];
  // A look round: nobody watching?
  for (const e of ['left', 'right']) { p.eyes = e; await wait(300, g); }
  p.eyes = 'center';
  // Up onto the rim, and in it dives, head first.
  setShape(me, 'normal', 'front');
  bin.open(true);
  me.anchor = null; me.moving = true;
  if (bin.friend) holding(me, bin.friend);
  await hopTo(() => bin.top(), g);
  p.eyes = 'down';
  await animate(380, g, t => { const q = bin.top(); me.x = q.x; me.y = q.y; me.sink = easeInOut(t); });
  me.alpha = 0;
  // Rummage, rummage: the bin rocks, and out it all comes.
  for (let k = 0; k < TRASH.length; k++) {
    await animate(260, g, t => bin.rock(t));
    const q = bin.top();
    mess.push(toss(me, { x: q.x, y: q.y - s }, bin.ground, k % 2 ? 1 : -1, TRASH[k]));
    fx.burst(q.x, q.y, s, PAPER_BITS, 3, 6, 20, 240);
  }
  bin.rock(1);
  await wait(200, g);
  // Up it pops, a banana peel on its head.
  Object.assign(me, { alpha: 1, sink: 1 });
  const peel = peelOn(me, 7000);
  Object.assign(peel, { owner: null, me });           // (it keeps wearing it after the raid)
  await animate(300, g, t => { const q = bin.top(); me.x = q.x; me.y = q.y; me.sink = 1 - 0.6 * easeOut(t); });
  p.eyes = 'closed';
  fx.heart(me.x, me.y - 12 * s, s);
  await wait(500, g);
  p.eyes = 'center';
  return { mess, peel };
}

// Hops down from the bin onto `spot`, and the mess fades away after a while.
async function hopDown(g, spot, mess) {
  const me = g.me;
  await animate(160, g, t => { me.sink = 0.4 * (1 - t); });
  me.sink = 0;
  await travelTo(spot, g, 'hop');
  await wait(900, g);
  await animate(400, g, t => { for (const m of mess) m.alpha = 1 - t; });
  for (const m of mess) props.delete(m);
}

// The raid on Binny, with both run tokens (the raccoon's first).
export async function raid(gR, gB) {
  const R = gR.me, B = gB.me, s = R.s;
  const side = await comeBeside(gR, gB, Math.ceil((R.shapes.normal.bw + B.shapes.normal.bw) / 2) + 3);
  if (!side) return;
  const back = { ledge: R.anchor.ledge, dx: R.anchor.dx, rest: 'stand' };
  turnTo(R, -side);
  try {
    const bin = {
      friend: B,
      top: () => mouthOf(B),
      ground: () => B.y,
      open: on => { B.pose.variant = on ? 'open' : null; B.pose.eyes = on ? 'wide' : 'center'; },
      rock: t => { B.rotAround = 'feet'; B.rot = t >= 1 ? 0 : 0.1 * Math.sin(t * Math.PI * 2); },
    };
    const { mess } = await rummage(gR, bin);
    bin.open(false);
    const down = hopDown(gR, back, mess);
    down.catch(() => {});
    // Binny looks at the mess, and at the raccoon.
    B.pose.eyes = side > 0 ? 'left' : 'right';
    await wait(500, gB);
    await say(gB, '?', 900);
    await down;
  } finally {
    Object.assign(B, { rot: 0, rotAround: 'feet' });
    Object.assign(B.pose, { variant: null, eyes: 'center' });
    Object.assign(R, { sink: 0, alpha: 1 });
  }
}

// The raid on a trash can of its own, put down beside it.
async function ownCan(g) {
  const me = g.me, s = me.s, room = roomBeside(me, 15, { gap: 1 });
  if (!room) { await lookAround(g); return; }
  const back = { ledge: me.anchor.ledge, dx: me.anchor.dx, rest: 'stand' };
  const can = canProp(me, room.ledge, room.x);
  can.alpha = 0;
  try {
    await clatter(g, can);
    turnTo(me, room.side);
    await lidOff(g, can, room.side);
    const bin = {
      top: () => rimOf(can),
      ground: () => can.y,
      open: () => {},
      rock: t => { can.tip = t >= 1 ? 0 : 0.1 * Math.sin(t * Math.PI * 2); },
    };
    const { mess } = await rummage(g, bin);
    await hopDown(g, back, mess);
    await lidOn(g, can);
    await clatter(g, can, false);
  } finally {
    props.delete(can);
    Object.assign(me, { sink: 0, alpha: 1 });
  }
}

const roomForPair = (me, binny) => canMeet(me, binny, Math.ceil((me.shapes.normal.bw + binny.shapes.normal.bw) / 2) + 3, false);

// It eases the lid aside, turns one apple core from paw to paw, takes a bite and shuts the can.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  if (nowhereToPut(me) || tight(me, 12)) return lookAround(g);
  const dir = roomierSide(me), near = dir > 0 ? 'armR' : 'armL', far = dir > 0 ? 'armL' : 'armR';
  const apple = APPLE[3].map(([c, r, color]) => [c, r, r === -2 || r === -3 ? '#CC914B' : color]);
  const core = paperBall(me, 0, 0, apple);
  core.drawFront = core.draw;
  delete core.draw;
  core.alpha = 0;
  props.add(core);
  const can = canProp(me, null, me.x, { small: true });
  can.alpha = 0;
  const lid = k => { can.lid.dx = dir * Math.round(3 * k); can.lid.dy = -Math.round(3 * k); };
  const hold = (x, up) => {
    core.x = me.x + dir * Math.round(x) * me.s;
    core.y = me.y - Math.round(up) * me.s;
  };
  const look = d => { p.eyes = d * dir > 0 ? 'right' : 'left'; };
  const move = (ms, fn) => animate(ms, g, t => {
    can.x = me.x + dir * 8 * me.s;
    can.y = me.y;
    fn(easeInOut(t));
  });
  try {
    setShape(me, 'normal', 'front');
    p.armsFront = true;
    look(1);
    await move(900, k => { can.alpha = k; });
    await move(1300, k => { lid(k); p[near] = 2.4 * k; });
    p.eyes = 'down';
    await move(900, k => { p[near] = 2.4 - 1.2 * k; });
    hold(6, 0);
    core.alpha = 1;
    await move(1500, k => { hold(6, 5 * k); p[near] = 1.2 + 1.7 * k; });
    look(1);
    await move(1400, k => { hold(6 - 3 * k, 5 - 3 * Math.min(1, k * 1.6)); p[near] = 2.9 + 1.6 * k; });
    await move(850, () => hold(3, 2));
    await move(2000, k => {
      hold(3 - 6 * k, 2);
      p[far] = -1.5 * k;
      if (k < 0.3 || k > 0.7) look(k < 0.3 ? 1 : -1);
      else p.eyes = 'down';
    });
    await move(850, () => hold(-3, 2));
    p.eyes = 'down';
    await move(1100, k => hold(-3 + 3 * k, 2 - k));
    Object.assign(p, { eyes: 'closed', variant: 'munch' });
    await move(900, k => { hold(0, 1); core.alpha = 1 - k; });
    p.variant = null;
    look(1);
    await move(1500, k => { lid(1 - k); p[near] = (4.5 - 2 * Math.PI) * (1 - k); p[far] = -1.5 * (1 - k); });
    await move(900, k => { can.alpha = 1 - k; });
  } finally {
    props.delete(core);
    props.delete(can);
    Object.assign(p, { armL: 'side', armR: 'side', armsFront: false, variant: null, eyes: 'center' });
  }
}

export default {
  roomForPair,
  label: 'Robs Binny',
  size: ['small', 'big'],
  partners: ['recycle-bin'],
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.raidedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const binny = due && (await friendNow(g, 'recycle-bin'));
    if (binny && roomForPair(me, binny) && hooks.playWith?.(me, [binny], ([gR, gB]) => raid(gR, gB))) { me.raidedAt = clockNow(); return; }   // together from here
    if (!due && chance(0.5)) { await lookAround(g); return; }
    await ownCan(g);
  },
};
