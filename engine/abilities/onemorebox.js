// One more, please (Moby Dock). A container comes down onto the ones on its back. Well, why not. Then one more, a
// bigger one, and another, and each of them is bigger than the one before, and it swims to and fro underneath so that
// nothing falls. Then it's done, and everything stands. A gull comes and sits down on top.
//
// That was one too many. It all leans over, right over its blowhole, and there's only one thing left to do. Up go the
// big ones, and don't come back. Its own nine come down again, each onto its own place, and the gull onto the last.
//
// It's long, so it has a time of its own (nowandthen.js). With little room above it, there are fewer of them.

import { clockNow } from '../clock.js';
import { env, wait, animate, tick, lerp, clamp, easeInOut } from '../core.js';
import { pulse, spotPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { restingX } from './anybody.js';
import { itsTurn } from './nowandthen.js';
import { blow } from './spout.js';
import { CARGO, DUST, boxesProp, dip, gullFlies, gullProp, placeOf } from './whaleparts.js';

// What comes, the first one first: how wide and how high it is (its squares), and its two shades.
const MORE = [[4, 3, '#FF8A80', '#E5564B'], [6, 4, '#FFC266', '#F09A2E'], [8, 5, '#FFE37A', '#EDC23C'], [11, 5, '#8EDB8B', '#55B65A'], [14, 6, '#B79BF0', '#8E6CDB']]
  .map(([w, h, light, dark]) => ({ w, h, light, dark }));
const GULL = 8;                  // how much room the gull needs on top, its squares

// Where everything in the tower is, from the top of its own cargo upwards, leaning `lean` (radians at the top): each
// one turns a little more than the one it stands on. Sets the boxes; the top of it all is what comes back.
function stack(me, tower, lean) {
  const s = me.s, q = placeOf(me, CARGO.at(-1));
  let x = q.x, y = q.y - 2 * s, turn = 0;
  tower.forEach((b, i) => {
    turn = lean * (i + 1) / Math.max(2, tower.length);
    const half = (b.h * s) / 2;
    b.x = x + Math.sin(turn) * half; b.y = y - Math.cos(turn) * half + half; b.turn = turn;
    x += Math.sin(turn) * 2 * half; y -= Math.cos(turn) * 2 * half;
  });
  return { x, y, turn };
}

export default {
  label: 'Takes one more on board',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor || !me.design.body.variants?.bare) return;
    // As many as there's room for: at least two, or there's no tower.
    let room = me.y / s - me.shape.bh - me.shape.leg - GULL, n = 0;
    while (n < MORE.length && (room -= MORE[n].h) > 0) n++;
    if (n < 2 || !itsTurn(me, 'onemorebox', 8, 16)) return;
    standHere(me);
    // How far it can go to either side, from where it stands (which moves along with its window).
    const base = baseOf(me.anchor), dir = me.face || 1, spot = me.anchor, at = { x: me.x, y: me.y };
    const home = () => Object.assign(at, spotPoint(me, spot)), under = off => { const { x, y } = home(); me.x = x + clamp(off, lo, hi); me.y = y; };
    const lo = Math.min(0, Math.max(-5 * s, restingX(me, base, me.x - 5 * s) - me.x)), hi = Math.max(0, Math.min(5 * s, restingX(me, base, me.x + 5 * s) - me.x));
    const tower = [], prop = boxesProp(me, tower, { front: true });
    let bird = null, sway = 0, top = null;
    // It holds everything up: the tower leans this way and that, and it goes after it.
    const balance = async (ms, more = null) => {
      for (const t0 = clockNow(); clockNow() - t0 < ms;) {
        await tick(g);
        const lean = Math.sin(clockNow() / 300) * sway;
        under(lean * 34 * s); me.rot = lean * 0.25;
        top = stack(me, tower, lean);
        more?.(Math.min(1, (clockNow() - t0) / ms));
      }
    };
    me.rotAround = 'center';
    try {
      me.moving = true;
      p.eyes = 'up';
      await balance(200);
      for (let i = 0; i < n; i++) {
        const box = { ...MORE[i] }, from = Math.max(-2, (top.y / s) - 46) * s, side = (i % 2 ? 1 : -1) * 2 * s;
        prop.boxes.push(box);
        const rest = tower.slice(0, -1);
        // Down it comes, while the others sway.
        for (const t0 = clockNow(), ms = 420; ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms), lean = Math.sin(clockNow() / 300) * sway;
          under(lean * 34 * s); me.rot = lean * 0.25;
          top = stack(me, rest, lean);
          Object.assign(box, { x: top.x + side * (1 - t), y: lerp(from, top.y, t * t), turn: top.turn * t });
          if (t >= 1) break;
        }
        fx.burst(top.x, top.y, s, DUST, 6 + i, 8, 10, 300);
        sway = 0.05 + 0.045 * i;
        p.eyes = i < 2 ? 'center' : 'wide';
        await balance(160, t => { me.jump = -Math.sin(t * Math.PI) * (0.8 + 0.35 * i) * s; });
        me.jump = 0;
        if (i === 1) p.eyes = 'up';
        await balance(i === n - 1 ? 1000 : 180);
      }
      // Everything stands.
      const from = sway;
      await balance(500, t => { sway = from * (1 - t); });
      p.eyes = 'closed';
      await balance(350);
      p.eyes = 'center';
      bird = gullProp(me, { x: clamp(top.x - dir * 60 * s, -8 * s, env.W + 8 * s), y: Math.max(8 * s, top.y - 12 * s) });
      await gullFlies(g, bird, () => top, 850, 1);
      bird.look = 'sit'; bird.dir = dir;
      Object.assign(bird, { x: top.x, y: top.y });
      p.eyes = 'up';
      await wait(620, g);
      // That was one too many.
      p.eyes = 'wide';
      const far = tower.length > 3 ? 0.95 : 1.15;
      await animate(850, g, t => {
        const lean = dir * far * t * t * t;
        under(-lean * 4 * s);
        top = stack(me, tower, lean);
        Object.assign(bird, { x: top.x, y: top.y, turn: top.turn });
      });
      // A deep breath, and up.
      const nine = CARGO.map(box => ({ ...box, ...placeOf(me, box) })), held = { lean: dir * far };
      let up = -1;
      bird.look = null; bird.turn = 0;
      const birdAt = { x: bird.x, y: bird.y };
      const flying = (async () => {
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const ms = clockNow() - t0;
          if (ms < 400) {                                                          // (it breathes in: spout.js)
            stack(me, tower, held.lean * (1 + 0.12 * ms / 400));
            bird.x = birdAt.x + dir * ms / 400 * 6 * s; bird.y = birdAt.y - ms / 400 * 8 * s;
            continue;
          }
          if (up < 0) {
            up = clockNow();
            p.variant = 'bare';
            prop.boxes.push(...nine);
            pulse(me, 'stretch');
            [...tower].forEach((b, i) => Object.assign(b, { x0: b.x, y0: b.y, vx: (dir * (6 + 9 * i) + (i % 2 ? 6 : -10)) * s, vy: -(64 + 8 * i) * s, spin: (i % 2 ? 1 : -1) * (3 + i) }));
          }
          const t = (clockNow() - up) / 1000;
          tower.forEach((b, i) => {
            if (b.hidden) return;
            b.x = b.x0 + b.vx * t; b.y = b.y0 + b.vy * t + 14 * s * t * t;
            if (b.vy) b.turn += b.spin * 0.016;
            // Away they go: a twinkle, high up.
            if (!nine.includes(b) && (b.y < 6 * s || t > 0.85 + i * 0.05)) { b.hidden = true; fx.star(b.x, Math.max(4 * s, b.y), 600); }
          });
          bird.dir = Math.cos(t * 2.2) * dir < 0 ? -1 : 1;
          bird.x = birdAt.x + dir * (6 + 10 * Math.sin(t * 2.2)) * s; bird.y = Math.max(8 * s, birdAt.y - (8 + 6 * t) * s);
          if (t > 1.15) return;
        }
      })();
      await Promise.all([blow(g, { height: 16, ms: 750, rainbow: false }), flying]);
      p.eyes = 'up';
      // Its own come back, one after the other, and each knows where it belongs.
      const t1 = clockNow(), way = 480, gap = 65, high = nine.map(b => Math.max(-3 * s, me.y - (46 + 3 * (b.at[0] % 4)) * s)), over = way + gap * (nine.length - 1);
      const start = nine.map((b, i) => placeOf(me, b).x + ((i * 5) % 9 - 4) * 1.2 * s);
      for (let t = 0; t < over; t = clockNow() - t1) {
        await tick(g);
        nine.forEach((b, i) => {
          const d = clamp((clockNow() - t1 - gap * i) / way, 0, 1), home = placeOf(me, b);
          b.hidden = d <= 0;
          b.x = lerp(start[i], home.x, d); b.y = lerp(high[i], home.y, d * d); b.turn = (i % 2 ? 1 : -1) * Math.PI * (1 - d);
          if (d >= 1 && !b.home) { b.home = true; fx.burst(home.x, home.y, s, DUST, 3, 5, 10, 240); }
        });
      }
      p.variant = null;
      props.delete(prop);
      await dip(g, 0.9, 220);
      // And the gull, onto the last one.
      const seat = () => { const q = placeOf(me, CARGO.at(-1)); return { x: q.x, y: q.y - 2 * s }; };
      p.eyes = 'up';
      await gullFlies(g, bird, seat, 700, 1);
      bird.look = 'sit'; bird.dir = dir;
      Object.assign(bird, seat());
      p.eyes = 'wide';                                    // nothing falls?
      await wait(650, g);
      p.eyes = 'closed';
      bird.look = 'call';
      await wait(420, g);
      bird.look = 'sit';
      await wait(200, g);
      const back = me.x - home().x, away = { x: bird.x + dir * 70 * s, y: Math.max(-10 * s, bird.y - 40 * s) };
      p.eyes = 'center';
      await Promise.all([gullFlies(g, bird, () => away, 900, 1), animate(500, g, t => { under(back * (1 - easeInOut(t))); })]);
    } finally {
      props.delete(prop);
      if (bird) props.delete(bird);
      Object.assign(me, { moving: false, rot: 0, rotAround: 'feet', jump: 0 });
      if (p.variant === 'bare') p.variant = null;
      p.eyes = 'center';
    }
  },
};
