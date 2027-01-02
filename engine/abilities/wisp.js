// Playing with a wisp of fire: it drives its bident into the ground, and a little flame with eyes
// lights on its palm. It tosses it from hand to hand over its head, faster and faster, lets it
// circle its head while it follows it with its eyes, catches it again and pinches it into a tiny
// grinning skull of fire, chuckles, and blows it out. Then it takes its bident back.
//
// It drives its own weapon into the ground (weapons.js); the wisp is its fire (fire.js). Somebody painted has neither a
// weapon nor a taste for skulls: its flame is blown out as it is.

import { may, env, wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { plantSpear, pullSpear, EMPTY } from './weapons.js';
import { fireOf, flame } from './fire.js';
import { smoke } from './souls.js';
import { fitted, painted } from './anybody.js';

// The wisp: a flame with two eyes, or a little skull of fire (its jaw open or shut), (0, 0) its
// bottom middle. Rows from the top: f flame (its shade from the top down), e an eye.
const WISP = ['.f.', '.ff.', 'fffff', 'fefef', 'fffff', '.fff.'];
const SKULL = { shut: ['.fff.', 'fffff', 'fefef', 'ffeff', '.fff.', '.f.f.'], open: ['.fff.', 'fffff', 'fefef', 'ffeff', '.fff.', '.....', '.f.f.'] };

function wispProp(me, fire, k, { steady = false, s = me.s } = {}) {
  const w = { kind: 'wisp', owner: me, alpha: 1, x: 0, y: 0, size: 0, look: 'wisp', drawFront(now) {
    if (w.size <= 0) return;
    const rows = w.look === 'wisp' ? WISP : SKULL[w.look], H = rows.length, px = [];
    rows.forEach((row, r) => {
      const off = Math.floor((5 - row.length) / 2);
      [...row].forEach((ch, c) => {
        if (ch === '.') return;
        px.push([c + off - 2, r - H, ch === 'e' ? '#0B0A12' : steady ? fire[r < 2 ? 2 : r < 4 ? 3 : 4] : flame(fire, c, r, now, w.look === 'wisp' ? (r / H) * 2.2 : 0.7)]);
      });
    });
    if (steady) {
      blit(px, w.x, w.y, k, now, null);
      return;
    }
    // A soft glow round it: the cells next to it, faint.
    const ctx = env.ctx, a = ctx.globalAlpha, filled = new Set(px.map(([c, r]) => c + ',' + r)), glow = new Map();
    for (const [c, r] of px) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!filled.has((c + dc) + ',' + (r + dr))) glow.set((c + dc) + ',' + (r + dr), [c + dc, r + dr, fire[2]]);
    ctx.globalAlpha = a * 0.3;
    blit([...glow.values()], w.x - k / 2, w.y, k, now, null);
    ctx.globalAlpha = a;
    blit(w.size < 1 ? px.filter(([, r]) => r >= -Math.ceil(H * w.size)) : px, w.x - k / 2, w.y, k, now, null);
    if (Math.random() < 0.3) fx.emit({ kind: 'square', x: w.x + rand(-1, 1) * k, y: w.y - H * k, vy: -rand(4, 8) * s, life: rand(200, 320), size: 0.35, color: pick(fire.slice(0, 2)), shrink: true, fade: 1 });
  } };
  props.add(w);
  return w;
}

const LOW = 1.15;             // how far his arms are out for it, radians: under his beard

