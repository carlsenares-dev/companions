// Fighting by the list (Clawd), a different move each time.
//   Tick off        a box goes round the pest, and Clawd itself is the pen: down it dives, and up again, the thick stroke of a tick
//                   behind it, and the pest is thrown off the end of that.
//   Last to-do      tick, tick, tick, up its list it hops, and the last line on it is the largest, with the other one's picture beside the
//                   empty box. Clawd comes down on that line, and the line on the other. Done: a tick as high as a house shoots out of the box.
//   Thinking star   it shuts its eyes and thinks, and the star over its head turns quicker and quicker and is larger than Clawd. Then it
//                   throws it, and where it hits it flies apart into its rays.
//
// Whoever gets out of the way sees a smaller one of it beside them. Close to the top of the screen all of it is lower.
// In a duel it fights up close ("range": "near"). The star still lands from afar (reach), and the last line is its big one.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, weighted, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, heightOf, drawCompanion } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { popIn } from './badge.js';
import { placeOn } from './footing.js';
import { knockFlying } from './knockback.js';
import { PAINT, drawLine } from './todosteps.js';
import { apartBy, backTo, brokenOff, clearOf, dust, headroom, itself, looks, missed, picture, pressed, sideOf, stamp, staysHere, tallness, turning, upTo, whereIs } from './heavyblow.js';

const FAR = 20;                                // a pest further off than this (its pixels) is far
const AFAR = 64;                               // how far apart the star still lands in a duel (screen-size pixels)

// A tick is green, and on a Clawd of another color it has that one, rainbow and gold included. (Of many colors none goes round a box.)
const MANY = new Set(['rainbow', 'aurora']);
const GREEN = { main: '#2FA45B', light: '#7FE0A2', dark: '#1B7A3E' };
function inksOf({ look }) {
  if (look.key === 'original') return { ...GREEN, lines: PAINT, sparks: ['#7FE0A2', '#FFFFFF', '#2FA45B'] };
  const now = clockNow(), [main, light, dark] = ['@main', '@+main', '@~main'].map(tag => look.color(tag, 0, 0, now));
  return { main: '@main', light: '@+main', dark: '@~main', lines: { ...PAINT, edge: MANY.has(look.fx) ? PAINT.edge : dark, tick: main, ticked: blendHex(PAINT.paper, main, 0.24) }, sparks: [light, '#FFFFFF', main] };
}
// A tick: its corner at (0, 0), `short` squares up to the left of it and `long` up to the right, `thick` high.
function tickCells(short, long, thick, { main, light, dark }) {
  const cells = [];
  for (let c = -short; c <= long; c++) for (let r = 0; r < thick; r++) cells.push([c, r - Math.abs(c) - thick + 1, r === 0 ? light : r === thick - 1 ? dark : main]);
  return cells;
}

const idles = p => Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
const atRest = me => { me.moving = false; me.jump = 0; me.rot = 0; me.rotAround = 'feet'; idles(me.pose); setShape(me, 'normal', 'front'); };
// Its middle at (x, y) on screen, and never so high that a part of it is above that.
const middleAt = (me, x, y) => { me.x = x; me.jump = Math.max(0, me.y - Math.max(y, turning(me)) - (me.shape.bh / 2 + me.shape.leg) * me.s); };

