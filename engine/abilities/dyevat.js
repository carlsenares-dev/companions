// Through the dyer's vats (Nila), to somewhere far, the way it all began: a big clay vat of indigo comes up, he
// jumps in, and over there he comes out of another, dripping. Now and then it's the wrong vat, and he comes out
// in quite another color. He looks at himself. Then he goes down again, please, and comes up blue.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, chance, pick, rand } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { goalOrShow } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { redyed, onFours } from './bluedye.js';

const HIGH = 9, HALF = 11;       // the vat: its rows above the ground, and half its width
const CLAY = ['#D58A5A', '#B5643C', '#8A4527'], DOTS = '#F1D9B0';
// Other people's vats: the color, its shade, its light and what it does to his muzzle.
const OTHERS = [
  { I: '#F0569B', i: '#B02E74', h: '#FF86BC', l: '#FFD3E6', m: '#FFF0F7' },       // pink
  { I: '#F2C12E', i: '#BE8714', h: '#FFDF6B', l: '#FFF3C0', m: '#FFFBE8' },       // turmeric
  { I: '#58B947', i: '#358530', h: '#86D96A', l: '#DDF7C4', m: '#F4FFE8' },       // green
];

function vatProp(me, x, y, s, other) {
  const own = me.look.dyeOver?.own || me.look, dye = k => (other ? other[k] : own.color('@' + k, 0, 0, clockNow()));
  const vat = { kind: 'vat', owner: me, x, y, s, up: 0, bubbles: [], dye };
  const box = (c, r, w, h, color) => { env.ctx.fillStyle = color; env.ctx.fillRect(Math.round(vat.x) + c * vat.s, Math.round(vat.y) + r * vat.s, w * vat.s, h * vat.s); };
  const top = () => -Math.round(HIGH * vat.up);
  // Behind him: the far rim and the dye.
  vat.draw = now => {
    const t = top(); if (!t) return;
    box(-HALF + 1, t - 1, 2 * HALF - 2, 1, CLAY[1]);
    box(-HALF + 2, t, 2 * HALF - 4, 1, dye('i'));
    vat.bubbles = vat.bubbles.filter(b => now - b.at < 460);
    for (const b of vat.bubbles) { const n = now - b.at < 180 ? 1 : 2; box(b.c, t - n, n, n, dye('h')); }
  };
  // In front of him: the vat's side.
  vat.drawFront = () => {
    const t = top(); if (!t) return;
    box(-HALF, t, 2, 1, CLAY[0]); box(HALF - 2, t, 2, 1, CLAY[2]);
    box(-HALF, t + 1, 2 * HALF, 1, CLAY[0]);
    for (let r = t + 2; r < 0; r++) {
      const k = r - t, inn = k === 2 ? 1 : r === -1 ? 3 : r === -2 ? 1 : 0;
      box(-HALF + inn, r, 2 * HALF - 2 * inn, 1, CLAY[1]);
      box(-HALF + inn, r, 2, 1, CLAY[0]); box(HALF - inn - 3, r, 3, 1, CLAY[2]);
      if (k === 4) for (let c = -HALF + 3; c < HALF - 3; c += 3) box(c, r, 1, 1, DOTS);
    }
    if (t < -4) { box(-3, t + 1, 2, 3, dye('I')); box(5, t + 1, 1, 2, dye('I')); }      // where it ran over
  };
  props.add(vat);
  return vat;
}
function splash(vat, n, power) {
  const { s } = vat;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: vat.x + rand(-7, 7) * s, y: vat.y - HIGH * s, vx: rand(-1, 1) * power * 0.7 * s, vy: -rand(0.4, 1) * power * s, g: 70 * s,
    life: rand(420, 760), size: rand(0.6, 1.3), color: vat.dye(i % 3 === 2 ? 'h' : i % 3 ? 'i' : 'I'), fade: 1 });
}
const blub = vat => vat.bubbles.push({ c: Math.round(rand(-7, 5)), at: clockNow() });

