// Three heads, one bone: a bone drops in front of it, the near head sniffs it and snatches it up,
// the middle one grabs the other end and they tug and growl over it, shaking the whole dog; and
// while they're at it the far head reaches down and steals it, and crunches it up smugly while the
// other two bark at it.
//
// For a companion with three heads (heads.js: Cerberus).

import { env, wait, animate, lerp, rand, chance, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { headsOf, mouthOf, barkLines } from './heads.js';

const BONE = ['B.....B', 'BbbbbbB', 'B.....B'].flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 3, r - 1, ch === 'B' ? '#F2EEE2' : '#C9C2B0']])));
const CRUMBS = ['#F2EEE2', '#C9C2B0', '#E0D8C4'];

export default {
  label: 'Its heads squabble over a bone',
  async idle(g) {
    const me = g.me, s = me.s, dir = chance(0.5) ? 1 : -1;
    if (me.anchor?.rest !== 'stand') return;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    const k = s;
    const bone = { kind: 'bone', owner: me, alpha: 1, x: me.x + dir * 14 * s, y: me.y - 1.5 * s, angle: 0, drawFront(now) {
      const ctx = env.ctx;
      ctx.save(); ctx.translate(Math.round(bone.x), Math.round(bone.y)); ctx.rotate(bone.angle);
      blit(BONE, -k / 2, -k / 2, k, now, null);
      ctx.restore();
    } };
    const heads = headsOf(me), st = heads.st;
    props.add(bone);
    try {
      // A bone drops in front of it, bouncing.
      const y1 = bone.y;
      await animate(460, g, t => { bone.y = y1 - (t < 0.7 ? 18 * (1 - (t / 0.7) ** 2) : 2 * Math.sin((t - 0.7) / 0.3 * Math.PI)) * s; bone.angle = t * 5; });
      Object.assign(bone, { y: y1, angle: 0 });
      // The near head sniffs it, and snatches it up.
      st[2].sniff = true;
      await animate(700, g, t => { me.rot = dir * 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.4)); });
      st[2].sniff = false; st[2].open = 1;
      await wait(120, g);
      st[2].open = 0;
      const at2 = () => { const m = mouthOf(me, 2); return { x: m.x - dir * s, y: m.y + s }; };
      await animate(260, g, t => { const m = at2(); bone.x = lerp(bone.x, m.x, t); bone.y = lerp(bone.y, m.y, t); me.rot = dir * 0.1 * (1 - t); });
      me.rot = 0;
      // The middle head grabs the other end: a tug of war, growling.
      st[1].open = 1;
      await wait(200, g);
      st[1].open = 0;
      await animate(1500, g, t => {
        const a = at2(), b = mouthOf(me, 1), wob = Math.sin(t * 40) * 0.6 * s;
        bone.x = (a.x + b.x) / 2 + wob; bone.y = (a.y + b.y) / 2 + s; bone.angle = Math.atan2(b.y - a.y, b.x - a.x) + Math.sin(t * 25) * 0.15;
        me.rot = Math.sin(t * 30) * 0.03;
        st[1].open = st[2].open = Math.floor(t * 10) % 3 === 0 ? 1 : 0;
        if (Math.random() < 0.3) { const m = mouthOf(me, Math.random() < 0.5 ? 1 : 2); fx.emit({ kind: 'square', x: m.x, y: m.y, vx: dir * rand(2, 6) * s, vy: -rand(1, 4) * s, life: 220, size: 0.4, color: '#5A4E60', fade: 0.6 }); }
      });
      st[1].open = st[2].open = 0; me.rot = 0;
      // The far head reaches down and steals it.
      st[0].open = 1;
      await wait(180, g);
      st[0].open = 0;
      const from = { x: bone.x, y: bone.y };
      await animate(320, g, t => { const m = mouthOf(me, 0); bone.x = lerp(from.x, m.x, easeOut(t)); bone.y = lerp(from.y, m.y + s, easeOut(t)); bone.angle = lerp(bone.angle, 0, t); });
      // The other two bark at it; it crunches it up, smugly.
      for (let n = 0; n < 6; n++) {
        const m = mouthOf(me, 0);
        bone.x = m.x; bone.y = m.y + s;
        st[0].open = n % 2;
        if (n % 2 === 0) { const i = n % 4 ? 1 : 2; st[i].open = 1; barkLines(me, i, dir); pulse(me, 'sideSquash'); }
        else st[1].open = st[2].open = 0;
        fx.burst(m.x, m.y + s, s, CRUMBS, 3, 5, 30, 260);
        await wait(200, g);
      }
      props.delete(bone);
      st[0].open = 0; st[1].open = 0; st[2].open = 0;
      fx.burst(mouthOf(me, 0).x, mouthOf(me, 0).y, s, CRUMBS, 6, 6, 40, 320);
      st[0].tongue = true;
      await wait(500, g);
      st[0].tongue = false;
    } finally {
      props.delete(bone);
      heads.done();
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