// ---------- tick off ----------
const SHORT = 9, LONG = 20, THICK = 7;
const tickOff = {
  label: 'Tick off',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = sideOf(me, mite), base = me.anchor && baseOf(me.anchor), home = placeOn(base, me.x, me.y), ink = inksOf(me), foe = itself(mite);
    p.eyes = looks(dir);
    await miteTo(g, mite, me.x + dir * 17 * s, 480);
    // How large: as the other one is, and as there is room for, over it and beside it.
    const big = whereIs(mite), u = Math.round(clamp(Math.max(big.h / 13, big.w / 15), s, 1.8 * s)), body = heightOf(me), ahead = 6 * s / u;
    const long = clamp(Math.floor(Math.min((big.y - body) / u, (env.W - big.x) / u - 2) - ahead), Math.min(12, Math.max(6, Math.floor(big.y / u) - THICK - 2)), LONG);
    const half = Math.ceil(Math.max(big.w / 2 / u, 6)) + 2, high = Math.min(Math.max(Math.ceil(big.h / u) + 3, 2 * half - 2), Math.max(8, Math.floor(big.y / u) - 1));
    const art = picture(tickCells(SHORT, long, THICK, ink), u, me.look), all = SHORT + long + 1;
    // The box, behind everybody, and the tick, as far as it is drawn: from its short end, or for a Clawd at the other side from the long one.
    const mark = { kind: 'tickedOff', owner: me, x: big.x, y: big.y, box: 0, drawn: 0, gone: 0, size: 1, stays: false, draw() {
      if (!mark.stays) { const q = whereIs(mite); mark.x = q.x; mark.y = q.y; }
      if (mark.box <= 0 || mark.gone >= 1) return;
      const ctx = env.ctx, a = ctx.globalAlpha, w = Math.round(half * mark.box) * u, h = Math.round(high * mark.box) * u, X = Math.round(mark.x), Y = Math.round(mark.y), rim = 2 * u;
      ctx.globalAlpha = a * (1 - mark.gone);
      ctx.fillStyle = mark.drawn >= 1 ? ink.lines.ticked : ink.lines.paper; ctx.fillRect(X - w, Y - h, 2 * w, h);
      ctx.fillStyle = ink.lines.edge;
      ctx.fillRect(X - w, Y - h, 2 * w, rim); ctx.fillRect(X - w, Y - rim, 2 * w, rim); ctx.fillRect(X - w, Y - h, rim, h); ctx.fillRect(X + w - rim, Y - h, rim, h);
      ctx.globalAlpha = a;
    }, drawFront() {
      const from = dir > 0 ? 0 : 1 - mark.drawn, to = dir > 0 ? mark.drawn : 1;
      stamp(art, mark.x, mark.y - u, { from, to, k: mark.size, alpha: 1 - mark.gone });
    } };
    // Where the pen is, `c` squares right of the corner. (Clawd runs a little ahead of its stroke, so that it's seen.)
    const pen = c => ({ x: mark.x + c * u, y: mark.y - (Math.abs(c) + THICK / 2) * u });
    const puts = q => middleAt(me, clamp(q.x, 7 * s, env.W - 7 * s), Math.min(q.y, me.y - heightOf(me) / 2 - 2 * s));
    const draws = (from, to, ms, turn) => animate(ms, g, t => {
      const c = lerp(from, to, t);
      puts(pen(c));
      me.rot = turn;
      mark.drawn = clamp(dir > 0 ? (c - ahead + SHORT + 1) / all : (long + 1 - c - ahead) / all, 0, 1);
    });
    props.add(mark);
    me.moving = true;
    let flight = null;
    try {
      // It ducks, and the box is there.
      setShape(me, 'squash'); p.armL = p.armR = 'side';
      await animate(130, g, t => { mark.box = popIn(t); });
      mark.box = 1;
      // Up to where the tick begins...
      const first = dir > 0 ? -SHORT : long, last = dir > 0 ? long + ahead : -SHORT - ahead, x0 = me.x;
      setShape(me, 'stretch'); p.armL = p.armR = 'up'; p.eyes = 'wide';
      me.rotAround = 'center';
      await animate(dir > 0 ? 170 : 230, g, t => {
        const q = pen(first), high = 6 * s;
        middleAt(me, lerp(x0, q.x, t), lerp(me.y - 3 * s, q.y, easeOut(t)) - 4 * high * t * (1 - t) * (dir > 0 ? 1 : 0.4));
        me.rot = dir * 0.5 * t;
      });
      // ...down to its corner, that's the blow, and up to its other end.
      mark.stays = true;
      p.eyes = looks(dir);
      if (missed(mite, foe)) {
        // Nobody in the box any more: it shuts, and Clawd comes down right beside whoever that was, with nothing to tick.
        const side = turning(me), from = { x: me.x, y: me.y - me.jump - (me.shape.bh / 2 + me.shape.leg) * s }, was = { x: mark.x, y: mark.y };
        await animate(dir > 0 ? 75 : 120, g, t => {
          Object.assign(mark, clearOf(foe, was, { l: -side, r: side, t: -2 * side, b: Math.max(0, body / 2 - THICK / 2 * u) }, 2 * s, mite.way));
          const q = pen(0);
          puts({ x: lerp(from.x, q.x, t), y: lerp(from.y, q.y, t * t) });
          me.rot = dir * 0.7; mark.box = Math.max(0, 1 - 1.5 * t);
        });
        mark.box = 0;
        mite.hit = 1;
        if (mark.y >= was.y) dust(mark.x, was.y, s, 3);
        p.eyes = 'wide'; pulse(me, 'squash');
        await wait(110, g);
      } else {
        await draws(first, 0, dir > 0 ? 75 : 120, dir * 0.7);
        flight = knockFlying(g, mite, dir, { far: 16, high: upTo(mite, 15), ms: 620, turns: 1 });
        const at = pen(0);
        fx.burst(at.x, at.y, u, ink.sparks, 18, 20, 20, 420);
        dust(at.x, mark.y, s, 4);
        await draws(0, last, dir > 0 ? 120 : 80, -dir * 0.7);
        mark.drawn = 1;
        for (let i = 0; i < 9; i++) fx.emit({ kind: 'square', x: me.x, y: me.y - me.jump - 2 * s, vx: dir * rand(4, 22) * s, vy: -rand(2, 20) * s, g: 34 * s, life: rand(320, 520), size: rand(0.6, 1.1), color: ink.sparks[i % 3], shrink: true, fade: 1 });
        // There it stands, and Clawd goes back over it with a somersault.
        p.eyes = 'closed';
        await animate(110, g, t => { mark.size = 1 + 0.14 * Math.sin(Math.PI * t); });
        mark.size = 1;
      }
      const x1 = me.x, j1 = me.jump, turn = me.rot;
      await animate(400, g, t => {
        me.x = lerp(x1, backTo(me, home, foe).x, t);
        me.jump = Math.min(lerp(j1, 0, t * t) + 4 * 5 * s * t * (1 - t), Math.max(headroom(me), j1 * (1 - t)));
        me.rot = lerp(turn, -dir * 2 * Math.PI, easeInOut(t));
        mark.gone = clamp((t - 0.6) / 0.4, 0, 1) ** 2;
      });
      me.rot = 0; me.jump = 0;
      pulse(me, 'squash');
      idles(p);
      await flight;
      await wait(60, g);
    } catch (e) { brokenOff(g, foe, dir); throw e; } finally {
      props.delete(mark);
      atRest(me);
      staysHere(me, base);
    }
  },
};

