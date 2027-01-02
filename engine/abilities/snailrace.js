// The race (Dewdrop): it goes into its shell and rummages about, and out fly a starter's flag and a finish with a red ribbon,
// all of a snail's length away. It comes out with a number on its shell, 1, wriggles into place and waits. The flag falls, and
// it gives everything: dust, sweat, and a snail's length later it is there. The ribbon is as strong as it is. It stretches, and
// puts Dewdrop back where it came from. Then it takes a breath, pushes once more, and the ribbon tears, and there never was a
// happier winner: its 1 turns to gold. It looks back: all that way! And everything goes back into the shell, where a snail keeps what it has.

import { env, wait, animate, lerp, rand, hash, easeOut, easeInOut } from '../core.js';
import { blendHex } from '../color.js';
import { setShape, pulse, pointIn } from '../companion.js';
import { props } from '../stage.js';
import { standHere } from '../acts.js';
import { blit, sprite, linePx } from '../pixels.js';
import * as fx from '../particles.js';
import { roomierSide } from './endsof.js';
import { sceneRoom } from './sceneroom.js';
import { asLongAs, footing } from './footing.js';
import { keptSquares } from './keptsquares.js';
import { liftOf } from './anybody.js';
import { drawTurned } from './weapons.js';
import { tuckIn, comeOut } from './snailshell.js';
import { confetti } from './confetti.js';

const NOSE = 7;                  // its nose, from its middle (its pixels)
const LENGTH = 10;               // from there to the ribbon
const FINISH = NOSE + LENGTH;
const POSTS = [FINISH - 2, FINISH + 3];   // the near one and the far one
const START = -12, POLE = 10;    // the starter's flag
const NEEDS = { ahead: FINISH + 11, behind: 23, high: 20 };   // (the flag falls backwards)
const RIBBON = -4.5;             // how high the ribbon is

const WOOD = '#9A6A3E', DARK = '#7A5230', RED = '#E5484D', DEEP = '#B92F3A', PAPER = '#FFFFFF', INK = '#2E2A33';
const CHEQUERS = sprite('ki ki k\nikikiki\nkikikik\nikikiki'.replaceAll(' ', 'i'), { k: INK, i: PAPER }, 1, 0);
const PENNANT = sprite('G\nGGG\nGGGG\nGGG\nG', { G: '#3FAE5A' }, 1, 1 - POLE);
const NUMBER = sprite('PPRPP\nPRRPP\nPPRPP\nPRRRP\nPPPPP', { P: 'paper', R: 'ink' }, -2, -2);
const TAG = { paper: [PAPER, '#FFD24A'], ink: [RED, '#8A4B00'] };     // as it starts, and in gold
const ROLL = [sprite('wrw\nrPr\nwrw', { w: WOOD, r: RED, P: PAPER }, -1, -1), sprite('wGw\nGGG\nwGw', { w: WOOD, G: '#3FAE5A' }, -1, -1)];
const DUST = ['#E9E2D8', '#D8CFC2'];

// Where it runs, if there is room for all of it: where it is going anyway.
const track = me => sceneRoom(me, NEEDS, roomierSide(me, me.face));

// The middle of its shell on screen, in every look, turned with it. (Looked for in its drawing once for each that it has: `kept`.)
function shellAt(me, kept) {
  if (kept.rig !== me.rig) {
    const a = pointIn(me, [1, 6]), b = pointIn(me, [6, 6]);
    Object.assign(kept, { rig: me.rig, dx: ((a.x + b.x) / 2 - me.x) / me.s, dy: (a.y - me.y - liftOf(me)) / me.s });
  }
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot), dx = kept.dx * me.s, dy = kept.dy * me.s + liftOf(me);
  return { x: me.x + dx * cos - dy * sin, y: me.y + dx * sin + dy * cos };
}

