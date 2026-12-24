// Sleeping on a throne of bones and shadow, as the lord of the dead does: it drives its bident into
// the ground, and its throne rises up out of the ground behind it, skulls along its top and on its
// footing, bones for its arms and a brazier of its fire burning at each end. It sits down on it,
// and as it dozes off the braziers burn low and its head nods. Waking, the braziers flare up, it
// gets down, the throne sinks back into the ground and it takes up its bident.
//
// The braziers burn with its fire (fire.js).

import { env, wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { plantSpear, pullSpear } from './weapons.js';
import { fireOf, flame } from './fire.js';

// The throne from the front, its bottom middle at (0, 0): dark stone (K, k, j), bone (B, b, d),
// the dark of the skulls' eyes (e), the braziers' iron (i). Its seat is `SEAT` of its pixels up.
const THRONE = [
  '..........BBBBB..........',
  '.........BeBBBeB.........',
  '..BBB....BBeBeBB....BBB..',
  '.BeBeB....BBBBB....BeBeB.',
  '.BBBBB.....bdb.....BBBBB.',
  '..bdb..jKKKKKKKKKj..bdb..',
  '...B..jKKKKKKKKKKKj..B...',
  '...b.jKKKkKKKKKkKKKj.b...',
  '...BjKKKKKKKKKKKKKKKjB...',
  '...bjKkKKKKKKKKKKKkKjb...',
  '...BjKKKKKKKKKKKKKKKjB...',
  '...bjKKKkKKKKKKKkKKKjb...',
  '...BjKKKKKKKKKKKKKKKjB...',
  '...bjKkKKKKKKKKKKKkKjb...',
  '...BjKKKKkKKKKKkKKKKjB...',
  '...bjKKKKKKKKKKKKKKKjb...',
  '...BjKkKKKKKKKKKKKkKjB...',
  '...bjKKKKKKKKKKKKKKKjb...',
  '...BjKKKkKKKKKKKkKKKjB...',
  '...bjKKKKKKKKKKKKKKKjb...',
  '...BjKkKKKKKKKKKKKkKjB...',
  '...bjKKKKKKKKKKKKKKKjb...',
  '...BjKKKKKKKKKKKKKKKjB...',
  '...bjKKKKKKKKKKKKKKKjb...',
  '.iii.KKKKKKKKKKKKKKK.iii.',
  '.jij.KKKKKKKKKKKKKKK.jij.',
  '..j.BBBBBBBBBBBBBBBBB.j..',
  'BBbBBdBBdBBdBBBdBBdBBbBBB',
  'bdBbbbbbbbbbbbbbbbbbbbBdb',
  '...jKKKKKKKKKKKKKKKKKj...',
  '...jKkKKKKBeBeBKKKKkKj...',
  '...jKKKKKKBBBBBKKKKKKj...',
  '...jKKKKKKKbdbKKKKKKKj...',
  '...jjjjjjjjjjjjjjjjjjj...',
];
const STONE = { K: '#2A2536', k: '#3E3850', j: '#1A1622', B: '#E4E0D2', b: '#B8B2A0', d: '#7E786A', e: '#0B0A0F', i: '#18151C' };
const PX = THRONE.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 12, r - THRONE.length, STONE[ch]]])));
const BRAZIERS = [-10, 10];      // the braziers' middles, its pixels from the throne's middle
const BOWL = 24 - THRONE.length; // the top of their bowls, from its bottom
const SEAT = THRONE.length - 26; // how high its seat is, its pixels

