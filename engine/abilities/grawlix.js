// Swearing the way comics do it: a spiral, a star, a hash, a bolt of lightning. Nothing anybody could
// repeat, and the same in every language.
//
// The attack: Ratatoskr rears up, unrolls his paper all the way down to the ground, takes a deep
// breath and lets the pest have it. The words come out as symbols that fly over and bounce off its
// head, one after another, and the last and biggest knocks it flat. From afar ("range": "far").
//
// swear() is a bubble full of them for his other moves: what the eagle, the dragon and his friends
// answer (worldtree.js, insultpost.js).

import { env, wait, animate, lerp, clamp, pick } from '../core.js';
import { setShape } from '../companion.js';
import { killMite } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { speak } from '../speech.js';
import * as fx from '../particles.js';
import { cellPoint } from './heads.js';
import { insult, lookAs, openScroll } from './insultscroll.js';

const SYMBOLS = [
  ['#E5484D', ['.#.#.', '#####', '.#.#.', '#####', '.#.#.']],
  ['#8E4EC6', ['.###.', '#...#', '#.#.#', '#.##.', '.#...']],
  ['#F2A20C', ['..##.', '.##..', '#####', '..##.', '.##..']],
  ['#2F6FD6', ['..#..', '#####', '.###.', '.###.', '#...#']],
  ['#3A3A44', ['.##..', '####.', '#####', '.....', '#.#.#']],
  ['#E5484D', ['.##..', '.##..', '.##..', '.....', '.##..']],
];
const cells = SYMBOLS.map(([color, rows]) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '#' ? [[c - 2, r - 2, color]] : []))));
const EDGE = '#3A3A44', FILL = '#FFFFE1';

// A symbol (0..5) with its middle at (x, y), `u` screen pixels to a cell.
export const drawSymbol = (k, x, y, u, now) => blit(cells[k % cells.length], Math.round(x), Math.round(y), u, now, null);
export const SYMBOL_COUNT = cells.length;

// `n` different ones, starting anywhere.
const some = n => { const from = Math.floor(Math.random() * cells.length); return Array.from({ length: n }, (_, i) => (from + i) % cells.length); };

// A bubble with `n` symbols in it, its tail's tip at where() (read live, on screen; null: not drawn),
// in the size of the speech bubbles. It jiggles with temper. Returns the prop, with alpha to fade it.
export function swear(owner, where, n = 3) {
  const list = some(n), w = n * 6 + 3, h = 9;
  const bubble = { kind: 'swearing', owner, alpha: 1, drawFront(now) {
    const at = where();
    if (!at) return;
    const u = Math.max(1, Math.floor(env.S * 0.45)), jig = Math.floor(now / 90) % 2, ctx = env.ctx;
    const x = Math.round(clamp(at.x - (w * u) / 2, 2, Math.max(2, env.W - w * u - 2))), y = Math.round(at.y - (h + 3) * u) - jig * u;
    const rect = (c, r, cw, ch, color) => { ctx.fillStyle = color; ctx.fillRect(x + c * u, y + r * u, cw * u, ch * u); };
    rect(1, 0, w - 2, h, EDGE); rect(0, 1, w, h - 2, EDGE); rect(1, 1, w - 2, h - 2, FILL);
    const tip = clamp(Math.round((at.x - x) / u), 3, w - 4);
    rect(tip - 1, h - 1, 3, 1, FILL); rect(tip - 2, h - 1, 1, 1, EDGE); rect(tip + 2, h - 1, 1, 1, EDGE);
    rect(tip - 1, h, 1, 1, EDGE); rect(tip, h, 1, 1, FILL); rect(tip + 1, h, 1, 1, EDGE); rect(tip, h + 1, 1, 1, EDGE);
    list.forEach((k, i) => drawSymbol(k, x + (4 + i * 6) * u, y + 4 * u, u, now));
  } };
  props.add(bubble);
  return bubble;
}

// Swears for ms and is done.
export async function swearing(g, owner, where, n = 3, ms = 1000) {
  const bubble = swear(owner, where, n);
  try {
    await animate(90, g, t => { bubble.alpha = t; });
    await wait(ms, g);
    await animate(140, g, t => { bubble.alpha = 1 - t; });
  } finally { props.delete(bubble); }
}

// Where the pest (in a duel, the other companion) is hit.
const mark = mite => (mite.foe ? { x: mite.x, y: mite.y } : { x: mite.x, y: mite.y - 3 * mite.s });
const SHOTS = 6;

export default {
  label: 'Insults it until it drops',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const flying = new Set(), aim = mark(mite);
    let scroll = null, bubble = null;
    try {
      // Up on his hind legs; the paper unrolls, and it's a long one.
      lookAs(me, 'up', dir);
      scroll = openScroll(me);
      p.eyes = 'down';
      await animate(420, g, t => { scroll.rows = 8 * t; });
      await wait(120, g);
      // A deep breath...
      p.eyes = 'center';
      await animate(260, g, t => { me.shape.bh = 16 + Math.round(t); scroll.lift = Math.round(t); });
      // ...and out it comes.
      lookAs(me, 'upshout', dir);
      scroll.lift = 0;
      const told = speak(g, insult(me)).then(b => { bubble = b; });
      told.catch(() => {});
      const hits = [];
      const shots = { kind: 'grawlix', owner: me, drawFront(now) { for (const f of flying) drawSymbol(f.k, f.x, f.y, f.u, now); } };
      props.add(shots);
      const first = some(SHOTS);
      for (let i = 0; i < SHOTS; i++) {
        const last = i === SHOTS - 1, from = cellPoint(me, [12, 8]), to = mite.foe ? aim : mark(mite);
        const f = { k: first[i], x: from.x, y: from.y, u: Math.max(1, Math.round(s * (last ? 0.9 : 0.5))) };
        const ms = clamp((Math.abs(to.x - from.x) / s) * 9, 180, 620), arc = (last ? 7 : 2 + (i % 3) * 2) * s;
        flying.add(f);
        me.bob = i % 2 ? -s : 0;
        const flight = animate(ms, g, t => { f.x = lerp(from.x, to.x, t); f.y = lerp(from.y, to.y, t) - Math.sin(Math.PI * t) * arc; }).then(() => {
          flying.delete(f);
          if (!mite.alive) return;
          fx.burst(to.x, to.y, s, [SYMBOLS[f.k][0], '#FFFFFF', ...mite.colors.slice(0, 1)], last ? 10 : 5, last ? 11 : 7, 0, 300);
          if (last) { mite.hit = 1; killMite(mite); } else if (!mite.foe) mite.hit = i % 2 ? 0 : 1;
        });
        flight.catch(() => {});
        hits.push(flight);
        await wait(last ? 0 : 130, g);
      }
      await Promise.all(hits);
      me.bob = 0;
      props.delete(shots);
      // He rolls it up again, very pleased with himself.
      lookAs(me, 'up', dir);
      await wait(450, g);
      await told;
      await animate(260, g, t => { scroll.rows = 8 * (1 - t); });
      await bubble?.close();
    } finally {
      flying.clear();
      if (bubble) props.delete(bubble);
      scroll?.close();
      me.bob = 0; p.variant = null; p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    me.shape = { ...me.shapes.side };
    await wait(160, g);
  },
};
