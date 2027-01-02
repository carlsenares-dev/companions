// Two spiders, one great web. Anansi throws a golden thread over the other one's head, runs along it and shoots his spokes down from there;
// Bobbin, who never weaves a web, leaps to and fro under him with its wool behind it, one sock's color after the other, each leap wider and
// higher than the last. The other one is in the middle of it and notices too late. Each takes an end, and they pull: all of it snaps shut at
// once. What comes down again is somebody in a knitted jumper. Bobbin wants its wool back.
//
// Silk is thin and gold, wool is thick and in colors: so one sees who did what. Everything is drawn from the time `t` alone (hash, not
// Math.random), by one prop, so nothing is left of it once that is gone.

import { comeDownApart } from '../apart.js';
import { animate, clamp, density, easeInOut, easeOut, env, hash, isCurrent, lerp, still } from '../core.js';
import { baseOf, cast, handPoint, setShape, spanOf } from '../companion.js';
import { ceiling } from '../world.js';
import { clockNow } from '../clock.js';
import { blendHex } from '../color.js';
import { keeps } from '../lost.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { eyeRows } from './caught.js';
import { footing } from './footing.js';
import { hatPx } from './knit.js';
import { crownOf, headFree, wearsHats } from './wearawhile.js';
import { allColors, drawBall } from './wool.js';

const THROW = 120, OVER = 460, LAY = 480, LAID = 3000, SNAP = 3640, HIT = 3800, TOSS = 3960, DOWN = 4760, REST = 5000, UNDO = 5540, UNDONE = 6000, END = 6180;
const RUNS = [[520, 1660], [1780, 2940]];      // (Anansi, there and back)
const SPOKES = 12, SHOT = 110;                 // so many parts they make of it, and how long one is on its way
const WOUND = 3;                               // how far the wool stands out round whoever is in it (its pixels)
const TAU = Math.PI * 2;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const slide = (t, a, b) => easeInOut(part(t, a, b));
const arc = k => 4 * k * (1 - k);
const mix = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) });
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const tallOf = me => (me.shapes.normal.bh + me.shapes.normal.leg) * me.s;
const round = Math.round;
// How high a round of the web is at `turn` (0 to pi) of its way: rounder at its sides than a circle, so that it clears whoever is in it.
const rise = turn => Math.max(0, Math.sin(turn)) ** 0.8;
// (When something that goes by easeInOut is at k.)
const whenAt = k => (k < 0.5 ? Math.sqrt(k / 2) : 1 - Math.sqrt((1 - k) / 2));

// ---------- threads ----------
// The cells of `u` screen pixels that a way through these points goes through.
function trace(points, u) {
  const cells = [];
  let last = null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) / u));
    for (let j = i > 1 ? 1 : 0; j <= n; j++) {
      const c = round(lerp(a.x, b.x, j / n) / u), r = round(lerp(a.y, b.y, j / n) / u);
      if (last && last[0] === c && last[1] === r) continue;
      cells.push(last = [c, r]);
    }
  }
  return cells;
}
// The cells of a way in one color: each `size` cells wide and high, off by (dc, dr). every: only each so-manieth one, from `first` on.
function stroke(ctx, cells, u, color, size, dc = 0, dr = 0, every = 1, first = 0) {
  ctx.beginPath();
  for (let i = first; i < cells.length; i += every) ctx.rect((cells[i][0] + dc) * u, (cells[i][1] + dr) * u, size * u, size * u);
  ctx.fillStyle = color;
  ctx.fill();
}
// Wool: thick and soft, twisted out of two strands. Silk: thin, bright on top and dark under it. fast: it is gone again in a moment, so with half
// as many squares, and without the twist.
function wool(ctx, cells, u, [main, light, dark], fast = false) {
  stroke(ctx, cells, u, dark, 2, 0, 1, fast ? 2 : 1);
  stroke(ctx, cells, u, main, 2, 0, 0, fast ? 2 : 1);
  if (fast) return;
  stroke(ctx, cells, u, light, 1, 0, 0, 4);
  stroke(ctx, cells, u, light, 1, 1, 1, 4, 1);
}
function silk(ctx, cells, u, [main, , dark], fast = false) {
  stroke(ctx, cells, u, dark, 2, 1, 1, fast ? 2 : 1);
  stroke(ctx, cells, u, main, 2, 0, 0, fast ? 2 : 1);
}

// ---------- the scene ----------
function inksOf(b, a) {
  const gold = blendHex(a.look.color('@e', 0, 0, 0), a.look.color('@Y', 0, 0, 0), 0.6);
  return { socks: allColors(b).map(c => [c, blendHex(c, '#FFFFFF', 0.42), blendHex(c, '#2A1030', 0.42)]),
    gold: [gold, blendHex(gold, '#FFFFFF', 0.6), blendHex(gold, a.look.color('@D', 0, 0, 0), 0.62)], cream: '#FFF6E6', amber: blendHex(gold, '#B4581A', 0.5), night: '#150F22' };
}

