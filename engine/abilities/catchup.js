// Catching up (Lag): it does a little dance for you, a look left and right, a hop, a turn, two more
// hops, and gets stuck in the middle of the first one: there it hangs in the air, in coarse squares,
// the loading ring over its head, while its faint copy goes on and finishes the dance on time. Then
// it's back, and everything it missed goes by in half a second, until it stands where its copy
// stands. It looks around: did anybody notice?

import { clockNow } from '../clock.js';
import { may, wait, animate, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import { props } from '../stage.js';
import { turn, squish } from './bounce.js';
import { stick, unstick, upToDate, onTime } from './lagparts.js';
import { endsOf } from './endsof.js';
import { footing } from './footing.js';

// The dance, in parts: from when (ms), how long, and what it does at t (0..1) of it.
const arc = (t, h) => 4 * h * t * (1 - t);
const DANCE = [
  [0, 340, () => ({ eyes: 'left' })],
  [340, 340, () => ({ eyes: 'right' })],
  [680, 560, t => ({ up: arc(t, 7), k: t < 0.12 ? 1 : t < 0.8 ? -1 : 0, legs: 'spread' })],
  [1240, 240, () => ({ dir: 1 })],
  [1480, 240, () => ({ dir: -1 })],
  [1720, 380, t => ({ up: arc(t, 4), k: t < 0.12 ? 1 : 0, legs: 'spread' })],
  [2100, 420, t => ({ up: arc(t, 6), k: t < 0.12 ? 1 : t < 0.8 ? -1 : 0, legs: 'spread' })],
  [2520, 260, () => ({ k: 1, eyes: 'closed' })],
];
const LENGTH = 2780, STUCK_AT = 960;     // the whole dance, and where in it it gets stuck: at the top of the first hop
const stepAt = ms => {
  const [from, long, does] = [...DANCE].reverse().find(([at]) => ms >= at) || DANCE[0];
  return { up: 0, k: 0, dir: 0, eyes: 'center', legs: 'stand', ...(ms >= LENGTH ? {} : does(Math.min(1, (ms - from) / long))) };
};

// It stalls mid-step while its copy waits, then catches up and steps home.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const foot = footing(me), q = endsOf(me), veil = me.veil, eyes = p.eyes;
  const dir = q && me.x - q.x1 > q.x2 - me.x ? -1 : 1;
  let knee = 0, alpha = 0;
  const copy = onTime(me, () => ({
    x: me.x + Math.round(4 - Math.abs(foot.off()) / me.s) * dir * me.s,
    alpha, pose: { eyes: 'center' },
  }), true);
  try {
    setShape(me, 'normal', 'front');
    me.veil = rig => rig.layers.map(layer => {
      const limb = layer.of || layer.limb;
      if (limb?.kind !== 'leg' || limb.pivot[0] * dir <= 0 || !knee) return layer;
      const angle = -dir * knee, [x, y] = limb.pivot;
      const low = y + limb.n * Math.cos(angle) + limb.w / 2 * Math.abs(Math.sin(angle));
      return { limb: { ...limb, angle, pivot: [x, y - Math.max(0, low)] } };
    });
    p.eyes = dir > 0 ? 'right' : 'left';
    await animate(1300, g, t => {
      knee = 0.9 * easeInOut(t);
      foot.by(dir * 2 * me.s * easeInOut(t));
      alpha = 0.72 * easeInOut(t);
    });
    await wait(2400, g);
    await animate(1700, g, t => {
      const k = easeInOut(t);
      knee = 0.9 * (1 - k);
      foot.by(dir * (2 + 2 * k) * me.s);
      alpha = 0.72 * (1 - k);
    });
    p.eyes = 'center';
    await wait(550, g);
    await animate(1500, g, t => {
      knee = 0.55 * Math.sin(Math.PI * t);
      foot.by(dir * 4 * me.s * (1 - easeInOut(t)));
    });
  } finally {
    props.delete(copy);
    foot.restore();
    me.veil = veil;
    p.eyes = eyes;
  }
}

export default {
  label: 'Gets stuck',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const t0 = clockNow();
    const doIt = ms => {
      const q = stepAt(ms);
      turn(me, q.dir); squish(me, q.k);
      me.jump = q.up * s;
      Object.assign(p, { eyes: q.eyes, legs: q.legs });
    };
    let ring = null, copy = null;
    try {
      await animate(STUCK_AT, g, t => doIt(t * STUCK_AT));
      // Stuck, up in the air. The dance goes on without it.
      ring = stick(g);
      squish(me, 0);
      copy = onTime(me, now => {
        const q = stepAt(now - t0), base = q.dir ? me.shapes.side : me.shapes.normal;
        return { y: me.y - q.up * s, view: q.dir ? 'side' : 'front', face: q.dir || me.face, shape: { bw: base.bw + q.k, bh: base.bh - q.k, leg: base.leg }, pose: { eyes: q.eyes, legs: q.legs } };
      });
      await wait(LENGTH - STUCK_AT + 500, g);
      // And now all of it at once.
      await unstick(g, ring); ring = null;
      await animate((LENGTH - STUCK_AT) / 4, g, t => doIt(STUCK_AT + t * (LENGTH - STUCK_AT)));
      props.delete(copy); copy = null;
      upToDate(me);
      p.eyes = 'wide';
      await wait(420, g);
    } finally {
      if (ring) props.delete(ring);
      if (copy) props.delete(copy);
      me.jump = 0;
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
      turn(me, 0);
    }
    await lookAround(g);
  },
};
