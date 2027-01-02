// A windmill grows out of the edge (Don Quixote), his way to somewhere far. For him it is a giant with four long arms, and for a moment
// it does look like one. He lowers the lance and charges, a sail picks him up, carries him over the top and throws him where he was
// going. Down he comes, the basin over his eyes. He pushes it up again, and up goes the lance: won.

import { animate, clamp, clockNow, easeInOut, easeOut, env, isCurrent, lerp, wait } from '../core.js';
import { pulse, setShape, snapShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { keptAt, onSpot, placeOn, settingOff } from './footing.js';
import { LEVEL, couch, hasBasin, roomAlong, shoulder, turned } from './quixoteparts.js';

const HUB = 20, TALL = 25, SAIL = 13;            // how high its middle is, how tall it is without its sails, how long those are (its pixels)
const RUN = 40, NEAR = 12;                       // how far off it comes up at most, and how close he gets
const COLORS = { W: '#FBF6EA', w: '#D9CDBB', s: '#B9AA97', k: '#4B3F4A', K: '#6B5A66', d: '#80502B', D: '#A8713F', B: '#4F7FC2', b: '#35599A', e: '#4B3F4A', o: '#FFC83D', O: '#FFF3C4', T: '#FFFDF6' };
// The tower as it is, and as he sees it: then its eyes are where the lower two sails leave room for them.
const ROWS = `
.......k.......
.....kkKkk.....
...kkKKKKKkk...
..kkKKKKKKKkk..
...WWWWWWWws...
...WWWWWWWws...
...WWWWWWWws...
...WWWWWWWws...
..WWWWWWWWwws..
..WWWeeWWWwws..
..WWWeeWWWwws..
..WWWWWWWWwws..
..WWWWWWWWwws..
..WWWWWWWWwws..
..WWWWdddWwws..
..WWWdDDDdwws..
.WWWWdDDDdWwws.
.WWWWdDDDdWwws.
.WWWWdDDDdWwws.
.WWWWdDDDdWwws.
.WWWWdDDDdWwws.
.BBBBdDDDdBbbb.
.BBBBdDDDdBbbb.
.BBBBdDDDdBbbb.`;
const SEEN = { 9: '..WWWWWWWWwws..', 10: '..WWWWWWWWwws..', 11: '..WWkkWWWkkws..', 12: '..WWokkWkkows..', 13: '..WWoeoWoeows..', 14: '..WWoooWooows..', 15: '..WWWWWWWWwws..',
  16: '.WWeeeeeeeeews.', 17: '.WWeTeTeTeTews.', 18: '.WWeeeeeeeeews.', 19: '.WWeTeTeTeTews.', 20: '.WWeeeeeeeeews.', 21: '.BBBBBBBBBBbbb.', 22: '.BBBBBBBBBBbbb.', 23: '.BBBBBBBBBBbbb.' };
const GIANT = ROWS.trim().split('\n').map((row, i) => SEEN[i] ?? row).join('\n');
const TOWER = sprite(ROWS, COLORS, -7, -24), FACE = sprite(GIANT, COLORS, -7, -24);
// One sail, pointing up from the middle: a pole with a frame on one side of it, and cloth in that.
const ONE = sprite(`
DDDD
DTwD
DwTD
DDDD
DTwD
DwTD
DDDD
DTwD
DwTD
DDDD
D...
D...
D...`, COLORS, -0.5, -SAIL);
const NAVE = sprite('.d.\ndDd\n.d.', COLORS, -1.5, -1.5);

// The mill, its foot at foot() on screen. up: how far it is out of the ground (0 to 1); turn: how far its sails have turned.
function millProp(me, foot, dir) {
  const o = { kind: 'windmill', owner: me, s: me.s, up: 0, turn: 0.35, speed: 0.0006, giant: false, since: clockNow(),
    hub() { const q = foot(); return { x: q.x, y: q.y + ((1 - o.up) * (TALL + SAIL) - HUB) * o.s }; },
    // Where the end of a sail is that points at `a` (from up, clockwise), and how far its sails go until one is there.
    tip(a, out = SAIL) { const q = o.hub(); return { x: q.x + Math.sin(a) * out * o.s, y: q.y - Math.cos(a) * out * o.s }; },
    to(a) { const k = Math.PI / 2; return ((dir * (a - o.turn)) % k + k) % k; },
    spins() { const now = clockNow(); o.turn += dir * o.speed * (now - o.since); o.since = now; },
    draw(now) {
      if (o.speed) o.spins();
      const { ctx } = env, q = foot(), hub = o.hub();
      ctx.save();
      ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, q.y + 1e5); ctx.clip();          // (it comes up out of the ground)
      blit(o.giant ? FACE : TOWER, hub.x - o.s / 2, hub.y + HUB * o.s, o.s, now);
      for (let i = 0; i < 4; i++) turned(ctx, ONE, hub.x, hub.y, o.s, o.turn + i * Math.PI / 2, now);
      turned(ctx, NAVE, hub.x, hub.y, o.s, o.turn, now);
      ctx.restore();
    } };
  props.add(o);
  return o;
}