// The throne behind it as a prop: rising out of the ground (`up` 0..1), its braziers burning
// `flames` high (0..1: low as it sleeps).
function throneProp(me, x, y) {
  const fire = fireOf(me);
  const t = { kind: 'throne', owner: me, alpha: 1, x, y, up: 0, flames: 1, draw(now) {
    const s = me.s, ctx = env.ctx, sunk = (1 - t.up) * THRONE.length * s;
    ctx.save();
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, t.y + 1e5); ctx.clip();
    blit(PX, t.x - s / 2, t.y + sunk, s, now, null);
    // The braziers' fire.
    const px = [];
    for (const bx of BRAZIERS) {
      for (let c = -1; c <= 1; c++) {
        const h = Math.round(t.flames * (4.5 - Math.abs(c) * 1.5) * (0.75 + 0.25 * Math.sin(now / 70 + c * 2 + bx)));
        for (let r = 1; r <= h; r++) px.push([bx + c, BOWL - r, flame(fire, c, r, now, 0.5 + 2.6 * r / Math.max(1, h))]);
      }
    }
    blit(px, t.x - s / 2, t.y + sunk, s, now, null);
    ctx.restore();
    if (t.up >= 1 && Math.random() < 0.3 * t.flames) {
      const bx = pick(BRAZIERS);
      fx.emit({ kind: 'square', x: t.x + bx * s, y: t.y + (BOWL - 4 * t.flames) * s, vx: rand(-2, 2) * s, vy: -rand(5, 10) * s, life: rand(250, 450), size: rand(0.3, 0.5),
        color: pick(fire.slice(0, 3)), shrink: true, fade: 1, redraw: 'drift' });
    }
  } };
  props.add(t);
  return t;
}

export default {
  label: 'Sleeps on its throne of bones',
  sleep: {
    // Its z's rise from beside its crown.
    zeds: me => ({ x: me.x + 6 * me.s, y: me.y - me.jump - (me.shape.bh - 1) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      me.rot = 0;
      setShape(me, 'normal', 'front');
      await wait(200, g);
      const stuck = await plantSpear(g, 15);
      // The throne rises up out of the ground behind it.
      const throne = throneProp(me, me.x, me.y);
      me.napGear = { stuck, throne };
      fx.burst(me.x, me.y, s, ['#2A2536', '#3E3850', '#8C7B6B'], 12, 12, 40, 500);
      await animate(1100, g, t => {
        throne.up = easeOut(t);
        if (Math.random() < 0.4) fx.emit({ kind: 'square', x: me.x + rand(-11, 11) * s, y: me.y - s, vx: rand(-4, 4) * s, vy: -rand(4, 10) * s, g: 40 * s, life: rand(300, 500),
          size: rand(0.5, 0.9), color: pick(['#2A2536', '#3E3850', '#8C7B6B']), fade: 1 });
      });
      throne.up = 1;
      // Up onto it, and it sits.
      await animate(300, g, t => { me.jump = SEAT * s * Math.sin(Math.PI / 2 * t) + Math.sin(Math.PI * t) * 3 * s; });
      Object.assign(p, { sit: true, armL: 'side', armR: 'side' });
      me.jump = SEAT * s;
      snapShape(me);
      await wait(300, g);
      // The braziers burn low as it dozes off.
      await animate(900, g, t => { throne.flames = lerp(1, 0.4, t); });
    },
    // Its head nods now and then, and the braziers flicker low.
    sleeping(me, now) {
      const k = (now % 4800) / 4800;
      me.bob = k > 0.85 ? Math.round(Math.sin((k - 0.85) / 0.15 * Math.PI) * 0.6 * me.s) : 0;
      if (me.napGear?.throne) me.napGear.throne.flames = 0.35 + 0.08 * Math.sin(now / 700);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, { stuck, throne } = me.napGear || {};
      me.bob = 0;
      // The braziers flare up, and down it gets.
      if (throne) await animate(300, g, t => { throne.flames = lerp(0.4, 1.2, t); });
      Object.assign(p, { sit: false, legs: 'stand' });
      const j0 = me.jump;
      await animate(320, g, t => { me.jump = j0 * (1 - t) + Math.sin(Math.PI * t) * 3 * s; });
      me.jump = 0;
      setShape(me, 'normal', 'front');
      // The throne sinks back into the ground.
      if (throne) {
        await animate(900, g, t => { throne.up = 1 - easeInOut(t); throne.flames = lerp(1.2, 0.3, t); });
        props.delete(throne);
      }
      await pullSpear(g, stuck);
      me.napGear = null;
    },
  },
};
