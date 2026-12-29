// Blowing a conch, the great spiral shell of the sea (his son Triton's horn, that calms the waves
// or stirs them): it plants its trident in the ground, turns side-on, raises the conch to its lips
// and blows. A deep call rolls out of the shell in rings of sea-green, foam swirling round it,
// "BWOOOOM!", and everyone near looks up with a start. Then it takes its trident back.
//
// It needs a "conch" among its own items (and a trident or spear to plant: weapons.js); the rings
// take its outfit's sea (water.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, pick, easeOut, easeInOut, may } from '../core.js';
import { setShape, pulse, standHere, handPoint } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { say } from '../speech.js';
import { EMPTY, plantSpear, pullSpear, designOf, holdAt, gripAngle, fist, along, itemProp, drawTurned } from './weapons.js';
import { startle } from './warcry.js';
import { waterOf, wave } from './water.js';

const RAISED = 2.3;               // the arm raised to its lips (radians out from hanging, forward)
const LENGTH = 5;                 // from its grip to the shell's mouth, its pixels
const AIM = Math.PI / 2 - 0.45;   // the shell pointing ahead, a little up (from pointing up, as if it faced right)

// Rings rolling out from the shell's mouth at() toward dir: arcs of light water, one after another,
// growing and fading, over ms.
function rings(me, at, dir, water, ms) {
  const s = me.s, t0 = clockNow(), n = 6, life = 650;
  const prop = { kind: 'rings', owner: me, alpha: 1, drawFront(now) {
    const age = now - t0, ctx = env.ctx, a = ctx.globalAlpha, q = at();
    if (age > ms + life) { props.delete(prop); return; }
    for (let i = 0; i < n; i++) {
      const t = (age - (i * ms) / n) / life;
      if (t < 0 || t >= 1) continue;
      const r = lerp(2, 12, easeOut(t)), cx = q.x + dir * r * 0.7 * s;
      ctx.globalAlpha = a * (1 - t);
      for (let k = -7; k <= 7; k++) {                               // an arc opening toward dir, two thick
        const ang = (k / 7) * 1.1, x = cx + dir * Math.cos(ang) * r * 0.5 * s, y = q.y + Math.sin(ang) * r * s;
        ctx.fillStyle = k % 3 === 0 ? water[0] : water[1];
        ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
        ctx.fillStyle = water[2];
        ctx.fillRect(Math.round(x - dir * s - s / 2), Math.round(y - s / 2), s, s);
      }
    }
    ctx.globalAlpha = a;
  } };
  props.add(prop);
}

// He listens to the shell with his eyes shut while one wave rolls across his feet.
async function quiet(g) {
  const { me } = g;
  standHere(me);
  if (!me.anchor || !designOf(me).items?.conch) return;
  const { pose: p, target } = me, { holdArm, grip, armL, armR, eyes, blink } = p;
  const dir = me.x <= env.W / 2 ? 1 : -1, hand = dir > 0 ? 'R' : 'L', arm = dir > 0 ? 'armR' : 'armL';
  const water = waterOf(me);
  let shell, sea, angle = 0.65;
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'down';
    await wait(650, g);
    Object.assign(p, { holdArm: hand, grip: EMPTY, blink: false });
    shell = itemProp(me, 'conch', { ...handPoint(me, hand), front: true });
    const px = shell.px.map(([c, r, color]) => [dir * c, r, color === '@W' && (c <= -2 || r >= -1) ? '@t' : color]);
    shell.redraw = 'drift';
    shell.drawFront = now => {
      const { s } = me, h = handPoint(me, hand);
      const x = Math.round((h.x - me.x) / s), y = Math.floor((h.y - me.y) / s);
      drawTurned(px, me.x + x * s, me.y + y * s, s, dir * angle, me.look, now);
    };
    shell.alpha = 0;
    await animate(1550, g, t => {
      const k = easeInOut(t);
      p[arm] = 2.85 * k; angle = lerp(0.65, 0.43, k); shell.alpha = k;
    });
    p.eyes = 'closed';
    await wait(1000, g);
    sea = wave(me, me.x, me.y, dir, [water[1], water[2], water[2], water[3], water[4]], { h: 3, len: 8, still: true });
    sea.alpha = 0;
    await animate(3500, g, t => {
      sea.x = me.x + dir * Math.round(lerp(2, 8, easeInOut(t))) * me.s;
      sea.y = me.y;
      sea.alpha = easeInOut(Math.min(1, t * 4, (1 - t) * 4));
    });
    props.delete(sea);
    p.eyes = 'center';
    await animate(1500, g, t => {
      const k = 1 - easeInOut(t);
      p[arm] = 2.85 * k; angle = lerp(0.65, 0.43, k); shell.alpha = k;
    });
  } finally {
    if (shell) props.delete(shell);
    if (sea) props.delete(sea);
    Object.assign(p, { holdArm, grip, armL, armR, eyes, blink });
    me.target = target;
  }
}

export default {
  label: 'Blows shell',
  size: 'small',
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me, s = me.s, p = me.pose, water = waterOf(me), dir = Math.random() < 0.5 ? 1 : -1;
    if (!designOf(me).items?.conch) return;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const stuck = await plantSpear(g, 8);
    let bubble = null;
    try {
      // Side-on, the conch to its lips.
      setShape(me, 'side', 'side', dir);
      await wait(240, g);
      p.grip = 'conch';
      await animate(380, g, t => holdAt(me, lerp(0, RAISED, easeInOut(t)), lerp(Math.PI, AIM, easeInOut(t))));
      const mouth = () => along(me, fist(me), gripAngle(me), LENGTH);
      await wait(200, g);
      // A deep breath, and it blows: rings roll out, foam swirls, and everyone near looks up.
      pulse(me, 'stretch');
      await wait(260, g);
      bubble = say(g, 'BWOOOOM!', 1500);
      bubble.catch(() => {});
      rings(me, mouth, dir, water, 1300);
      startle(me, 140);
      await animate(1400, g, t => {
        me.rot = -dir * 0.04 * Math.sin(Math.PI * Math.min(1, t * 2)) + Math.sin(t * 90) * 0.01;
        if (Math.random() < 0.5) { const q = mouth(); fx.emit({ kind: 'square', x: q.x, y: q.y + rand(-2, 2) * s, vx: dir * rand(10, 20) * s, vy: rand(-6, 6) * s, life: rand(300, 500), size: rand(0.4, 0.7), color: pick(water.slice(0, 3)), shrink: true, fade: 1 }); }
      });
      me.rot = 0;
      await bubble;
      // Down it comes.
      await animate(300, g, t => holdAt(me, lerp(RAISED, 0, easeInOut(t)), lerp(AIM, Math.PI, easeInOut(t))));
      Object.assign(p, { grip: EMPTY, wrist: 0, armR: 'side' });
      setShape(me, 'normal', 'front');
      await wait(200, g);
    } finally {
      Object.assign(p, { wrist: 0, armR: 'side' });
      me.rot = 0;
      if (me.view === 'side') setShape(me, 'normal', 'front');
    }
    await pullSpear(g, stuck);
  },
};
