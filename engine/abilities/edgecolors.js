// A screen saver's color, a new one at every edge it touches (Corner), and moving along straight
// diagonals from one turn to the next at one speed. Not an ability itself.
//
// The colors are its design's: "edges" in its body, or in a skin of its own, is a list of
// { letter: letter } it's drawn with in turn (pose.swap: rig.js). In a shared skin (red, gold) it
// keeps the color it was given, and an edge it touches only lights up. The bracket of a corner it
// has hit stays gold ("gold" in its body: each corner's letters, and the letter that is gold).

import { clockNow } from '../clock.js';
import { recolor } from '../travel.js';
import { env, tick, lerp, clamp } from '../core.js';
import * as fx from '../particles.js';

const OWN_COLORS = new Set(['original', 'enchanted']);           // the shared skins that keep a design's own colors

function edgesOf(me) {
  const body = me.design.body, own = me.design.skins?.[me.look.key];
  return own?.label ? own.edges || [] : OWN_COLORS.has(me.look.key) ? body.edges || [] : [];
}

// How it's drawn now: its color of the moment, and gold where it has hit a corner.
function drawnAs(me) {
  const list = edgesOf(me), color = list.length ? list[(me.edge || 0) % list.length] : null, gold = me.design.body.gold;
  if (!gold || !me.goldCorners?.size) return color;
  const swap = { ...color };
  for (const k of me.goldCorners) for (const letter of gold[k]) swap[letter] = gold.as;
  return swap;
}
const dress = me => { me.drawnAs ||= () => drawnAs(me); me.pose.swap = me.drawnAs; };

// The color its body has now (a palette letter's: 'B' its main one), for its marks and confetti.
export const colorNow = (me, letter = 'B') => me.look.color('@' + (drawnAs(me)?.[letter] || letter), 0, 0, clockNow());

// Every color its body takes on, one after the other.
export const colorsOf = me => (edgesOf(me).length ? edgesOf(me) : [{}]).map(swap => me.look.color('@' + (swap.B || 'B'), 0, 0, clockNow()));

// The next color.
export function nextColor(me) { if (recolor(me)) { me.edge = (me.edge || 0) + 1; me.recolored = clockNow(); dress(me); } }

// It has hit a corner with its corner `k` ('tl', 'tr', 'bl', 'br').
export function goldCorner(me, k) { (me.goldCorners ||= new Set()).add(k); dress(me); }

// The edge it touches lights up for a moment where it touches it: a short line in its color, along
// its `side` ('l', 'r', 't', 'b'), at its feet's (x, y).
export function lightUp(me, side, { x = me.x, y = me.y - (me.jump || 0), bright = 1 } = {}) {
  const s = me.s, { bw, bh } = me.shape, l = x - Math.floor(bw / 2) * s, upright = side === 'l' || side === 'r';
  const at = side === 'l' ? l : side === 'r' ? l + bw * s : side === 't' ? y - bh * s : y;
  const n = upright ? bh : bw, color = colorNow(me, 'L'), size = 0.55 * s / env.S;
  for (let k = -2; k <= n + 1; k++) {
    const along = (k + 0.5) * s, far = Math.abs(k + 0.5 - n / 2) / (n / 2 + 2);
    fx.emit({ kind: 'square', x: upright ? at : l + along, y: upright ? y - bh * s + along : at, life: 260 + 260 * (1 - far), size, color, fade: 0.9 * bright * (1 - 0.6 * far) });
  }
}

// It moves along the straight lines through `points` (feet on screen, each at 45 degrees from the
// one before), `speed` of its pixels a second sideways and as fast up or down. moved(k) is how far
// what it's heading for has moved since ({ x, y }), k of the way there; turned(i) runs at point i.
// With `ground` its feet stay on that y and it's a jump above it (in an attack: a duel's blow only lands
// on the same level).
export async function throughPoints(g, points, speed, { moved = null, turned = null, toScale = g.me.s, ground = null } = {}) {
  const me = g.me, s0 = me.s, lines = [];
  let from = { x: me.x, y: me.y }, all = 0;
  for (const to of points) { const d = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)); lines.push({ from, to, d, at: all }); all += d; from = to; }
  let last = clockNow(), gone = 0, i = 0;
  while (all > 0) {
    await tick(g);
    const now = clockNow();
    gone += Math.min(0.1, (now - last) / 1000) * speed * s0;
    last = now;
    for (; i < lines.length - 1 && gone >= lines[i].at + lines[i].d; i++) turned?.(i);
    const line = lines[i], t = line.d ? clamp((gone - line.at) / line.d, 0, 1) : 1, k = Math.min(1, gone / all), by = moved?.(k);
    if (moved && !by) return false;
    me.x = lerp(line.from.x, line.to.x, t) + (by?.x ?? 0);
    const y = lerp(line.from.y, line.to.y, t) + (by?.y ?? 0);
    if (ground == null) me.y = y; else { me.y = ground; me.jump = Math.max(0, ground - y); }
    if (toScale !== s0) me.s = Math.round(lerp(s0, toScale, clamp((k - 0.35) / 0.3, 0, 1)));
    if (gone >= all) break;
  }
  me.s = toScale;
  turned?.(points.length - 1);
  return true;
}
