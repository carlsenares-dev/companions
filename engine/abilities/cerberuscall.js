// Cerberus, called up out of the underworld (Hades's summons): the earth cracks open with fire
// beyond the pest and the three-headed hound bursts up out of the crack in a leap, lands snarling
// and goes for the pest its own way (its own attack: the Cerberus companion's), then bounds back
// and leaps down into the crack, which closes after it.
//
// The hound is the Cerberus companion itself (companions/cerberus), made for the moment and drawn
// as a prop, wearing the skin of the one on screen if it's there. callUp() brings one up for other
// moves too (Hades's idle: Cerberus at his feet).

import { wait, animate, lerp, clamp, rand, pick, isCurrent, paced, easeOut, easeInOut } from '../core.js';
import { cast, makeCompanion, drawCompanion, morph, setShape, pulse, scaleOf } from '../companion.js';
import { arrive, baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import hellhound from './hellhound.js';
import { onSurfaceOf, ledgeOf } from './weapons.js';
import { fireOf } from './fire.js';
import { crackProp } from './souls.js';
import { headsOf, barkLines } from './heads.js';
import { designFor } from '../abilities.js';

// Cerberus's design: the one on screen's, or its own, loaded with this ability (designFor: up front,
// not when it's called, so a summons takes the same time every time: the gallery depends on it). Only
// the drawing: its moves are imported here (Cerberus's own abilities import this file, through
// heel.js, so loading them here would go round in a circle).
const cerberus = designFor('cerberus');
const cerberusDesign = () => cast.find(o => o.design.id === 'cerberus')?.design || cerberus();

// A companion made for a moment (a summoned creature), drawn as a prop (behind everyone), moving
// on a run token of its own that stops when its summoner's run does. remove() takes it away.
export function puppet(g, design, s, look = null) {
  const c = makeCompanion(design, s);
  if (look) c.look = look;
  const gC = { me: c, duel: g.duel, get tempo() { return g.tempo; }, get n() { return isCurrent(g) ? c.gen : -1; } };
  const prop = { kind: 'puppet', owner: g.me, alpha: 1, draw(now) { morph(c, now); drawCompanion(c, now); } };
  props.add(prop);
  return { c, gC, remove: () => props.delete(prop) };
}

// Up out of a crack in the earth at x on `ledge` (beside `me`), facing `face`: the ground cracks,
// glows, and the hound bursts out in a leap. Returns the puppet, standing there; null if there's
// no Cerberus. (pace: 0.6 takes 0.6 of the time, here and in sendBack.)
export async function callUp(g, ledge, x, face, pace = 1) {
  const me = g.me, design = cerberusDesign();
  if (!design || !ledge?.geom()) return null;
  const here = cast.find(o => o.design.id === 'cerberus');
  const pup = puppet(g, design, Math.min(scaleOf(me), me.s), here?.look || null), c = pup.c, s = c.s;
  const q = ledge.geom();
  arrive(c, { ledge, dx: x - q.x1, rest: 'stand' });
  Object.assign(c, { alpha: 0, sink: 1 });
  setShape(c, 'side', 'side', face);
  c.view = 'side'; c.face = face; c.shape = { ...c.shapes.side };
  const crack = crackProp(me, x, q.y, { len: 9, ledge });
  pup.crack = crack;
  try {
    // The ground cracks open and glows...
    await animate(520 * pace, g, t => { crack.open = easeOut(t); if (Math.random() < 0.5) fx.emit({ kind: 'square', x: x + rand(-8, 8) * s, y: q.y - s, vx: rand(-3, 3) * s, vy: -rand(4, 10) * s, g: 40 * s,
      life: rand(300, 500), size: rand(0.5, 0.9), color: pick(['#8C7B6B', '#6E5F51', '#A89584']), fade: 1 }); });
    // ...and out it bursts in a leap, in a burst of fire.
    const fire = fireOf(c);
    fx.burst(x, q.y - 3 * s, s, fire.slice(0, 4), 18, 15, -10, 520);
    fx.burst(x, q.y - s, s, ['#8C7B6B', '#6E5F51', '#A89584', '#C4B9AA'], 12, 13, 50, 520);
    c.alpha = 1; c.moving = true;
    Object.assign(c.pose, { legs: 'walk', stride: 1.2 });
    await animate(480 * pace, g, t => {
      c.sink = clamp(1 - t * 2.2, 0, 1);
      c.jump = 18 * s * Math.sin(Math.PI * t);
      c.rot = face * lerp(-0.35, 0.2, t);
      if (Math.random() < 0.8) fx.emit({ kind: 'square', x: c.x - face * rand(2, 8) * s, y: c.y - c.jump - rand(2, 8) * s, vx: -face * rand(2, 8) * s, vy: rand(-2, 4) * s,
        life: rand(220, 380), size: rand(0.5, 0.9), color: pick(fire.slice(0, 4)), shrink: true, fade: 0.9 });
    });
    Object.assign(c, { jump: 0, rot: 0, sink: 0, moving: false });
    Object.assign(c.pose, { legs: 'stand', stride: 0 });
    pulse(c, 'sideSquash');
    fx.burst(c.x, c.y, s, ['#E9E2D8', '#D8CFC2'], 8, 7, 10, 320);
    return pup;
  } catch (e) { pup.remove(); props.delete(crack); throw e; }
}

// Back down into the crack it came out of (at x), in a leap, and the crack closes after it.
export async function sendBack(g, pup, x, pace = 1) {
  const c = pup.c, s = c.s, crack = pup.crack, face = Math.sign(x - c.x) || c.face, x0 = c.x, fire = fireOf(c);
  try {
    setShape(c, 'side', 'side', face);
    await wait(260 * pace, g);
    c.moving = true;
    Object.assign(c.pose, { legs: 'walk', stride: 1.2 });
    await animate(520 * pace, g, t => {
      c.x = lerp(x0, x, t);
      c.jump = 14 * s * Math.sin(Math.PI * Math.min(1, t * 1.15));
      c.sink = clamp((t - 0.7) / 0.3, 0, 1);
      c.rot = face * lerp(-0.2, 0.45, t);
    });
    fx.burst(x, c.y - 2 * s, s, fire.slice(0, 4), 16, 13, -10, 480);
    c.alpha = 0;
    if (crack) await animate(420 * pace, g, t => { crack.open = 1 - easeInOut(t); });
  } finally {
    pup.remove();
    if (crack) props.delete(crack);
  }
}

export default {
  label: 'Cerberus',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    // It comes up beyond the pest, facing back at it (and its master). (In a duel before the other, and out of its leap
    // right at it: nobody waits there for it to bark.)
    const ledge = ledgeOf(mite) || (me.anchor ? baseOf(me.anchor) : null);
    const at = onSurfaceOf(mite, mite.x + (duel ? -18 : 20) * dir * s, 12 * s);
    const pup = await callUp(g, ledge, at, Math.sign(mite.x - at) || -dir, duel ? 0.65 : 1);
    if (!pup) return;
    const { c, gC } = pup;
    try {
      if (duel) await hellhound.attack(paced(gC, () => (mite.alive ? 0.6 : 0.35)), mite);
      else {
        // A bark from all three heads, and at it.
        const heads = headsOf(c);
        try {
          for (const [i, h] of heads.st.entries()) { h.open = 1; barkLines(c, i, c.face); }
          await wait(260, g);
        } finally { heads.done(); }
        await wait(120, g);
        await hellhound.attack(gC, mite);
      }
      // Back into its crack it goes.
      await sendBack(g, pup, at, duel ? 0.4 : 1);
    } finally { pup.remove(); if (pup.crack) props.delete(pup.crack); }
  },
};
