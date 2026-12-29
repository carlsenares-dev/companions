// The toy cannon (Nutcracker), his way to somewhere far, out of the battle with the mice. He salutes, climbs in, ducks, and
// the fuse burns down. Nothing. Up comes his hat, and he has a look (for a short way it's a short fuse, and it works at
// once). Boom! He flies as he stands, saluting, and lands at attention. Only his moustache was too slow: it's still at the
// muzzle, looks about, and then it flaps after him.

import { env, wait, animate, lerp, clamp, clockNow, hash, isCurrent, rand, easeInOut, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { sprite, blit, colorOf } from '../pixels.js';
import * as fx from '../particles.js';
import { everyFrame, onSpot, placeOn, settingOff } from './footing.js';

const PACE = 1;                                  // how long all of it takes: 1 as it is, more is calmer
const LONG = 75;                                 // from how far on it doesn't go off at once (its pixels)
const COLORS = { R: '@R', H: '@H', G: '@G', K: '@K', B: '@B' };
const AXLE = 6, TALL = 21;                       // how high the axle is, its pixels (the barrel turns around it), and the muzzle as it stands up
const STEEP = 0.9;                               // how far the barrel leans at most (radians)
const BARREL = sprite(`
GGGGGGGGGGGGG
HHHHHHHHHHHHH
GGGGGGGGGGGGG
.KKKKKKKKKKK.
.RRRRRRRRRRR.
.RRRRRRRRRRR.
.RRRRRRRRRRR.
.RRRRRRRRRRR.
.GGGGGGGGGGG.
.RRRRRRRRRRR.
.RRRRRRRRRRR.
.RRRRRRRRRRR.
.RRRRRRRRRRR.
.RRRRRRRRRRR.
.RRRRRRRRRRR.
.GGGGGGGGGGG.
.RRRRRRRRRRR.
.RRRRRRRRRRR.
.RRRRRRRRRRR.
..KKKKKKKKK..`, COLORS, -6, AXLE - TALL);
const MOUTH = sprite('.KKKKKKKKKKK.', COLORS, -6, AXLE - TALL - 1);
const WHEEL = sprite(`
...GGGGG...
..GKBBBKG..
.GKBBBBBKG.
GKBKBBBKBKG
GBBBKBKBBBG
GBBBBGBBBBG
GBBBKBKBBBG
GKBKBBBKBKG
.GKBBBBBKG.
..GKBBBKG..
...GGGGG...`, COLORS, -5, -5);
const TRAIL = sprite('KB......\n.BBB....\n...BBB..\n.....BBB', COLORS, -13, 2);
const FUSE = [[-6, -7], [-7, -8], [-8, -8], [-9, -9], [-10, -9]];                       // from the breech out, for the one that points right
// His moustache as mouseking.js has it, and with its two ends up and down. By itself it has a light edge (`rim`): it's as
// dark as a dark window.
const WHISKERS = ['K.KKKKKKK.K\n.KK.....KK.', 'K.........K\n.KKKKKKKKK.', '.KKKKKKKKK.\nK.........K'].map(art => {
  const px = sprite(art, COLORS, -5, 0), has = new Set(px.map(([c, r]) => `${c},${r}`)), rim = new Set();
  for (const [c, r] of px) for (const q of [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]]) if (!has.has(`${q}`)) rim.add(`${q}`);
  return { px, rim: [...rim].map(q => [...q.split(',').map(Number), '@W']) };
});
const LOOKS = 8;                                 // how much of him comes up out of it to have a look, from his hat down
const BARE = { col: 0, row: 9, rows: ['WFFFFFFFFFW', '.FFWWPWWFF.'] };
const LIP = 10;                                  // how high it sits on him

