// Snacks for the little animals: a sunflower seed (a hamster stuffs its cheeks with them), an apple
// (a hedgehog carries one on its spines, and they share one, bite by bite, down to the core) and an
// autumn leaf. Not an ability itself: the drawings and props their moves share.
//
// A prop stands on (x, y), the middle of its bottom row; given a `ledge` it stays on that surface
// when its window moves (stage.js).

import { clockNow } from '../clock.js';
import { env, rand, pick } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';

const COLORS = {
  D: '#3B3532', d: '#D9D2C6',                                            // a sunflower seed, striped
  R: '#E0453A', r: '#B5302A', h: '#FF8F7E', W: '#FFF1CF', l: '#6B4A2B', L: '#6DBB4A',   // an apple
  O: '#EE9A35', o: '#C8642A',                                            // an autumn leaf
};
const art = rows => sprite(rows.join('\n'), COLORS, -Math.floor(rows[0].length / 2), -rows.length);

export const SEED = art(['.D.', 'DdD']);
// The apple, whole and then bitten from both sides, down to its core.
export const APPLE = [
  ['..lL.', '.RhRR', 'RRhRR', 'RRRRr', '.Rrr.'],
  ['..lL.', '.RhRR', '.WhRR', '.WRRr', '.Rrr.'],
  ['..lL.', '.RhR.', '.WhW.', '.WRW.', '.Rrr.'],
  ['..l..', '.RRR.', '..W..', '..W..', '.RrR.'],
].map(rows => art(rows));
export const LEAF = art(['...Oo', '.OOOo', 'OOOo.', 'lo...']);
export const BITS = { seed: ['#3B3532', '#D9D2C6', '#8A817A'], apple: ['#FFF1CF', '#E0453A', '#F7E3B0'], leaf: ['#EE9A35', '#C8642A', '#F2C14E'] };

// A snack lying on a surface: kind 'seed' or 'apple' (p.bites: how far it's eaten, 0 to 4: gone).
export function snackProp(owner, kind, { ledge = null, x, y, s }) {
  const q = ledge?.geom(), p = { kind: 'snack', owner, snack: kind, ledge: q ? ledge : null, dx: q ? x - q.x1 : 0, x, y, s, bites: 0, lift: 0 };
  p.draw = now => {
    const px = kind === 'apple' ? APPLE[p.bites] : kind === 'leaf' ? LEAF : SEED;
    if (px) blit(px, p.x, p.y - p.lift, p.s, now, null);
  };
  props.add(p);
  return p;
}

// It pops up out of nowhere with a twinkle.
export function appear(p) {
  fx.star(p.x, p.y - 3 * p.s, 420);
  fx.burst(p.x, p.y - p.s, p.s, ['#FFFFFF', '#FFF3B0'], 5, 5, 0, 260);
}

// Crumbs (bits of shell, apple, leaf) flying off where it's eaten.
export function crumbs(x, y, s, kind = 'seed', n = 4) {
  const colors = BITS[kind];
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-1, 1) * s, y, vx: rand(-9, 9) * s, vy: -rand(5, 12) * s, g: 60 * s,
      life: rand(300, 480), size: rand(0.35, 0.55), color: pick(colors), fade: 1 });
  }
}

// What it carries stuck on its spines (its "apple" or "leaf" form, a look of its design with the
// thing drawn behind it) falls off: the apple bounces down behind it and rolls away, the leaf
// flutters down; both fade. Nothing happens if it carries nothing.
export function dropLoad(me) {
  const kind = me.pose.form;
  if (kind !== 'apple' && kind !== 'leaf') return;
  const body = me.design.body, side = me.view === 'side' && body.side;
  const [c0, r0, rows] = ((side ? body.side.variants : body.variants)?.[kind]?.behind || [[0, 0, ['.']]])[0];
  const at = pointOf(me, [c0 + rows[0].length / 2, r0 + rows.length]), ground = me.y, s = me.s;
  const back = side ? -me.face : pick([-1, 1]), t0 = clockNow(), px = kind === 'apple' ? APPLE[0] : LEAF;
  me.pose.form = null;
  const p = { kind: 'dropped', owner: me };
  p.draw = now => {
    const t = (now - t0) / 1000, life = kind === 'apple' ? 1.3 : 1.6;
    if (t > life) { props.delete(p); return; }
    let x, y;
    if (kind === 'apple') {                              // off backwards in a hop, then rolling on
      const fall = 0.45;
      x = at.x + back * (t < fall ? 12 * s * t / fall : 12 * s + 10 * s * (t - fall));
      y = t < fall ? at.y + (ground - at.y) * (t / fall) ** 2 - 8 * s * Math.sin(Math.PI * t / fall) : ground;
    } else {                                             // fluttering down, swaying
      x = at.x + back * 6 * s * t + Math.sin(t * 7) * 3 * s;
      y = Math.min(ground, at.y + 9 * s * t);
    }
    env.ctx.globalAlpha = Math.min(1, (life - t) / 0.4);
    blit(px, x, y, s, now, null);
    env.ctx.globalAlpha = 1;
  };
  props.add(p);
}