// ---------- the last to-do ----------
const WIDE = 30, TALL = 12;                    // its last line, in squares of its own
const LINES = 3, LITTLE = 0.6;                 // so many steps there are up to it at most, and how large it is when it misses
// The whole line: an empty box at its left, a scribble at its right, between them the picture of whoever it's about.
function slabCells({ edge, paper, ink }) {
  const cells = [], put = (c, r, w, h, tag) => { for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) cells.push([x, y, tag]); };
  put(1, 0, WIDE - 2, TALL, edge); put(0, 1, WIDE, TALL - 2, edge);
  put(1, 1, WIDE - 2, TALL - 2, paper);
  put(2, 2, 8, 8, edge); put(3, 3, 6, 6, paper);
  put(23, 3, 5, 2, ink); put(23, 7, 3, 2, ink);
  return cells;
}
const lastTodo = {
  label: 'Last to-do',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = sideOf(me, mite), base = me.anchor && baseOf(me.anchor), home = placeOn(base, me.x, me.y), ink = inksOf(me);
    p.eyes = looks(dir);
    await miteTo(g, mite, me.x + dir * 20 * s, 520);
    // How high up it is at first: what there is room for, with Clawd on it, and always over the other one's head. With too little room for
    // that the line is smaller, and Clawd jumps up beside it and brings it down by its end.
    const it = whereIs(mite), foe = itself(mite), large = Math.round(clamp((it.w + 6 * s) / WIDE, 1.15 * s, Math.max(1.15 * s, env.W * 0.4 / WIDE)));
    const most = it.y - TALL * large - tallness(me) - 2 * s, rides = most >= it.h + 3 * s, u = rides ? large : clamp(Math.floor((it.y - it.h - 3 * s) / TALL), Math.ceil(s / 2), large);
    const deep = TALL * u, high = rides ? Math.min(it.h + 22 * s, most) : Math.max(it.h, it.y - deep - 2 * s), steps = rides ? clamp(Math.ceil((high - it.h) / (5 * s)), 1, LINES) : 0;
    const art = picture(slabCells(ink.lines), u), big = picture(tickCells(SHORT + 1, LONG + 2, THICK + 1, ink), u, me.look), copy = {};
    const lines = [], stairs = { kind: 'todoStairs', owner: me, draw(now) { for (const line of lines) drawLine(line, now); } };
    // The last line: x its middle, up how high over the ground, broken how far its halves have come apart.
    // k how large (from the middle of its lower edge), apart how far its halves go as it breaks.
    const slab = { kind: 'lastTodo', owner: me, x: it.x, up: high, since: 0, ticked: 0, broken: 0, k: 1, apart: 9, stays: false, draw(now) {
      if (!slab.stays && slab.since) slab.x = whereIs(mite).x;
      if (slab.ticked) { const q = corner(); stamp(big, q.x, q.y, { k: grows(now), alpha: 1 - slab.broken }); }
    }, drawFront(now) {
      if (!slab.since) return;
      const ctx = env.ctx, foot = it.y - slab.up;
      ctx.save();
      ctx.translate(slab.x, foot); ctx.scale(slab.k, slab.k); ctx.translate(-slab.x, -foot);
      slab.shown(ctx, now);
      ctx.restore();
    }, shown(ctx, now) {
      const t = (now - slab.since) / 150, k = t < 1 ? popIn(t) : 1, x = slab.x - (WIDE / 2) * u, y = it.y - slab.up - deep;
      if (slab.broken > 0) {
        for (const way of [-1, 1]) {
          const b = slab.broken, from = way < 0 ? 0 : 0.5;
          // (Each half turns around its own middle as it falls away.)
          ctx.save();
          ctx.translate(Math.round(slab.x + way * (WIDE / 4 * u + slab.apart * s * b)), Math.round(y + deep / 2 - 20 * s * b * (1 - 1.3 * b)));
          ctx.rotate(way * 0.9 * b);
          stamp(art, (way < 0 ? -WIDE / 4 : -3 * WIDE / 4) * u, -deep / 2, { from, to: from + 0.5, alpha: 1 - b * b });
          ctx.restore();
        }
        return;
      }
      if (t < 1) { stamp(art, slab.x - (WIDE / 2) * u * k, y + deep * (1 - k), { k }); return; }
      stamp(art, x, y);
      if (!slab.ticked) pictured(now, x, y);
      else {
        // What of the tick lies over the line, and a stroke through what was to do.
        ctx.fillStyle = ink.lines.edge; ctx.fillRect(Math.round(x) + 12 * u, Math.round(y) + 5 * u, 16 * u, 2 * u);
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, WIDE * u, deep); ctx.clip();
        const q = corner();
        stamp(big, q.x, q.y, { k: grows(now) });
        ctx.restore();
      }
    } };
    const corner = () => ({ x: Math.round(slab.x - (WIDE / 2 - 5) * u), y: Math.round(it.y - slab.up - 3 * u) });
    const grows = now => { const t = clamp((now - slab.ticked) / 190, 0, 1); return t < 0.55 ? lerp(0.25, 1.28, easeOut(t / 0.55)) : lerp(1.28, 1, (t - 0.55) / 0.45); };
    // Whoever it's about, small, as it looks now.
    function pictured(now, x, y) {
      const ctx = env.ctx, l = x + 11 * u, w = 11 * u, h = (TALL - 3) * u;
      ctx.save();
      ctx.beginPath(); ctx.rect(l, y + u, w, (TALL - 2) * u); ctx.clip();
      if (foe) {
        const k = Math.max(1, Math.round(foe.s * Math.min(1, w / (it.w + 2 * foe.s), h / it.h)));
        drawCompanion(Object.assign(copy, foe, { x: Math.round(l + w / 2), y: Math.round(y + (TALL - 2) * u), s: k, rot: 0, jump: 0, bob: 0, sink: 0, chute: 0, think: false, alpha: 1, anchor: null, tint: null, veil: null,
          shape: { ...foe.shapes.normal }, pose: { ...foe.pose, armL: 'side', armR: 'side', legs: 'stand', eyes: 'wide' } }), now);
      } else {
        ctx.translate(Math.round(l + w / 2 - mite.x), Math.round(y + (TALL - 2.5) * u - mite.y));
        mite.draw(now);
      }
      ctx.restore();
    }
    const feet = (x, up) => { me.x = x; me.jump = Math.min(me.y - (it.y - up), Math.max(headroom(me), 0)); };
    // With it: on top of it, or beside it, with its hands at its end.
    const beside = () => slab.x - dir * Math.max(WIDE / 2 * u, foe ? apartBy(me, foe) : 0), leap = Math.min(12 * s, headroom(me));
    const along = low => (rides ? feet(slab.x, slab.up + deep * slab.k) : feet(beside(), leap * clamp((slab.up - low) / (high - low || 1), 0, 1)));
    const hop = async (to, ms, over = 4) => {
      const x0 = me.x, y0 = me.y - me.jump;
      await animate(ms, g, t => {
        const q = to(), y = lerp(y0, q.y, t) - 4 * (over * s + Math.max(0, y0 - q.y) * 0.2) * t * (1 - t);
        me.x = lerp(x0, q.x, t); me.jump = Math.min(me.y - y, Math.max(headroom(me), me.y - lerp(y0, q.y, t)));
      });
      pulse(me, 'squash');
    };
    props.add(stairs); props.add(slab);
    me.moving = true;
    let flies = null;
    try {
      // Up its list, each line ticked as it lands on it.
      const from = { x: me.x, y: me.y }, top = it.y - high - deep, now = clockNow();
      for (let i = 1; i <= steps; i++) lines.push({ i, s, inks: ink.lines, x: lerp(from.x, it.x, i / (steps + 1)), y: lerp(from.y, top, i / (steps + 0.6)), at: now + 45 * i });
      setShape(me, 'squash'); p.eyes = 'up';
      await wait(120, g);
      p.armL = p.armR = 'up';
      let on = null;
      for (const line of lines) {
        if (on) on.left = clockNow();
        await hop(() => line, 150);
        line.ticked = clockNow(); on = line;
        fx.star(line.x - 5 * s, line.y - s, 260, { color: ink.sparks[0] });
        await wait(35, g);
      }
      // And the last one, the largest of all, right over the other one's head.
      if (on) on.left = clockNow();
      slab.since = clockNow();
      p.eyes = 'wide';
      await hop(rides ? () => ({ x: slab.x, y: it.y - slab.up - deep }) : () => ({ x: beside(), y: me.y - leap }), 210, 7);
      p.eyes = 'down'; if (rides) p.armL = p.armR = 'side';
      await wait(rides ? 150 : 60, g);
      // Down with it.
      p.armL = p.armR = 'up'; p.legs = 'spread';
      slab.stays = true;
      let flat = null, struck = false, aside = null;
      const x0 = slab.x, low = () => flat?.high ?? (aside ? it.y - aside.y : 0);
      await animate(190, g, t => {
        // (Out of the way: a smaller one it is then, and it comes down beside the other, or stops over its head.)
        if (missed(mite, foe)) {
          // (Who leaps over it comes down right beside Clawd: there is less room there.)
          const k = mite.way === 'over' ? 0.7 * LITTLE : LITTLE;
          slab.k = lerp(1, k, easeOut(t));
          aside = clearOf(foe, { x: x0, y: it.y }, { l: -WIDE / 2 * u * k, r: WIDE / 2 * u * k, t: -deep * k, b: 0 }, 3 * s, mite.way);
          slab.x = lerp(x0, aside.x, easeOut(t));
        }
        slab.up = Math.max(high * (1 - t * t), low());
        if (!struck && (t >= 1 || slab.up <= whereIs(mite).h)) {
          struck = true;
          flat = pressed(mite);
          slab.up = Math.max(slab.up, low());
        }
        flat?.hold();
        along(low());
      });
      slab.up = low();
      p.legs = 'stand';
      pulse(me, 'squash');
      if (foe && !flat) {
        // Nobody under it: nothing to tick, and it goes to pieces.
        slab.apart = mite.way === 'under' ? 15 : 3;
        if (!slab.up) dust(slab.x, it.y, s, 3);
        p.eyes = 'wide';
        await wait(90, g);
      } else {
        // Done.
        slab.ticked = clockNow();
        dust(slab.x - 9 * s, it.y, s); dust(slab.x + 9 * s, it.y, s);
        const q = corner();
        fx.burst(q.x + 6 * u, q.y - 10 * u, s, [...ink.sparks, '#FFD84A'], 30, 34, 30, 620);
        p.eyes = 'closed';
        await animate(360, g, t => {
          flat?.hold();
          along(slab.up);
          if (rides) me.jump += Math.sin(Math.PI * clamp(t * 2.6, 0, 1)) * 2 * s;
        });
      }
      // The line has done its part: it breaks, out pops the other one, and back Clawd hops.
      if (!foe) killMite(mite);
      flies = flat?.up(g, dir * 15 * s);
      flies?.catch(() => {});
      const ends = animate(380, g, t => { slab.broken = Math.max(0.001, t); });
      ends.catch(() => {});
      p.eyes = looks(dir);
      await hop(() => backTo(me, home, foe), 400, 6);
      me.jump = 0;
      idles(p);
      await ends;
      await flies;
    } catch (e) { brokenOff(g, foe, dir); throw e; } finally {
      props.delete(stairs); props.delete(slab);
      atRest(me);
      staysHere(me, base);
    }
  },
};

