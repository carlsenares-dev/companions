// What's in the box? (Moby Dock) It takes a container off its back, sets it down in front of it, opens the doors and
// looks in. In there a small whale has just opened a container and is looking in. Somewhat above and behind it two
// doors open in the sky, and a very large eye looks in. Whatever it does, they do. When it sees at last what the
// small one looks at, it looks up. So do they, both of them. The doors shut, all of them at once, and it puts the
// container back and doesn't ask again.
//
// The small one and the large one are drawn from what it looks like now (drawCopy in superposition.js): its skin, its
// hat, its eyes. With no room beside it the container stays on its back, and only the doors in the sky open.
//
// Its look "shipped" is its drawing without the container on top.

import { env, wait, animate, lerp, clamp, easeInOut, easeOut, may } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawCopy } from './superposition.js';
import { roomBeside } from './roombeside.js';
import { CARGO, DUST, boxPx, dip, placeOf, turnedAbout } from './whaleparts.js';
import { blit } from '../pixels.js';

const TOP = CARGO.at(-1);
const SKY = '#E4F4FB', GROUND = '#B9D9E6', EDGE = '#0E3E57';
const SKY_W = 30, SKY_H = 12, LARGE = 3;          // the doors in the sky, in its squares, and how much larger the large one is
const SMALL_W = 30, SMALL_H = 17;                 // what the small one needs for itself and its container, in its own squares

const fill = (color, x, y, w, h) => { env.ctx.fillStyle = color; env.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

// A container's front with its doors `open` (0..1), w by h squares of s pixels from its lower middle, and what `inside`
// draws in it. Two leaves that fold away to either side, and stand out by a square when they're open.
function doors({ x, y, w, h, s, open, light, dark, look, now, whole = false }, inside) {
  const ctx = env.ctx, L = Math.round(x) - Math.floor(w / 2) * s, T = Math.round(y) - h * s, color = tag => look.color(tag, 0, 0, now);
  if (open <= 0) { blit(boxPx(w, h, light, dark), x, y, s, now, look); if (h > 3) fill(EDGE, L + Math.floor(w / 2) * s, T + s, whole ? s : Math.max(1, s / 3), (h - 2) * s); return; }
  fill(color(light), L, T, w * s, s); fill(color(dark), L, T + (h - 1) * s, w * s, s);
  fill(color(dark), L, T + s, s, (h - 2) * s); fill(color(dark), L + (w - 1) * s, T + s, s, (h - 2) * s);
  const x0 = L + s, y0 = T + s, W = (w - 2) * s, H = (h - 2) * s;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, W, H); ctx.clip();
  fill(SKY, x0, y0, W, H);
  inside({ x0, y0, w: W, h: H });
  ctx.restore();
  // The leaves: narrower the further they're open.
  const leaf = whole ? Math.round((w - 2) / 2 * (1 - open)) * s : Math.round((W / 2) * (1 - open));
  for (const [lx, ribs] of [[x0, 1], [x0 + W - leaf, -1]]) for (let c = 0; c < leaf; c += s) fill(color(Math.floor(c / s) % 2 ? dark : light), ribs > 0 ? lx + c : lx + leaf - c - s, y0, Math.min(s, leaf - c), H);
  if (!whole && open > 0.6) { fill(color(light), L - s, T + s, s, H); fill(color(light), L + w * s, T + s, s, H); }
}

