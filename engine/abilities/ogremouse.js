// The ogre whose castle it really is. He can turn into anything, and comes up behind the edge to show who is master here. Puss in Boots
// asks him about the one thing nobody has seen him do. And there sits a very small ogre, and understands.
//
// The ogre is only here while this needs him: a companion made for the moment, drawn as a prop, with a run token of his own (as the wolf
// in wolfparts.js).

import { animate, easeInOut, easeOut, lerp, puppetRun, rand, wait } from '../core.js';
import { drawCompanion, makeCompanion, morph, pulse, scaleOf, setShape, snapShape, spotPoint } from '../companion.js';
import { arrive, baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { say } from '../speech.js';
import { endsOf } from './endsof.js';
import { footing, placeOn } from './footing.js';
import { bend, onIt, DUST } from './pussparts.js';
import { sideFor } from './wolfparts.js';

const FAR = 19;                  // how far from him the ogre comes up (his pixels)
const OGRE = {
  id: 'puss-ogre', name: 'Ogre',
  body: {
    kind: 'art', main: 'C', palette: { S: '#93A9C4', s: '#7288A6', H: '#43304A', h: '#2F2136', N: '#B86E86', T: '#FFFFFF', K: '#2A1B26', C: '#7C2F55', c: '#5B1F3E', G: '#F8C642', g: '#D9992A' },
    art: [
      '.....G..G..G.....',
      '.....GGGGGGG.....',
      '....HSSSSSSSH....',
      '..HHSSSSSSSSSHH..',
      '..HSSSSSSSSSSSH..',
      '.HSHHHHSSSHHHHSH.',
      '.SSSSSSSSSSSSSSS.',
      '.SSSSSSNNNSSSSSS.',
      '.HSSSSNNNNNSSSSH.',
      '.HHSSSSNNNSSSSHH.',
      '.HHHHTKKKKKTHHHH.',
      '..HHHHHKKKHHHHH..',
      'CCHHHHHHHHHHHHHCC',
      'CCCHHHHHHHHHHHCCC',
      'CCCCHHHHHHHHHCCCC',
      'CCCCCHhHHHhHCCCCC',
      'cCCCCChHHHhCCCCCc',
    ],
    eyes: { style: 'bead', at: [[4, 6], [11, 6]], w: 2, h: 1, iris: '#2A1B26', white: '#FFFFFF' },
    arms: false, legs: { style: 'block', cols: [4, 12], width: 1, length: 0 }, head: { cols: [2, 14], top: 2 },
  },
};
// The mouse he makes of himself, looking left, with what is left of his crown.
const MOUSE = sprite(`
.G.G.....
.GGG.....
..SSe....
.SSSeSS..
SKSSSSSS.
nSSSSSSSh
..s...s.h`, { G: '#F8C642', e: '#D98CA3', S: '#93A9C4', s: '#7288A6', n: '#D98CA3', K: '#2A1B26', h: '#D98CA3' }, -5, -7);

function ogre(g, ledge, x) {
  const me = g.me, q = ledge.geom();
  if (!q) return null;
  const c = makeCompanion(OGRE, Math.min(scaleOf(me), me.s));
  arrive(c, { ledge, dx: x - q.x1, rest: 'stand' });
  setShape(c, 'normal', 'front'); snapShape(c);
  c.sink = 1;
  const o = { kind: 'puss-ogre', owner: me, alpha: 1, c, gC: puppetRun(g, c, true), draw(now) {
    const at = c.anchor && spotPoint(c, c.anchor);            // (nobody else sees to it that he goes along with the window)
    if (at) { c.x = at.x; c.y = at.y; }
    morph(c, now); drawCompanion(c, now);
  } };
  props.add(o);
  return o;
}
// A cloud as large as he was, thickest in the middle: nobody sees how he does it.
const SMOKE = ['#B9B1CB', '#8F86A6', '#DDD7E8', '#A79DBD'];
function poof(x, y, s) {
  for (let k = 0; k < 46; k++) {
    const a = rand(0, Math.PI * 2), r = rand(0, 1), size = 3.4 - 1.8 * r;
    fx.emit({ kind: 'square', x: x + Math.cos(a) * r * 8 * s, y: y + (-8 + Math.sin(a) * r * 8) * s, vx: Math.cos(a) * r * 7 * s, vy: (Math.sin(a) * r * 4 - 5) * s,
      life: rand(520, 900), size: size * rand(0.8, 1.2), color: SMOKE[k % SMOKE.length], shrink: true, fade: 0.9 });
  }
}
// dir: where it looks; down: how much of it is behind the edge (rows).
function mouse(me, at, dir) {
  const o = { kind: 'puss-mouse', owner: me, at, x: 0, hop: 0, down: 0, dir, alpha: 1, drawFront(now) {
    const q = o.at(), px = MOUSE.map(([c, r, t]) => [c, r + o.down, t]).filter(([, r]) => r < 0);
    blit(o.dir < 0 ? px : mirror(px), q.x + o.x, q.y - Math.round(o.hop) * me.s, me.s, now, null);
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Talks to an ogre',
  size: 'medium',
  room: me => !!sideFor(me, FAR, 1, 9),
  needs: { sky: 22 },
  async idle(g) {
    const me = g.me, p = me.pose, { s } = me;
    standHere(me);
    const dir = sideFor(me, FAR, Math.random() < 0.5 ? 1 : -1, 9), base = dir && baseOf(me.anchor);
    if (!dir) return;
    const his = ogre(g, base, me.x + dir * FAR * s), foot = footing(me), ground = placeOn(base, me.x + dir * FAR * s, me.y);
    let small = null;
    if (!his) return;
    const { c, gC } = his, face = c.pose;
    g = onIt(g);
    try {
      // Up he comes: his crown, his eyebrows, all of him.
      face.eyes = dir > 0 ? 'left' : 'right';
      await animate(1000, g, t => { c.sink = lerp(1, 0.55, easeInOut(t)); });
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(350, g);
      setShape(me, 'side', 'side', dir); p.eyes = 'up';
      await animate(700, g, t => { c.sink = 0.55 * (1 - easeOut(t)); });
      c.sink = 0;
      pulse(c, 'squash');
      await wait(650, g);
      // He isn't impressed. But there is one thing he would like to know.
      p.eyes = 'center';
      await animate(200, g, t => { p.armR = 1.7 * easeOut(t); });
      await say(g, 'But never a mouse?', 1500);
      await animate(160, g, t => { p.armR = 1.7 * (1 - t); });
      p.armR = 'side';
      // Never a mouse? Him?
      face.eyes = 'center'; await wait(500, gC);
      face.eyes = 'closed';
      await animate(700, g, t => { c.jump = Math.abs(Math.sin(t * 4 * Math.PI)) * 1.2 * s * t; c.rot = 0.03 * Math.sin(t * 8 * Math.PI) * t; });
      // Poof.
      props.delete(his);
      poof(ground().x, ground().y, c.s);
      small = mouse(me, ground, -dir);
      p.eyes = 'wide';
      await wait(900, g);
      // Well, well. He has a closer look.
      p.eyes = 'center';
      await animate(420, g, t => bend(me, dir, 0.36 * easeInOut(t), foot));
      await wait(500, g);
      for (let k = 0; k < 2; k++) await animate(190, g, t => { small.hop = 3 * Math.sin(Math.PI * t); });
      p.eyes = 'closed';
      await wait(420, g);
      // It understands. Off it goes.
      const q = endsOf(me), at = ground().x, most = q ? (dir > 0 ? q.x2 - at : at - q.x1) / s - 4 : 18, run = Math.min(18, Math.max(0, most));
      small.dir = dir;
      await animate(160 + run * 24, g, t => { small.x = dir * run * s * t; small.hop = Math.abs(Math.sin(t * run * 0.6)); });
      small.hop = 0;
      await animate(160, g, t => { small.down = Math.round(7 * t); });
      props.delete(small); small = null;
      fx.burst(ground().x + dir * run * s, ground().y, s, DUST, 3, 5, 8, 260);
      await animate(260, g, t => bend(me, dir, 0.36 * (1 - easeInOut(t)), foot));
      foot.restore();
      setShape(me, 'normal', 'front'); p.eyes = 'closed';
      await wait(900, g);
    } finally {
      props.delete(his);
      if (small) props.delete(small);
      bend(me, dir, 0); foot.restore();
      Object.assign(p, { armR: 'side', eyes: 'center' }); setShape(me, 'normal', 'front');
    }
  },
};
