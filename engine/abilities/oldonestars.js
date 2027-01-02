// When the stars are right, says the story, it's the end of the world. They never quite are. It opens a piece of night over its head and
// straightens them itself with a feeler, one here, and then one there slips off again. And then they are right! All in a row! Its shadow
// grows, and grows, and burns with its eyes ... and one star falls down and hits it on the head. In another eon, then.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, easeOut, easeInOut, isCurrent, may } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { mouthOf } from './anybody.js';
import { tentacleProp, pullBack } from './tentacle.js';
import { shadowOf, shadowTo, beatWings, upright } from './oldoneparts.js';

const NIGHT = ['#1C1B4B', '#262461', '#14133A'], WIDE = 17, TALL = 7, APART = 6;
const STAR = [[0, 0, 0], [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1]];

// The piece of night behind it, with five stars in it: each `y` off the row (its pixels), and `lit` how much they shine together.
function nightProp(me, close = 0) {
  const o = { kind: 'oldnight', owner: me, layer: -1, alpha: 1, open: 0, lit: 0, stars: [0, 3, 0, -3, 0].map((y, i) => ({ x: (i - 2) * APART, y, there: true, shown: 0 })) };
  if (close) o.stars = [-4, 0, 4].map((x, i) => ({ x: x * close, y: i === 2 ? 2 : 0 }));
  o.at = close
    ? () => ({ x: Math.round(me.x), y: Math.round(me.y - (Math.max(15, -(me.rig?.hatTop ?? 0)) + 6) * me.s) })
    : () => ({ x: clamp(me.x, (WIDE + 1) * me.s, env.W - (WIDE + 1) * me.s), y: Math.max(me.y - 25 * me.s, (TALL + 1) * me.s) });
  o.star = i => { const q = o.at(), k = o.stars[i]; return { x: q.x + k.x * me.s, y: q.y + (close ? Math.round(k.y) : k.y) * me.s }; };
  o.draw = now => {
    if (close) {
      const { ctx } = env, s = me.s, q = o.at();
      for (let r = -2; r <= 4; r++) {
        const w = r === -2 || r === 4 ? 4 : 5;
        ctx.fillStyle = r === -2 || r === 4 ? NIGHT[2] : NIGHT[1];
        ctx.fillRect(q.x - w * s, q.y + r * s, (2 * w + 1) * s, s);
      }
      for (let i = 0; i < o.stars.length; i++) {
        const k = o.star(i);
        starAt(k.x, k.y, s, now, false, true);
      }
      return;
    }
    if (o.open <= 0.02) return;
    const { ctx } = env, s = me.s, q = o.at(), X = Math.round(q.x), Y = Math.round(q.y), W = WIDE * o.open, H = TALL * o.open;
    for (let r = -Math.floor(H); r <= H; r++) {
      const w = Math.round(W * Math.sqrt(Math.max(0, 1 - (r / (H + 0.6)) ** 2)) + 0.8 * Math.sin(r * 2.1 + now / 500));
      if (w < 1) continue;
      ctx.fillStyle = NIGHT[2]; ctx.fillRect(X - w * s, Y + r * s, 2 * w * s, s);
      ctx.fillStyle = NIGHT[Math.abs(r) % 2]; ctx.fillRect(X - (w - 1) * s, Y + r * s, (2 * w - 2) * s, s);
    }
    if (o.lit > 0) { ctx.fillStyle = '#FFD24A'; const w = 2 * APART * o.lit * s; ctx.fillRect(X - w, Y - s / 4, 2 * w, s / 2); }
    o.stars.forEach((k, i) => { if (k.there && k.shown > 0) starAt(X + k.x * s, Y + k.y * s, s * k.shown, now + i * 370, o.lit > 0.5); });
  };
  props.add(o);
  return o;
}
function starAt(x, y, s, now, lit, steady = false) {
  const { ctx } = env, a = ctx.globalAlpha, dim = lit || steady ? 1 : 0.35 + 0.3 * Math.sin(now / 260);
  for (const [c, r, arm] of STAR) {
    ctx.globalAlpha = a * (arm ? dim : 1); ctx.fillStyle = steady ? (arm ? '#ABA9F0' : '#DAD9FF') : arm ? (lit ? '#FFD24A' : '#B9C6FA') : '#FFFFFF';
    const half = steady ? 0 : 0.5, u = steady ? s : Math.ceil(s);
    ctx.fillRect(Math.round(x + (c - half) * s), Math.round(y + (r - half) * s), u, u);
  }
  ctx.globalAlpha = a;
}

// A feeler goes out to star i and holds it; push() moves the star back into the row.
async function reachFor(g, sky, i, bend) {
  const f = tentacleProp(g.me, { from: () => mouthOf(g.me), to: () => sky.star(i), bend, front: true });
  await animate(300, g, t => { f.reach = easeOut(t); });
  return f;
}
const push = (g, sky, i, ms = 420) => { const k = sky.stars[i], y = k.y; return animate(ms, g, t => { k.y = lerp(y, 0, easeInOut(t)); }); };
const slip = (g, sky, i, y) => animate(520, g, t => { sky.stars[i].y = y * (t < 0.75 ? (t / 0.75) ** 2 * 1.15 : 1.15 - 0.15 * (t - 0.75) / 0.25); });
const click = q => fx.star(q.x, q.y, 380);

