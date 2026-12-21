// The rattle of her sistrum (Bastet), whose jingling drove evil away, as the Egyptians believed:
// she sits up like her statue and her golden sistrum appears before her in a glint; she taps it
// with her paw and it rings out, shaking, its little discs jingling, and rings of golden sound roll
// out over the pest. It shudders, reels, and keels over. In a duel the rings land as a blow.
//
// The sistrum and its rings of sound are for her cat court too (catcourt.js); their gold is her
// outfit's (sunlight.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, hash, easeOut } from '../core.js';
import { props } from '../stage.js';
import { killMite, miteTo } from '../acts.js';
import { sitDown, standUp } from './sitdown.js';
import { strike } from './catposes.js';
import { drawTurned } from './weapons.js';
import { glint } from './moonlight.js';
import { sunOf, sparkle } from './sunlight.js';

// The sistrum, standing on its handle: a loop of gold with two crossbars, a little disc (j) at each
// end of them that jingles, on a handle with a foot. (0, 0) is the foot of the handle.
const ART = [
  '..YGY..',
  '.G...G.',
  'jGgggGj',
  '.G...G.',
  'jGgggGj',
  '.G...G.',
  '..GgG..',
  '...g...',
  '...G...',
  '...g...',
  '..gGg..',
];
const FOOT = [3, ART.length - 1];
// Its pixels in her gold; jingling, the discs jump out a pixel every other moment.
function sistrumPx(sun, now, jingle) {
  const color = { Y: sun[1], G: sun[2], g: sun[3], j: sun[1] }, out = jingle && Math.floor(now / 70) % 2 ? 1 : 0, px = [];
  ART.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    const dc = ch === 'j' ? (c < FOOT[0] ? -out : out) : 0;
    px.push([c - FOOT[0] + dc, r - FOOT[1], color[ch]]);
  }));
  return px;
}

// The sistrum as a prop in front of everyone, its foot where `at()` says (read every frame), `lift`
// of her pixels higher; turned `angle` (radians) about its foot, jingling while `jingle`.
export function sistrumProp(me, at) {
  const sun = sunOf(me);
  const prop = { kind: 'sistrum', owner: me, alpha: 0, angle: 0, lift: 0, jingle: false };
  prop.foot = () => { const q = at(); return { x: q.x, y: q.y - prop.lift * me.s }; };
  // The middle of its loop, where the sound comes from.
  prop.top = () => { const q = prop.foot(), k = 7 * me.s; return { x: q.x + Math.sin(prop.angle) * k, y: q.y - Math.cos(prop.angle) * k }; };
  prop.drawFront = now => { const q = prop.foot(); drawTurned(sistrumPx(sun, now, prop.jingle), q.x, q.y, me.s, prop.angle, null, now); };
  props.add(prop);
  return prop;
}

// Where it stands when she holds it up, sitting facing `face`: just before her paws.
export const beforeHer = (me, face) => () => ({ x: me.x + face * 11 * me.s, y: me.y - 2 * me.s });

// Rings of golden sound rolling out of from() (read every frame): n of them, `every` ms apart, each
// growing at `speed` of her pixels a second until it's `reach` across and gone. Toward `dir` (1
// right, -1 left) they're arcs; with dir 0 they go out all round, flattened, like ripples.
export function soundRings(me, from, { dir = 0, n = 4, every = 240, speed = 48, reach = 40 } = {}) {
  const sun = sunOf(me), t0 = clockNow();
  const prop = { kind: 'rings', owner: me, alpha: 1, t0 };
  prop.drawFront = now => {
    const ctx = env.ctx, s = me.s, q = from(), u = Math.max(1, Math.round(s * 0.7)), a0 = ctx.globalAlpha;
    for (let k = 0; k < n; k++) {
      const R = 2 + ((now - t0 - k * every) / 1000) * speed;
      if (R < 2 || R > reach) continue;
      const steps = Math.round(dir ? R * 1.1 + 3 : R * 4 + 8);
      ctx.globalAlpha = a0 * Math.min(1, 1.4 * (1 - R / reach));
      for (let i = 0; i <= steps; i++) {
        if (hash(k, i, Math.floor(now / 90)) < 0.18) continue;          // it shimmers
        const a = dir ? (dir > 0 ? 0 : Math.PI) + (i / steps - 0.5) * 1.1 : (i / steps) * 2 * Math.PI;
        ctx.fillStyle = sun[1 + ((i + k) % 2)];
        ctx.fillRect(Math.round(q.x + Math.cos(a) * R * s - u / 2), Math.round(q.y + Math.sin(a) * R * s * (dir ? 1 : 0.4) - u / 2), u, u);
      }
    }
    ctx.globalAlpha = a0;
  };
  props.add(prop);
  return prop;
}

// The sistrum shaken for ms: it rocks on its foot, its discs jingling. fn(t) runs alongside.
export async function rattle(g, st, ms, fn = () => {}) {
  st.jingle = true;
  try { await animate(ms, g, t => { st.angle = 0.32 * Math.sin(t * ms / 1000 * Math.PI * 2 * 5) * Math.min(1, (1 - t) * 5); fn(t); }); }
  finally { st.jingle = false; st.angle = 0; }
}

const SPEED = 48;            // how fast the rings roll out, her pixels a second

export default {
  label: 'Rattles her sistrum',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, sun = sunOf(me);
    let st = null, rings = null;
    try {
      await sitDown(g, dir);
      // The sistrum appears before her in a glint.
      st = sistrumProp(me, beforeHer(me, dir));
      glint(me, st.top().x, st.top().y, { color: sun[0], arm: 3, life: 600 });
      await animate(320, g, t => { st.alpha = t; st.lift = 3 * (1 - easeOut(t)); });
      await wait(220, g);
      // A tap of her paw, and it rings out over the pest.
      strike(me, 'swat', dir);
      await wait(130, g);
      strike(me, 'sit', dir);
      const far = Math.abs(mite.x - st.top().x) / s, dx0 = mite.dx;
      rings = soundRings(me, () => st.top(), { dir, reach: far + 12, speed: SPEED, n: 4 });
      const ms = 1300, at = Math.min(0.8, (Math.max(0, far - 3) / SPEED) * 1000 / (ms * (g.tempo ?? 1)));
      let struck = false;
      await rattle(g, st, ms, t => {
        if (t < at) return;
        if (!struck) { struck = true; mite.hit = 1; }
        if (!mite.foe && mite.alive) mite.dx = dx0 + Math.sin(t * 90) * 0.6 * s;      // it shudders
      });
      mite.hit = 0;
      if (!mite.foe && mite.alive) {
        mite.dx = dx0;
        await miteTo(g, mite, mite.x - dir * 2 * s, 160);                             // it reels...
        await miteTo(g, mite, mite.x + dir * 3 * s, 200);
      }
      killMite(mite);                                                                 // ...and keels over
      await wait(250, g);
      // The sistrum goes in a glint.
      sparkle(me, st.top().x, st.top().y, 8, 8);
      await animate(260, g, t => { st.alpha = 1 - t; rings.alpha = 1 - t; });
    } finally {
      if (st) props.delete(st);
      if (rings) props.delete(rings);
    }
    await standUp(g);
  },
};