// All it needs for it, from where it stood when it began (at): the finish and the flag, `up` (0..1) out of their rolls, and those
// rolls on their way (`roll` of each: { x, y, rot }).
function courseOf(me, at, dir) {
  const C = { kind: 'course', owner: me, finish: { up: 0, roll: null }, flag: { up: 0, roll: null, fall: 0, limp: false }, nose: -Infinity, torn: 0, number: 0, gold: 0, fast: 0 };
  const where = fn => { const { x, y } = at(); return fn(Math.round(x), Math.round(y), me.s); };
  const [posts, ribbons, cloths, flags, lines, numbers] = Array.from({ length: 6 }, keptSquares), shell = {};
  // One of the two posts (k), as far as it is up, and its half of the ribbon: from there to the nose that pushes it, or torn, hanging from
  // its post and waving.
  function post(k, h, now, x, y, s) {
    const c = POSTS[k], n = Math.round(h * C.finish.up), mid = (POSTS[0] + POSTS[1]) / 2;
    blit(posts(k * 100 + n, () => Array.from({ length: n }, (_, i) => [dir * c, -i - 1, (i + 1) % 4 ? WOOD : DARK])), x, y, s, now, null);
    if (C.finish.up < 1) return;
    const a = 0.5 * Math.sin(now / 190 + c) + (1 - Math.min(1, C.torn)) * 1.4;
    const [far, low] = C.torn ? [c + 4 * Math.sin(a), Math.min(-1, RIBBON + 4 * Math.cos(a))] : C.nose > mid ? [C.nose, RIBBON + 1] : [mid, RIBBON];
    const to = Math.round(dir * far), r = Math.round(low);
    blit(ribbons((to + 50) * 100 - r * 2 + k, () => linePx(dir * c, Math.round(RIBBON), to, r).map(([c, r]) => [c, r, RED])), x, y, s, now, null);
  }
  C.draw = now => where((x, y, s) => {
    if (C.finish.up > 0) {
      post(1, 14, now, x, y, s);
      const top = Math.round(14 * C.finish.up), wave = Math.floor(now / 260) % 2;
      if (top > 5) blit(cloths(top * 2 + wave, () => CHEQUERS.map(([c, r, color]) => [dir * (POSTS[1] + c), r - top + (c > 4 ? wave : 0), color])), x, y, s, now, null);
    }
    // (It falls over backwards, all of it, and its pennant comes to lie on top, a limp piece of cloth.)
    if (C.flag.up > 0) {
      const { up, limp } = C.flag, n = Math.round(POLE * up), flies = up >= 1;
      const px = flags(n * 4 + flies * 2 + limp, () => [...(flies ? PENNANT.filter(([c]) => !limp || c === 1).map(([c, r, color]) => [dir * c, r, color]) : []), ...Array.from({ length: n }, (_, r) => [0, -r, r % 4 === 3 ? DARK : WOOD])]);
      drawTurned(px, x + (dir * START + 0.5) * s, y - 0.5 * s, s, -dir * C.flag.fall, null, now);
    }
    // How fast it is!
    if (C.fast > 0) {
      const ctx = env.ctx, before = ctx.globalAlpha, tail = Math.round(me.shape.bw / 2 + 1);
      ctx.globalAlpha = before * C.fast;
      for (let k = 0; k < 3; k++) {
        const long = 3 + Math.round(3 * hash(k, Math.floor(now / 90), 5)), from = tail + (k % 2);
        blit(lines((from * 10 + long) * 3 + k, () => Array.from({ length: long }, (_, c) => [-dir * (from + c), -3 * (k + 1), c < 2 ? '#8FA3BF' : '#B7C5D9'])), me.x, me.y, s, now, null);
      }
      ctx.globalAlpha = before;
    }
  });
  C.drawFront = now => {
    where((x, y, s) => {
      if (C.finish.up > 0) post(0, 7, now, x, y, s);
      for (const [k, { roll }] of [C.finish, C.flag].entries()) if (roll) drawTurned(ROLL[k], x + roll.x * s, y + roll.y * s, s, roll.rot, null, now);
    });
    if (C.number <= 0) return;
    const q = shellAt(me, shell), gold = Math.round(C.gold * 10);
    drawTurned(numbers(gold, () => NUMBER.map(([c, r, k]) => [c, r, blendHex(...TAG[k], gold / 10)])), q.x, q.y, Math.max(1, Math.round(me.s * C.number)), me.rot, null, now);
  };
  props.add(C);
  return C;
}

