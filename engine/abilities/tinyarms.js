// An itch it can't reach: something tickles the tip of Dino's nose. It stretches a tiny arm up,
// paddling; leans its head down to meet it; tries it with a hop. No use, the arm is far too short.
// "Hmpf!" Then it has an idea: it drops flat and rubs its nose on the ground, side to side, eyes
// shut, until the itch is gone, and gets up pleased with itself.

import { clockNow } from '../clock.js';
import { wait, animate, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { showLook } from './runner.js';
import { DUST } from './runnergame.js';

const REACH = 2.2, PADDLE = 0.55;   // the arm stretched up (radians from hanging down), and how far it paddles
const ITCH = ['#FF6A4D', '#FFB23E'];
// The itch: little marks jumping about in front of its nose, two drawings taking turns.
const MARKS = [[[0, 0], [1, -1], [1, 2]], [[1, 0], [0, -2], [0, 1]]];

// The tip of its nose on screen, turned with it (it leans round its feet).
function noseTip(me) {
  const { cols, top } = (me.pose.variant && me.design.body.variants?.[me.pose.variant]?.head) || me.design.body.head;
  const s = me.s, dx = me.face * (cols[1] + 1 - me.shape.bw / 2 + 1) * s, dy = -(me.shape.bh - top - 2) * s;
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot);
  return { x: me.x + dx * cos - dy * sin, y: me.y - me.jump + dx * sin + dy * cos };
}

function itchProp(me) {
  const o = { kind: 'itch', owner: me, alpha: 1 };
  o.drawFront = now => {
    const k = Math.floor(now / 140), tip = noseTip(me);
    blit(MARKS[k % 2].map(([c, r], i) => [me.face * c, r, ITCH[(i + k) % 2]]), tip.x, tip.y, me.s, now, null);
  };
  props.add(o);
  return o;
}

export default {
  label: 'Tiny arms',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor) return;
    standHere(me);
    setShape(me, 'side', 'side', me.face || 1);
    await wait(250, g);
    me.rotAround = 'feet';
    let itch = null;
    // Its arm up toward its nose, paddling, for ms; each(t) is what the rest of it does meanwhile.
    const paddle = (ms, each) => animate(ms, g, t => {
      p.armR = -(REACH + PADDLE * Math.sin(clockNow() / 45));
      each?.(t);
    });
    try {
      itch = itchProp(me);
      for (let k = 0; k < 2; k++) { p.blink = true; await wait(110, g); p.blink = false; await wait(220, g); }
      // The arm on its own; the head coming down to it; and with a hop.
      await paddle(800);
      p.armR = 'side'; await wait(260, g);
      await paddle(1100, t => { me.rot = me.face * 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.15)); });
      me.rot = 0; p.armR = 'side'; await wait(260, g);
      for (let k = 0; k < 2; k++) await paddle(380, t => { me.jump = 4 * 4 * s * t * (1 - t); });
      me.jump = 0; p.armR = 'side';
      await wait(200, g);
      await say(g, 'Hmpf!', 900).catch(() => {});
      await wait(250, g);
      // Flat on the ground, its nose rubbed side to side.
      if (me.design.body.variants?.lie) {
        me.moving = true;
        const x0 = me.x;
        showLook(me, 'duck'); await wait(180, g);
        showLook(me, 'lie');
        let dust = 0;
        await animate(1700, g, t => {
          me.x = x0 + Math.round(Math.sin(t * 10 * Math.PI) * 1.5) * s;
          itch.alpha = 1 - easeInOut(Math.min(1, t * 1.3));
          if (clockNow() > dust) { dust = clockNow() + 170; fx.burst(me.x + me.face * 9 * s, me.y, s, DUST, 2, 4, 0, 300); }
        });
        me.x = x0;
        fx.heart(me.x + me.face * 6 * s, me.y - 9 * s, s);
        await wait(700, g);
        showLook(me, 'duck'); await wait(160, g);
        showLook(me, null);
      }
      props.delete(itch); itch = null;
      await animate(300, g, t => { me.jump = 4 * 3 * s * t * (1 - t); });
      me.jump = 0;
      await wait(250, g);
    } finally {
      if (itch) props.delete(itch);
      me.moving = false; me.rot = 0; me.jump = 0;
      Object.assign(p, { armR: 'side', blink: false });
      showLook(me, null);
    }
    setShape(me, 'normal', 'front');
    await wait(100, g);
  },
};
