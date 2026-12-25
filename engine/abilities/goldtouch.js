// His golden touch (King Midas). Side-on he holds out a finger, its tip twinkling, leans in and
// touches it: ting! Gold runs over it and there it stands, a little gold statue of itself. He
// beams, picks it up, holds it up to the light to admire it, and tucks it into his pocket with a
// pat. In a duel the other turns gold where it stands, gold all over and held still for a moment
// (like Medusa's stone), until it shakes the gold off in a shower of flakes.

import { wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { gilded, glints, ting, statueOf, GOLD } from './gilded.js';

const CLOSE = 10;                // how close a pest comes up to him (his pixels)
const HOLD = 1000;               // ms the other stays gold and still in a duel
const FLAKES = [GOLD[2], GOLD[3], GOLD[4], GOLD[1]];

// His fingertip (the end of his right hand, held out), on screen.
const fingertip = (me, dir) => { const h = handPoint(me, 'R'); return { x: h.x + dir * me.s, y: h.y }; };

// Gold flakes shaken off a companion standing at (x, y), `h` screen pixels tall.
function shakeOff(x, y, h, s) {
  for (let k = 0; k < 16; k++) fx.emit({ kind: 'square', x: x + rand(-5, 5) * s, y: y - rand(0, h), vx: rand(-9, 9) * s, vy: -rand(2, 10) * s, g: 60 * s,
    life: rand(450, 750), size: rand(0.45, 0.8), color: pick(FLAKES), fade: 1 });
}

// Something golden he's made (a prop with x, y at its foot and a `scale`: the little statue, a
// golden rose) up into his hand, held high to admire, and into his pocket. He stands side-on
// facing `dir`. (midastouch.js picks up his golden rose this way too.)
export async function pocket(g, statue, dir) {
  const me = g.me, s = me.s, p = me.pose;
  statue.ledge = null;                                      // (off the ground: it goes with his hand)
  const inHand = () => { const h = handPoint(me, 'R'); return { x: h.x + dir * 3 * s, y: h.y - 0.5 * s }; };   // (held clear of his face)
  p.armR = 'down';
  pulse(me, 'sideSquash');
  await wait(180, g);
  const from = { x: statue.x, y: statue.y };
  await animate(320, g, t => {                              // up it hops into his hand
    const q = inHand();
    statue.x = lerp(from.x, q.x, t); statue.y = lerp(from.y, q.y, t) - 4 * 6 * s * t * (1 - t);
  });
  p.armR = 'reach';
  p.eyes = 'up';
  await animate(260, g, t => { const q = inHand(); statue.x = q.x; statue.y = q.y; });
  for (let k = 0; k < 3; k++) {                              // held up to the light, glinting
    const q = inHand();
    statue.x = q.x; statue.y = q.y;
    glints(q.x, q.y - 3 * s, s, 3, 2);
    await animate(260, g, () => { const r = inHand(); statue.x = r.x; statue.y = r.y; });
  }
  // Down to his belt, and into his pocket it goes.
  p.armR = 'hold';
  p.eyes = dir > 0 ? 'right' : 'left';
  const top = { x: statue.x, y: statue.y }, belt = () => ({ x: me.x + dir * 3 * s, y: me.y - 4 * s });
  await animate(300, g, t => { const b = belt(); statue.x = lerp(top.x, b.x, easeInOut(t)); statue.y = lerp(top.y, b.y, easeInOut(t)); statue.scale = 1 - 0.8 * t; });
  props.delete(statue);
  fx.star(belt().x, belt().y, 420);
  p.armR = 'down';
  pulse(me, 'sideSquash');
  await wait(220, g);
}

export default {
  label: 'His golden touch',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, foe = mite.foe;
    let dir = Math.sign(mite.x - me.x) || me.face || 1;
    if (!foe) { await miteTo(g, mite, me.x + dir * CLOSE * s, 520); dir = Math.sign(mite.x - me.x) || dir; }
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(160, g);
    let statue = null, tint = null, pace = null;
    const thaw = () => {
      if (tint && foe.tint === tint) foe.tint = null;
      if (pace !== null && foe.pose.pace === 0) foe.pose.pace = pace;
      tint = null; pace = null;
    };
    try {
      // His finger out, its tip twinkling...
      p.armR = 'hold';
      for (let k = 0; k < 3; k++) { const f = fingertip(me, dir); glints(f.x, f.y, s, 2, 1); await wait(120, g); }
      // ...a little lean in, and the touch: ting!
      me.rotAround = 'feet';
      await animate(170, g, t => { me.rot = dir * 0.09 * easeOut(t); });
      const at = foe ? { x: mite.x, y: mite.y } : { x: mite.x, y: mite.y - 1.5 * s };
      ting(at.x, at.y, s);
      if (foe) {
        mite.hit = 1;
        // Gold all over where it stands, and held still (fights.js).
        if (mite.mode === 'on') { mite.still = true; mite.x = mite.x; }
        if (mite.mode === 'held') {
          tint = gilded; foe.tint = tint; pace = foe.pose.pace ?? 1; foe.pose.pace = 0;
          glints(foe.x, foe.y - 8 * foe.s, foe.s, 6, 5);
        }
        await animate(220, g, t => { me.rot = dir * 0.09 * (1 - t); });
        p.swap = { M: 'o' };                                // a delighted laugh
        await wait(HOLD, g);
        mite.hit = 0;
        if (tint) shakeOff(foe.x, foe.y, (foe.shape.bh + foe.shape.leg) * foe.s, foe.s);
        thaw();
        killMite(mite);
      } else {
        // Gold runs over it: a little gold statue of itself (the pest is gone into it).
        statue = statueOf(me, mite);
        await animate(360, g, t => { statue.gold = t; });
        mite.alive = false;
        props.delete(mite);
        glints(statue.x, statue.y - 2 * s, s, 4, 2);
        await animate(200, g, t => { me.rot = dir * 0.09 * (1 - t); });
        me.rot = 0;
        p.swap = { M: 'o' };                                // he beams
        await wait(450, g);
        p.swap = null;
        await pocket(g, statue, dir);
        statue = null;
      }
    } finally {
      if (statue) props.delete(statue);
      if (foe) thaw();
      p.swap = null;
      me.rot = 0;
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
