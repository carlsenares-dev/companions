// Cupid's love arrow. Side-on, he takes up his golden bow, aims, draws (a glint on the heart of his
// arrow) and looses: the arrow flies to the pest in a little arc, trailing pink sparkles and little
// hearts, and strikes. A heart bursts, a great heart beats over it: the pest has fallen in love,
// and it floats up off the ground in a swirl of hearts, up and away, while he waves it goodbye.
//
// In a duel the arrow is a blow that makes peace (fights.js): if it lands (it can miss, or be dodged
// or ducked), the fight is over at once, nobody beaten, and whoever it hit is friendly again, an
// evil one too. A miss sticks in the ground and he can try again.
//
// shootLove() is the shot itself, shared with his other moves (lovematch.js, arrowflight.js,
// hugmother.js). It needs his bow and arrows (archery.js: the items "bow", "bowUp", "bowDrawn" and
// "arrow" in his design); its light and hearts are his love's colors (hearts.js).

import { wait, animate, rand } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { takeBow, putAway, swing, aimAt, drawBow, loose, fly, arrowTip, markOf, lodge, lower } from './archery.js';
import { glint } from './moonlight.js';
import { loveOf, heartProp, heartBurst, floatHeart, swoon, overHead, floatAway } from './hearts.js';

// He turns side-on toward to() (a point, read every frame), takes up his bow, aims, draws and
// looses: the arrow flies there in an arc `lift` of his pixels high, trailing his love's sparkles
// and little hearts (fn(arrow, t) runs alongside its flight). Resolves with the arrow (a prop, its
// tip at to()) for the caller to stick in the ground, burst or take away. His wings keep beating
// while he shoots.
export async function shootLove(g, to, { lift = 4, speed = 240, aim = 360, fn = () => {} } = {}) {
  const me = g.me, p = me.pose, dir = Math.sign(to().x - me.x) || me.face || 1, light = loveOf(me);
  await takeBow(g, dir);
  p.variant = null;                                       // (archery's look for a bow off the back: he holds his)
  await swing(g, aimAt(me, to()), 260);
  await drawBow(g, 300);
  p.armR = aimAt(me, to());
  const tip = arrowTip(me);
  glint(me, tip.x, tip.y, { color: light[0], arm: 2, life: aim + 60 });
  await wait(aim, g);
  const arrow = await loose(g);
  await fly(g, arrow, to, { speed, lift: lift * me.s, light, fn: t => {
    if (Math.random() < 0.16) floatHeart(me, arrow.x, arrow.y, { size: 0, vx: rand(-1, 1), vy: -rand(2, 4), life: rand(500, 800) });
    fn(arrow, t);
  } });
  return arrow;
}

export default {
  label: 'Shoots his love arrow',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose;
    let arrow = null, beat = null, dizzy = null;
    try {
      arrow = await shootLove(g, () => markOf(mite), mite.foe ? { aim: 160, speed: 360 } : {});   // (quick on the draw in a duel)
      const hit = markOf(mite);
      mite.peace = true;                                  // (a blow that makes peace: fights.js)
      mite.hit = 1;
      if (mite.foe && mite.mode === 'off') {
        // Missed (dodged, or the other ducked): the arrow sticks in the ground.
        mite.hit = 0;
        lodge(me, arrow, mite);
        arrow = null;
        await wait(300, g);
      } else {
        // It strikes: a burst of hearts, and a great heart beats over it.
        props.delete(arrow); arrow = null;
        heartBurst(me, hit.x, hit.y, 7, 13);
        fx.star(hit.x, hit.y - 2 * s, 380);
        beat = heartProp(me, { ...overHead(mite, s, 4), size: 2, beat: 320 });
        await animate(820, g, () => Object.assign(beat, overHead(mite, s, 4)));
        mite.hit = 0;
        props.delete(beat); beat = null;
        if (!mite.foe) {
          // In love, it floats up and away in a swirl of hearts, and he waves it goodbye.
          dizzy = swoon(me, () => overHead(mite, s), { n: 3, r: 4 });
          putAway(me);
          let waved = false;
          await floatAway(g, me, mite, { swoon: dizzy, fn: t => {
            if (t > 0.35 && !waved) { waved = true; p.eyes = 'up'; }
            if (waved) p.armR = Math.sin(t * Math.PI * 8) > 0 ? 'up' : 'reach';
          } });
          props.delete(dizzy); dizzy = null;
        }
      }
      if (p.grip) await lower(g);                         // (the bow down, unless it's put away already)
    } finally {
      for (const o of [arrow, beat, dizzy]) if (o) props.delete(o);
      putAway(me);
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
