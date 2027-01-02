// Tying a pest up in silk (Anansi): a flick of the hand and a thread shoots out to it, winds round and
// round until it's a neat white bundle with two eyes, and then he ties it to a thread from above and
// up it goes, off the screen. Nobody was hurt; it's only been told off. In a duel the bundle is as
// big as the other one, whose eyes look out: up it goes, swings and struggles, and the thread snaps.

import { env, wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { groundOf } from './weapons.js';
import { grab, has, homeOf, peeking, put, sizeOf, throwOut } from './caught.js';
import { SILK, SHADE, strand } from './webthread.js';

const PEST = { w: 7, h: 6 };                          // a pest's bundle, in its pixels
const WHITE = ['#FFFFFF', SILK, '#D9D3E0'];

// The bundle: round, `level` of it wound (0..1, from the ground up), hanging `lift` screen pixels up,
// its bottom middle at at() ({ x, y, k: its pixel size }). `from` is the hand the thread comes from,
// `up` whether it hangs on one from above.
function bundle(owner, at, w, h, eyes) {
  const o = { kind: 'webwrap', owner, level: 0, lift: 0, from: null, up: false, turn: 0, alpha: 1 };
  const inside = (c, r) => ((c + 0.5 - w / 2) / (w / 2 + 0.2)) ** 2 + ((r + 0.5 - h / 2) / (h / 2 + 0.2)) ** 2 <= 1;
  o.drawFront = () => {
    const q = at(), ctx = env.ctx;
    if (!q) return;
    const { x, y, k } = q, top = y - o.lift - h * k, a = ctx.globalAlpha;
    ctx.globalAlpha = a * o.alpha;
    if (o.up) strand(k, { x, y: 0 }, { x, y: top });
    if (o.from) strand(k, o.from, { x: x + Math.cos(o.turn) * (w / 2) * k, y: y - Math.max(0.5, o.level * h) * k });
    for (let r = h - Math.ceil(o.level * h); r < h; r++) for (let c = 0; c < w; c++) {
      if (!inside(c, r)) continue;
      ctx.fillStyle = r % 2 ? (c > w * 0.7 ? SHADE : WHITE[2]) : c < w * 0.6 ? WHITE[0] : WHITE[1];     // thread after thread round it
      ctx.fillRect(Math.round(x + (c - w / 2) * k), Math.round(y - o.lift + (r - h) * k), k, k);
    }
    if (eyes && o.level >= 0.9) { ctx.fillStyle = '#2A1020'; for (const c of [w / 2 - 1.5, w / 2 + 0.5]) ctx.fillRect(Math.round(x + (c - w / 2) * k), Math.round(y - o.lift - (h - 2) * k), k, k); }
    ctx.globalAlpha = a;
  };
  props.add(o);
  return o;
}

export default {
  label: 'Web trap',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm, foe = mite.foe;
    standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    const { w, h } = foe ? sizeOf(foe) : PEST;
    const at = () => (foe && mite.mode !== 'off' ? { x: foe.x, y: foe.y, k: foe.s } : { x: mite.x, y: foe ? mite.y : groundOf(mite), k: foe ? foe.s : mite.s });
    let silk = null, face = null;
    try {
      p[key] = 'up';
      await wait(220, g);
      p[key] = 'hold';
      pulse(me, 'squash');
      silk = bundle(me, at, w, h, !foe);
      // Out shoots the thread...
      const hand = () => handPoint(me, arm), far = clamp(Math.abs(mite.x - me.x) / s, 6, 40), shot = { kind: 'thread', owner: me, k: 0, drawFront() {
        const a = hand(), b = at();
        strand(s, a, { x: lerp(a.x, b.x, shot.k), y: lerp(a.y, b.y - 2 * b.k, shot.k) });
      } };
      props.add(shot);
      try { await animate(clamp(far * 9, 160, 360), g, t => { shot.k = easeOut(t); }); } finally { props.delete(shot); }
      if (foe) mite.still = grab(mite);
      if (foe && !has(mite)) { props.delete(silk); silk = null; fx.burst(mite.x, mite.y, s, WHITE, 6, 7, 14, 300); p.eyes = 'wide'; await wait(240, g); return; }
      if (foe) face = peeking(me, mite);
      // ...and round and round it goes.
      await animate(foe ? 340 : 850, g, t => { silk.from = hand(); silk.level = Math.max(0.05, easeInOut(t)); silk.turn = t * 26; });
      silk.level = 1; silk.from = null;
      p[key] = 'side';
      if (foe) {
        // Up on a thread from above, and it swings there and struggles.
        const home = homeOf(mite), s0 = mite.s;
        let high = 0, swing = 0;
        const hang = () => put(mite, { x: home().x + swing * s0, y: home().y - high * s0 });
        p[key] = 'up'; p.eyes = 'up';
        silk.up = true;
        await animate(220, g, t => { high = 8 * easeOut(t); hang(); });
        await animate(420, g, t => { swing = 3.5 * Math.sin(t * 4 * Math.PI); hang(); });
        // It snaps.
        silk.up = false;
        p[key] = 'side'; p.eyes = 'wide';
        await animate(110, g, t => { high = 8 * (1 - t * t); hang(); });
        const q = at();
        props.delete(silk); silk = null;
        props.delete(face);
        fx.burst(q.x, q.y - (h / 2) * q.k, q.k, WHITE, 22, 9, 14, 520);
        mite.still = false;
        await throwOut(g, mite, home, { ms: 280, high: 5 });
        mite.down();
      } else {
        const q = at();
        mite.alive = false; props.delete(mite);
        const there = bundle(me, () => q, w, h, true);
        props.delete(silk); silk = there; silk.level = 1;
        // It wriggles; he ties it on, and up it goes.
        for (let i = 0; i < 2; i++) { const x = q.x; await animate(200, g, t => { q.x = x + Math.sin(t * Math.PI * 2) * 0.8 * q.k; }); q.x = x; }
        p[key] = 'up'; p.eyes = 'up';
        silk.up = true;
        await wait(260, g);
        await animate(1100, g, t => { silk.lift = t * t * (q.y + 2 * q.k); });
        fx.star(q.x, Math.max(6 * s, 8), 400);
        props.delete(silk); silk = null;
        p[key] = 'side'; p.eyes = 'closed';
        pulse(me, 'squash');
        await wait(420, g);
      }
    } finally {
      if (silk) props.delete(silk);
      if (face) props.delete(face);
      Object.assign(p, { [key]: 'side', eyes: 'center' });
    }
    await wait(foe ? 60 : 150, g);
  },
};