export default {
  label: 'Big race',
  size: 'medium',
  room: me => !!track(me),
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const spot = track(me);
    if (!spot) return;
    [g] = asLongAs([g], spot.holds);
    const dir = spot.side, feet = footing(me), C = courseOf(me, feet.at, dir);
    const side = (bw, bh) => { me.target = { bw, bh, leg: 0, view: 'side', face: dir }; };
    const at = () => feet.off() / s * dir;                                     // how far it has come (its pixels)
    const goes = async (to, ms, ease = easeInOut, also = () => {}) => {
      const from = at();
      await animate(ms, g, t => { feet.by(dir * lerp(from, to, ease(t)) * s); C.nose = at() + NOSE + (me.shape.bw - 14) / 2; also(t); });
    };
    const shuffle = async ms => { me.rotAround = 'feet'; await animate(ms, g, t => { me.rot = 0.07 * Math.sin(t * ms / 75) * Math.sin(Math.PI * t); }); me.rot = 0; };
    // Out of its shell, over there, and up it goes; and back again.
    const flies = async (thing, to, high, back = false) => {
      const door = at() + 3;
      await animate(440, g, t => { const k = back ? 1 - t : t; thing.roll = { x: dir * lerp(door, to, k), y: lerp(-4, -1.5, k) - high * 4 * k * (1 - k), rot: dir * Math.sign(to - door) * 9 * k }; });
      thing.roll = back ? null : thing.roll;
    };
    const opens = async thing => { thing.roll = null; await animate(250, g, t => { thing.up = Math.max(0.05, easeOut(t)); }); thing.up = 1; };
    const shuts = async thing => { await animate(220, g, t => { thing.up = Math.max(0.01, 1 - t); }); thing.up = 0; };
    try {
      // It must be in here somewhere.
      await tuckIn(g, dir);
      await shuffle(450);
      pulse(me, 'sideSquash'); side(10, 11);
      await flies(C.finish, POSTS[1], 9);
      await opens(C.finish);
      await shuffle(260);
      await flies(C.flag, START, 9);
      await opens(C.flag);
      C.number = 0.5;
      await comeOut(g, { peek: 400 });
      await animate(220, g, t => { C.number = 0.5 + 0.5 * easeOut(t) + 0.3 * Math.sin(Math.PI * t); });
      C.number = 1;
      await wait(250, g);

      // To the line. Ready.
      for (const d of [-1, 0.4, -0.6, 0]) await goes(d, 150);
      side(13, 12); await wait(150, g);
      side(12, 13);
      await wait(950, g);
      // Go!
      await animate(260, g, t => { C.flag.fall = Math.PI / 2 * t * t; });
      const bounces = animate(260, g, t => { C.flag.fall = Math.PI / 2 - 0.25 * 4 * t * (1 - t); C.flag.limp = t > 0.5; });
      bounces.catch(() => {});
      for (let k = 0; k < 9; k++) fx.emit({ kind: 'square', x: me.x - dir * 6 * s, y: me.y - s, vx: -dir * rand(6, 20) * s, vy: -rand(1, 9) * s, g: 14 * s, life: rand(420, 700), size: rand(0.7, 1.2), color: DUST[k % 2], shrink: true, fade: 0.9 });

      // As fast as it can.
      const SURGES = 6;
      for (let k = 1; k <= SURGES; k++) {
        side(12, 13);
        await wait(280, g);
        side(16, 11);
        for (let n = 0; n < 2; n++) fx.emit({ kind: 'square', x: me.x - dir * (7 + 2 * n) * s, y: me.y - rand(1, 8) * s, vx: -dir * 20 * s, life: 300, size: 0.6, color: DUST[1], fade: 0.9 });
        if (k % 2) fx.emit({ kind: 'sprite', art: [[0, 0, '#9AD4F5'], [0, 1, '#6DB9EA'], [1, 1, '#6DB9EA'], [0, 2, '#6DB9EA'], [1, 2, '#6DB9EA']], x: me.x + dir * s, y: me.y - 11 * s, vx: -dir * 7 * s, vy: -6 * s, g: 26 * s, life: 620, scale: Math.max(1, Math.round(s * 0.7)) });
        await goes(LENGTH / SURGES * k - (k === SURGES ? 1 : 0), 480, easeOut, t => { C.fast = 1 - t * t; });
        C.fast = 0;
      }

      // The ribbon.
      side(12, 13); await wait(220, g);
      side(16, 11);
      await goes(LENGTH + 2.5, 560, easeOut);
      await wait(200, g);
      side(14, 12);
      await goes(LENGTH - 2, 380, easeInOut);
      p.blink = true; await wait(130, g); p.blink = false;
      await wait(300, g);
      side(12, 13);
      await wait(600, g);
      side(16, 11);
      await goes(LENGTH + 4, 1350, easeOut, t => { C.fast = 1 - t; });
      C.fast = 0;
      await wait(220, g);
      const tears = animate(500, g, t => { C.torn = 0.01 + t; });
      tears.catch(() => {});
      for (let k = 0; k < 8; k++) fx.emit({ kind: 'square', x: feet.at().x + dir * C.nose * s, y: me.y - 4 * s, vx: dir * rand(-4, 14) * s, vy: -rand(5, 15) * s, g: 26 * s, life: rand(600, 950), size: rand(0.6, 1), color: k % 2 ? RED : DEEP, wobble: true });
      await goes(LENGTH + 5, 200, easeOut);
      side(14, 12);

      // First!
      await wait(200, g);
      setShape(me, 'normal', 'front', dir); p.variant = 'bliss';
      confetti(feet.at().x + dir * (FINISH + 1) * s, me.y - 12 * s, s, 20);
      await animate(1600, g, t => { C.gold = Math.min(1, t * 3); C.number = 1 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 3)); me.rot = 0.1 * Math.sin(t * Math.PI * 6) * (1 - t * 0.4); me.jump = 1.6 * s * Math.abs(Math.sin(t * Math.PI * 4)); });
      me.rot = 0; me.jump = 0;
      const shines = shellAt(me, {});
      fx.star(shines.x - 2 * s, shines.y - 2 * s, 600);
      // All that way!
      p.variant = null;
      setShape(me, 'side', 'side', -dir);
      await wait(1000, g);
      setShape(me, 'normal', 'front', dir); p.variant = 'bliss';
      await wait(300, g);
      fx.heart(me.x + dir * 4 * s, me.y - 13 * s, s);
      await wait(800, g);
      p.variant = null;

      // And all of it goes back in.
      await tuckIn(g, dir);
      C.number = 0;
      await Promise.all([shuts(C.finish).then(() => flies(C.finish, POSTS[1], 7, true)), wait(260, g).then(() => shuts(C.flag)).then(() => flies(C.flag, START, 12, true))]);
      pulse(me, 'sideSquash'); side(10, 11);
      await shuffle(220);
      await comeOut(g, { peek: 350 });
    } finally {
      props.delete(C);
      Object.assign(p, { variant: null, blink: false });
      me.rot = 0; me.jump = 0;
      setShape(me, 'normal', 'front');
    }
  },
};
