// Laying an egg, and everybody has to know: she sits down, strains, and hops up, and there it is.
// She has a good look at it and sings about it at the top of her voice, wings going. Then she sits
// on it until it wobbles, cracks, and a chick comes out with a bit of the shell on its head. It gets
// a cuddle and toddles off. Once in a while the egg is a golden one, and so is the chick. Somebody painted lays one
// just the same, and only has other words for it.

import { clockNow } from '../clock.js';
import { may, wait, animate, lerp, rand, chance, easeOut } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { shove } from './weapons.js';
import { turnTo } from './jump.js';
import { ownLook, plainLook } from './ownlook.js';
import { chickProp, cheepBob } from './chick.js';
import { beat, featherPuff } from './henflap.js';
import { painted } from './anybody.js';

const AGAIN = 90000;             // an egg at most once in this long (ms)
const GOLDEN = 0.15;             // how often it's a golden one
const EGG = ['..DD..', '.DDCC.', '.DCCC.', 'DCCCCB', 'DCCCCB', '.CCCB.', '..BB..'];
const CRACK = [[1, 3], [2, 2], [3, 3], [4, 2]];
const PLAIN = { D: '#FFFDF6', C: '#F6E3C5', B: '#D9BD93', K: '#8A6240' }, GOLD = { D: '#FFF6C8', C: '#FFD23F', B: '#E09A1C', K: '#8A5A12' };
const drawn = colors => {
  const whole = sprite(EGG.join('\n'), colors, -3, -EGG.length);
  return { whole, cracked: [...whole, ...CRACK.map(([c, r]) => [c - 3, r - EGG.length, colors.K])] };
};
const EGGS = { plain: drawn(PLAIN), gold: drawn(GOLD) };

// A hop aside to x along her surface, wings out.
async function hopTo(g, x, high = 6) {
  const me = g.me;
  await shove(g, x, 340, t => t, t => { me.jump = high * me.s * 4 * t * (1 - t); me.pose.variant = beat(clockNow(), 110); });
  me.jump = 0;
  me.pose.variant = null;
  pulse(me, 'squash');
}

// Down onto the ground (or the egg, `up` of her pixels high), fluffed up.
function settle(me, up = 0) {
  me.pose.legs = 'none';
  ownLook(me, 'brood', { view: 'front' });
  me.jump = up * me.s;
}

// Her legs while she stands over her egg, one on either side of it, `n` of her pixels long.
const astride = n => [-5, 5].flatMap(c => [...Array.from({ length: n - 1 }, (_, k) => [c, k - n, '@O']), ...[-1, 0, 1].map(d => [c + d, -1, '@O'])]);

// She fluffs up and dozes on her egg, gets up to have a look at it, then nestles down again.
async function brood(g) {
  const me = g.me, p = me.pose, shell = drawn({ ...PLAIN, C: '#DEA365', B: PLAIN.K }).whole;
  standHere(me);
  const { target, view, face, jump } = me, { eyes, variant, legs } = p, shape = { ...me.shape };
  const egg = { kind: 'egg', owner: me, alpha: 0, draw(now) {
    const up = Math.round(me.jump / me.s);
    if (up > 2) blit(astride(up), me.x, me.y, me.s, now, me.look);
    blit(shell, me.x, me.y, me.s, now, null);
  } };
  props.add(egg);
  try {
    setShape(me, 'normal');
    const sit = t => {
      me.target.bw = me.shapes.normal.bw + Math.round(2 * t);
      me.target.bh = me.shapes.normal.bh - Math.round(t);
    };
    await animate(1200, g, t => { egg.alpha = t; sit(t); });
    settle(me, 2);
    const width = me.target.bw;
    const fluff = t => { me.target.bw = width + Math.round(2 * t); };
    await animate(1400, g, fluff);
    p.eyes = 'closed';
    await wait(2600, g);
    p.eyes = 'down';
    const lift = t => { me.jump = (2 + Math.round(4 * t)) * me.s; };
    await animate(1500, g, lift);
    await wait(2300, g);
    await animate(1500, g, t => lift(1 - t));
    p.eyes = 'closed';
    await animate(1400, g, t => fluff(1 - t));
    await animate(1000, g, t => { egg.alpha = 1 - t; });
    p.variant = null; p.legs = 'stand'; me.jump = 0;
    me.target.leg = me.shapes.normal.leg;
    me.shape.leg = me.target.leg;
    await animate(1200, g, t => sit(1 - t));
  } finally {
    props.delete(egg);
    Object.assign(me, { target, view, face, jump, shape });
    Object.assign(p, { eyes, variant, legs });
  }
}