// The box on its back opens on a little whale that tilts with it and peers into its own box.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { eyes, variant } = p, { rot, rotAround, steady } = me;
  if (!me.anchor || !me.design.body.variants?.shipped) return;
  setShape(me, 'normal', 'front');
  const dir = me.face || 1, shape = { bw: 7, bh: 6, leg: 0 };
  let size = 0, open = 0, tilt = 0;
  const scene = { kind: 'boxinbox', owner: me, drawFront(now) {
    const s = me.s, at = placeOf(me, TOP), w = Math.round(lerp(2, 14, size)), h = Math.round(lerp(2, 9, size));
    const x = me.x + Math.round(lerp((at.x - me.x) / s, 0, size)) * s, y = me.y + Math.round((at.y - me.y) / s - 2 * size) * s;
    doors({ x, y, w, h, s, open, light: TOP.light, dark: TOP.dark, look: me.look, now, whole: true }, q => {
      const by = q.y0 + q.h - s, whale = q.x0 + (dir > 0 ? 4 : 8) * s, box = q.x0 + (dir > 0 ? 10 : 2) * s;
      fill(GROUND, q.x0, by, q.w, s);
      doors({ x: box, y: by, w: 4, h: 4, s, open, light: TOP.light, dark: TOP.dark, look: me.look, now, whole: true }, () => {});
      const mid = by - 3 * s;
      turnedAbout(whale, mid, 7 * s, tilt, (X, Y) => drawCopy(me, now, { x: X, y: Y + 3 * s, shape, pose: { variant: 'shipped', eyes: dir > 0 ? 'right' : 'left' } }));
    });
  } };
  try {
    me.steady = true;
    me.rotAround = 'feet';
    p.eyes = 'up';
    p.variant = 'shipped';
    props.add(scene);
    await animate(1400, g, t => { size = easeInOut(t); });
    await animate(1600, g, t => { open = easeInOut(t); });
    await wait(1450, g);
    await animate(1600, g, t => { me.rot = tilt = dir * 0.13 * easeInOut(t); });
    await wait(1050, g);
    await animate(1500, g, t => { me.rot = tilt = dir * 0.13 * (1 - easeInOut(t)); open = 1 - easeInOut(t); });
    await animate(1400, g, t => { size = 1 - easeInOut(t); });
  } finally {
    props.delete(scene);
    Object.assign(me, { rot, rotAround, steady });
    Object.assign(p, { eyes, variant });
  }
}

