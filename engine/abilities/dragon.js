// The dragon of Ares, the great serpent that guarded his spring at Thebes. The ground shakes and
// bursts open beyond the pest, and the dragon rises out of it, coil after coil of green scales
// with a golden crest down its back, its eye burning. It sways, rears back, and breathes a roaring
// stream of fire down onto the pest, setting the ground alight; then it hisses and dives back
// into the earth.
//
// Its fire takes the companion's fire (fire.js), so it burns in the outfit's colors.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { fireOf, burning, pillar } from './fire.js';
import { groundOf, hopBack, onSurfaceOf, pinned } from './weapons.js';
import { farSide } from './water.js';
import { slam } from './warleap.js';

const SCALES = { D: '#2F6B4F', d: '#1E4A37', e: '#143326', J: '#5FA07A', j: '#8CC49C', Y: '#FFD54A', y: '#C98A12', K: '#1E0F0C', W: '#FFFFFF', M: '#8A1A22', L: '#E8D9A8', l: '#C9B27A' };
const art = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, ch]])));
// Its head facing right, its jaws shut or open; O is its burning eye.
const HEAD = {
  shut: art([
    'Y.Y...........',
    'yYyY..........',
    '.dDDDJJjj.....',
    'dDDDOKDDDJJj..',
    'dDDDDDDDDDDDJ.',
    'edDDDDDDDDDDDJ',
    '.edLLLLLLLLLl.',
    '..eelllll.....',
  ]),
  open: art([
    'Y.Y...........',
    'yYyY..........',
    '.dDDDJJjj.....',
    'dDDDOKDDDJJj..',
    'dDDDDDDDDDDDJ.',
    'edDDDDdWdWdW..',
    '.edMMMMMM.....',
    '..eLLLLWdWdW..',
    '...eelllllll..',
  ]),
};
const NECK = [1, 5];              // where its neck joins its head (the head's pixels, facing right)
const MOUTH = [12, 6];            // where the fire comes from
const SEGMENTS = 22, THICK = 3.3, THIN = 2.2;   // its body, as discs from deep in the ground up to its head
const RUBBLE = ['#8C7B6B', '#6E5F51', '#A89584', '#C4B9AA'];

// A point of a cubic Bezier curve through control points a..d at t.
function bezier(a, b, c, d, t) {
  const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: k[0] * a.x + k[1] * b.x + k[2] * c.x + k[3] * d.x, y: k[0] * a.y + k[1] * b.y + k[2] * c.y + k[3] * d.y };
}

// One of its coils, a disc of radius r: lit from above, its belly toward `face`, and every other
// one with a golden spike on its back.
const discs = new Map();
function discPx(r, face, spike, band) {
  const key = `${r}:${face}:${spike}:${band}`;
  if (!discs.has(key)) {
    const px = [], R = Math.ceil(r);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x, y);
      if (d > r) continue;
      let ch = band ? 'd' : 'D';
      if (y < -r * 0.35) ch = d > r - 1 ? 'J' : 'j';
      if (y > r * 0.45 || d > r - 0.8 && y > 0) ch = 'e';
      if (x * face > r * 0.35 && y > -r * 0.2) ch = x * face > r * 0.7 ? 'l' : 'L';
      px.push([x, y, SCALES[ch]]);
    }
    if (spike) px.push([-face * 1, -R - 1, SCALES.Y], [-face * 2, -R, SCALES.y]);
    discs.set(key, px);
  }
  return discs.get(key);
}

