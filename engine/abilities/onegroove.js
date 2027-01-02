// Stuck in a groove (Spoti): a black record slides out from behind it, with Spoti the label in the middle, a tone
// arm comes down, and it plays itself, round and round, notes going up through the rainbow. Then the needle
// jumps back. And again. The same bit of a turn, the same two notes, and its eyes get wider every time. It
// jolts itself loose, and all the rest of the song comes out at once. Back on its feet it has a hiccup: the
// same two notes.
//
// The arm stands on a little post beside it, on the side with room; without any it plays without one.

import { env, wait, animate, lerp, easeOut, easeInOut, rand, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { fitted } from './anybody.js';
import { roomBeside } from './roombeside.js';

export const SCALE = ['#FF5A5A', '#FF9B3D', '#FFD23F', '#4CD97B', '#3FA9F5', '#7C6BFF', '#C45BE8'];
const VINYL = '#17171B', GROOVE = '#2B2B32', EDGE = '#3A3A44', GLINT = '#5A5A68', SHINE = '#8A8A9A';
const FULL = Math.PI * 2, TURN = 1500;       // ms for a turn at its right speed
const STUCK = [2, 3], BACK = 0.75;           // the two notes it's stuck at, and how far the needle jumps back (radians)

// The record's squares, its middle at (0, 0): grooves all round, and two glints that stay where the light is.
const disks = new Map();
function disk(r) {
  if (!disks.has(r)) {
    const px = [], n = Math.ceil(r);
    for (let y = -n; y < n; y++) for (let x = -n; x < n; x++) {
      const d = Math.hypot(x + 0.5, y + 0.5), a = Math.atan2(y + 0.5, x + 0.5);
      if (d > r) continue;
      const lit = Math.abs(a + 0.8) < 0.24 || Math.abs(a - 2.34) < 0.24, ring = Math.floor(r - d);
      px.push([x, y, ring === 0 ? (lit ? GLINT : EDGE) : ring % 2 ? (lit ? GLINT : VINYL) : lit ? SHINE : GROOVE]);
    }
    disks.set(r, px);
  }
  return disks.get(r);
}

// The record behind it, `r` its radius now (its pixels), standing on the ground; and its middle's height there.
function recordProp(me) {
  const prop = { kind: 'record', owner: me, r: 0, draw(now) { if (prop.r > 1) blit(disk(prop.r), me.x, me.y - me.jump + me.bob - prop.mid * me.s, me.s, now, null); } };
  props.add(prop);
  return prop;
}

// The tone arm on its post beside it: `down` 0 (off the record) to 1 (its needle in the groove).
function armProp(me, spot) {
  const prop = { kind: 'toneArm', owner: me, ledge: spot.ledge, dx: spot.dx, down: 0, hop: 0, alpha: 0, drawFront() {
    const q = spot.ledge.geom();
    if (!q) return;
    const s = me.s, ctx = env.ctx, x = Math.round(q.x1 + spot.dx), tall = prop.tall, side = spot.side;
    const rect = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x + c * s, Math.round(q.y) + r * s, w * s, h * s); };
    rect(-2, -1, 4, 1, '#454545'); rect(-1, -tall, 1, tall - 1, '#C9CED8'); rect(0, -tall, 1, tall - 1, '#8F96A3');
    ctx.save();
    ctx.translate(x, Math.round(q.y) - tall * s); ctx.scale(-side, 1);
    ctx.rotate(lerp(-0.75, prop.at, prop.down) - prop.hop);
    for (const [c, r, w, h, color] of [[-3, -1, 3, 2, '#5A5A68'], [0, -0.5, prop.long - 2, 1, '#E3E8EE'], [prop.long - 2.5, -1, 3, 2, '#FFC82E'], [prop.long - 1, 1, 1, 1, '#FFF1A0']]) {
      ctx.fillStyle = color; ctx.fillRect(c * s, r * s, w * s, h * s);
    }
    ctx.restore();
    rect(-1, -tall - 1, 2, 2, '#2E2E2E');
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Stuck record',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    await wait(160, g);
    const { bw, bh, leg } = me.shapes.normal, body = Math.max(bw, bh) / 2, big = Math.round(body + Math.max(3, fitted(3, bw, 11, 16))) + 0.5;
    const mid = leg + bh / 2, up = Math.max(0, big - mid);
    const place = roomBeside(me, 4, { gap: big - bw / 2 + 1 });
    let record = null, arm = null, song = 0;
    // A note off the needle, each color a little quicker than the one before; `again`: just where the last one like it was.
    const needle = () => ({ x: me.x + (place?.side ?? 1) * big * 0.62 * s, y: me.y - (mid + up + big * 0.62) * s });
    const note = (i, again = false, far = 7) => {
      const at = needle(), k = i % SCALE.length, side = place?.side ?? 1;
      fx.emit({ kind: 'sprite', art: NOTES[k % 2].map(([c, r]) => [c, r, SCALE[k]]), x: at.x + (again ? (k - 2) * 5 : rand(-2, 2)) * s, y: at.y - 5 * s,
        vx: again ? 0 : -side * (far > 7 ? rand(-6, far) : rand(1, far)) * s, vy: -(again ? 9 : 6 + 0.9 * k) * s, life: again ? 1250 : 1500, scale: Math.max(1, Math.round(s * 0.7)) });
    };
    try {
      // The record slides out from behind it, and lifts it to its middle.
      p.eyes = 'up';
      record = recordProp(me); record.mid = mid;
      await animate(360, g, t => { record.r = Math.round(lerp(body - 1, big, easeOut(t))) + 0.5 - (t === 1 ? 0.5 : 0); me.jump = up * easeOut(t) * s; });
      record.r = big;
      Object.assign(p, { legs: 'none', armL: 'none', armR: 'none' });
      me.rotAround = 'center';
      if (place) {
        arm = armProp(me, place);
        arm.tall = Math.round(mid + up + big * 0.55);
        const dx = Math.abs(place.x - me.x) / s - big * 0.6, dy = big * 0.55 - big * 0.62;
        arm.long = Math.hypot(dx, dy); arm.at = Math.atan2(dy, dx) + 0.12;
        await animate(260, g, t => { arm.alpha = t; });
        p.eyes = place.side > 0 ? 'right' : 'left';
        await animate(520, g, t => { arm.down = easeInOut(t); });
      }
      // It plays itself, a note every seventh of a turn.
      p.eyes = 'closed';
      await animate(TURN * 1.45, g, t => {
        me.rot = FULL * 1.45 * t;
        if (Math.floor(t * 1.45 * 7) > song) { song++; note(song); }
      });
      // And there's the scratch.
      const at = me.rot;
      for (let k = 0; k < 6; k++) {
        p.eyes = k === 0 ? 'center' : k < 3 ? (k % 2 ? 'left' : 'right') : 'wide';
        fx.burst(needle().x, needle().y + 2 * s, s, ['#FFFFFF', '#FFF1A0'], 4, 7, 0, 220);
        me.rot = at - BACK;
        let n = 0;
        await animate(430, g, t => {
          me.rot = at - BACK * (1 - t);
          me.bob = t < 0.16 ? -s : 0;
          if (arm) arm.hop = t < 0.16 ? 0.16 : 0;
          if (n < 2 && t >= n * 0.5) { note(STUCK[n], true); n++; }
        });
      }
      // Enough. A jolt...
      p.eyes = 'closed';
      await wait(260, g);
      await animate(260, g, t => { me.bob = -Math.round(4 * 5 * t * (1 - t)) * s; if (arm) arm.hop = 0.6 * t * (1 - t) * 4 * 0.4; });
      me.bob = 0;
      fx.burst(me.x, me.y - s, s, ['#E9E2D8', '#CFC6B8', '#FFFFFF'], 12, 11, 20, 400);
      // ...and the rest of it comes out all at once.
      let out = 0;
      const last = Math.ceil((at + 0.01) / FULL + 2.4) * FULL;
      await animate(1350, g, t => {
        me.rot = lerp(at, last, easeOut(t));
        p.eyes = 'wide';
        while (out < 22 * t) { note(out++, false, 20); if (out % 5 === 0) fx.star(me.x + rand(-11, 11) * s, me.y - rand(4, 24) * s, 420, { color: SCALE[out % 7] }); }
      });
      me.rot = 0;
      if (arm) await animate(240, g, t => { arm.down = 1 - t; arm.alpha = Math.min(1, 2 - 2 * t); });
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side' });
      await animate(260, g, t => { record.r = Math.max(2, Math.round(lerp(big, body - 2, t))) + 0.5; me.jump = up * (1 - t) * s; });
      props.delete(record); record = null;
      me.jump = 0; me.rotAround = 'feet';
      pulse(me, 'squash');
      // Everything still goes round.
      const dizzy = ['left', 'up', 'right', 'down'];
      await animate(850, g, t => { me.rot = 0.13 * Math.sin(t * Math.PI * 4) * (1 - t); p.eyes = dizzy[Math.floor(t * 9) % 4]; });
      me.rot = 0; p.eyes = 'center';
      await wait(350, g);
      // A hiccup.
      const top = () => (me.bbox ? me.bbox.t : me.y - 14 * s);
      p.eyes = 'wide'; pulse(me, 'stretch');
      for (const [i, k] of STUCK.entries()) fx.emit({ kind: 'sprite', art: NOTES[k % 2].map(([c, r]) => [c, r, SCALE[k]]), x: me.x + (i * 6 - 5) * s, y: top() - 6 * s, vy: -7 * s, life: 1100, scale: Math.max(1, Math.round(s * 0.7)) });
      await animate(220, g, t => { me.jump = 4 * 2.5 * s * t * (1 - t); });
      me.jump = 0;
      p.armR = 'head';
      await wait(500, g);
      p.eyes = 'left'; await wait(300, g); p.eyes = 'right'; await wait(400, g);
    } finally {
      for (const q of [record, arm]) if (q) props.delete(q);
      if (isCurrent(g)) { Object.assign(me, { jump: 0, bob: 0, rot: 0, rotAround: 'feet' }); Object.assign(p, { eyes: 'center', legs: 'stand', armL: 'side', armR: 'side' }); setShape(me, 'normal', 'front'); }
    }
    await wait(200, g);
  },
};
