// Medusa avoids mirrors. Perseus only ever looked at her in his polished shield, and in later tales
// her own reflection is the one thing she must never see. With Athena on screen and free (her
// shield, the aegis, bears the Gorgon's head), Athena comes over to face her and, most often, holds
// up her polished shield: a glint runs across it, and Medusa catches sight of herself. Her snakes
// rear up, "Eek!", and she covers her eyes and trembles until Athena lowers it and walks off with a
// toss of the head; then Medusa peeks out from behind one hand and slithers away. Other times the
// two only glare at each other and turn their backs, Medusa with a look back (rivals.js).
//
// Alone, she checks her snakes in a little bronze hand mirror with her eyes shut tight while they
// preen in it, and then peeks: eek, and the mirror is gone.
//
// Playing with Athena needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, a pose); Athena's shield goes up as her side view's "guard"
// look, if she has one, else her arm does.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, chance, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse, pointOf, handPoint } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { say } from '../speech.js';
import { holdAt, carryAngle, gripAngle, fist, along } from './weapons.js';
import { faceOff, glare } from './rivals.js';
import { hiss } from './snakehair.js';

const AGAIN = 120000;           // on her own, at most one meeting with Athena in this long (ms)
const SHINE = ['#FFFFFF', '#FFF8DC'];
// The hand mirror held up behind her head for her snakes, and before her own face: her arm's turn
// and the mirror's lean (as weapons.js holdAt).
const BEHIND = [-2.4, -0.7], BEFORE = [1.9, 0.6];
const GLASS = 4;                // from her fist to the middle of the glass (its pixels)

// Free to play: on screen, standing somewhere, not busy.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && !o.moving && !o.held && !o.sleeping && !o.atHome && !o.dancing;
// A spot on a surface at x, kept off its ends.
const at = (ledge, x, s) => { const q = ledge.geom(); return q && { ledge, dx: clamp(x, q.x1 + 9 * s, q.x2 - 9 * s) - q.x1, rest: 'stand' }; };

// A polished glint sweeping across a round surface `r` of its owner's pixels wide at point(), and
// in it, for a moment, two little golden eyes: her own, looking back at her.
function glint(owner, point, r = 2) {
  const prop = { kind: 'glint', owner, alpha: 1, t: 0, eyes: 0 };
  prop.drawFront = () => {
    const ctx = env.ctx, s = owner.s, q = point(), k = Math.round(lerp(-r - 1, r + 1, prop.t));
    for (let d = -r; d <= r; d++) {
      const c = k + d, row = -d;
      if (Math.abs(c) > r || Math.abs(row) > r) continue;
      ctx.fillStyle = SHINE[Math.abs(d) % 2];
      ctx.fillRect(Math.round(q.x + (c - 0.5) * s), Math.round(q.y + (row - 0.5) * s), s, s);
    }
    if (prop.eyes > 0) {
      ctx.globalAlpha = prop.eyes; ctx.fillStyle = '#FFE14A';
      for (const c of [-1, 1]) ctx.fillRect(Math.round(q.x + (c - 0.5) * s), Math.round(q.y - 0.5 * s), s, s);
      ctx.globalAlpha = 1;
    }
  };
  props.add(prop);
  return prop;
}

// Where Athena's shield is when she holds it up (her side view's "guard" look: in front of her
// chest), else her hand.
function shieldOf(A) {
  const art = A.design.body.side?.art;
  return art && A.design.body.side.variants?.guard ? pointOf(A, [art[0].length * 0.7, art.length * 0.77]) : handPoint(A, 'R');
}