export default {
  label: 'Lays egg',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return brood(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), due = !me.idle || clockNow() - (me.eggAt ?? -Infinity) > AGAIN;
    // How far she hops off it (her pixels), clear of it for any size of body, and room for that.
    const { bw, bh, leg } = me.shapes.normal, aside = bw / 2 + 6.5, tall = bh + leg;
    const room = due && base?.geom() && roomBeside(me, bw + 2, { gap: aside - bw - 2 });
    if (!room) return lookAround(g);
    me.eggAt = clockNow();
    const golden = chance(GOLDEN), look = golden ? EGGS.gold : EGGS.plain, x0 = me.x, side = room.side;
    const egg = { kind: 'egg', owner: me, ledge: base, dx: x0 - base.geom().x1, x: x0, y: me.y, art: look.whole, rock: 0 };
    egg.draw = now => {
      blit(egg.art, Math.round(egg.x + Math.round(egg.rock) * s), egg.y, s, now, null);
      if (golden && Math.random() < 0.05) fx.star(egg.x + rand(-4, 4) * s, egg.y - rand(1, 8) * s, 380);
    };
    let chick = null;
    try {
      // Something's coming. She sits down and strains...
      p.eyes = 'wide';
      pulse(me, 'stretch');
      await wait(420, g);
      settle(me);
      p.eyes = 'closed';
      await animate(900, g, t => { me.rot = 0.045 * Math.sin(t * t * Math.PI * 14); });
      me.rot = 0;
      // ...and up she hops: an egg!
      props.add(egg);
      fx.puff(x0, me.y - 2 * s, s);
      plainLook(me);
      await hopTo(g, x0 + side * aside * s, 8);
      turnTo(me, -side);
      p.eyes = 'wide';
      if (golden) fx.burst(x0, me.y - 4 * s, s, ['#FFE98A', '#FFD23F', '#FFFFFF'], 14, 14, 20, 600);
      await wait(700, g);
      // The song: a few notes to warm up, and then at the top of her voice.
      plainLook(me);
      p.eyes = 'center';
      const hen = !painted(me);
      if (hen) {
        const warm = say(g, 'Bok bok bok...', 900);
        warm.catch(() => {});
        for (let k = 0; k < 4; k++) { p.variant = 'bawk'; await wait(130, g); p.variant = null; await wait(120, g); }
        await warm;
      }
      p.eyes = 'closed';
      const loud = hen ? say(g, 'BGAWK!', 900) : say(g, 'Ta-da!', 900);
      loud.catch(() => {});
      p.variant = 'bawk';
      await wait(380, g);
      await animate(700, g, t => { p.variant = beat(clockNow(), 110); me.jump = 3 * s * Math.abs(Math.sin(t * Math.PI * 3)); });
      me.jump = 0;
      if (hen) featherPuff(me, 2);
      p.variant = 'bawk';
      await loud;
      p.variant = null;
      p.eyes = side > 0 ? 'left' : 'right';
      await wait(250, g);
      // Back onto it, nice and warm.
      await hopTo(g, x0, 9);
      settle(me, 2);
      p.eyes = 'closed';
      await animate(700, g, t => { me.rot = 0.04 * Math.sin(t * Math.PI * 4) * (1 - t); });
      for (let k = 0; k < 2; k++) { fx.heart(me.x + (k ? 5 : -5) * s, me.y - (tall + 1) * s, s); await wait(600, g); }
      // It moves!
      p.eyes = 'wide';
      for (let k = 0; k < 2; k++) await animate(260, g, t => { me.jump = (2 + 2.5 * Math.sin(Math.PI * t)) * s; });
      plainLook(me);
      await hopTo(g, x0 + side * aside * s, 7);
      turnTo(me, -side);
      p.eyes = 'wide';
      egg.art = look.cracked;
      await animate(700, g, t => { egg.rock = 1.3 * Math.sin(t * t * Math.PI * 12); });
      props.delete(egg);
      fx.burst(x0, me.y - 4 * s, s, golden ? ['#FFE58A', '#FFFFFF', '#FFD23F'] : ['#FFFDF6', '#F6E3C5', '#D9BD93'], 12, 14, 50, 460);
      fx.star(x0, me.y - 9 * s, 500);
      // Out comes a chick, hops over, and gets a cuddle.
      chick = chickProp(me, { x: x0, y: me.y, face: side, shell: true, golden });
      await animate(300, g, t => { chick.up = 5 * Math.sin(Math.PI * t); });
      p.eyes = 'center';
      await wait(300, g);
      const near = me.x - side * (bw / 2 + 2.5) * s;
      await animate(480, g, t => { chick.x = lerp(x0, near, t); chick.up = 2 * Math.abs(Math.sin(t * Math.PI * 2)); });
      chick.up = 0;
      await animate(260, g, t => { p.nod = 0.5 * easeOut(t); });
      p.eyes = 'closed';
      fx.heart(me.x - side * 5 * s, me.y - (tall - 2) * s, s);
      await animate(900, g, () => { chick.up = cheepBob(); });
      await animate(220, g, t => { p.nod = 0.5 * (1 - t); });
      p.eyes = 'center';
      // And off it toddles into the world.
      chick.face = -side;
      const from = chick.x;
      await animate(1100, g, t => { chick.x = from - side * 17 * s * t; chick.up = 1.6 * Math.abs(Math.sin(t * Math.PI * 5)); chick.alpha = Math.min(1, (1 - t) * 3); });
      props.delete(chick);
      plainLook(me);
      p.eyes = 'closed';
      await wait(500, g);
      p.eyes = 'center';
      await hopTo(g, x0, 5);
    } finally {
      props.delete(egg);
      props.delete(chick);
      Object.assign(p, { variant: null, nod: 0, legs: 'stand', eyes: 'center' });
      Object.assign(me, { jump: 0, rot: 0 });
    }
  },
};