function cannonProp(me, stood) {
  const o = { kind: 'toycannon', owner: me, s: me.s, up: 0, aim: 0, kick: 0, fuse: 1, apart: 0, dir: 1,
    axle() { const q = stood(); return { x: q.x + o.kick * o.s, y: q.y - (AXLE - (1 - o.up) * (TALL + 2)) * o.s }; },
    // Where something is that is so far `out` along the barrel (its pixels, from the ground as it stands up) and `aside` of its middle.
    along(out, aim = o.aim, aside = 0) {
      const q = o.axle(), h = (out - AXLE) * o.s, d = aside * o.s;
      return { x: q.x + h * Math.sin(aim) + d * Math.cos(aim), y: q.y - h * Math.cos(aim) + d * Math.sin(aim) };
    },
    part(px, rot, dx = 0, dy = 0, now = clockNow()) {
      const ctx = env.ctx, q = o.axle();
      ctx.save();
      ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, stood().y + 1e5); ctx.clip();          // (it comes up out of the ground)
      ctx.translate(Math.round(q.x + dx * o.s), Math.round(q.y + dy * o.s)); ctx.rotate(rot);
      if (o.apart) px = px.filter(([c, r]) => hash(c, r, 5) >= o.apart);
      if (!rot) blit(px, 0, 0, o.s, now, me.look);
      else for (const [c, r, tag, ink] of px) { ctx.fillStyle = colorOf(tag, c, r, now, me.look, ink); ctx.fillRect(c * o.s, r * o.s, o.s + 0.6, o.s + 0.6); }   // (each reaches under the next: no seams)
      ctx.restore();
    },
    flip: px => (o.dir > 0 ? px : px.map(([c, r, t]) => [-c, r, t])),
    draw(now) { o.part(o.flip(TRAIL), 0, 0, 0, now); o.part(MOUTH, o.aim, 0, 0, now); },
    drawFront(now) {
      if (o.fuse > 0) o.part(o.flip(FUSE.slice(0, Math.ceil(FUSE.length * o.fuse)).map(([c, r]) => [c, r, '@B'])), o.aim, 0, 0, now);
      o.part(BARREL, o.aim, 0, o.apart * 4, now);
      o.part(WHEEL, -o.dir * o.apart * 2, -o.dir * o.apart * 9, 0, now);
    },
    sparks() {
      const [c, r] = FUSE[Math.max(0, Math.ceil(FUSE.length * o.fuse) - 1)], q = o.along(AXLE - r, o.aim, o.dir * (c - 0.5)), s = o.s;
      for (const color of ['#FFD15C', '#FF9B3D']) fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-8, 8) * s, vy: -rand(4, 13) * s, g: 26 * s, life: 300, size: 0.8, color, shrink: true });
    },
  };
  props.add(o);
  return o;
}
function moustacheProp(me) {
  const o = { kind: 'moustache', owner: me, x: 0, y: 0, s: me.s, flaps: false, alone: true, out: false, drawFront(now) {
    if (!o.out) return;
    const { px, rim } = WHISKERS[o.flaps ? 1 + Math.floor(now / 85) % 2 : 0];
    if (o.alone) { const { ctx } = env, a = ctx.globalAlpha; ctx.globalAlpha = a * 0.8; blit(rim, o.x, o.y, o.s, now, me.look); ctx.globalAlpha = a; }
    blit(px, o.x, o.y, o.s, now, me.look);
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Toy cannon',
  size: 'big',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, { normal } = me.shapes;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), stood = placeOn(from, me.x, me.y), cannon = cannonProp(me, stood);
    const tall = normal.bh + normal.leg, long = Math.hypot(end.x - me.x, end.y - me.y) / s0 > LONG;
    let whiskers = null;
    // How he will fly: over its highest point (on the screen, unless he goes higher), as fast coming down as going up. The barrel
    // points where that begins.
    const arc = a => {
      const y1 = end.y, least = Math.min(a.y, y1), top = Math.min(least, Math.max(tall * s0, least - clamp(Math.hypot(end.x - a.x, y1 - a.y) * 0.22, 9 * s0, 44 * s0)));
      const up = Math.sqrt(a.y - top), down = Math.sqrt(y1 - top);
      return { aim: clamp(Math.atan2(end.x - a.x, 2 * up * (up + down)), -STEEP, STEEP), at: t => { const v = t * (up + down) - up; return { x: lerp(a.x, end.x, t), y: top + v * v + (end.y - y1) * t }; } };
    };
    try {
      cannon.dir = Math.sign(end.x - me.x) || 1;
      setShape(me, 'normal', 'front');
      await settingOff(g, from, stood, async onIt => {
        // Up on it, or in it already, where the screen ends right above him.
        const high = clamp(stood().y / s0 - tall, 0, TALL);
        p.eyes = 'down';
        await animate(230 * PACE, onIt, t => { cannon.up = easeOut(t); me.jump = Math.round(high * easeOut(t)) * s0; });
        cannon.up = 1;
        p.armR = 'up'; p.eyes = 'center';
        await wait((long ? 380 : 260) * PACE, onIt);
        p.armR = 'side';
        await animate(200 * PACE, onIt, t => { me.jump = high * (1 - t * t) * s0; });
        me.jump = 0;
        // He makes himself small, and from here on he is where the barrel has him.
        let out = 0;
        const inside = everyFrame(g, () => { Object.assign(me, cannon.along(out), { rot: cannon.aim }); });        // (on the run itself: settingOff's own has him on the ground)
        const deep = () => clamp(TALL + (me.rig?.hatTop ?? 0), 0, normal.leg - me.shape.leg);        // (up off its floor, as his legs go; not under a tall hat)
        me.target = { ...normal, leg: 0, view: 'front', face: me.face };
        await animate((long ? 160 : 140) * PACE, inside, () => { out = deep(); });
        // It takes aim (and leans over where it's too tall for what the screen has above it). Psssh.
        const { aim: best } = arc(cannon.along(out, 0)), lean = Math.acos(clamp((stood().y / s0 - AXLE) / (TALL - AXLE), Math.cos(STEEP), 1)), aim = cannon.dir * Math.max(Math.abs(best), lean);
        await animate((long ? 260 : 200) * PACE, inside, t => { cannon.aim = aim * easeInOut(t); });
        let next = 0;
        await animate((long ? 520 : 300) * PACE, inside, t => {
          cannon.fuse = 1 - t;
          if (clockNow() < next) return;
          next = clockNow() + 45;
          cannon.sparks();
        });
        if (!long) return;
        // Nothing.
        await wait(330 * PACE, inside);
        p.eyes = 'down';
        const low = out;
        await animate(260 * PACE, inside, t => { out = lerp(low, TALL + LOOKS - normal.bh, easeOut(t)); });
        p.eyes = cannon.dir > 0 ? 'right' : 'left';
        await wait(420 * PACE, inside);
      });
      const a = { x: me.x, y: me.y }, way = arc(a), { aim } = cannon, mouth = cannon.along(TALL);
      // Boom!
      setShape(me, 'normal', 'front');
      p.eyes = 'wide'; p.armR = 'up'; p.patch = BARE;
      whiskers = moustacheProp(me);
      const hangs = { x: mouth.x + 2 * s0 * Math.sin(aim), y: mouth.y - 6 * s0 };
      Object.assign(whiskers, hangs);
      for (let i = 0; i < 28; i++) {
        const turn = i * 2.4, v = rand(3, 13), color = ['#FFFFFF', '#DDD5CB', '#C6BCB0'][i % 3];
        fx.emit({ kind: 'square', x: mouth.x + 2 * s0 * Math.cos(turn), y: mouth.y + 2 * s0 * Math.sin(turn), vx: (v * Math.cos(turn) + 9 * Math.sin(aim)) * s0, vy: (v * Math.sin(turn) - 9 * Math.cos(aim)) * s0, life: rand(520, 900), size: rand(2, 4.2), color, shrink: true, fade: 0.9 });
      }
      fx.burst(mouth.x, mouth.y, s0, ['#FFC342', '#FFE285', '#FF9B3D'], 10, 26, 20, 460);
      const start = clockNow(), dist = Math.hypot(end.x - a.x, end.y - a.y) / s0, flight = clamp(560 + dist * 3, 640, 1150) * PACE, late = 420 * PACE, after = 430 * PACE;
      // The cannon jumps, comes apart and is gone; the moustache hangs there, looks about, then it's off, over the same arc.
      const rest = () => {
        const now = (clockNow() - start) / (g.tempo ?? 1);         // (in a duel all of it goes faster)
        cannon.kick = -cannon.dir * 3 * Math.max(0, 1 - now / 260); cannon.apart = clamp((now - 420) / 380, 0, 1);
        const t = clamp((now - late) / (flight + after - late), 0, 1), to = spotPoint(me, spot) || end;
        const at = t < 1 ? way.at(t) : to, k = Math.min(1, t * 4), looks = t || now < 90 ? 0 : now < 250 ? -1.5 : 1.5;
        whiskers.flaps = now > 90 && t < 1; whiskers.alone = t < 1;
        whiskers.out ||= now > 150 || me.y - LIP * me.s < hangs.y;       // (not before his face has been there)
        whiskers.s = t > 0.5 ? s1 : s0;
        whiskers.x = lerp(hangs.x + looks * s0, at.x, k);
        whiskers.y = lerp(hangs.y, at.y - LIP * me.s, k) + (whiskers.flaps ? Math.sin(now / 60) * 1.2 * me.s : 0);
      };
      await animate(flight, g, t => {
        end = spotPoint(me, spot) || end;
        Object.assign(me, way.at(t), { s: t > 0.5 ? s1 : s0, rot: aim * (1 - t) * (1 - t) });
        if (t > 0.15) p.eyes = 'center';
        rest();
      });
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      fx.puff(me.x, me.y, s1);
      const there = onSpot(g, spot);
      await animate(after, there, t => { rest(); if (t > 0.3) p.eyes = end.x > a.x ? 'left' : 'right'; });
      p.patch = null; props.delete(whiskers);
      p.eyes = 'closed';
      await wait(200 * PACE, there);
      p.eyes = 'center';
      await wait(260 * PACE, there);
    } finally {
      props.delete(cannon);
      if (whiskers) props.delete(whiskers);
      p.patch = null;
      if (isCurrent(g)) { Object.assign(me, { rot: 0, jump: 0 }); setShape(me, 'normal', 'front'); }
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