async function play(g, gF, targets, strike) {
  const m = g.me, n = gF.me, foe = targets[0], runs = [m, n].map(o => [o, o.gen]), foeRun = foe.gen, s = m.s, h = Math.max(1, round(s / 2));
  strike.claim?.(foe);                          // (the web is made round it, so it stays where it is)
  const its = footing(foe), feet = { m: footing(m), n: footing(n) }, home = { m: m.anchor, n: n.anchor }, ink = inksOf(m, n);
  const side = Math.sign(m.x - foe.x) || 1, far = -side;                    // Bobbin's side of it, and Anansi's
  const roof = ceiling() ?? 0, start = its.at(), room = start.y - roof, geo = foe.anchor && baseOf(foe.anchor).geom(), W = env.W;
  const high = tallOf(foe), half = Math.max(foe.shapes.normal.bw / 2 * foe.s, 4 * s), ends = [Math.max(0, geo?.x1 ?? 0), Math.min(W, geo?.x2 ?? W)];
  const there = () => foe.gen === foeRun && !foe.held && cast.includes(foe);

  // ---------- how big it gets ----------
  // To either side as far as there is ground to stand on behind it, and up as far as both can still be seen on top of it.
  const inner = wide(foe) + Math.max(wide(m), m.shapes.side.bw / 2 * s) + 2 * s, want = clamp(W * 0.3, 46 * s, 92 * s);
  const far_ = Object.fromEntries([[side, m], [far, n]].map(([d, o]) => [d, Math.max(inner + 4 * s, (d > 0 ? ends[1] - start.x : start.x - ends[0]) - wide(o) - s)]));
  const R = { [side]: Math.max(inner + 3 * s, Math.min(want, far_[side] - 4 * s)), [far]: Math.max(inner + 3 * s, Math.min(want, far_[far] - 4 * s)) };
  const Ry = Math.min(Math.max(R[1], R[-1]), 84 * s, room - 3 * s), body = (m.shapes.side.bh + m.shapes.side.leg) / 2 * s;
  const span = (0.47 * (R[1] + R[-1]) - inner) / s, LEAPS = span > 50 ? 8 : span > 28 ? 6 : 4;
  const top = Math.min(0.92 * Ry, room - 7 * s), low = Math.min(high + 2 * body + s, 0.75 * top);
  const across = (d, k) => lerp(inner, Math.max(inner, 0.94 * R[d]), k / LEAPS), up = k => lerp(low, top, k / LEAPS);
  // A point of Bobbin's k-th leap, at `turn` (0 to pi) of it, from its side d over to the other; and one of Anansi's thread.
  const leapAt = (k, turn, d) => { const c = Math.cos(turn), on = k + turn / Math.PI; return { x: d * c * across(c >= 0 ? d : -d, on), y: -rise(turn) * up(on) }; };
  const rimAt = (turn, d = far) => { const c = Math.cos(turn); return { x: d * c * R[c >= 0 ? d : -d], y: -rise(turn) * Ry }; };
  const begins = [LAY];
  for (let k = 0; k < LEAPS; k++) begins.push(begins[k] + (LAID - LAY) * (0.72 + 0.56 * k / (LEAPS - 1)) / LEAPS);
  const from = k => (k % 2 ? far : side);
  const hub = { x: 0, y: -high / 2 };

  let t = 0, hit = null, landed = false, tint = null, over = false;
  const hits = [], tossed = { high: 0, turns: true };
  const taken = () => hits[0]?.o === foe;

  // ---------- what it is made of ----------
  // Between two spokes a round hangs in a little: `much` of that.
  const hangs = (q, turn, much) => { const f = turn / Math.PI * SPOKES % 1, k = 1 - 0.24 * f * (1 - f) * much; return { x: q.x * k, y: hub.y + (q.y - hub.y) * k }; };
  const ways = Array.from({ length: LEAPS }, (_, k) => ({ ink: ink.socks[k % 8], at: (turn, much = 1) => hangs(leapAt(k, turn, from(k)), turn, much) }));
  const roundOf = ({ at }, to = Math.PI, each = 48) => {
    const points = [], n = Math.max(2, Math.ceil(each * to / Math.PI));
    for (let i = 0; i <= n; i++) { const turn = to * i / n; points.push(at(turn, clamp((to - turn) * 2 + (to >= Math.PI ? 1 : 0), 0, 1))); }
    return points;
  };
  const rim = (to = Math.PI) => roundOf({ at: turn => rimAt(turn) }, to);
  // His spokes: every other one on the way there, the rest on the way back.
  const spokes = Array.from({ length: SPOKES - 1 }, (_, i) => {
    const turn = Math.PI * (i + 1) / SPOKES, back = i % 2, [a, b] = RUNS[back];
    return { turn, tip: rimAt(turn), at: lerp(a, b, whenAt(back ? 1 - turn / Math.PI : turn / Math.PI)) };
  });
  // What is finished is drawn once, into a picture of its own, and that is what is shown from then on.
  const laid = [{ at: OVER, draw: ctx => silk(ctx, trace(rim(), h), h, ink.gold) },
    ...spokes.map(q => ({ at: q.at + SHOT, draw: ctx => silk(ctx, trace([q.tip, hub], h), h, ink.gold) })),
    ...ways.map((way, k) => ({ at: begins[k + 1], draw: ctx => wool(ctx, trace(roundOf(way), s), s, way.ink) }))].sort((p, q) => p.at - q.at);
  const edge = { l: Math.ceil((R[-1] + 6 * s) / s) * s, t: Math.ceil((Ry + 6 * s) / s) * s, w: Math.ceil((R[-1] + R[1] + 12 * s) / s) * s, h: Math.ceil((Ry + 10 * s) / s) * s };
  let sheet = null, drawn = 0;
  const forget = keeps(() => { sheet = null; });
  function picture() {
    const due = laid.filter(q => q.at <= t).length;
    if (!sheet || due < drawn) {
      sheet = document.createElement('canvas');
      sheet.width = Math.ceil(edge.w * density()); sheet.height = Math.ceil(edge.h * density());
      drawn = 0;
    }
    const ctx = sheet.getContext('2d'), k = density();
    ctx.setTransform(k, 0, 0, k, edge.l * k, edge.t * k);
    while (drawn < due) laid[drawn++].draw(ctx);
    return sheet;
  }

  // ---------- Bobbin ----------
  const leapNow = () => { let k = 0; while (k < LEAPS - 1 && t >= begins[k + 1]) k++; return { k, q: part(t, begins[k], lerp(begins[k], begins[k + 1], 0.88)) }; };
  const puts = (me, x, y, jump = 0) => Object.assign(me, { anchor: null, moving: true, x, y, jump });
  const stands = (me, foot, own, x) => {
    if (!me.anchor) Object.assign(me, { anchor: own, moving: false, jump: 0 });
    foot.by(x - foot.at().x);
  };
  const swell = () => Math.floor(t / 40) % 2 ? 1 : -1;
  // Away from it with an end in hand, a little, and then with all its might.
  const hauls = d => lerp(R[d] * (d === side ? 0.94 : 1), R[d] + Math.min(12 * s, 0.35 * (far_[d] - R[d])), slide(t, LAID, LAID + 260)) + Math.min(11 * s, 0.65 * (far_[d] - R[d])) * easeOut(part(t, SNAP, HIT));
  const pulls = () => 0.1 + 0.06 * part(t, LAID + 200, SNAP) + 0.16 * (arc(part(t, LAID + 220, LAID + 400)) + arc(part(t, LAID + 400, SNAP - 30))) + 0.3 * easeOut(part(t, SNAP, HIT)) - 0.54 * slide(t, HIT + 60, HIT + 420) + 0.3 * arc(part(t, TOSS, TOSS + 320));
  function leaps() {
    const p = m.pose, at = its.at();
    if (t < LAY) {
      const k = slide(t, 200, LAY - 40), x = lerp(feet.m.at().x, at.x + side * across(side, 0), k);
      setShape(m, 'side', 'side', -side);
      m.rot = t < 200 ? 0.05 * Math.sin(t / 22) : 0;
      if (t >= 200) puts(m, x, at.y, 5 * s * arc(k));
      p.legs = k > 0 && k < 1 ? 'spread' : 'stand';
      return;
    }
    if (t < LAID) {
      const { k, q } = leapNow(), d = from(k), turn = Math.PI * q, on = leapAt(k, turn, d);
      puts(m, at.x + on.x, at.y - rise(turn) * Math.max(0, up(k + q) - body));
      setShape(m, 'side', 'side', q < 1 ? -d : d);
      if (q >= 1) m.shape = { ...m.shapes.sideSquash };
      p.legs = q < 1 ? 'spread' : 'stand';
      m.rotAround = 'center';
      m.rot = q < 1 ? d * 0.5 * Math.cos(turn) * (1 - q ** 6) : 0;
      return;
    }
    stands(m, feet.m, home.m, at.x + side * hauls(side));
    m.rotAround = 'feet';
    if (t < DOWN) {
      setShape(m, 'side', 'side', -side);
      p.legs = t > SNAP && t < HIT + 200 ? 'spread' : 'stand';
      m.rot = side * (pulls() + (t < SNAP ? 0.015 * swell() * part(t, LAID + 260, SNAP) : 0));
      m.jump = s * (3 * arc(part(t, SNAP, HIT + 60)) + 2.5 * arc(part(t, TOSS, TOSS + 260)));
      return;
    }
    m.rot = 0;
    setShape(m, 'normal', 'front', -side);
    m.jump = t < UNDO && taken() ? 4 * s * (arc(part(t, DOWN + 60, DOWN + 290)) + arc(part(t, DOWN + 290, DOWN + 520))) : 0;
    p.legs = 'stand';
    p.eyes = t < UNDO - 20 && taken() ? 'closed' : t < UNDONE ? (side > 0 ? 'left' : 'right') : 'center';
  }

  // ---------- Anansi ----------
  const near = far > 0 ? 'armL' : 'armR', hand = far > 0 ? 'L' : 'R', away = far > 0 ? 'armR' : 'armL';
  const onRim = Math.min(Ry, room - tallOf(n) - 2 * s);
  function spins() {
    const p = n.pose, at = its.at(), [there_, back] = RUNS;
    p[near] = p[away] = 'side';
    n.rot = 0;
    n.rotAround = 'feet';
    if (t < there_[0]) {
      const k = slide(t, OVER - 130, there_[0] - 20);
      setShape(n, k > 0 && k < 1 ? 'side' : 'normal', k > 0 && k < 1 ? 'side' : 'front', k > 0 && k < 1 ? Math.sign(at.x + far * R[far] - feet.n.at().x) || far : -far);
      p.eyes = t < THROW ? (far > 0 ? 'left' : 'right') : 'up';
      p[near] = t < THROW - 60 ? 'side' : 'up';
      if (k > 0) puts(n, lerp(feet.n.at().x, at.x + far * R[far], k), at.y, 2 * s * arc(k));
      p.legs = k > 0 && k < 1 ? 'walk' : 'stand'; p.stride = k * 9;
      return;
    }
    if (t < LAID) {
      const second = t >= there_[1] + 60, [a, b] = second ? back : there_, d = second ? side : far, k = slide(t, a, b), turn = Math.PI * k, q = rimAt(turn, d);
      puts(n, at.x + q.x, at.y - rise(turn) * onRim);
      setShape(n, 'side', 'side', -d);
      p.legs = k > 0 && k < 1 ? 'walk' : 'stand';
      p.stride = k * 26;
      n.rot = -d * 0.55 * Math.cos(turn) * Math.min(1, 5 * k, 5 * (1 - k));
      // (His hand goes down with each of them.)
      p.armR = p.armL = Math.max(...spokes.map(q => arc(part(t, q.at - 60, q.at + 120)))) > 0.3 ? 0.5 : 1.5;
      return;
    }
    stands(n, feet.n, home.n, at.x + far * hauls(far));
    setShape(n, t > SNAP && t < HIT ? 'stretch' : 'normal', 'front', -far);
    p.legs = 'stand';
    if (t < DOWN) {
      p[near] = 'hold';
      p.eyes = t > SNAP && t < HIT + 80 ? 'closed' : t < TOSS ? (far > 0 ? 'left' : 'right') : 'up';
      n.rot = far * (pulls() + (t < SNAP ? 0.015 * swell() * part(t, LAID + 260, SNAP) : 0));
      n.jump = s * (2.5 * arc(part(t, SNAP, HIT + 60)) + 2 * arc(part(t, TOSS, TOSS + 260)));
      return;
    }
    // He has known all along how that would end.
    n.jump = 0;
    if (!taken()) { p.eyes = t < UNDO ? 'wide' : 'center'; return; }
    p.variant = t > DOWN + 260 && t < UNDO + 60 ? 'peek' : null;
    p.eyes = t < UNDO ? (far > 0 ? 'left' : 'right') : 'center';
    p[away] = t > DOWN + 100 && t < UNDO ? 2.5 + 0.35 * Math.sin(t / 70) : 'side';
    p[near] = t >= UNDO && t < UNDONE ? 'hold' : 'side';
  }

  // ---------- the other one ----------
  function watches() {
    if (!there() || t >= HIT) return;
    const p = foe.pose, { k, q } = leapNow(), over = t >= LAY && t < LAID && Math.abs(m.x - foe.x) < half + 6 * s;
    // First it only looks. Then it ducks. Then it wants to get out, and there is wool in its way.
    const tries = [2150, 2360, 2640], to = far * Math.max(0, inner - wide(foe) - wide(m) + 3 * s);
    its.by(t < tries[1] ? to * part(t, tries[0], tries[1]) ** 2 : to * (1 - slide(t, tries[1], tries[2])));
    foe.jump = foe.s * (3 * arc(part(t, tries[1], tries[2])) + (room > high + 8 * s ? 4 : 1) * Math.max(0, ...[0, 1, 2].map(i => arc(part(t, LAID + 60 + 190 * i, LAID + 240 + 190 * i)))));
    setShape(foe, t > HIT - 70 || (over && k < 3 && q > 0.2 && q < 0.8) ? 'squash' : 'normal', 'front', side);
    foe.rotAround = 'feet';
    const scared = t >= tries[1];
    foe.rot = t >= tries[0] && t < tries[1] ? far * 0.16 * part(t, tries[0], tries[1]) : scared ? 0.025 * swell() : 0;
    Object.assign(p, { armL: scared ? 'up' : 'side', armR: scared ? 'up' : 'side',
      eyes: t < THROW ? 'center' : t < LAY || (over && k < 4) ? 'up' : t > LAID ? (t > SNAP ? 'wide' : Math.floor(t / 150) % 2 ? 'left' : 'right') : m.x < foe.x ? 'left' : 'right' });
  }
  function shuts() {
    landed = true;
    if (there()) its.by(0);
    const at = its.at();
    hit = { x: at.x, y: at.y };
    for (const o of targets) if (strike(o)) hits.push({ o, gen: o.gen });
    if (!taken() || !there()) return;
    // (As it turns, with all that wool round it, it needs as much room as it is across.)
    const { bw, bh, leg } = foe.shapes.normal, about = Math.hypot(bw / 2 + WOUND, bh / 2 + WOUND) + 1;
    tossed.high = clamp(at.y - roof - (leg + bh / 2 + about) * foe.s, 2 * foe.s, Math.max(32 * foe.s, 0.3 * room));
    tossed.turns = tossed.high > 0.6 * high;                         // (with no room for that it only rocks)
    tint = c => (c[0] !== '#' || c.length > 7 || t > HIT + 90 ? c : blendHex(c, ink.gold[1], 0.75));
  }
  const pops = [foe, m, n].some(o => o.evil);
  function falls() {
    if (!there() || !landed) return;
    const p = foe.pose, now = clockNow();
    if (!taken()) {                                                  // (It was quicker: down on the ground, and it has gone over it.)
      setShape(foe, t < HIT + 380 ? 'squash' : 'normal', 'front', side);
      Object.assign(foe, { rot: 0, jump: 0 });
      Object.assign(p, { armL: 'side', armR: 'side', eyes: t < HIT + 380 ? 'closed' : t < HIT + 900 ? 'up' : 'center' });
      return;
    }
    if (!foe.anchor && !foe.moving) return;
    const fly = part(t, TOSS, DOWN), again = part(t, DOWN, REST), size = foe.shapes.normal;
    foe.veil = dressed;
    foe.tint = t < DOWN ? tint : foe.tint === tint ? null : foe.tint;
    foe.moving = t < REST;
    foe.y = its.at().y - tossed.high * arc(fly) - 0.14 * tossed.high * arc(again);
    foe.jump = 0;
    Object.assign(p, { eyes: t < TOSS + 60 ? 'wide' : 'closed', armL: t < DOWN ? 'up' : 'side', armR: t < DOWN ? 'up' : 'side',
      legs: t < DOWN ? 'none' : 'stand', sit: t >= DOWN && !pops });
    if (t < TOSS) {
      // Pulled together from all sides.
      foe.shape = { bw: Math.max(4, size.bw - 4), bh: size.bh + 1, leg: 0 };
      foe.nextMorph = now + 60;
      foe.rot = 0.04 * swell();
    } else {
      setShape(foe, t > DOWN && t < DOWN + 110 ? 'squash' : 'normal', 'front', side);
      foe.rotAround = 'center';
      foe.rot = fly < 1 ? far * (tossed.turns ? 2 * TAU * easeOut(fly) : 0.3 * Math.sin(fly * TAU)) : far * 0.14 * arc(again);
    }
  }

  // ---------- what it has on ----------
  // First all of the web, wound round and round it with only its face to be seen, and under that a jumper, in all of Bobbin's colors with
  // Anansi's gold across its chest. The first comes off as it turns in the air, the other from below as Bobbin pulls at it.
  const before = foe.veil, face = eyeRows(foe).map(r => r + foe.shape.bh + foe.shape.leg), worn = { rig: null, key: '', layers: null };
  const winds = () => 1 - part(t, TOSS + 160, DOWN - 60);
  function dressed(rig) {
    const wound = winds(), undone = part(t, UNDO, UNDONE), rows = foe.shape.bh, key = `${round(wound * rows)} ${round(undone * rows)} ${rows}`;
    if (worn.rig === rig && worn.key === key) return worn.layers;
    const first = rig.top, hem = Math.min(rig.bottom, first + rows - 1), collar = first + clamp(face[1] + 1, 2, Math.max(2, rows - 4)), broad = Math.ceil(foe.shape.bw / 2);
    const last = hem - round(undone * (hem - collar + 1)), chest = collar + Math.max(1, round((hem - collar) * 0.45));
    const knit = (c, r) => (r === collar || r === hem ? ink.cream : r === chest && c & 1 ? ink.gold[0] : ink.socks[(r - collar + 7) % 8][0]);
    const layers = (wound === 1 ? [] : rig.layers ?? [{ px: rig.px }]).map(layer => {
      if (layer.px) return { ...layer, px: layer.px.map(q => (q[1] >= collar && q[1] <= last && q[0] >= -broad - 1 && q[0] <= broad ? [q[0], q[1], knit(q[0], q[1])] : q)) };
      const { limb } = layer;
      if (limb.kind !== 'arm' || undone > 0.5) return wound > 0.5 ? { px: [] } : layer;
      return wound > 0.5 ? { px: [] } : { ...layer, limb: { ...limb, px: limb.px.map(q => (q[1] < limb.n - 1 ? [q[0], q[1], q[1] === limb.n - 2 ? ink.cream : ink.socks[(q[1] + 2) % 8][0]] : q)) } };
    });
    if (wound > 0) {
      const px = [], from_ = hem - round(wound * rows) + 1, mid = (first + hem) / 2, tall = (hem - first + 1) / 2 + 0.3, side_ = broad + 0.3;
      const inside = (c, r) => Math.abs((c + 0.5) / side_) ** 3 + Math.abs((r - mid) / tall) ** 3 <= 1, looks = (c, r) => r >= first + face[0] && r <= first + face[1] && Math.abs(c + 0.5) < broad - 1;
      for (let r = from_; r <= hem; r++) for (let c = -broad; c < broad; c++) {
        if (!inside(c, r) || looks(c, r)) continue;
        const slant = (((r - first) * 2 + c + 32) % 9 + 9) % 9;
        px.push([c, r, slant === 0 ? ink.gold[0] : slant === 1 ? ink.gold[2] : ink.socks[(r - first) % 8][c > broad - 3 ? 2 : (c + r * 2) % 5 === 0 ? 1 : 0]]);
      }
      layers.push({ px }, { px: rig.px.filter(([c, r]) => r >= from_ && looks(c, r) && inside(c, r)) });
    }
    return Object.assign(worn, { rig, key, layers }).layers;
  }

  // The wool stands out all round it, the less of it is left the less.
  function ball() {
    const wound = landed && taken() && there() && foe.rig ? winds() : 0;
    if (wound < 0.3) return;
    const { ctx } = env, { rig, shape } = foe, k = foe.s, thick = Math.min(lerp(1, WOUND, wound), Math.max(0, (room - high) / k - 3)), mid = (rig.top + Math.min(rig.bottom, rig.top + shape.bh - 1) + 1) / 2, turns = (rig.top + rig.bottom + 1) / 2;
    const w = shape.bw / 2 + thick, tall = shape.bh / 2 + thick, rows = Math.ceil(tall);
    ctx.save();
    ctx.translate(round(foe.x), round(foe.y - foe.jump) + turns * k);
    ctx.rotate(foe.rot);
    for (let r = -rows; r < rows; r++) {
      const half_ = round(w * (1 - Math.min(1, Math.abs((r + 0.5) / tall)) ** 2.6) ** (1 / 2.6)), y = (r + mid - turns) * k;
      if (half_ < 1) continue;
      ctx.fillStyle = ink.socks[(r + 40) % 8][0];
      ctx.fillRect(-half_ * k, y, 2 * half_ * k, k + 1);             // (turned, there would be gaps between the rows)
      ctx.fillStyle = ink.socks[(r + 40) % 8][2];
      ctx.fillRect((half_ - 1) * k, y, k, k + 1);
      ctx.fillStyle = ink.gold[0];
      for (let c = -half_; c < half_; c++) if (((c + 2 * r) % 7 + 7) % 7 === 0) ctx.fillRect(c * k, y, k, k + 1);
    }
    ctx.restore();
  }

  // ---------- drawing ----------
  function dims() {
    const { ctx } = env, k = 0.9 * slide(t, 200, 1100) * (1 - part(t, HIT + 300, HIT + 800)), bands = 12, deep = its.at().y / bands;
    if (k <= 0) return;
    ctx.fillStyle = ink.night;
    for (let i = 0; i < bands; i++) {
      ctx.globalAlpha = k * (0.28 - 0.1 * i / bands);
      ctx.fillRect(0, round(deep * i), W, round(deep * (i + 1)) - round(deep * i));
    }
    ctx.globalAlpha = 1;
  }
  const around = (at, draw) => { const { ctx } = env; ctx.save(); ctx.translate(round(at.x), round(at.y)); draw(ctx); ctx.restore(); };
  function web() {
    if (t < THROW || t >= SNAP) return;
    const at = its.at(), { k, q } = leapNow(), bump = part(t, 2360, 2580), tense = part(t, LAID + 200, SNAP);
    const shake = { x: at.x + round(far * 3 * Math.sin(bump * 12) * (1 - bump) * (bump > 0 ? 1 : 0)) * h + (tense ? swell() * h * round(tense) : 0), y: at.y };
    if (laid[0].at <= t) { const pic = picture(); env.ctx.drawImage(pic, round(shake.x) - edge.l, round(shake.y) - edge.t, edge.w, edge.h); }
    around(shake, ctx => {
      if (t < OVER) {                                                // (out of his hand, wherever he still is)
        const own = handPoint(n, hand), end = rimAt(0), to = Math.PI * slide(t, THROW, OVER), off = { x: own.x - shake.x - end.x, y: own.y - shake.y - end.y };
        silk(ctx, trace(roundOf({ at: turn => { const q = rimAt(turn), k = (1 - turn / Math.PI) ** 3; return { x: q.x + off.x * k, y: q.y + off.y * k }; } }, to), h), h, ink.gold);
      }
      for (const spoke of spokes) if (t >= spoke.at && t < spoke.at + SHOT) silk(ctx, trace([spoke.tip, mix(spoke.tip, hub, part(t, spoke.at, spoke.at + SHOT))], h), h, ink.gold);
      if (t >= LAY && t < LAID && q > 0) wool(ctx, trace(roundOf(ways[k], Math.PI * q), s), s, ways[k].ink);
      glints(ctx);
    });
  }
  // Light runs along the silk, here and there.
  function glints(ctx) {
    const beat = Math.floor(t / 130);
    for (let i = 0; i < 9; i++) {
      const b = beat - i, spoke = spokes[Math.floor(hash(i, Math.floor((beat + i) / 3), 5) * spokes.length)], age = (t / 130 + i) % 3 / 3;
      if (t < spoke.at + SHOT) continue;
      const q = mix(spoke.tip, hub, 0.1 + 0.6 * hash(i, Math.floor((t / 130 + i) / 3), 8)), c = round(q.x / h), r = round(q.y / h), long = round(3 * arc(age));
      if (!long || b < 0) continue;
      ctx.beginPath();
      ctx.rect((c - long) * h, r * h, (2 * long + 2) * h, 2 * h);
      ctx.rect(c * h, (r - long) * h, 2 * h, (2 * long + 2) * h);
      ctx.fillStyle = ink.gold[1];
      ctx.fill();
    }
  }
  // All of it at once, in on whoever is in the middle: each round comes to lie across it.
  function snaps() {
    if (t < SNAP || t >= HIT) return;
    const e = part(t, SNAP, HIT) ** 2.2, at = its.at();
    around(at, ctx => {
      const across_ = (turn, d, k) => ({ x: d * Math.cos(turn) * half * 1.1, y: -high * (0.08 + 0.9 * k) });
      for (const { turn, tip } of spokes) silk(ctx, trace([mix(tip, { x: Math.sign(tip.x) * half * Math.abs(Math.cos(turn)), y: -high * (0.2 + 0.8 * rise(turn)) }, e), hub], h), h, ink.gold, true);
      ways.forEach((way, k) => wool(ctx, trace(roundOf({ at: turn => mix(way.at(turn), across_(turn, from(k), k / (LEAPS - 1)), e) }, Math.PI, 20), s), s, way.ink, true));
      silk(ctx, trace(roundOf({ at: turn => mix(rimAt(turn), { x: far * Math.cos(turn) * half * 1.15, y: -high * 1.05 * rise(turn) }, e) }, Math.PI, 20), h), h, ink.gold, true);
    });
  }
  // The ends they have hold of: three of them to the edge of the web, and then to what is left of it.
  const grip = () => ({ m: { x: m.x - side * 6 * s, y: m.y - m.jump - 4 * s }, n: handPoint(n, hand) });
  function ropes() {
    if (t < LAID + 60 || t > (landed && !taken() ? HIT - 1 : DOWN - 60)) return;
    const at = its.at(), own = grip(), e = part(t, SNAP, HIT) ** 2.2, { ctx } = env, loose = part(t, TOSS + 160, DOWN - 60);
    for (const [who, d] of [['m', side], ['n', far]]) {
      const many = t < HIT ? [0.02, 0.1, 0.19] : [0.1];
      many.forEach((turn, i) => {
        const q = rimAt(Math.PI * turn, d), on = t < HIT ? mix(q, { x: d * half, y: -high * 0.5 }, e) : { x: foe.x - at.x + d * half * (taken() ? 0.7 : 0), y: foe.y - at.y - high * 0.5 };
        const to = { x: at.x + on.x, y: at.y + on.y }, a = own[who], sag = loose ? 10 * s * loose : 0, mid = { x: (a.x + to.x) / 2, y: (a.y + to.y) / 2 + sag + (loose ? 4 * s * Math.sin(t / 30) * loose : 0) };
        const points = sag ? [a, mix(a, mid, 0.5), mid, mix(mid, to, 0.5), to] : [a, to];
        ctx.globalAlpha = 1 - part(t, DOWN - 220, DOWN - 60);
        if (who === 'n') silk(ctx, trace(points, h), h, ink.gold);
        else wool(ctx, trace(points, s), s, ink.socks[[0, 3, 5][i]]);
      });
    }
    ctx.globalAlpha = 1;
  }
  // Rows of something round on the ground, in squares of u: as wide as (X, Y), with nothing in it up to (x, y).
  function dome(u, X, Y, x, y, color) {
    const { ctx } = env;
    ctx.beginPath();
    for (let r = 0; (r + 0.5) * u < Y; r++) {
      const outer = round(X * Math.sqrt(1 - ((r + 0.5) * u / Y) ** 2) / u), hole = y > 0 && (r + 0.5) * u < y ? round(x * Math.sqrt(1 - ((r + 0.5) * u / y) ** 2) / u) : 0;
      if (hole >= outer) continue;
      if (!hole) ctx.rect(-outer * u, -(r + 1) * u, 2 * outer * u, u);
      else { ctx.rect(-outer * u, -(r + 1) * u, (outer - hole) * u, u); ctx.rect(hole * u, -(r + 1) * u, (outer - hole) * u, u); }
    }
    ctx.fillStyle = color;
    ctx.fill();
  }
  // What was in all those threads goes out again the moment they meet: every color, and the spokes through it. (When they have got hold of somebody.)
  function bursts() {
    const e = t - HIT;
    if (e < 0 || e > 620) return;
    if (!taken()) return;
    const { ctx } = env, out = 0.3 + 0.7 * easeOut(part(e, 0, 300)), gone = 1 - part(e, 260, 620);
    const X = out * Math.min(1.3 * Math.max(R[1], R[-1]), W / 2), Y = out * Math.min(1.3 * Ry, room), u = Math.max(s, round(Math.max(X, Y) / 60)), band = lerp(5, 2.2, part(e, 0, 420)) * s;
    around(hit, () => {
      ctx.globalAlpha = gone;
      for (let i = 0; i < 8; i++) { const a = i * band, b = a + band; if (Y > a && X > a) dome(u, X - a, Y - a, X - b, Y - b, ink.socks[i][0]); }
      ctx.globalAlpha = 0.9 * (1 - part(e, 60, 300));
      dome(u, 26 * s * out, Math.min(26 * s * out, room), 0, 0, ink.gold[1]);
      ctx.globalAlpha = gone;
      for (let i = 0; i < SPOKES + 1; i++) {
        const turn = Math.PI * (i + 0.5) / (SPOKES + 1), long = i % 2 ? 1.02 : 0.84, near_ = Math.max(0.14 * X, 0.9 * high), cells = trace([{ x: Math.cos(turn) * near_, y: -Math.sin(turn) * near_ }, { x: Math.cos(turn) * X * long, y: -Math.sin(turn) * Y * long }], u);
        const cut = k => Math.floor(cells.length * k);
        stroke(ctx, cells.slice(0, cut(0.6)), u, ink.amber, 3, -1, 0);
        stroke(ctx, cells, u, ink.gold[0], 1);
        stroke(ctx, cells.slice(0, cut(0.75)), u, ink.gold[0], 2);
        stroke(ctx, cells.slice(0, cut(0.5)), u, ink.gold[1], 1);
      }
    });
    ctx.globalAlpha = 1;
  }
  // Ends of wool and crumbs of gold.
  function fluff() {
    const e = (t - HIT) / 1000;
    if (e < 0 || e > 1) return;
    const { ctx } = env, full = taken() ? 1 : 0.3, y0 = hit.y - high * (taken() ? 0.5 : 1.4);
    for (let i = 0; i < 34 * full; i++) {
      const a = Math.PI * hash(i, 1, 3), v = (40 + 75 * hash(i, 2, 3)) * s * full, x = hit.x + Math.cos(a) * v * e * 1.3, y = y0 - Math.sin(a) * v * e * 1.3 + 85 * s * e * e;
      if (y > hit.y - (taken() ? s : high + 2 * s) || y < roof) continue;
      const [c] = i % 4 ? ink.socks[i % 8] : ink.gold, size = i % 4 ? 2 * s : s;
      ctx.globalAlpha = 1 - part(e, 0.55, 1);
      ctx.fillStyle = c;
      ctx.fillRect(round(x), round(y), size, size);
      if (i % 4) ctx.fillRect(round(x + (i % 2 ? 2 : -1) * s), round(y + s), s, s);
    }
    ctx.globalAlpha = 1;
  }
  // And over to whoever has looked on and was hit as well: a strand of wool round the middle.
  function loops() {
    const e = t - HIT, { ctx } = env;
    if (e < 0 || e > 520) return;
    hits.forEach(({ o, gen }, i) => {
      if (o === foe || o.gen !== gen || o.held) return;
      const from_ = { x: hit.x, y: hit.y - high / 2 }, tall = (o.shape.bh + o.shape.leg) * o.s, to = { x: o.x, y: o.y - o.jump - tall * 0.5 }, k = easeOut(part(e, 0, 120)), w = o.shape.bw / 2 * o.s + s;
      ctx.globalAlpha = 1 - part(e, 320, 520);
      wool(ctx, trace([from_, mix(from_, to, k)], s), s, ink.socks[(i * 3) % 8]);
      if (k === 1) for (const up_ of [-3, 0, 3]) wool(ctx, trace([{ x: to.x - w, y: to.y + up_ * s }, { x: to.x + w, y: to.y + (up_ + 1) * s }], s), s, ink.socks[(i * 3 + up_ + 3) % 8]);
    });
    ctx.globalAlpha = 1;
  }
  // And a hat to go with it, with a bobble. It comes down a moment after the one it is for.
  const hat = wearsHats(foe) && headFree(foe) && foe.outfit.head === 'none' && room > high + 10 * foe.s ? hatPx(m) : [];
  function hats() {
    if (!taken() || t < DOWN + 40 || t >= UNDONE || !there() || !foe.rig) return;
    const on = crownOf(foe), k = part(t, DOWN + 40, REST + 120), u = part(t, UNDO, UNDONE), free = Math.min(26 * foe.s, room - high - 8 * foe.s);
    blit(hat.filter(([, r]) => r >= 8 * u - 7), round(on.x), round(k < 1 ? its.at().y - high - free * (1 - k * k) : on.y), foe.s, 0, null);
  }
  // The wool goes back onto its ball, and the gold to whom that belongs. (When it was all for nothing, the ball is what's left of it.)
  function reels() {
    const { ctx } = env, u = part(t, UNDO, UNDONE), r = 3.6 * (taken() ? u : 1) * (1 - part(t, END - 140, END)), x = m.x - side * 13 * s;
    if (!taken()) {
      if (t < HIT || r < 1) return;
      const k = part(t, HIT, HIT + 620), high_ = Math.min(high + 12 * s, room - 5 * s), by = high_ < high + 7 * s ? half + 6 * s : 0, q = { x: lerp(hit.x + side * by, x, k), y: lerp(hit.y - high_, m.y - r * s, k * k) }, slack = part(t, HIT, HIT + 340);
      if (k < 1) wool(ctx, trace([q, grip().m], s), s, ink.socks[0]);
      if (slack < 1) {                                               // (His end of it comes down with nothing on it.)
        const a = grip().n, end = { x: lerp(hit.x + far * (half + 3 * s), a.x, 0.5 * slack), y: lerp(hit.y - high_, m.y - s, slack ** 2) };
        silk(ctx, trace([a, { x: (a.x + end.x) / 2, y: lerp((a.y + end.y) / 2, m.y - s, slack) }, end], h), h, ink.gold);
      }
      drawBall(m, q.x, q.y, r, k * 9 * side, s);
      return;
    }
    if (u <= 0) return;
    const on = { x: foe.x + side * foe.shape.bw / 2 * foe.s, y: foe.y - 3 * foe.s }, chest = { x: foe.x + far * foe.shape.bw / 2 * foe.s, y: on.y };
    if (u < 1) {
      wool(ctx, trace([on, { x: lerp(on.x, x, 0.5), y: m.y - 2 * s }, { x, y: m.y - 2 * s }], s), s, ink.socks[Math.floor(u * 15.9) % 8]);
      silk(ctx, trace([chest, { x: lerp(chest.x, n.x, 0.5), y: n.y - 2 * s }, handPoint(n, hand)], h), h, ink.gold);
    }
    if (r >= 1) drawBall(m, x, m.y - r * s, r, u * 9 * side, s);
  }

  const ok = () => isCurrent(g) && isCurrent(gF);
  const scene = { kind: 'greatweb', owner: m, aboveFloor: true, get t() { return t; },
    draw() { if (!ok()) return; dims(); web(); bursts(); ball(); },
    drawFront() { if (!ok()) return; snaps(); ropes(); loops(); fluff(); hats(); reels(); } };
  props.add(scene);
  try {
    await animate(END, g, k => {
      still(gF);
      t = k * END;
      leaps();
      spins();
      watches();
      if (t >= HIT && !landed) shuts();
      falls();
    });
    over = true;
  } finally {
    forget();
    props.delete(scene);
    if (foe.veil === dressed) foe.veil = before;
    if (tint && foe.tint === tint) foe.tint = null;
    for (const [o, gen] of runs) if (o.gen === gen) o.jump = 0;       // (a hop just begun: too little for anybody else to see to)
    // (Broken off up in the air, over the other one or over each other: each of them comes down in a place of his own.)
    if (!over) for (const two of [[m, foe], [n, foe], [m, n]]) comeDownApart(...two);
  }
}

export default { label: 'The great web', together: { stand: 'across', thrown: true, play } };