export default {
  label: 'Box in box',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor || !me.design.body.variants?.shipped) return;
    // How large the small one can be (u: the size of its squares), and so how big the container has to be.
    let u = Math.max(1, Math.ceil(s * 0.3)), room = null, w = 0, h = 0;
    for (; u > 0 && !room; u--) {
      w = Math.ceil(SMALL_W * u / s) + 2; h = Math.max(8, Math.ceil(SMALL_H * u / s) + 2);
      room = roomBeside(me, w + 2, { gap: 2, prefer: me.face || 1 });
    }
    u++;
    const dir = room ? room.side : me.face || 1;
    setShape(me, 'normal', 'front', dir);
    await wait(dir === me.face ? 60 : 340, g);
    // (Where the container is, from where it stands itself: its window can be moved meanwhile.)
    const from = ({ x, y }) => ({ x: x - me.x, y: y - me.y }), box = { ...from(placeOf(me, TOP)), w: 2, h: 2, open: 0 }, sky = { open: 0, near: 0 };
    // The small one in the box: it stands where it stands, turned as it's turned, and has a container, too.
    const small = q => {
      const at = { x: dir > 0 ? q.x0 + 9 * u : q.x0 + q.w - 9 * u, y: q.y0 + q.h - u }, mid = at.y - 8 * u;
      fill(GROUND, q.x0, at.y, q.w, u);
      doors({ x: at.x + dir * 14 * u, y: at.y, w: 11, h: 7, s: u, open: box.open, light: TOP.light, dark: TOP.dark, look: me.look, now: 0 }, i => {
        // (In there is one, too, as far as one can see.)
        const left = dir > 0 ? i.x0 + u : i.x0 + i.w - 5 * u, low = i.y0 + i.h;
        fill(me.look.color('@b', 0, 0, 0), left, low - 2 * u, 4 * u, u); fill(me.look.color('@B', 0, 0, 0), left + (dir > 0 ? 0 : u), low - 3 * u, 3 * u, u);
      });
      turnedAbout(at.x, mid, 18 * u, me.rot, (x, y) => drawCopy(me, 0, { x, y: y + at.y - mid - Math.round((me.jump / s) * u), s: u }));
    };
    const scene = { kind: 'boxinbox', owner: me, draw(now) {
      if (sky.open > 0) {
        const cx = clamp(me.x + (room ? box.x / 2 : 0), (SKY_W / 2 + 4) * s, Math.max((SKY_W / 2 + 4) * s, env.W - (SKY_W / 2 + 4) * s));
        const top = Math.max(s, me.y - (me.shape.bh + me.shape.leg + 5 + SKY_H) * s);
        doors({ x: cx, y: top + SKY_H * s, w: SKY_W, h: SKY_H, s, open: sky.open, light: '@B', dark: '@b', look: me.look, now }, q => {
          fill(SKY, q.x0, q.y0, q.w, q.h);
          // The large one, placed by its eye: how far that is from the middle of its feet.
          const S = LARGE * s, eye = me.design.body.eyes.at[0], ex = q.x0 + q.w / 2 + dir * ((1 - sky.near) * -26 - 5) * s, ey = q.y0 + q.h * 0.42 + Math.round(dir * me.rot * 14) * s;
          drawCopy(me, now, { x: ex - dir * (eye[0] + 1 - me.shape.bw / 2) * S, y: ey + (me.shape.leg + me.shape.bh - eye[1] - 1) * S, s: S });
        });
      }
      doors({ ...box, x: me.x + box.x, y: me.y + box.y, s, light: TOP.light, dark: TOP.dark, look: me.look, now }, room ? small : q => fill('#FFF6D8', q.x0, q.y0, q.w, q.h));
    } };
    me.rotAround = 'center';
    try {
      p.eyes = 'up';
      await wait(260, g);
      p.variant = 'shipped';
      props.add(scene);
      const a = { x: box.x, y: box.y }, b = room ? from({ x: room.x, y: me.y }) : { x: a.x, y: a.y - s };
      await animate(room ? 900 : 300, g, t => {
        const k = easeInOut(t), grow = room ? clamp((t - 0.1) / 0.6, 0, 1) : 0;
        box.x = lerp(a.x, b.x, k); box.y = lerp(a.y, b.y, k) - (room ? 4 * 9 * s * t * (1 - t) : 0);
        box.w = Math.round(lerp(2, w, grow)); box.h = Math.round(lerp(2, h, grow));
      });
      if (room) fx.burst(me.x + box.x, me.y + box.y, s, DUST, 10, 9, 20, 360);
      p.eyes = room ? (dir > 0 ? 'right' : 'left') : 'up';
      await wait(450, g);
      // The doors open: these, and all the others.
      const turn = room ? dir * 0.1 : 0;
      await animate(520, g, t => { box.open = sky.open = easeOut(t); });
      await animate(620, g, t => { const k = easeInOut(t); sky.near = k; me.rot = turn * k; });
      await wait(550, g);
      p.eyes = 'wide';
      await wait(700, g);
      p.eyes = room ? (dir > 0 ? 'right' : 'left') : 'up';
      // It tilts its head. So does the small one.
      await animate(1500, g, t => { me.rot = turn + 0.13 * Math.sin(t * 4 * Math.PI) * (1 - t * 0.3); me.jump = Math.max(0, Math.round(Math.sin(t * 2 * Math.PI) * 1.4)) * s; });
      me.jump = 0;
      await wait(450, g);
      // Wait a moment.
      p.eyes = 'up';
      await animate(420, g, t => { me.rot = turn - (turn + dir * 0.12) * easeOut(t); });
      const up = me.rot;
      await wait(1500, g);
      p.eyes = 'center';
      await wait(420, g);
      await animate(110, g, t => { box.open = sky.open = 1 - t; });
      fx.burst(me.x + box.x, me.y + box.y - box.h * s / 2, s, DUST, 8, 10, 0, 260);
      await animate(260, g, t => { me.rot = up * (1 - t); });
      // Nobody has seen anything.
      for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; await wait(330, g); }
      const c = { x: box.x, y: box.y, w: box.w, h: box.h };
      await animate(room ? 800 : 200, g, t => {
        const e = from(placeOf(me, TOP)), k = easeInOut(t), less = clamp((t - 0.2) / 0.6, 0, 1);
        box.x = lerp(c.x, e.x, k); box.y = lerp(c.y, e.y, k) - (room ? 4 * 9 * s * t * (1 - t) : 0);
        box.w = Math.round(lerp(c.w, 2, less)); box.h = Math.round(lerp(c.h, 2, less));
      });
      props.delete(scene);
      p.variant = null;
      p.eyes = 'closed';
      await dip(g);
      p.eyes = 'center';
      await wait(300, g);
    } finally {
      props.delete(scene);
      if (p.variant === 'shipped') p.variant = null;
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
      p.eyes = 'center';
    }
  },
};