// A feeler straightens one star, and the little patch of night fades without a sound.
async function quiet(g) {
  const { me } = g;
  standHere(me);
  if (!me.anchor) return;
  const { pose: p, target } = me, { eyes, blink, pace } = p;
  const dir = me.x <= env.W / 2 ? 1 : -1;
  let sky, feeler;
  try {
    setShape(me, 'normal', 'front');
    Object.assign(p, { eyes: 'up', blink: false, pace: 0 });
    sky = nightProp(me, dir);
    sky.alpha = 0;
    await animate(1300, g, t => { sky.alpha = easeInOut(t); });
    await wait(1000, g);
    feeler = tentacleProp(me, {
      from: () => ({ x: me.x + dir * 5.5 * me.s, y: me.y - 7.5 * me.s }),
      to: () => { const q = sky.star(2); return { x: q.x + 0.5 * me.s, y: q.y + 2.5 * me.s }; },
      bend: dir * 0.28, still: true,
    });
    await animate(1450, g, t => { feeler.reach = easeInOut(t); });
    await push(g, sky, 2, 1450);
    await pullBack(g, feeler, 1100);
    p.eyes = 'closed';
    await wait(1450, g);
    await animate(1300, g, t => { sky.alpha = 1 - easeInOut(t); });
  } finally {
    if (sky) props.delete(sky);
    if (feeler) props.delete(feeler);
    Object.assign(p, { eyes, blink, pace });
    me.target = target;
  }
}

export default {
  label: 'Moves stars',
  size: 'small',
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    let sky = null, shadow = null, fallen = null;
    const arms = [], look = q => { p.eyes = q === 1 ? 'left' : q === 3 ? 'right' : 'up'; };
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'up'; p.armL = p.armR = 2.4;
      sky = nightProp(me);
      await animate(520, g, t => { sky.open = easeOut(t); });
      for (const [i, k] of sky.stars.entries()) animate(260 + i * 130, g, t => { k.shown = clamp((t * (260 + i * 130) - i * 130) / 260, 0, 1); }).catch(() => {});
      await wait(1000, g);
      p.armL = p.armR = 'side'; p.eyes = 'center';
      await say(g, 'Nearly.', 700);
      // That one up a bit ... and that one slips.
      const set = async i => { look(i); arms.push(await reachFor(g, sky, i, i === 1 ? -0.25 : 0.25)); await push(g, sky, i); click(sky.star(i)); };
      const letGo = () => { for (const f of arms.splice(0)) pullBack(g, f, 220).catch(() => {}); };
      await set(1);
      sky.stars[3].y = -3; await wait(160, g); letGo();
      await wait(240, g);
      await set(3);
      const down = slip(g, sky, 1, 3); down.catch(() => {});
      await wait(300, g); look(1); await down; letGo();
      p.eyes = 'closed'; await wait(420, g);
      await set(1);
      const off = slip(g, sky, 3, -3); off.catch(() => {});
      await wait(300, g); p.eyes = 'right'; await off;
      p.eyes = 'center'; await wait(420, g);
      // So with two.
      await set(3);
      p.eyes = 'up'; await wait(700, g);
      letGo();
      await wait(650, g);
      p.eyes = 'wide'; await wait(300, g);
      await animate(420, g, t => { sky.lit = t; });
      for (const i of [0, 1, 2, 3, 4]) click(sky.star(i));
      // They are right.
      shadow = shadowOf(me);
      shadow.eyes = 0;
      p.armL = p.armR = 2.6;
      await animate(1500, g, t => { beatWings(me, 130); shadow.k = easeInOut(t); shadow.eyes = clamp(t * 4 - 3, 0, 1); me.rotAround = 'feet'; me.rot = 0.03 * t * Math.sin(clockNow() / 21); });
      me.rot = 0; p.variant = 'spread'; shadow.k = 1; shadow.eyes = 1;
      await say(g, 'THE STARS ARE RIGHT!', 1500);
      // Plink.
      const k = sky.stars[2], from = sky.star(2);
      for (const y of [0.6, -0.4, 0.8]) { k.y = y; await wait(110, g); }
      p.eyes = 'up'; k.there = false; sky.lit = 0;
      const head = () => ({ x: me.x, y: me.y - 16 * s });
      fallen = { kind: 'fallenstar', owner: me, x: from.x, y: from.y, big: 1, alpha: 1, drawFront(now) { if (fallen) starAt(fallen.x, fallen.y, s * fallen.big, now, true); } };
      props.add(fallen);
      await animate(300, g, t => { const h = head(); fallen.x = lerp(from.x, h.x, t); fallen.y = lerp(from.y, h.y, t * t); });
      pulse(me, 'squash'); click(head()); p.eyes = 'closed'; p.variant = null; p.armL = p.armR = 'side';
      const gone = shadowTo(g, shadow, 0, 260); gone.catch(() => {});
      const side = me.x < env.W / 2 ? 1 : -1;
      await animate(420, g, t => { fallen.x = me.x + side * 11 * s * t; fallen.y = lerp(me.y - 16 * s, me.y - 1.5 * s, t * t) - 12 * s * t * (1 - t); });
      await gone;
      p.eyes = 'up'; await wait(650, g);
      p.eyes = side > 0 ? 'right' : 'left'; await wait(650, g);
      p.eyes = 'center'; await wait(200, g);
      await say(g, 'In another eon, then.', 1500);
      await animate(420, g, t => { sky.open = 1 - easeInOut(t); fallen.big = 1 - t; });
    } finally {
      for (const o of [sky, shadow, fallen, ...arms]) if (o) props.delete(o);
      if (isCurrent(g)) upright(me);
    }
  },
};
