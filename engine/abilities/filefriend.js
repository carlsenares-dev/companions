// Everything has its place (Foldi), a friend too. It opens up beside them, they hop in and are gone, it shuts, and a
// divider comes up with their letter on it. Very tidy. Then it bumps, on the left, on the right. It opens up again,
// and there they are, with a lampshade on their head, and hop out.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (a hop, its eyes).
// filed() is the scene with both run tokens (its own first). With nobody about it tidies away the nearest thing it
// can find, itself: it folds up, smaller and smaller, until only a bit of it lies there. Then a hand comes out.

import { env, wait, animate, chance, clockNow, lerp, isCurrent } from '../core.js';
import { setShape, pulse, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { canWrite, glyph } from '../pixelfont.js';
import * as fx from '../particles.js';
import { friendNear, nextTo } from './gentlefive.js';
import { standIn } from './standin.js';
import { SHADE_OFF, edgeOf, insideProp, openUp, shut, bump, paper } from './folderparts.js';
import { asLongAs, holding, placeOn } from './footing.js';

const AGAIN = 3 * 60000;                               // a friend at most once in this long (ms), at normal activity
const PAPER = '#FFF6E0', INK = '#4A4038';

// A divider with a letter on it, `w` wide, from the middle of its lower edge: a colored rim, and 7 rows of paper.
export function divider(letter, color = '#D9534A', w = 9) {
  const rows = glyph(canWrite(letter) ? letter : '?'), dx = Math.floor(rows[0].length / 2), half = Math.floor(w / 2), cols = [...Array(w).keys()].map(c => c - half);
  return [...cols.filter(c => Math.abs(c) < half).map(c => [c, -8, color]), ...[1, 2, 3, 4, 5, 6, 7].flatMap(r => cols.map(c => [c, -r, PAPER])),
    ...rows.flatMap((row, r) => [...row].flatMap((bit, c) => (bit === '#' ? [[c - dx, r - 6, INK]] : [])))];
}

// How far a friend has to go down to be all gone, hat and all (me.sink: 1 is its body and legs).
const wholeOf = F => (F.rig ? -F.rig.hatTop : F.shape.bh + F.shape.leg + 6) / (F.shape.bh + F.shape.leg) + 0.05;

export async function filed(gs) {
  let [g, gF] = gs;
  const me = g.me, F = gF.me, p = me.pose, f = F.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  let card = null, hat = null, out = false;
  const tab = { up: 0 }, shade = { on: null };
  // Over the opening: where they go in and come out.
  const mouth = () => { const e = edgeOf(me); return { x: e.x, y: e.y }; };
  const inside = () => { const q = mouth(); F.x = q.x; F.y = q.y; };
  try {
    p.eyes = F.x > me.x ? 'right' : 'left';
    await wait(300, g);
    if (!(await nextTo(g, F))) return;
    setShape(me, 'normal', 'front');
    const there = Math.sign(F.x - me.x) || 1;
    p.eyes = there > 0 ? 'right' : 'left'; f.eyes = there > 0 ? 'left' : 'right';
    await wait(250, g);
    openUp(me);
    p.armL = p.armR = 'hold';
    await wait(450, g);
    // In they go.
    f.eyes = 'wide';
    const back = placeOn(baseOf(F.anchor), F.x, F.y);              // (where they stood)
    F.moving = true;
    // (It's over for both when somebody else puts them somewhere. As long as they're down in it, they go where it goes.)
    const held = holding(F, me);
    [g, gF] = asLongAs([g, gF], () => { if (held() && F.sink > 0) inside(); return out || held(); });
    pulse(F, 'squash');
    await wait(140, gF);
    const high = 9 * s, s0 = F.s, sIn = Math.max(1, Math.min(F.s, Math.floor(12 * s / F.shapes.normal.bw) || 1));
    await animate(480, gF, t => { const a = back(), q = mouth(); F.x = lerp(a.x, q.x, t); F.y = lerp(a.y, q.y, t) - 4 * high * t * (1 - t); F.s = t > 0.5 ? Math.max(sIn, s0 - 1) : s0; });
    const whole = wholeOf(F);
    await animate(200, gF, t => { F.sink = whole * t * t; });
    F.alpha = 0;
    for (let k = 0; k < 3; k++) paper(me, 0.8);
    pulse(me, 'squash');
    await wait(200, g);
    shut(me);
    p.armL = p.armR = 'side'; p.eyes = 'closed';
    await wait(200, g);
    // Under which letter? Theirs.
    const px = divider([...F.design.name][0].toUpperCase());
    card = insideProp(me, at => { if (tab.up > 0) at(px, 1, tab.up * 8 - 8); });
    await animate(220, g, t => { tab.up = t; });
    p.eyes = 'up';
    await wait(600, g);
    p.eyes = 'closed';
    for (const arm of ['up', 'hold', 'up', 'hold']) { p.armR = arm; await wait(110, g); }       // (a pat)
    p.armR = 'side';
    await wait(550, g);
    // It bumps.
    p.eyes = 'wide';
    for (const [dir, rest] of [[1, 420], [-1, 330], [1, 120], [-1, 120], [1, 160]]) { p.eyes = dir > 0 ? 'right' : 'left'; await bump(g, dir); await wait(rest, g); }
    p.eyes = 'wide';
    await animate(120, g, t => { tab.up = 1 - t; });
    openUp(me);
    // Up they come, with something on their head.
    const low = F.shape.bh + F.shape.leg < 10, peek = low ? 0.12 : 0.35;             // (how far down a low one stays, to be seen at all)
    F.alpha = 1; F.sink = whole; f.eyes = 'closed';
    hat = { kind: 'lampshade', owner: me, at: null, turn: 0, drawFront(now) {
      const q = shade.on ? shade.on() : null;
      if (!q) return;
      const ctx = env.ctx;
      ctx.save();
      if (F.sink > 0) { ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, F.y + 1e5); ctx.clip(); }
      blit(SHADE_OFF, q.x, q.y, s, now, null);
      ctx.restore();
    } };
    props.add(hat);
    const top = () => F.y - F.jump + (F.sink > 0 ? F.sink * (F.shape.bh + F.shape.leg) * F.s : 0) + (F.rig ? F.rig.hatTop : -(F.shape.bh + F.shape.leg)) * F.s + (low ? 0 : 2) * s;    // (on top of a low one, whose eyes are right up there)
    shade.on = () => ({ x: F.x, y: top() });
    await animate(300, gF, t => { F.sink = lerp(whole, peek, t); });
    await wait(450, gF);
    f.eyes = 'left'; await wait(300, gF);
    f.eyes = 'right'; await wait(300, gF);
    f.eyes = 'center'; await wait(350, gF);
    p.eyes = 'up';
    // Out, back to where they stood.
    await animate(140, gF, t => { F.sink = peek * (1 - t); });
    F.sink = 0;
    await animate(480, gF, t => { const a = mouth(), q = back(); F.x = lerp(a.x, q.x, t); F.y = lerp(a.y, q.y, t) - 4 * high * t * (1 - t); if (t > 0.5) F.s = s0; });
    out = true;
    F.moving = false;
    pulse(F, 'squash');
    f.eyes = p.eyes = 'center';
    p.eyes = there > 0 ? 'right' : 'left'; f.eyes = 'up';
    await wait(700, gF);
    // The lampshade goes back to where it belongs. Wherever that is.
    const up = top() - F.y, t0 = { t: 0 };
    shade.on = () => { const q = mouth(), t = t0.t; return { x: lerp(F.x, q.x, t), y: lerp(F.y + up, q.y + 5 * s, t) - 4 * 7 * s * t * (1 - t) }; };
    f.eyes = there > 0 ? 'left' : 'right';
    await animate(430, g, t => { t0.t = t; });
    shade.on = null;
    pulse(me, 'squash');
    await wait(200, g);
    shut(me);
    p.eyes = 'closed'; f.eyes = 'closed';
    await happyHop(gF, 1);
    await wait(500, g);
  } finally {
    if (card) props.delete(card);
    if (hat) props.delete(hat);
    if (isCurrent(gs[0])) { Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' }); setShape(me, 'normal', 'front'); }
    if (isCurrent(gs[1])) {
      F.sink = 0; F.alpha = 1; F.moving = false; f.eyes = 'center';
      const q = F.anchor && baseOf(F.anchor).geom();
      if (q) { F.s = spotScale(F, F.anchor); F.x = q.x1 + F.anchor.dx; F.y = q.y; }
      setShape(F, 'normal', 'front');
    }
  }
}

// All that's left of it once it's folded up, and the hand that comes out.
const SMALL = [[-3, -5, '@T'], [-2, -5, '@T'], ...[-3, -2, -1, 0, 1, 2].flatMap(c => [[c, -4, '@T'], [c, -3, c < -2 ? '@T' : '@F'], [c, -2, c < -2 ? '@T' : '@F'], [c, -1, '@K']])];
const HAND = { up: [[1, -5, '@arms'], [1, -6, '@arms'], [2, -7, '@arms']], out: [[1, -5, '@arms'], [2, -5, '@arms'], [3, -4, '@arms']] };

// By itself: it tidies itself away.
async function itself(g) {
  const me = g.me, p = me.pose, { bw, bh, leg } = me.shapes.normal;
  setShape(me, 'normal', 'front');
  let small = null;
  const fold = async (w, h, l, ms = 150) => {
    const a = { ...me.shape };
    await animate(ms, g, t => {
      me.shape = { bw: Math.round(lerp(a.bw, w, t)), bh: Math.round(lerp(a.bh, h, t)), leg: l };
      me.target = { ...me.shape, view: 'front', face: me.face };
    });
    fx.burst(me.x, me.y - h * me.s / 2, me.s, ['#FFFFFF', '#FFE9A8'], 5, 6, 0, 240);
  };
  try {
    // Nothing on the left, nothing on the right.
    for (const eyes of ['left', 'right', 'down']) { p.eyes = eyes; await wait(480, g); }
    p.eyes = 'wide';
    await wait(450, g);
    p.eyes = 'closed';
    openUp(me);
    for (let k = 0; k < 3; k++) paper(me, 0.7);
    await wait(350, g);
    shut(me);
    await wait(250, g);
    p.legs = 'none'; p.armL = p.armR = 'none';
    for (const [w, h] of [[bw, 6], [7, 6]]) { await fold(w, h, 0); await wait(170, g); }
    // Only this much of it left. Tidy.
    small = standIn(me, { kind: 'smallFolder', owner: me, hand: null, drawFront(now) {
      small.hide();
      const hop = me.jump / me.s;
      blit(SMALL, me.x, me.y - hop * me.s, me.s, now, me.look);
      if (small.hand) blit(small.hand, me.x, me.y - hop * me.s, me.s, now, me.look);
    } });
    fx.puff(me.x, me.y - 2 * me.s, me.s);
    await wait(1500, g);
    // A hand.
    small.hand = HAND.up;
    await wait(520, g);
    for (const arm of ['out', 'up', 'out', 'up', 'out']) { small.hand = HAND[arm]; await wait(190, g); }
    for (const d of [1, -1]) await bump(g, d, 150);
    await wait(120, g);
    small.done(); small = null;
    p.armL = p.armR = 'up'; p.legs = 'stand';
    await fold(bw + 2, bh + 3, leg, 110);
    for (let k = 0; k < 6; k++) paper(me);
    p.eyes = 'wide';
    setShape(me, 'normal', 'front');
    await wait(500, g);
    p.armL = p.armR = 'side'; p.eyes = 'center';
    await wait(500, g);
  } finally {
    small?.done();
    if (isCurrent(g)) { Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' }); setShape(me, 'normal', 'front'); }
  }
}

export default {
  label: 'Packs friends',
  size: 'medium',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.filedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? friendNear(me) : null;
    if (friend && hooks.playWith?.(me, [friend], filed)) { me.filedAt = clockNow(); return; }   // together from here
    await itself(g);
  },
};
