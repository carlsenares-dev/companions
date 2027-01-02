// Yoyo's string, for the moves it does on it (stringdrop.js, stringclimb.js, upanddown.js,
// aroundtheworld.js, sleeper.js, cradle.js, walkthedog.js). Not an ability itself.
//
// Wound up, the string is only the curl over its rim (drawn as its arm). In a move it runs from the
// middle of the disc, between its two halves, to the finger loop, which hooks over an edge, lies on
// a friend's hand or stays up in the air as if on somebody's finger. It's drawn behind the disc, so
// it comes out at the rim, in the skin's string colors.

import { env, animate, lerp, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { props } from '../stage.js';

const LOOP = [[-1, -2, 0], [0, -2, 1], [1, -2, 0], [-1, -1, 1], [1, -1, 1], [-1, 0, 0], [0, 0, 1], [1, 0, 0]];   // the finger loop, its bottom on (0, 0)
const TURN = 2 * Math.PI;

// The middle of the disc, and its radius, on screen.
export const hubOf = me => ({ x: me.x, y: me.y - me.jump + me.bob - (me.shape.bh / 2) * me.s });
export const radiusOf = me => (me.shapes.normal.bh / 2) * me.s;

// The string, from its middle to where the loop holds: hold() (a point, read live; null hides it).
// `reach` is how much of the way the loop has got (thrown out and wound in with throwLoop and
// windIn), `sag` how far it hangs down in between, its pixels, `through` points it runs over on its
// way (a figure made with it).
export function stringProp(me, hold, { grid = false, thread = () => me.look } = {}) {
  const str = { kind: 'yoyostring', owner: me, hold, reach: 1, sag: 0, through: null, draw(now) {
    const to = str.hold();
    if (!to || str.reach <= 0) return;
    const s = me.s, u = Math.max(1, Math.round(s * 0.8)), ctx = env.ctx, hub = hubOf(me);
    const [light, dark] = ['@S', '@s'].map(tag => thread().color(tag, 0, 0, now));
    const end = { x: lerp(hub.x, to.x, str.reach), y: lerp(hub.y, to.y, str.reach) };
    const dot = grid ? (x, y, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(to.x + Math.round((x - to.x) / s) * s), Math.round(to.y + Math.round((y - to.y) / s) * s), s, s);
    } : (x, y, color, size = u) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size); };
    let k = 0;
    const line = (a, b, sag = 0) => {
      const n = grid ? Math.max(1, Math.round(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) / s))
        : Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (s * 0.9)) + Math.round(sag));
      if (grid) k = 0;
      for (let i = 0; i <= n; i++, k++) { const t = i / n; dot(lerp(a.x, b.x, t), lerp(a.y, b.y, t) + 4 * sag * s * t * (1 - t), k % 4 < 2 ? light : dark); }
    };
    if (str.through) for (const [a, b] of str.through()) line(a, b);
    line(end, hub, str.sag);
    for (const [c, r, d] of LOOP) dot(end.x + c * s, end.y + r * s, d ? dark : light, s);
  } };
  props.add(str);
  return str;
}

// Its string is out: the curl on its rim is gone, and it turns around its middle.
export function unwind(me) {
  Object.assign(me.pose, { legs: 'none', armL: 'none', armR: 'none' });
  me.rotAround = 'center';
}

// The loop is thrown out to where it holds, and wound in again.
export const throwLoop = (g, str, ms = 260) => animate(ms, g, t => { str.reach = easeOut(t); });
export const windIn = (g, str, ms = 220) => animate(ms, g, t => { str.reach = 1 - t * t; });

// It turns by how far it went along its string (screen pixels), like a real one winding on and off.
export const spinBy = (me, d) => { me.rot += d / (radiusOf(me) * 0.8); };

// Upright again the way it was turning (dir), with a wobble, and the curl back on its rim.
export async function upright(g, dir = 1, ms = 260) {
  const me = g.me, r0 = me.rot % TURN, to = (dir > 0 ? Math.ceil(r0 / TURN - 0.05) : Math.floor(r0 / TURN + 0.05)) * TURN;
  await animate(ms, g, t => { me.rot = lerp(r0, to, easeOut(t)); });
  rewound(me);
}
export function rewound(me) {
  Object.assign(me, { rot: 0, rotAround: 'feet' });
  Object.assign(me.pose, { legs: 'stand', armL: 'side', armR: 'side' });
}

// Spinning on the spot at the end of its string for ms, slowing from fast to slow (turns a second):
// what yo-yo players call a sleeper.
export async function sleeper(g, ms, { dir = 1, from = 4, to = 2.5, each = () => {} } = {}) {
  const me = g.me;
  let last = clockNow();
  await animate(ms, g, t => {
    const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    me.rot += dir * dt * lerp(from, to, t) * TURN;
    each(t);
  });
}
