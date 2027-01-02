// Inbox zero (Unread): letters sail down, one after the other, and make a neat pile beside it, and its number goes up with them.
// Well then. A deep breath, its eyes shut, and it opens the first one: nothing in it but a crumb. In the next lives a moth. One is
// done before it has looked. The last one has a red "!" on it, and for that it needs all its courage: a heart. They all go over its
// shoulder, and its number says 0.
//
// 0! Arms up! And now? It feels for the pile, and there is none. One of its own paper balls rolls by, and it sits down and watches
// that. Nothing to worry about, and nobody has told it what one does then. And there, very slowly, one more letter comes. It
// runs, and there it is: 1. What a relief. That one it keeps, and doesn't open.

import { env, wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { standHere } from '../acts.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { sceneRoom } from './sceneroom.js';
import { asLongAs, footing } from './footing.js';
import { glowProp } from './headglow.js';
import { drawTurned } from './weapons.js';
import { sweat } from './deepbreath.js';
import { worriesOf, count, setCount } from './worries.js';

const LETTERS = 4, MOST = 5;     // so many come at least, and at most
const HIGH = 34;                 // from so high up (its pixels)
const PILE = 12;                 // the pile's middle, from its own
const WIDE = 9, THICK = 2;       // a letter lying on the pile
const AWAY = 15;                 // so far what it throws over its shoulder goes
const NEEDS = { ahead: PILE + 9, behind: AWAY + 3, high: HIGH + 6 };
const LOW = 2.5;                 // a letter's lower edge, from its middle
const HELD = { x: 11, y: -11.5 };   // where it opens one: in its hand, over the pile

const PAPER = { W: '#FBE3B0', w: '#C08F4A', s: '#E0B874', F: '#F3CF8C', R: '#E5484D', i: '#B98E58' };
const SHUT = sprite('wWWWWWWWw\nWwWWWWWwW\nWWwWWWwWW\nWWWwwwWWW\nWWWWWWWWW\nsssssssss', PAPER, -4, -3);
const URGENT = sprite('wWWWRWWWw\nWwWWRWWwW\nWWwWRWwWW\nWWWwwwWWW\nWWWWRWWWW\nsssssssss', PAPER, -4, -3);   // the one it is afraid of
const OPEN = sprite('....w....\n...wFw...\n..wFFFw..\n.wFFFFFw.\nwiiiiiiiw\nWwiiiiiwW\nWWwwwwwWW\nWWWWWWWWW\nWWWWWWWWW\nsssssssss', PAPER, -4, -7);
const BALL = sprite('.WWs.\nWwWWs\nWWwWs\n.sss.', PAPER, -2, -2);
const WINGS = { m: '#8E765F', M: '#C9B299', b: '#5A4638' };
const MOTH = [sprite('mm...mm\nmMm.mMm\n.mMbMm.\n..mbm..', WINGS, -3, -2), sprite('..m.m..\n.mMbMm.\n..mbm..\n...b...', WINGS, -3, -2)];
const GOLD = { color: '#FFC24A', core: '#FFE08A' };
const HEART = sprite('.R.R.\nRRRRR\n.RRR.\n..R..', { R: '#FF5A7A' }, -2, -2);
const SHEET = sprite('WWWWW\nWWWWG\nWWWGW\nGWGWW\nWGWWW\nWWWWW', { W: '#FFFFFF', G: '#2FAE6B' }, -2, -3);

// The pile, with so many on it: the one at the bottom is the one it is afraid of.
const PILES = Array.from({ length: MOST + 1 }, (_, n) => Array.from({ length: n }, (_, k) => Array.from({ length: THICK * WIDE }, (_, i) => {
  const c = i % WIDE, r = Math.floor(i / WIDE);
  return [c - 4 + (k % 2), -THICK * (k + 1) + r, r || c === 0 || c === WIDE - 1 ? PAPER.w : k ? PAPER.W : PAPER.R];
})).flat());

// All the paper in it: the letters that lie on the `pile`, and what is in the air or in its hand, drawn at x, y from where it stood when they
// came (its pixels, up is less), turned and as large as each says.
function postOf(me, at, dir) {
  const post = { kind: 'post', owner: me, pile: [], air: new Set(), drawFront(now) {
    const { x, y } = at(), s = me.s, ctx = env.ctx;
    blit(PILES[post.pile.length], x + dir * PILE * s, y, s, now, null);
    for (const one of post.air) {
      const before = ctx.globalAlpha;
      ctx.globalAlpha *= one.alpha ?? 1;
      drawTurned(one.art ?? one.pick(now), x + one.x * s, y + one.y * s, Math.max(1, Math.round(s * (one.size ?? 1))), one.rot ?? 0, null, now);
      ctx.globalAlpha = before;
    }
  } };
  props.add(post);
  return post;
}

// Down it sails like paper, swinging, to where it says; t from 0 to 1.
function sail(one, t, { x, y, swing = 5, swings = 2.5 }) {
  const a = Math.PI * swings * t, fade = 1 - t ** 3;
  one.x = x + Math.sin(a) * swing * fade;
  one.y = lerp(-HIGH, y, t) - Math.sin(a) ** 2 * 1.5 * fade;
  one.rot = Math.cos(a) * 0.3 * fade;
  one.alpha = Math.min(1, t * 7);
}

export default {
  label: 'Inbox zero',
  size: 'medium',
  room: me => !!sceneRoom(me, NEEDS),
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const spot = sceneRoom(me, NEEDS);
    if (!spot) return;
    [g] = asLongAs([g], spot.holds);
    const dir = spot.side, [to, away] = dir > 0 ? ['right', 'left'] : ['left', 'right'], [near, far] = dir > 0 ? ['armR', 'armL'] : ['armL', 'armR'];
    setShape(me, 'normal', 'front');
    const all = clamp(count(me), LETTERS, MOST), crown = () => (me.rig?.seatTop ?? -15) - LOW;      // (where a letter lies on its head, or on its hat)
    const feet = footing(me), post = postOf(me, feet.at, dir);
    const glow = glowProp(me, { power: 0, r: 10, pulse: 0.05, colors: ['#FFE08A', '#FFC24A'], at: () => ({ x: me.x, y: me.y + crown() * s }) });
    const w = worriesOf(me), { n, at } = w;
    let kept = false;

    // It opens the one on top, in its hand.
    const takes = async ms => {
      const left = post.pile.length - 1, one = { art: left ? SHUT : URGENT, x: dir * PILE, y: -THICK * left - 2, rot: 0 }, y0 = one.y;
      post.pile.pop(); post.air.add(one);
      p.eyes = to; p[near] = 0.9;
      await animate(ms, g, t => { const k = easeOut(t); one.x = dir * lerp(PILE, HELD.x, k); one.y = lerp(y0, HELD.y, k); p[near] = lerp(0.9, 2, k); });
      return one;
    };
    // And over its shoulder it goes, crumpled up. One less.
    const throws = one => {
      const from = { x: one.x, y: one.y };
      one.art = BALL;
      p[near] = 2.9; p.eyes = 'center';
      setCount(me, post.pile.length);
      const gone = animate(780, g, t => {
        one.x = lerp(from.x, -dir * AWAY * 0.9, t); one.y = lerp(from.y, -4, t) - 11 * 4 * t * (1 - t);
        one.rot = -dir * 7 * t; one.alpha = Math.min(1, (1 - t) * 5);
      }).then(() => post.air.delete(one));
      gone.catch(() => {});
      return gone;
    };
    try {
      // They come.
      p.eyes = 'up';
      const coming = Array.from({ length: all }, (_, k) => ({ art: k ? SHUT : URGENT, k })), FALLS = 1350, EVERY = 330;
      await animate(FALLS + EVERY * (all - 1), g, t => {
        const ms = t * (FALLS + EVERY * (all - 1));
        for (const one of coming) {
          const u = (ms - one.k * EVERY) / FALLS;
          if (u <= 0 || one.down) continue;
          post.air.add(one);
          sail(one, Math.min(1, u), { x: dir * PILE, y: -THICK * one.k - 2, swing: 4 });
          if (u < 1) continue;
          one.down = true; post.air.delete(one); post.pile.push(one);
          if (post.pile.length > count(me)) setCount(me, post.pile.length);
          p.eyes = one.k < all - 1 ? 'up' : to;
        }
      });
      if (count(me) !== all) setCount(me, all, { quiet: true });
      await wait(200, g);
      p.variant = 'worry'; p.eyes = 'down'; await wait(300, g);
      p.eyes = to; await wait(280, g);

      // A deep breath, and the first one: there is nothing in it.
      let one = await takes(320);
      p.variant = null; p.eyes = 'closed';
      setShape(me, 'stretch'); await wait(560, g);
      setShape(me, 'normal');
      one.art = OPEN; p.variant = 'worry'; p.eyes = to; await wait(420, g);
      p.variant = null;
      await animate(260, g, t => { one.rot = dir * Math.PI * easeInOut(t); one.y = HELD.y - 4 * easeInOut(t); });        // (upside down)
      fx.emit({ kind: 'square', x: feet.at().x + one.x * s, y: feet.at().y + (one.y + 4) * s, vy: 4 * s, g: 40 * s, life: 480, size: 0.8, color: PAPER.w });
      await wait(400, g);
      throws(one);
      await wait(220, g);

      // Who lives in this one?
      one = await takes(240);
      p.eyes = 'closed'; await wait(260, g);
      one.art = OPEN; p.eyes = to;
      const moth = { pick: now => MOTH[Math.floor(now / 110) % 2], x: one.x, y: one.y - 2 }, home = { x: one.x, y: one.y - 2 };
      post.air.add(moth);
      const flies = animate(2100, g, t => {
        moth.x = home.x + Math.sin(t * 9) * 3 - dir * 6 * t; moth.y = home.y - 15 * easeOut(t) + Math.sin(t * 17); moth.alpha = Math.min(1, (1 - t) * 4);
      }).then(() => post.air.delete(moth));
      flies.catch(() => {});
      await wait(200, g);
      p.eyes = 'up'; await wait(450, g);
      throws(one);
      await wait(180, g);

      // Now it goes quickly.
      while (post.pile.length > 1) {
        one = await takes(160);
        one.art = OPEN;
        const sheet = { art: SHEET, x: one.x, y: one.y - 3 };
        post.air.add(sheet); post.air.delete(one); post.air.add(one);       // (it comes up out of it, behind its front)
        await animate(230, g, t => { sheet.y = one.y - 3 - 4 * easeOut(t); });
        await wait(130, g);
        post.air.delete(sheet);
        throws(one);
        await wait(120, g);
      }

      // The last one. It doesn't like the look of it.
      p[near] = 'side'; p.eyes = to; p.variant = 'worry';
      await wait(380, g);
      one = await takes(420);
      sweat(me, -dir);
      p.eyes = away; await wait(260, g);
      p.variant = null; p.eyes = 'closed'; setShape(me, 'stretch');
      await wait(760, g);
      setShape(me, 'normal');
      one.art = OPEN;
      await wait(220, g);
      const heart = { art: HEART, x: one.x, y: one.y - 2 };
      post.air.add(heart);
      await animate(350, g, t => { heart.y = one.y - 2 - 6 * easeOut(t); });
      p.eyes = to; await wait(300, g);
      const rises = animate(700, g, t => { heart.y = one.y - 8 - 4 * t; heart.alpha = 1 - t; }).then(() => post.air.delete(heart));
      rises.catch(() => {});
      p.eyes = 'up'; await wait(150, g);
      await throws(one);
      p[near] = 'side';

      // Done! All of it!
      p.eyes = 'down'; await wait(380, g);
      p.variant = 'bliss'; p.armL = p.armR = 2.6;
      for (const side of [-1, 1]) fx.star(me.x + side * 10 * s, me.y - 13 * s, 520, GOLD);
      await animate(620, g, t => { me.jump = 3 * s * Math.abs(Math.sin(t * Math.PI * 2)); });
      me.jump = 0; p.variant = null; p.eyes = 'center';
      // And now? (Its arms come down by themselves.)
      await wait(250, g);
      await animate(420, g, t => { p.armL = p.armR = lerp(2.6, 0, easeInOut(t)); });
      p.eyes = to; await wait(300, g);
      await animate(500, g, t => { p[near] = 0.75 + 0.35 * Math.sin(t * Math.PI * 4); });      // (there was a pile here)
      p.armL = p.armR = 'side';
      await wait(250, g);
      const ball = { art: BALL, x: -dir * AWAY * 0.9, y: -1.5, alpha: 0 };
      post.air.add(ball);
      const rolls = animate(1700, g, t => {
        ball.x = dir * lerp(-AWAY * 0.9, PILE + 3, t); ball.y = -1.5 - 2.5 * Math.abs(Math.sin(t * Math.PI * 4)) * (1 - t * 0.5);
        ball.rot = dir * 11 * t; ball.alpha = Math.min(1, t * 8, (1 - t) * 6);
      }).then(() => post.air.delete(ball));
      rolls.catch(() => {});
      p.eyes = away; await wait(480, g);
      setShape(me, 'lie'); p.eyes = 'down'; await wait(620, g);
      p.eyes = to; await rolls;
      p.eyes = 'down'; await wait(200, g);

      // There, high up, very slowly...
      const last = { art: SHUT }, lands = -dir * 7, sinks = t => sail(last, t, { x: lands, y: crown(), swing: 6, swings: 3.5 });
      sinks(0);
      post.air.add(last);
      const sails = animate(2600, g, sinks);
      sails.catch(() => {});
      await wait(350, g);
      p.eyes = 'up'; await wait(550, g);
      setShape(me, 'normal'); p.variant = 'worry'; await wait(350, g);
      p.armL = p.armR = 2.6;
      await animate(700, g, t => { feet.by(lands * s * easeInOut(t)); p.legs = t < 1 ? (Math.floor(t * 9) % 2 ? 'walkB' : 'walkA') : 'stand'; });
      await sails;
      // One!
      setCount(me, 1); kept = true;
      last.rot = 0; p.variant = 'bliss';
      pulse(me, 'squash');
      for (const [c, r] of [[-8, -17], [8, -20], [0, -24]]) fx.star(me.x + c * s, me.y + r * s, 700, GOLD);
      await animate(1100, g, t => { last.y = crown(); glow.power = 0.7 * Math.min(1, t * 4); });
      // It holds it tight.
      p.armsFront = true;
      const up = last.y;
      await animate(380, g, t => { last.y = lerp(up, -5, easeInOut(t)); p.armL = p.armR = lerp(2.6, -0.9, easeInOut(t)); glow.power = 0.7 * (1 - t); });
      fx.heart(me.x + 4 * s, me.y - 15 * s, s);
      me.rotAround = 'feet';
      await animate(900, g, t => { me.rot = 0.07 * Math.sin(t * Math.PI * 4); last.rot = me.rot; last.x = lands + me.rot * 5; });
      me.rot = 0;
      // And puts it away, where its number is.
      await animate(320, g, t => { last.size = 1 - 0.7 * t; last.alpha = 1 - t * t; p.armL = p.armR = -0.9 * (1 - t); });
      post.air.delete(last);
      pulse(me, 'stretch');
      p.armsFront = false; p.armL = p.armR = 'side';
      await wait(200, g);
      p.variant = null; p.eyes = 'center';
      await wait(200, g);
    } finally {
      props.delete(post); props.delete(glow);
      if (!kept) Object.assign(w, { n, at });              // (cut short: the letters are gone, and it has what it had before)
      Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side', armsFront: false, legs: 'stand' });
      me.rot = 0; me.jump = 0;
      setShape(me, 'normal', 'front');
    }
  },
};