// Up over the rim out of the vat, or down into it. He's cut off at the ground, and the vat hides the rest.
async function rise(g, ms) {
  const me = g.me, s = me.s;
  await animate(ms, g, t => { me.sink = Math.max(0, 1 - t * 2.2); me.jump = 4 * 15 * s * t * (1 - t) ; });
  me.sink = 0; me.jump = 0;
}

export default {
  label: 'Goes through the dyer\'s vats',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dist = Math.hypot(end.x - me.x, end.y - me.y);
    const other = chance(0.3) ? pick(OTHERS) : null;
    let vat = null, there = null, coat = null;
    try {
      setShape(me, 'normal', 'front');
      vat = vatProp(me, me.x, me.y, me.s);
      p.eyes = 'down';
      await animate(320, g, t => { vat.up = t; me.jump = Math.round(3 * t) * me.s; });
      p.eyes = 'closed';
      // Up, and in.
      const s = me.s;
      await animate(520, g, t => { me.jump = (3 * (1 - t) + 4 * 15 * t * (1 - t)) * s; me.sink = t > 0.7 ? (t - 0.7) / 0.3 : 0; });
      me.sink = 1; me.jump = 0;
      splash(vat, 20, 26);
      blub(vat); await wait(160, g); blub(vat); await wait(160, g);
      me.alpha = 0;
      const gone = vat;
      // (Its window closed before he's there: he's back where he went in.)
      const under = () => { goalOrShow(me, spot); };
      await animate(260, g, t => { gone.up = 1 - t; under(); });
      props.delete(vat); vat = null;
      await animate(clamp(dist / (320 * me.s), 0.1, 0.6) * 1000, g, under);
      end = spotPoint(me, spot) || end;
      Object.assign(me, { x: end.x, y: end.y, s: spotScale(me, spot) });
      there = vatProp(me, end.x, end.y, me.s, other);
      await animate(300, g, t => { there.up = t; under(); });
      for (let k = 0; k < 3; k++) { blub(there); await animate(130, g, under); }
      if (other) {
        // Oh. That was the wrong one.
        coat = redyed(me, letter => letter); me.look.color = wrong(me, other);
        onFours(me); p.eyes = 'closed'; me.sink = 1; me.alpha = 1;
        splash(there, 14, 20);
        await animate(300, g, t => { me.sink = 1 - t; me.jump = Math.round(3 * t) * me.s; });
        await wait(420, g);
        p.eyes = 'center'; await wait(500, g);
        p.eyes = 'down'; await wait(650, g);
        p.eyes = 'wide'; await wait(700, g);
        p.eyes = 'closed'; await wait(250, g);
        await animate(420, g, t => { me.sink = t; me.jump = Math.round(3 * (1 - t)) * me.s; });
        blub(there); await wait(260, g);
        const from = there;
        props.delete(there); there = vatProp(me, me.x, me.y, me.s); there.up = 1; from.up = 0;
        blub(there); await wait(300, g); blub(there); await wait(220, g);
        coat(); coat = null;
      }
      onFours(me); me.sink = 1; me.alpha = 1; p.eyes = 'center';
      splash(there, 20, 26);
      const down = there;
      await rise(g, 620);
      splash(down, 6, 10);
      await animate(260, g, t => { down.up = 1 - t; });
      pulse(me, 'squash');
    } finally {
      if (vat) props.delete(vat);
      if (there) props.delete(there);
      coat?.();
      Object.assign(me, { sink: 0, jump: 0, alpha: 1 });
      if (p.variant === null) p.eyes = 'center';
    }
    await wait(150, g);
  },
};
// His colors out of somebody else's vat: his fur, but not his crown, his nose and the tip of his tail.
function wrong(me, other) {
  const own = me.look.dyeOver.own;
  return (tag, c, r, now) => { const k = tag[0] === '@' ? tag[tag.length - 1] : ''; return other[k === 'p' ? 'I' : k] || own.color(tag, c, r, now); };
}
