// Striding on the wind. In the Odyssey Athena binds on her sandals, "golden, immortal, that bore her
// over the water and the boundless earth with the breath of the wind". Side-on to where she's
// going, her sandals light up gold; she steps off into the air and strides across it, up or down,
// as if on a bridge no one else can see, a golden footprint of light under every step and the wind
// streaming past her, and steps lightly down where she wanted to be.
//
// Any way: up, down or across.

import { wait, animate, lerp, rand, pick, easeInOut } from '../core.js';
import { spotPoint, setShape } from '../companion.js';
import * as fx from '../particles.js';

const GOLD = ['#FFF6C8', '#FFE070', '#FFC93C', '#E8A21E'];
const WIND = ['#FFFFFF', '#E6EEF6'];
const SPEED = 50;            // her pixels per second
const STRIDE = 3.2;          // her pixels a step

// Glints of gold off her sandals.
function glint(me, n = 1) {
  const s = me.s;
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: me.x + rand(-2, 2) * s, y: me.y - rand(0, 1) * s, vx: rand(-3, 3) * s, vy: -rand(1, 5) * s,
    life: rand(250, 450), size: rand(0.4, 0.7), color: pick(GOLD), shrink: true, fade: 1 });
}

export default {
  label: 'Walks on wind',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1;
    // Side-on, and her sandals light up.
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(200, g);
    for (let k = 0; k < 3; k++) { glint(me, 3); fx.star(me.x + rand(-2, 2) * me.s, me.y - me.s, 300); await wait(90, g); }
    // Across the air, step by step: a golden footprint under each, the wind streaming past.
    const x0 = me.x, y0 = me.y, s = me.s, lift = Math.max(6, Math.abs(end.x - x0) / s * 0.12);
    const ms = Math.max(600, (Math.hypot(end.x - x0, end.y - y0) / (SPEED * s)) * 1000);
    let walked = 0, steps = 0, last = { x: x0, y: y0 };
    Object.assign(p, { legs: 'walk', stride: 0 });
    try {
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t);
        me.x = lerp(x0, end.x, k); me.y = lerp(y0, end.y, k) - Math.sin(Math.PI * k) * lift * s;
        walked += Math.hypot(me.x - last.x, me.y - last.y) / s;
        last = { x: me.x, y: me.y };
        p.stride = (walked / STRIDE) * Math.PI;
        if (Math.floor(walked / STRIDE) > steps) {                  // a footprint of light where her foot came down
          steps = Math.floor(walked / STRIDE);
          for (const c of [-1, 0, 1]) fx.emit({ kind: 'square', x: me.x + c * s, y: me.y, life: 700, size: 0.8, color: GOLD[1 + (c & 1)], fade: 0.9 });
        }
        glint(me);
        if (Math.random() < 0.35) fx.emit({ kind: 'square', x: me.x + dir * rand(4, 9) * s, y: me.y - rand(3, 14) * s, vx: -dir * rand(30, 50) * s,
          life: 260, size: 0.5, color: pick(WIND), fade: 0.7 });
      });
    } finally {
      Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' });
    }
    me.x = end.x; me.y = end.y;
    glint(me, 6);
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
