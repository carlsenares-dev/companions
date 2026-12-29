// Going round with St. Nikolaus. In the Alps the two go from house to house together on St.
// Nicholas Eve: Nikolaus in front, Krampus behind him with his chains, his switches and his basket
// for the naughty ones. With Santa on screen (and free), now and then Krampus comes to walk his
// rounds behind him: Santa sets off along his surface and Krampus clatters along a few steps
// behind. Halfway Santa stops and looks back, wagging a finger (his crook, as St. Nikolaus), and
// Krampus freezes, hides his switches behind his back and looks up at the sky, whistling, until
// Santa walks on. At the end Santa laughs "Ho ho ho!" and Krampus rattles his chains. With no
// Santa about, he rattles his chains on his own.
//
// And when Santa's list finds someone evil on screen (nicelist.js tells onNaughty), Krampus comes
// for it, from wherever he is and whatever he's doing: over he goes, his own way, it trembles, he
// grabs it and flings it into his basket (it kicks in there, its red eyes glaring out), stomps off
// a little way and tips it out, and it tumbles out dizzy and good again (no longer evil).
//
// Both use only what every companion has (where it is, walking, its eyes, arms and size), and
// Santa's laugh when he has one. The meeting needs the host's hooks.playWith, and coming for the
// evil one hooks.takeAlong (runtime/index.js): it's busy hunting.

import { modeOf } from '../modes.js';
import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { during, env, wait, animate, lerp, clamp, rand, pick, easeOut } from '../core.js';
import { cast, setShape, pulse, fits, spotPoint } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { travelTo, arrive, baseOf } from '../travel.js';
import { gatherings } from '../activity.js';
import { can } from '../catalog.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import nicelist, { onNaughty } from './nicelist.js';
import { free } from './company.js';
import { shiver } from './scared.js';
import { holdAt } from './weapons.js';
import chainrattle, { shake, clank } from './chainrattle.js';
import { stuffIn, kicking, basketPoint } from './basketgrab.js';
import { leapTo } from './goatleap.js';
import { holding } from './footing.js';

const AGAIN = 3 * 60000;         // on his own, a round at most once in this long (ms), at normal activity
const GLARE = ['#FF3030', '#9E0000'];   // its glowing eyes (and bits of it kicking)
const GOOD = ['#FFFFFF', '#E6DCFF', '#FFE38A'];
const at = (ledge, x) => { const q = ledge.geom(); return q && { ledge, dx: x - q.x1, rest: 'stand' }; };

function meeting(K, S) {
  const s = S.s;
  const base = S.anchor && baseOf(S.anchor), q = base?.geom();
  if (!q || !fits(K, base)) return null;
  const gap = Math.ceil((K.shapes.side.bw + S.shapes.side.bw) / 2 + 11);
  // Santa sets off toward the side with more room, Krampus falls in behind him.
  const dir = q.x2 - S.x >= S.x - q.x1 ? 1 : -1, behind = S.x - dir * gap * s;
  if (behind < q.x1 + 8 * s || behind > q.x2 - 8 * s) return null;
  return canMakeRoom([K, S, { x: behind, y: S.y }], 14 * s) ? { base, q, dir, behind, gap } : null;
}