// ---------- the thinking star ----------
const R = 7, LESS = 0.55;                      // it reaches so many squares from its middle; how large it is when it misses
const starCells = (() => {
  const cells = [];
  for (let r = -R; r <= R; r++) for (let c = -R; c <= R; c++) {
    const a = Math.abs(c), b = Math.abs(r), far = Math.max(a, b), near = Math.min(a, b), slant = Math.abs(a - b);
    if (far <= 1) cells.push([c, r, 'light']);
    else if (near === 0 ? far <= R : near === 1 && far <= R - 2) cells.push([c, r, near ? 'dark' : far <= 4 ? 'light' : 'main']);
    else if (slant === 0 ? far <= 5 : slant === 1 && far <= 4) cells.push([c, r, slant ? 'dark' : 'main']);
  }
  return cells;
})();
// Every other ray is shorter, as on the star it turns while it thinks.
function raysProp(me, x, y, turn, inks) {
  const at = clockNow(), rays = { kind: 'starRays', owner: me, drawFront(now) {
    const t = (now - at) / 380, ctx = env.ctx, s = me.s, a = ctx.globalAlpha;
    if (t >= 1) { props.delete(rays); return; }
    const out = easeOut(t), thick = Math.max(1, Math.round(lerp(4.5, 1, t))) * s;
    ctx.globalAlpha = a * clamp(2.4 * (1 - t), 0, 1);
    for (let i = 0; i < 8; i++) {
      const long = (i % 2 ? 7 : 11) * Math.sin(Math.PI * clamp(0.25 + 0.75 * t, 0, 1)) * s, from = (i % 2 ? 2 + 15 * out : 2 + 22 * out) * s;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(turn + i * Math.PI / 4);
      ctx.fillStyle = inks[i % 2]; ctx.fillRect(from, -thick / 2, long, thick);
      ctx.fillStyle = inks[2]; ctx.fillRect(from + long * 0.3, -thick / 6, long * 0.6, thick / 3);
      ctx.restore();
    }
    ctx.globalAlpha = a;
  } };
  props.add(rays);
  return rays;
}
const thinkingStar = {
  label: 'Thinking star',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = sideOf(me, mite), { look } = me, foe = itself(mite), now = clockNow();
    await miteTo(g, mite, me.x + dir * 30 * s, 480);
    const tags = { main: '@main', dark: '@~main', light: look.key === 'original' ? '#FFE1D2' : '@+main' }, its = Object.fromEntries(Object.entries(tags).map(([k, tag]) => [k, tag[0] === '@' ? look.color(tag, 0, 0, now) : tag]));
    const art = picture(starCells.map(([c, r, tag]) => [c, r, tags[tag]]), s, look), base = me.anchor && baseOf(me.anchor);
    const star = { kind: 'thoughtStar', owner: me, x: me.x, y: 0, k: 0, angle: 0, speed: 0, alpha: 1, way: null, last: now, drawFront(t) {
      star.angle += dir * star.speed * Math.min(60, t - star.last) / 1000; star.last = t;
      // (On its way two more behind it, paler and paler.)
      for (const [n, alpha] of star.way ? [[2, 0.22], [1, 0.45], [0, 1]] : [[0, 1]]) spun(art, { x: star.x - n * (star.way?.x ?? 0), y: star.y - n * (star.way?.y ?? 0) }, star.angle - dir * 0.3 * n, star.k * (1 - 0.12 * n), alpha * star.alpha, s);
    } };
    const tall = tallness(me), over = () => me.y - me.jump - tall - (R * star.k + 1) * s;
    try {
      // It thinks: with every step of that the star is larger, and quicker.
      setShape(me, 'squash'); p.eyes = 'closed'; p.armL = p.armR = 'head';
      props.add(star);
      const most = clamp((me.y - tall - s) / (2 * R * s), 0.8, 1.35), steps = [0.22, 0.37, 0.56, 0.78, 1].map(k => k * most);   // (as large as there is room for over its head)
      for (const [i, k] of steps.entries()) {
        const k0 = star.k;
        star.speed = 4 + 5 * i;
        await animate(105, g, t => {
          star.k = lerp(k0, k, popIn(t));
          star.x = me.x; star.y = Math.max(over(), R * star.k * s + 1);
          me.rot = 0.03 * i * Math.sin(t * 9);
        });
        if (i > 1) fx.burst(star.x, star.y, s, [its.main, its.light], 4, 12, 0, 260);
      }
      // It has it! Back, and off with it.
      me.rot = 0;
      setShape(me, 'stretch'); p.eyes = 'wide'; p.armL = p.armR = 'up';
      const y0 = star.y;
      await animate(120, g, t => { star.x = me.x - dir * 5 * s * t; star.y = y0 + s * t; me.rot = -dir * 0.16 * t; });
      // (Who gets out of the way of it sees a smaller one hit the ground beside them, or fly past over their head.)
      const a = { x: star.x, y: star.y }, r = R * LESS * s, under = () => mite.way === 'under';
      const aim = () => {
        const q = whereIs(mite);
        if (missed(mite, foe)) return clearOf(foe, { x: q.x, y: q.y - r * 0.8 }, { l: -r, r, t: -r, b: r }, 3 * s, mite.way);
        return { x: q.x - dir * q.w * 0.3, y: Math.min(q.y - q.h * 0.55, q.y - 5 * s) };
      };
      const b0 = aim(), ms = clamp(Math.hypot(b0.x - a.x, b0.y - a.y) / s * 6.5, 170, 420);
      star.speed = 32;
      p.armL = p.armR = 'hold'; p.eyes = looks(dir); setShape(me, 'squash');
      let b = b0;
      await animate(ms, g, t => {
        const to = aim(), near = Math.max(0.3, t);
        b = { x: lerp(b.x, to.x, near), y: lerp(b.y, to.y, near) };
        if (missed(mite, foe)) star.k = lerp(star.k, LESS, near);
        const x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t * t) - 2 * s * Math.sin(Math.PI * t), long = Math.hypot(x - star.x, y - star.y) || 1, apart = Math.min(t * 20, 6) * s;
        star.way = { x: (x - star.x) / long * apart, y: (y - star.y) / long * apart };
        star.x = x; star.y = y;
        me.rot = dir * 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.6));
        if (Math.random() < 0.7) fx.emit({ kind: 'square', x: star.x, y: star.y + rand(-5, 5) * s, vx: -dir * rand(4, 14) * s, vy: rand(-4, 4) * s, life: 260, size: rand(0.5, 1), color: Math.random() < 0.5 ? its.main : its.light, shrink: true, fade: 0.9 });
      });
      // There, and into its rays it goes.
      me.rot = 0;
      const off = missed(mite, foe), flight = off ? null : knockFlying(g, mite, dir, { far: 20, high: upTo(mite, 11), ms: 600, turns: 1 });
      if (off) {
        mite.hit = 1;
        const { way } = star, past = under() && way ? 4 * s * Math.sign(way.x || dir) : 0;
        if (!past) { fx.burst(b.x, b.y, s, [its.main, its.light], 7, 12, 24, 360); dust(b.x, whereIs(mite).y, s, 2); }
        star.way = null;
        await animate(past ? 260 : 130, g, t => { star.x = b.x + past * 7 * t; star.k = LESS * (1 - 0.5 * t); star.alpha = 1 - t * t; });
      } else {
        raysProp(me, b.x, b.y, star.angle, [its.main, its.dark, its.light]);
        fx.burst(b.x, b.y, s, [its.main, its.light, '#FFD84A', its.dark], 26, 32, 24, 560);
        star.speed = 8; star.way = null;
        await animate(110, g, t => { star.k = lerp(1.9, 2.3, t); star.alpha = 1 - t; });
      }
      props.delete(star);
      idles(p); setShape(me, 'normal', 'front');
      pulse(me, 'stretch');
      await flight;
      await wait(80, g);
    } catch (e) { brokenOff(g, foe, dir); throw e; } finally {
      props.delete(star);
      atRest(me);
      staysHere(me, base);
    }
  },
};
function spun(art, { x, y }, angle, k, alpha, s) {
  const ctx = env.ctx;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(angle); ctx.scale(k, k);
  stamp(art, -s / 2, -s / 2, { alpha });
  ctx.restore();
}

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'tick', move: tickOff, near: 4, far: 1, duel: 2 },
  { id: 'last', move: lastTodo, near: 1.6, far: 1.4, duel: 1.6, power: 2 },
  { id: 'star', move: thinkingStar, near: 1, far: 3.5, duel: 1.8, reach: AFAR },
];

export default {
  label: 'To-do attacks',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