// The flame passes low between his hands three times and goes out in his palm.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const w = wispProp(me, fireOf(me), Math.max(1, Math.round(me.s * 0.6)), { steady: true });
  Object.assign(w, { size: 1, alpha: 0 });
  const put = (from, to, t, alpha) => {
    const s = me.s, a = handPoint(me, from), b = handPoint(me, to);
    w.x = me.x + Math.round((lerp(a.x, b.x, t) - me.x) / s) * s;
    w.y = me.y + Math.min(-1, Math.round((lerp(a.y, b.y, t) - me.y) / s) - 1) * s;
    w.alpha = alpha;
  };
  try {
    Object.assign(p, { grip: EMPTY, eyes: 'right' });
    put('R', 'R', 0, 0);
    await animate(1700, g, t => {
      p.armR = p.armL = LOW * easeInOut(Math.min(1, t * 1.6));
      put('R', 'R', 0, Math.max(0, (t - 0.35) / 0.65));
    });
    for (let k = 0; k < 6; k++) {
      const from = k % 2 ? 'L' : 'R', to = k % 2 ? 'R' : 'L';
      await animate(1550, g, t => {
        put(from, to, easeInOut(t), 1);
        p.eyes = t < 0.5 ? (from === 'R' ? 'right' : 'left') : (to === 'R' ? 'right' : 'left');
      });
    }
    await animate(1550, g, t => {
      p.armR = p.armL = lerp(LOW, 0, easeInOut(t));
      put('R', 'R', 0, 1 - t);
    });
  } finally {
    props.delete(w);
    Object.assign(p, { grip: null, armL: 'side', armR: 'side', eyes: 'center' });
  }
}

export default {
  label: 'Plays with fire',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, s = me.s, p = me.pose, fire = fireOf(me);
    if (!me.anchor || me.anchor.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const own = !painted(me), stuck = own ? await plantSpear(g, 8) : null, { bw, bh, leg } = me.shapes.normal, high = fitted(1, bh + leg, 19, 23);
    const k = Math.max(1, Math.round(s * 0.6));
    const w = wispProp(me, fire, k, { s });
    const on = arm => { const h = handPoint(me, arm); return { x: h.x, y: h.y - s }; };
    const toss = async (from, to, ms, up) => {
      const a = on(from);
      p['arm' + from] = 'reach';
      await animate(ms, g, t => {
        const b = on(to), m = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) - Math.sin(Math.PI * t) * up * s };
        Object.assign(w, m);
        p.eyes = t < 0.35 ? (from === 'R' ? 'right' : 'left') : t < 0.65 ? 'up' : (to === 'R' ? 'right' : 'left');
        if (t > 0.3) p['arm' + from] = 'hold';
      });
    };
    try {
      // A little flame lights on its palm.
      p.armR = 'hold'; p.armL = 'hold';
      await wait(250, g);
      p.eyes = 'right';
      Object.assign(w, on('R'));
      fx.burst(w.x, w.y, s, fire.slice(0, 3), 6, 5, 0, 300);
      await animate(400, g, t => { w.size = easeOut(t); Object.assign(w, on('R')); });
      await wait(300, g);
      // Hand to hand over its head, faster and faster.
      const times = [560, 480, 400, 340];
      for (let i = 0; i < times.length; i++) await toss(i % 2 ? 'L' : 'R', i % 2 ? 'R' : 'L', times[i], (16 - i * 2) * high);
      // It lets it circle its head, and follows it with its eyes.
      const head = () => pointOf(me, own ? [5, 6] : [(bw - 1) / 2, bh * 0.4]);
      await animate(1800, g, t => {
        const c = head(), a = t * Math.PI * 4 + Math.PI / 2;
        w.x = c.x + Math.cos(a) * (bw / 2 + 4.5) * s; w.y = c.y + Math.sin(a) * 4 * s;
        p.eyes = Math.cos(a) < -0.4 ? 'left' : Math.cos(a) > 0.4 ? 'right' : 'up';
      });
      const from = { x: w.x, y: w.y };
      await animate(260, g, t => { const b = on('R'); w.x = lerp(from.x, b.x, t); w.y = lerp(from.y, b.y, t); });
      p.eyes = 'right';
      if (own) {                                             // pinched into a little grinning skull
        p.armL = 'reach';
        await wait(220, g);
        fx.burst(w.x, w.y - 3 * k, s, fire.slice(0, 3), 6, 4, 0, 260);
        w.look = 'shut';
        p.armL = 'hold';
        for (let i = 0; i < 4; i++) { w.look = i % 2 ? 'shut' : 'open'; if (i % 2 === 0) pulse(me, 'squash'); await wait(170, g); }
        w.look = 'shut';
      }
      await wait(300, g);
      // Blown out.
      p.eyes = 'closed';
      pulse(me, 'stretch');
      smoke(me, w.x, w.y - 3 * k, 6, 2);
      w.size = 0;
      await wait(450, g);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    } finally {
      props.delete(w);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
    if (own) await pullSpear(g, stuck);
  },
};
