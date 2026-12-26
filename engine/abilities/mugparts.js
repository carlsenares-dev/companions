// A mug's coffee and steam, for Mocha's moves: the colors of what's in it, the middle of its brim on
// screen, a drop hopping up and back in, puffs of steam, and steam that billows. Not an ability
// itself.
//
// The colors are palette letters of the skin it wears: K, k and c the drink (its middle, its dark
// edge, its foam), s and t the steam, so a matcha latte splashes green. The design draws how much it
// steams as looks: its cycle is an ordinary day, "still" none, "thin" one last wisp, "much0" to
// "much3" a lot of it, waving, and "cold" its grumpy face with no steam at all.

import { clockNow } from '../clock.js';
import { rand, pick } from '../core.js';
import * as fx from '../particles.js';
import { bodyPoint } from './snooze.js';

const FRAME = 170;                 // ms per frame of billowing steam

const ink = (me, k) => me.look.color('@' + k, 0, 0, clockNow());

// The drink's colors from its foam to its darkest, as water.js's effects take them.
export const brew = me => { const c = ink(me, 'c'), K = ink(me, 'K'), k = ink(me, 'k'); return [c, c, K, K, k]; };

// The steam's colors, thick and thin.
export const steamInks = me => [ink(me, 's'), ink(me, 't')];

// The middle of the drink on screen, turned with the mug.
export const brim = me => bodyPoint(me, [(me.shape.bw - 1) / 2, 1]);

// A drop hops up out of it and falls back in (dir: which way it leans, 0 none).
export function hopDrop(me, dir = 0, high = 5) {
  const s = me.s, at = brim(me), g = 90 * s, vy = -Math.sqrt(2 * g * high * s);
  fx.emit({ kind: 'square', x: at.x + rand(-1.5, 1.5) * s - dir * s, y: at.y, vx: dir * 3 * s, vy, g, life: (-2 * vy / g) * 1000, size: 0.9, color: pick([ink(me, 'K'), ink(me, 'c')]), fade: 1 });
}

// Puffs of steam off the drink, n of them, rising and thinning.
export function puffs(me, n = 4, { spread = 3, rise = 8 } = {}) {
  const s = me.s, at = brim(me), inks = steamInks(me);
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: at.x + rand(-spread, spread) * s, y: at.y - rand(0, 2) * s, vx: rand(-1.5, 1.5) * s, vy: -rand(0.6, 1) * rise * s,
    life: rand(700, 1200), size: rand(1, 1.7), color: pick(inks), wobble: true, shrink: true, fade: 0.7 });
}

// Billowing: call it every frame, and set pose.variant back to null after.
export function billow(me) { me.pose.variant = `much${Math.floor(clockNow() / FRAME) % 4}`; }