export default {
  label: 'Charges a windmill',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    // It comes up where he is going, as far off as there is room for a good run: where there is little ahead, he goes back for it.
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || me.face || 1;
    const here = from ? { ledge: from } : me.anchor, ahead = roomAlong(me, dir, RUN, here), back = roomAlong(me, -dir, RUN - ahead, here), far = ahead + back;
    const stood = placeOn(from, me.x, me.y), foot = placeOn(from, me.x + dir * ahead * s0, me.y), mill = millProp(me, foot, dir);
    const look = dir > 0 ? 'right' : 'left', PICK = -dir * 2.05;       // (PICK: where the sail points that gets him)
    let ran = 0;
    try {
      await settingOff(g, from, () => { const q = stood(); return { x: q.x + ran, y: q.y }; }, async onIt => {
        setShape(me, 'side', 'side', dir);
        p.eyes = look;
        await animate(300, onIt, t => { mill.up = 0.45 * easeOut(t); });
        p.eyes = 'wide';
        if (back) p.legs = 'walk';
        const turn = mill.turn + dir * mill.to(Math.PI / 4), from0 = mill.turn;
        mill.speed = 0;
        await animate(360 + back * 14, onIt, t => {
          mill.up = lerp(0.45, 1, easeOut(t)); mill.turn = lerp(from0, turn, easeInOut(t));
          ran = -dir * back * s0 * t; p.stride = -back * t / 1.7;
        });
        mill.up = 1; p.legs = 'stand'; p.stride = 0;
        // What is that? Well, what would it be.
        await wait(160, onIt);
        mill.giant = true;
        await wait(520, onIt);
        p.eyes = look;
        await animate(280, onIt, t => { couch(me, lerp(1.07, LEVEL, easeInOut(t)), 0.9 * t); me.rot = -dir * 0.1 * t; });
        // Charge! The sails are on their way round to him.
        const at = ran, run = dir * Math.max(0, far - NEAR) * s0, t0 = mill.turn, goes = dir * (mill.to(PICK) + Math.PI / 2);
        p.legs = 'walk';
        await animate(260 + Math.abs(run) / s0 * 19, onIt, t => {
          ran = at + run * t * t; p.stride = Math.abs(run) * t * t / s0 / 1.7;
          me.rot = dir * lerp(-0.1, 0.12, t);
          mill.turn = t0 + goes * t;
          // (The first sail knocks the lance up.)
          couch(me, t < 0.72 ? LEVEL : lerp(LEVEL, -0.2, easeOut((t - 0.72) / 0.28)), 0.9);
        });
      });
      mill.giant = false;
      // And there is a sail under his arm. He goes along with it, as he is, turning as it turns.
      const grip = mill.tip(PICK), off = { x: me.x - grip.x, y: me.y - grip.y }, tilt = me.rot, turn0 = mill.turn;
      const aim = Math.atan2(Math.abs(end.x - foot().x), Math.max(1, me.y - end.y) * 2), leave = dir * clamp(aim - Math.PI / 2, -0.75, 0.1);
      const held = k => {
        const a = lerp(PICK, leave, k), q = mill.tip(a), r = lerp(tilt, dir * 1.5, k), cos = Math.cos(r - tilt), sin = Math.sin(r - tilt);
        mill.turn = turn0 + (a - PICK);
        me.rot = r;
        me.x = q.x + off.x * cos - off.y * sin; me.y = q.y + off.x * sin + off.y * cos;
        couch(me, lerp(-0.2, 0.5, k), 2.4);
      };
      p.eyes = 'wide'; p.legs = 'kick';
      me.moving = true;
      await animate(760, g, t => held(t * t * (1.6 - 0.6 * t)));
      // Off he goes.
      const a = { x: me.x, y: me.y }, spun = me.rot, { top, up, down } = over(me, a, end, s0), start = clockNow();
      const flight = clamp(520 + Math.hypot(end.x - a.x, end.y - a.y) / s0 * 3.2, 620, 1150);
      mill.speed = 0.0045;
      await animate(flight, g, t => {
        end = spotPoint(me, spot) || end;
        const v = t * (up + down) - up;
        me.x = lerp(a.x, end.x, t); me.y = top + v * v + (end.y - a.y - (down * down - up * up)) * t;
        me.s = t > 0.5 ? s1 : s0;
        me.rot = lerp(spun, dir * 2 * Math.PI, easeOut(t));
        couch(me, lerp(0.5, 0.2, t), 2.4);
        sinks(mill, start);
      });
      // Down, and the basin with him, only a little later.
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      const there = onSpot(g, spot), drops = hasBasin(me);
      shoulder(me);
      Object.assign(p, { legs: 'stand', eyes: 'center' });
      setShape(me, 'normal', 'front'); snapShape(me);
      pulse(me, 'squash');
      fx.puff(me.x, me.y, s1);
      await wait(90, there);
      for (let i = 1; drops && i <= 3; i++) { p.hatDrop = i; await wait(45, there); }
      await animate(560, there, () => sinks(mill, start));
      p.armL = 'up';
      await wait(170, there);
      for (let i = 2; drops && i >= 0; i--) { p.hatDrop = i; await wait(50, there); }
      p.armL = 'side';
      await wait(160, there);
      // Won.
      p.eyes = 'closed'; p.armR = 'up';
      await animate(620, there, () => sinks(mill, start));
      p.armR = 'side'; p.eyes = 'center';
      await wait(180, there);
    } finally {
      props.delete(mill);
      p.hatDrop = 0;
      shoulder(me);
      Object.assign(p, { armL: 'side', legs: 'stand', stride: 0, eyes: 'center' });
      if (isCurrent(g)) { me.rot = 0; setShape(me, 'normal', 'front'); }
    }
  },
};
// His way through the air from a to end: over its highest point (on the screen, unless he goes higher), as fast down as up.
function over(me, a, end, s) {
  const least = Math.min(a.y, end.y), tall = (me.shapes.normal.bh + me.shapes.normal.leg) * s;
  const top = Math.min(least, Math.max(tall, least - clamp(Math.hypot(end.x - a.x, end.y - a.y) * 0.16, 6 * s, 34 * s)));
  return { top, up: Math.sqrt(a.y - top), down: Math.sqrt(end.y - top) };
}
// The mill turns on for a while, and goes down again.
function sinks(mill, start) {
  const t = clamp((clockNow() - start - 420) / 700, 0, 1);
  mill.up = 1 - t * t;
}