// ---------- the round ----------
// Santa (gS's) walks his round with Krampus (gK's) behind him.
export async function rounds(gK, gS) {
  const K = gK.me, S = gS.me, s = S.s, pK = K.pose, pS = S.pose;
  standHere(K); standHere(S);
  const place = meeting(K, S);
  if (!place) return;
  const { base, q, dir, behind, gap } = place;
  if (hooks.makeRoom?.([K, S, { x: behind, y: S.y }], 14 * s) === false) return;
  await travelTo(at(base, behind), gK);
  if (!K.anchor || baseOf(K.anchor) !== base) return;
  const len = clamp((dir > 0 ? q.x2 - S.x : S.x - q.x1) / s - 10, 0, 60);
  try {
    if (len >= 16) {
      setShape(S, 'side', 'side', dir); setShape(K, 'side', 'side', dir);
      await wait(350, gK);
      for (const leg of [0, 1]) {
        const sx = S.x + dir * (len / 2) * s, kx = sx - dir * gap * s;
        await Promise.all([travelTo(at(base, sx), gS, 'walk'), (async () => { await wait(260, gK); await travelTo(at(base, kx), gK, 'walk'); })()]);
        if (leg === 0) await lookBack(gK, gS, dir);
      }
    }
    // The end of the round: Santa laughs, Krampus rattles his chains.
    setShape(S, 'normal', 'front'); setShape(K, 'normal', 'front');
    await wait(260, gS);
    Object.assign(pS, { variant: S.design.body.variants?.laugh ? 'laugh' : null, eyes: 'closed' });
    const laugh = say(gS, 'Ho ho ho!', 1100).catch(() => {});
    await shake(gK, 700);
    pK.eyes = 'closed';
    await laugh;
    fx.heart((S.x + K.x) / 2, Math.min(S.y, K.y) - 19 * s, s);
    await wait(300, gK);
  } finally {
    Object.assign(pS, { variant: null, eyes: 'center', armR: 'side' });
    Object.assign(pK, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    setShape(S, 'normal', 'front'); setShape(K, 'normal', 'front');
  }
}

// Halfway: Santa turns round and wags a finger; Krampus, all innocence, switches behind his back,
// looks at the sky and whistles. Santa walks on, and Krampus grins at his back.
async function lookBack(gK, gS, dir) {
  const K = gK.me, S = gS.me, s = K.s, pK = K.pose, pS = S.pose;
  setShape(K, 'side', 'side', dir);
  await wait(200, gS);
  setShape(S, 'side', 'side', -dir);
  await wait(250, gS);
  pK.grip = 'rute';
  holdAt(K, -0.7, Math.PI + 0.7);                          // (behind his back, pointing down)
  pK.eyes = 'up';
  for (let k = 0; k < 3; k++) {
    pS.armR = k % 2 ? 'reach' : 'up';
    if (k < 2) fx.emit({ kind: 'sprite', art: pick(NOTES).map(([c, r]) => [c, r, '#FFFFFF']), x: K.x + dir * 6 * s, y: K.y - 8 * s,
      vx: dir * rand(1, 4) * s, vy: -rand(4, 7) * s, life: 800, scale: Math.max(1, Math.round(s * 0.55)) });
    await wait(300, gS);
  }
  pS.armR = 'side';
  await wait(300, gS);
  setShape(S, 'side', 'side', dir);
  await wait(250, gS);
  Object.assign(pK, { grip: null, wrist: 0, armR: 'side', eyes: 'closed' });
  pulse(K, 'sideSquash');
  await wait(300, gK);
  pK.eyes = 'center';
}

// ---------- the naughty one ----------
// The evil one (gE's) as something for Krampus to grab and fling (stuffIn): its middle, its size, how it shows.
function grabbed(E, K) {
  const mid = () => (E.shape.bh + E.shape.leg) * E.s / 2;
  Object.assign(E, { anchor: null, moving: true, rotAround: 'center' });
  holding(E, K);
  return {
    get x() { return E.x; }, set x(v) { E.x = v; },
    get y() { return E.y - mid(); }, set y(v) { E.y = v + mid(); },
    get s() { return E.s; }, set s(v) { E.s = v; },
    get alpha() { return E.alpha; }, set alpha(v) { E.alpha = v; },
    get rot() { return E.rot; }, set rot(v) { E.rot = v; },
  };
}

// Its red eyes glaring out of the top of his basket, blinking now and then.
function glareProp(K) {
  const glare = { kind: 'glare', owner: K, alpha: 1 };
  glare.drawFront = now => {
    if (K.alpha < 0.5 || Math.floor(now / 140) % 13 === 0) return;     // (a blink)
    const b = basketPoint(K), s = K.s;
    env.ctx.fillStyle = GLARE[0];
    for (const dx of [-2, 1]) env.ctx.fillRect(Math.round(b.x + dx * s), Math.round(b.y - 1.5 * s), s, s);
  };
  props.add(glare);
  return glare;
}

const carrying = new WeakSet();

function approach(K, E, base = E.anchor && baseOf(E.anchor), q = base?.geom()) {
  const s = K.s;
  const side = Math.sign(K.x - E.x) || 1, gap = Math.ceil((K.shapes.side.bw + E.shapes.normal.bw) / 2 + 2);
  const x = q && fits(K, base) ? [side, -side].map(k => E.x + k * gap * s).find(c => c > q.x1 + 8 * s && c < q.x2 - 8 * s) : undefined;
  const same = K.anchor && baseOf(K.anchor) === base, apart = Math.abs(K.x - E.x) / (gap * s);
  return { x, same, moves: x !== undefined && (!same || apart < 0.7 || apart > 1.5) };
}

// Krampus (gK's) comes for the evil one (gE's), puts it in his basket and tips it out good again.
export async function carryOff(gK, gE) {
  const K = gK.me, E = gE.me, s = K.s, pK = K.pose, pE = E.pose;
  carrying.add(K);
  let glare = null;
  try {
    standHere(K); standHere(E);
    const base = E.anchor && baseOf(E.anchor), q = base?.geom();
    // He's seen it: a glare and a rattle of his chain; it sees him.
    setShape(K, 'normal', 'front');
    pK.eyes = E.x < K.x ? 'left' : 'right';
    pE.eyes = K.x < E.x ? 'left' : 'right';
    await shake(gK, 420);
    const { x, same, moves } = approach(K, E, base, q);
    if (x === undefined) { await shake(gK, 500); return; }      // (no getting to it: he rattles at it from here)
    // Over he comes (unless he's right by it), his own way: on the same surface in one big leap,
    // over anyone in the way.
    if (moves) {
      if (hooks.makeRoom?.([K, E, { x, y: E.y }], 14 * s) === false) return;
      const spot = at(base, x);
      if (same && Math.abs(x - K.x) > 30 * s && can(K, 'goatleap')) {
        Object.assign(K, { anchor: null, moving: true, dest: spot });   // (on his way: the runtime leaves him be)
        await leapTo(gK, () => spotPoint(K, spot), { high: 22 });
        arrive(K, spot);
      } else await travelTo(spot, gK);
    }
    if (!K.anchor || baseOf(K.anchor) !== base || E.alpha < 0.5) return;
    // Caught: it trembles.
    const dir = Math.sign(E.x - K.x) || 1;
    setShape(K, 'side', 'side', dir);
    setShape(E, 'normal', 'front');
    pE.eyes = dir > 0 ? 'left' : 'right';
    await Promise.all([shiver(gE, 800), wait(800, gK)]);
    // Into the basket with it! It kicks in there, its red eyes glaring out.
    if (!(await stuffIn(gK, grabbed(E, K), dir, { spin: -dir }))) return;
    E.evil = null;                                           // (in there it can't go after anyone)
    glare = glareProp(K);
    await kicking(gK, 900, GLARE);
    // Off he stomps with it, a little way.
    const g0 = base.geom();
    if (g0) {
      const x1 = clamp(K.x + dir * rand(20, 30) * s, g0.x1 + 12 * s, g0.x2 - 12 * s);
      if (Math.abs(x1 - K.x) > 4 * s) await travelTo(at(base, x1), gK, 'walk');
    }
    // He tips it out: out it tumbles, good again.
    setShape(K, 'normal', 'front');
    await wait(250, gK);
    const g1 = base.geom();
    if (!g1) return;
    props.delete(glare); glare = null;
    const from = basketPoint(K), lx = clamp(from.x - 12 * s, g1.x1 + 8 * s, g1.x2 - 8 * s);
    const land = at(base, lx), s1 = K.s, sA = E.s;
    E.alpha = 1;
    K.rotAround = 'feet';
    await animate(520, gK, t => {
      K.rot = -0.12 * Math.sin(Math.PI * t);
      const k = easeOut(t), y1 = (base.geom() || g1).y;
      E.x = lerp(from.x, lx, k); E.y = lerp(from.y, y1, t) - 4 * 10 * s * t * (1 - t);
      E.s = Math.max(1, Math.round(lerp(sA, s1, t)));
      E.rot = -Math.PI * 2 * t;
    });
    K.rot = 0;
    Object.assign(E, { rot: 0, rotAround: 'feet', moving: false });
    arrive(E, land);
    pulse(E, 'squash');
    // Dizzy, then itself again (a little sheepish), and Krampus is pleased with his night's work.
    const top = E.y - (E.shape.bh + E.shape.leg) * E.s;
    for (let k = 0; k < 3; k++) fx.star(E.x + (k - 1) * 4 * s, top - rand(1, 3) * s, 600 + k * 150);
    pE.eyes = 'closed';
    clank(K, { notes: 1, links: 3 });
    await wait(700, gE);
    fx.burst(E.x, top + 3 * s, s, GOOD, 12, 8, 0, 500);
    fx.heart(E.x, top - 2 * s, s);
    pE.eyes = 'down';
    pK.eyes = 'closed';
    await wait(900, gK);
  } finally {
    carrying.delete(K);
    if (glare) props.delete(glare);
    K.rot = 0;
    Object.assign(pK, { eyes: 'center', armR: 'side' });
    pE.eyes = 'center';
  }
}

// Santa checks his list with the evil one (gE's) about, and Krampus answers it, as the runtime has
// him do through onNaughty and hooks.takeAlong (the gallery shows it this way).
export async function answerList(gK, gS, gE) {
  let answer = null;
  const tell = (santa, evil) => {
    if (santa !== gS.me || evil !== gE.me || answer) return;
    answer = carryOff(gK, gE);
    answer.catch(() => {});
  };
  onNaughty.add(tell);
  try { await during(gS, 'nicelist', () => nicelist.idle(gS)); } finally { onNaughty.delete(tell); }
  await answer;
}

// Santa's list found someone evil: Krampus (on screen, himself and awake) comes for it, unless
// he's at it already.
onNaughty.add((santa, evil) => {
  const K = cast.find(o => o.design.id === 'krampus');
  if (!K || K === evil || K.evil || K.alpha < 0.5 || carrying.has(K) || !can(K, 'rounds')) return;
  if (modeOf(K)) {
    const { x, moves } = approach(K, evil);
    if (moves && !canMakeRoom([K, evil, { x, y: evil.y }], 14 * K.s)) return;
  }
  hooks.takeAlong?.(K, [evil], ([gK, gE]) => carryOff(gK, gE), { what: { id: 'rounds', by: santa, size: 'big', turn: true } });
});

export default {
  label: 'Joins Santa',
  size: 'medium',
  // Who it does this with (Show me brings one on screen when none is: runtime/showme.js).
  roomForPair: meeting,
  partners: ['santa'],
  async idle(g) {
    // On his own a round only now and then (and less often, or never, as the screen's pace for
    // getting together says); asked to (the preview's test button), he always looks for Santa.
    const me = g.me, due = !me.idle || clockNow() - (me.roundsAt ?? -Infinity) > AGAIN * gatherings().wait;
    const santa = due && !me.evil && cast.find(o => o.design.id === 'santa' && free(me, o));
    if (santa && (!modeOf(me) || meeting(me, santa)) && hooks.playWith?.(me, [santa], ([gK, gS]) => rounds(gK, gS))) { me.roundsAt = clockNow(); return; }
    await during(g, 'chainrattle', () => chainrattle.idle(g));
  },
};
