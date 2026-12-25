// Calling on the creatures of its myths: it raises its spear high and the sky or the earth answers.
// A beam of fire shoots up from the spear's tip into the sky and a flock of Stymphalian birds
// comes down out of it (stymphalian.js); or it strikes the ground with the spear's butt, a crack
// of fire runs off along the ground to the pest, and the Spartoi burst up out of the earth around
// it (spartoi.js) or the dragon of Ares rises out of it (dragon.js). They fight for it a moment
// and go, never the same ones twice running; it watches, and raises its spear in triumph.
//
// In a duel the other doesn't stand and wait for them: they are there at once, and it cheers while
// they go.
//
// It needs block arms and a spear it carries (weapons.js); the fire is its outfit's (fire.js).

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, lerp, clamp, rand, pick, weighted, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along } from './weapons.js';
import { fireOf, flame } from './fire.js';
import stymphalian from './stymphalian.js';
import spartoi from './spartoi.js';
import dragon from './dragon.js';

const RAISED = 2.25, UP = 0.3, STRUCK = 1.1;   // its arm raised high and the spear pointing up (radians), and the arm down striking the ground

// Who answers, and from where.
export const CREATURES = [['stymphalian', stymphalian, 'sky'], ['spartoi', spartoi, 'earth'], ['dragon', dragon, 'earth']];

// A beam of fire from (x, y) straight up off the top of the screen, flaring and fading over ms.
function beam(me, x, y, fire, ms = 700) {
  const s = me.s, t0 = clockNow();
  const prop = { kind: 'beam', owner: me, alpha: 1, drawFront(now) {
    const t = (now - t0) / ms;
    if (t >= 1) { props.delete(prop); return; }
    const ctx = env.ctx, a = ctx.globalAlpha, top = lerp(y, -s, Math.min(1, t * 5)), k = t < 0.2 ? 1 : 1 - (t - 0.2) / 0.8;
    ctx.globalAlpha = a * 0.4 * k; ctx.fillStyle = fire[1];
    ctx.fillRect(Math.round(x - 2 * s), Math.round(top), 4 * s, Math.round(y - top));
    ctx.globalAlpha = a * k; ctx.fillStyle = fire[0];
    ctx.fillRect(Math.round(x - s / 2), Math.round(top), s, Math.round(y - top));
    ctx.globalAlpha = a;
    if (Math.random() < 0.6 * k) fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: lerp(top, y, Math.random()), vx: rand(-4, 4) * s, vy: rand(-6, 2) * s, life: rand(200, 400), size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), fade: 1 });
  } };
  props.add(prop);
}

// A crack of fire running along the ground at y from x0 to x1 over `run` ms, then dying down.
function fireCrack(me, x0, x1, y, fire, run = 380) {
  const s = me.s, t0 = clockNow(), n = Math.max(1, Math.round(Math.abs(x1 - x0) / s)), way = Math.sign(x1 - x0) || 1;
  const cells = Array.from({ length: n }, (_, c) => [c, Math.random() < 0.3 ? 1 : 0]);
  const prop = { kind: 'fireCrack', owner: me, alpha: 1, draw(now) {
    const age = now - t0, shown = Math.min(n, Math.round(n * age / run)), k = clamp(1 - (age - run - 600) / 900, 0, 1);
    if (k <= 0) { props.delete(prop); return; }
    const ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * k;
    blit(cells.slice(0, shown).map(([c, r]) => [way * c, r, flame(fire, c, r, now, 1.4)]), x0 - s / 2, y - s, s, now, null);
    ctx.globalAlpha = a;
  } };
  props.add(prop);
}

export default {
  label: 'Calls beasts',
  range: 'far',
  // which: the one to call (an id from CREATURES), else any but the last.
  async attack(g, mite, which = null) {
    const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon));
    const [name, creature, from] = weighted(CREATURES, ([id]) => (which ? +(id === which) : id === me.lastSummon ? 0 : 1));
    me.lastSummon = name;
    const dir = Math.sign(mite.x - me.x) || 1, a0 = carryAngle(me), duel = !!mite.foe;
    const tip = () => along(me, fist(me), gripAngle(me), reach);
    setShape(me, 'side', 'side', dir);
    await wait(duel ? 80 : 180, g);
    let done = false, fight = null;
    try {
      // It draws itself up and raises its spear high to the sky, and calls.
      p.grip = weapon; p.eyes = 'up';
      setShape(me, 'stretch', 'side', dir);
      await animate(duel ? 240 : 420, g, t => holdAt(me, lerp(0, RAISED, easeInOut(t)), lerp(a0, UP, easeInOut(t))));
      await wait(duel ? 60 : 200, g);
      pulse(me, 'sideSquash');
      setShape(me, 'side', 'side', dir);
      const q = tip();
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        fx.emit({ kind: 'square', x: q.x, y: q.y, vx: Math.cos(a) * 15 * s, vy: Math.sin(a) * 15 * s, life: 380, size: 0.7, color: fire[k % 3], shrink: true, fade: 1 });
      }
      fx.star(q.x, q.y, 480);
      if (from === 'sky') {
        // The sky answers: a beam of fire from the spear's tip up into it.
        beam(me, q.x, q.y, fire);
        await wait(duel ? 60 : 600, g);
      } else {
        // The earth answers: it drives the spear's point into the ground before it, and a crack
        // of fire runs off along the ground to the pest.
        await animate(150, g, t => holdAt(me, lerp(RAISED, STRUCK, t * t), lerp(UP, Math.PI - 0.55, t * t)));
        const point = { x: tip().x, y: me.y };
        fx.burst(point.x, point.y, s, ['#EDE7DF', '#D8CFC2', ...fire.slice(0, 2)], 12, 9, 20, 380);
        fx.star(point.x, point.y - s, 360);
        pulse(me, 'sideSquash');
        fireCrack(me, point.x, mite.x, me.y, fire, duel ? 130 : 380);
        await wait(duel ? 160 : 460, g);
      }
      if (duel) { fight = creature.attack(g, mite).finally(() => { done = true; }); fight.catch(() => {}); }
      // They come and fight for it, and it watches, spear at the ready.
      const held = { out: p.armR, a: gripAngle(me) * dir };
      await animate(260, g, t => holdAt(me, lerp(held.out, 0.5, t), lerp(held.a, Math.PI / 2 - 0.2, t)));
      const watching = (async () => {
        while (!done) { await tick(g); p.eyes = mite.x < me.x - 2 * s ? 'left' : mite.x > me.x + 2 * s ? 'right' : 'up'; }
      })();
      watching.catch(() => {});
      if (duel) { while (!done && mite.alive) await tick(g); }
      else try { await creature.attack(g, mite); } finally { done = true; }
      // In triumph: the spear raised high. (Not if they came for nothing.)
      const won = !duel || mite.connected;
      if (won) {
        await animate(duel ? 160 : 220, g, t => holdAt(me, lerp(0.5, RAISED, easeOut(t)), lerp(Math.PI / 2 - 0.2, UP, easeOut(t))));
        pulse(me, 'stretch');
        fx.star(tip().x, tip().y - s, 520);
        await wait(duel ? 240 : 520, g);
      }
      await animate(duel ? 180 : 240, g, t => holdAt(me, lerp(won ? RAISED : 0.5, 0, easeInOut(t)), lerp(won ? UP : Math.PI / 2 - 0.2, a0, easeInOut(t))));
      if (fight) await fight;
    } finally {
      done = true;
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(duel ? 100 : 180, g);
  },
};