export default {
  label: 'The dragon of Ares',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, fire = fireOf(me), away = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
    // Where it comes up: beyond the pest on its surface (and there it stays), facing back at it.
    const hole = pinned(mite, onSurfaceOf(mite, duel ? farSide(mite, away) + away * (hopBack(mite) + 6 * s) : mite.x + away * 16 * s, 4 * s));
    const face = () => Math.sign(mite.x - hole().x) || -away;
    let head = null, look = 'shut', sway = 0;
    // Its body from deep in the hole up to its head, swaying; only what's above the ground shows.
    const dragon = { kind: 'dragon', owner: me, alpha: 1, draw(now) {
      if (!head) return;
      const h = hole(), f = face(), ctx = env.ctx;
      const a = { x: h.x, y: h.y + 14 * s }, b = { x: h.x + Math.sin(sway) * 6 * s, y: h.y - 6 * s };
      const c = { x: head.x - f * 9 * s + Math.sin(sway + 1.6) * 5 * s, y: head.y + 6 * s }, d = head;
      ctx.save();
      ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, h.y + 1e5); ctx.clip();
      for (let k = 0; k < SEGMENTS; k++) {
        const t = k / (SEGMENTS - 1), q = bezier(a, b, c, d, t * 0.94);
        blit(discPx(Math.round(lerp(THICK, THIN, t) * 2) / 2, f, k % 2 === 0, k % 4 === 1), q.x - s / 2, q.y - s / 2, s, now, null);
      }
      const px = HEAD[look].map(([x, y, ch]) => [f > 0 ? x - NECK[0] : NECK[0] - x, y - NECK[1], ch === 'O' ? fire[(Math.floor(now / 90) % 2)] : SCALES[ch]]);
      blit(px, head.x - s / 2, head.y - s / 2, s, now, null);
      ctx.restore();
    } };
    const mouth = () => ({ x: head.x + face() * (MOUTH[0] - NECK[0]) * s, y: head.y + (MOUTH[1] - NECK[1]) * s });
    // Where its head goes: a point from the hole, up `up` and `back` away from the pest.
    const tall = clamp((groundOf(mite) - 12 * s) / (31 * s), 0.55, 1);   // (lower under the top of the screen)
    const pose = (back, up) => { const h = hole(); return { x: h.x - face() * back * s, y: h.y - up * tall * s }; };
    props.add(dragon);
    try {
      // The ground shakes and cracks beyond it...
      const h0 = hole();
      for (let k = 0; k < 10; k++) fx.emit({ kind: 'square', x: h0.x + rand(-5, 5) * s, y: h0.y - rand(0, 1) * s, vx: rand(-3, 3) * s, vy: -rand(4, 12) * s, g: 40 * s,
        life: rand(300, 500), size: rand(0.5, 0.9), color: pick(RUBBLE), fade: 1 });
      await wait(duel ? 60 : 320, g);
      // ...and it bursts up out of the earth.
      slam(me, h0.x, h0.y, 1.1);
      fx.burst(h0.x, h0.y - 2 * s, s, RUBBLE, 16, 16, 60, 600);
      head = pose(0, -8);
      const t0 = clockNow(), swaying = () => { sway = Math.sin((clockNow() - t0) / 380) * 0.9; };
      await animate(duel ? 420 : 700, g, t => { swaying(); head = lerp2(pose(0, -8), pose(1, 26), easeOut(t)); });
      // It sways, rears back with a hiss...
      if (duel) look = 'open';
      await animate(duel ? 220 : 420, g, t => { swaying(); head = lerp2(pose(1, 26), pose(5, 31), easeInOut(t)); });
      look = 'open';
      await wait(duel ? 60 : 160, g);
      // ...and breathes a stream of fire down onto the pest.
      let lit = false;
      await animate(duel ? 700 : 950, g, t => {
        swaying();
        head = lerp2(pose(5, 31), pose(-3, 24), easeOut(Math.min(1, t * 3)));
        const m = mouth(), q = target(), dx = q.x - m.x, dy = q.y - m.y, len = Math.hypot(dx, dy) || 1;
        const reach = Math.min(1, t * 4);                     // the stream reaching out to it
        for (let k = 0; k < 10; k++) {
          const along = rand(0, reach), spread = rand(-1, 1) * along * 3 * s, speed = rand(70, 120) * s;
          fx.emit({ kind: 'square', x: m.x + dx * along * 0.3 + (-dy / len) * spread, y: m.y + dy * along * 0.3 + (dx / len) * spread,
            vx: dx / len * speed, vy: dy / len * speed, life: Math.min(500, len / speed * 1000 * rand(0.6, 1)), size: rand(0.6, 1.2), color: pick(fire), shrink: true, fade: 1 });
        }
        if (reach >= 1 && !lit) {
          lit = true;
          pillar(me, q.x, ground(), fire, { w: 2, h: 12, ms: duel ? 600 : 900 });
          burning(me, q.x, ground(), fire, { wide: 4, tall: 4, life: duel ? 900 : 1800 });
          mite.hit = 1;
        }
        if (lit && t > 0.6 && mite.alive) killMite(mite);
      });
      // A hiss, and down it goes, back into the earth.
      look = 'shut';
      await wait(duel ? 60 : 260, g);
      await animate(duel ? 420 : 620, g, t => { swaying(); head = lerp2(pose(-3, 24), pose(0, -10), t * t); });
      const h1 = hole();
      fx.burst(h1.x, h1.y - s, s, RUBBLE, 10, 10, 50, 500);
    } finally { props.delete(dragon); }
    if (mite.alive) killMite(mite);
  },
};

const lerp2 = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