// Athena holds up her polished shield, and Medusa sees herself in it.
export async function shieldUp(gM, gA) {
  const M = gM.me, A = gA.me, s = M.s, pM = M.pose, pA = A.pose;
  const side = await faceOff(gM, gA);
  if (!side) return;
  const guard = !!A.design.body.side?.variants?.guard;
  let shine = null;
  try {
    // Up goes the shield, and a glint runs across it...
    if (guard) pA.variant = 'guard'; else pA.armR = 'up';
    pulse(A, 'sideSquash');
    await wait(350, gA);
    shine = glint(A, () => shieldOf(A));
    await animate(420, gM, t => { shine.t = t; });
    // ...and there she is, looking back at herself.
    shine.t = 0.5;
    await animate(300, gM, t => { shine.eyes = t; });
    pM.eyes = 'wide';
    await wait(250, gM);
    // Eek! Her snakes rear up, and she hides her eyes.
    const eek = say(gM, 'Eek!', 1100);
    eek.catch(() => {});
    await hiss(gM, 320);
    props.delete(shine); shine = null;
    setShape(M, 'normal', 'front');
    Object.assign(pM, { variant: 'cover', armL: 'none', armR: 'none' });
    M.rotAround = 'feet';
    await animate(1300, gM, t => { M.rot = 0.04 * Math.sin(t * 38); });
    M.rot = 0;
    await eek;
    // Athena lowers her shield, and off she goes with a toss of the head.
    if (guard) pA.variant = null; else pA.armR = 'side';
    setShape(A, 'side', 'side', side);
    fx.puff(A.x + side * 3 * s, A.y - 12 * s, s * 0.5);
    const base = A.anchor && baseOf(A.anchor);
    const off = base ? travelTo(at(base, A.x + side * 12 * s, s), gA, 'walk') : Promise.resolve();
    off.catch(() => {});
    await wait(500, gM);
    // Medusa peeks out from behind one hand: the coast is clear.
    Object.assign(pM, { variant: 'coverpeek', armR: 'side' });
    await wait(700, gM);
    pM.variant = null; pM.armL = 'side';
    fx.puff(M.x - side * 4 * s, M.y - 12 * s, s * 0.5);
    await off;
    // And off she slithers the other way, with a look back.
    const mine = M.anchor && baseOf(M.anchor);
    if (mine) await travelTo(at(mine, M.x - side * 8 * s, s), gM, 'walk');
    setShape(M, 'side', 'side', side);
    await wait(400, gM);
  } finally {
    if (shine) props.delete(shine);
    Object.assign(pM, { variant: null, armL: 'side', armR: 'side', eyes: 'center' });
    if (pA.variant === 'guard') pA.variant = null;
    M.rot = 0;
  }
  setShape(M, 'normal', 'front');
  setShape(A, 'normal', 'front');
}

// Alone: she holds a hand mirror up behind her head for her snakes, who preen in it; then she
// brings it round to have a look herself, and eek.
async function handMirror(g) {
  const me = g.me, p = me.pose, s = me.s, dir = chance(0.5) ? 1 : -1;
  setShape(me, 'side', 'side', dir);
  await wait(220, g);
  const a0 = carryAngle(me), glass = () => along(me, fist(me), gripAngle(me), GLASS);
  try {
    // Up goes the mirror, behind her head where only her snakes can see it.
    fx.star(me.x - dir * 4 * s, me.y - 10 * s, 380);
    p.grip = 'mirror';
    await animate(460, g, t => holdAt(me, lerp(0, BEHIND[0], easeOut(t)), lerp(a0, BEHIND[1], easeOut(t))));
    // Her snakes preen in it, tongues flicking, pleased with themselves.
    p.variant = 'preen';
    fx.star(glass().x, glass().y, 420);
    await wait(500, g);
    me.rotAround = 'feet';
    await animate(900, g, t => { me.rot = Math.sin(t * Math.PI * 2) * 0.05; });
    me.rot = 0;
    fx.heart(glass().x, glass().y - 2 * s, s);
    await wait(600, g);
    // Curious, she brings it round to have a look herself...
    p.variant = null;
    p.eyes = dir > 0 ? 'right' : 'left';
    await animate(420, g, t => holdAt(me, lerp(BEHIND[0], BEFORE[0], easeInOut(t)), lerp(BEHIND[1], BEFORE[1], easeInOut(t))));
    await wait(200, g);
    // ...eek! The mirror's gone in a twinkle, and her eyes are covered.
    p.variant = 'hiss';
    p.eyes = 'wide';
    pulse(me, 'stretch');
    const eek = say(g, 'Eek!', 900);
    eek.catch(() => {});
    await wait(250, g);
    fx.star(glass().x, glass().y, 380);
    Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
    setShape(me, 'normal', 'front');
    Object.assign(p, { variant: 'cover', armL: 'none', armR: 'none' });
    await eek;
    await wait(300, g);
    p.variant = 'coverpeek'; p.armR = 'side';
    await wait(600, g);
    p.variant = null; p.armL = 'side';
    fx.puff(me.x + 4 * s, me.y - 12 * s, s * 0.5);            // phew
    await wait(300, g);
  } finally {
    Object.assign(p, { grip: null, wrist: 0, variant: null, armL: 'side', armR: 'side', eyes: 'center' });
    me.rot = 0;
  }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'Fears mirrors',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me, athena = cast.find(o => o.design.id === 'athena' && free(me, o));
    if (!me.anchor || me.anchor.rest === 'lean') return;
    // (On her own, not too often; asked to, any time.)
    const due = !me.idle || clockNow() - (me.mirrorAt ?? -Infinity) > AGAIN;
    if (athena && due && hooks.playWith?.(me, [athena], ([gM, gA]) => (chance(0.65) ? shieldUp(gM, gA) : glare(gM, gA)))) { me.mirrorAt = clockNow(); return; }   // together from here
    standHere(me);
    await handMirror(g);
  },
};
