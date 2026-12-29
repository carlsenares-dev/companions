// The covers of blocks round two beds as something that is really there, for the one duel they are built in: nobody goes through them, one can stand on
// top of them, and whoever's block goes from under its feet falls. The duel (engine/fights.js) asks it as D.ground, as long as there is one, how far
// somebody can go (free), what is under a place (ledges), and in every frame, once everybody has moved, whether they are where they can be (keeps).
// Nobody else on the screen knows of any of this: nobody lands up there, and it is in no list of surfaces. Not an ability itself.
//
// Heights here are screen pixels over the surface it all stands on (`base`), up is more, and `up` of somebody is where its feet are. A body is as wide as it is
// with its arms (wide) and as high as it stands; what it stands on is what is under its middle.

import { clockNow } from '../clock.js';
import { arrive, pulse } from '../companion.js';
import { env, clamp, tick } from '../core.js';
import { props } from '../stage.js';
import { BED, BLOCK, inFrontOfBed, makeCover } from './playercover.js';
import { PIECES, drawCover, drawLongBed, drawPieces } from './playerbaseparts.js';
import { getsUp } from './playersewing.js';

const FALLS = 300, FLIES = 420;         // how quickly somebody falls (its pixels a second, every second), as in the duel; and what is thrown or leaps
const EDGE = 0.5;                       // screen pixels that don't count
const SLIDES = 1.25;                    // how far it slides out beside a block it is partly in, off the edge of one or in a hole, its pixels a frame
const TAU = 2 * Math.PI;

export const wide = me => (me.shapes.normal.bw / 2 + 2) * me.s;
const tall = me => (me.shapes.normal.bh + me.shapes.normal.leg) * me.s;

export function makeGround(D, base) {
  const stacks = [], rows = new Map(), was = new Map(), falls = new Map();
  let over = false, count = 0;
  const under = () => base.geom(), feet = (me, q = under()) => q.y - me.y + me.jump;

  // ---------- what stands there ----------
  // All that is solid now: { l, r, b, t, of (whose stack), at }, l and r on screen.
  function boxes(q = under()) {
    if (!q || over) return [];
    return stacks.flatMap(p => {
      const x = q.x1 + p.at;
      p.solid ??= [...p.it.columns.flatMap(at => Array.from({ length: p.it.room + 1 }, (_, up) => up).filter(up => p.it.solid(at, up)).map(up => [(at - 1) * BLOCK, at * BLOCK, up * BLOCK, (up + 1) * BLOCK])),
        ...(p.it.bed ? [[-BED.long / 2, BED.long / 2, 0, BED.high]] : [])];
      return p.solid.map(([l, r, b, t]) => ({ l: x + l * p.s, r: x + r * p.s, b: (b + p.lift) * p.s, t: (t + p.lift) * p.s, of: p }));
    });
  }
  // A stack of blocks on it, the middle of it `at` screen pixels from where the surface begins, s screen pixels to one of its own: a cover, or anything else with
  // columns (numbers from left to right; column 1 begins in the middle), room (how high it can be: up 0 to room) and solid(at, up); its frame(now) comes with every
  // keeps. Gives what takes it away again.
  // When something of it has changed: changed().
  function adds(it, { at, s, lift = 0 }) {
    const p = { it, at, s, lift, solid: null, rows: [] }, n = ++count, heights = [...(it.bed !== undefined ? [BED.high] : []), ...Array.from({ length: it.room + 1 }, (_, up) => (up + 1) * BLOCK + lift)];
    // (A ledge for each height, as wide as all of it: where somebody can stand on it says holds.)
    for (const high of heights) {
      const row = { id: `${base.id}:${n}:${high}`, ownerId: base.ownerId, kind: 'edge', geom() {
        const q = !over && stacks.includes(p) && under();
        return q ? { ...q, x1: q.x1 + p.at + (it.columns[0] - 1) * BLOCK * s, x2: q.x1 + p.at + it.columns.at(-1) * BLOCK * s, y: q.y - high * s } : null;
      } };
      rows.set(row, { p, high: high * s }); p.rows.push(row);
    }
    stacks.push(p);
    changed();
    return () => {
      if (!stacks.includes(p)) return;
      p.gone = true;
      changed();
      stacks.splice(stacks.indexOf(p), 1);
      for (const row of p.rows) rows.delete(row);
      // (Also whoever is on the move along it: nobody is left on a ledge that is nowhere.)
      for (const me of D.fighters) if (p.rows.includes(me.anchor?.ledge)) loses(me);
    };
  }
  // The box of that stack one stands on at that height and place, if there is one.
  const holds = (ledge, x, all = boxes()) => { const row = rows.get(ledge); return row && !row.p.gone ? all.find(b => b.of === row.p && Math.abs(b.t - row.high) < EDGE && x >= b.l - EDGE && x <= b.r + EDGE) : null; };
  // Something has changed: whoever has nothing under its feet any more falls, from this moment on.
  function changed() {
    for (const p of stacks) p.solid = null;
    for (const me of D.fighters) if (me.anchor && !me.moving && rows.has(me.anchor.ledge) && !holds(me.anchor.ledge, me.x)) loses(me);
  }

  // ---------- on it ----------
  // Off what it stands on, where its feet are seen. What it was doing ends.
  function loses(me) {
    const f = D.f.get(me);
    Object.assign(me, { y: me.y - me.jump, jump: 0, bob: 0, anchor: null, dest: null, moving: true });
    // A block can go beneath a body still taking shape. Let it fall
    // without starting the trip home a second time.
    if (f?.act && !D.parts?.beds?.away?.(me)) f.act.cut = true;
    // (One that sat there, beaten, is on its legs again as it falls: they would reach into what it comes down on.)
    if (me.pose.sit) { getsUp(me); me.pose.eyes = 'closed'; }
    falls.set(me, { v: 0, t: clockNow() });
  }
  // How far somebody at x can go along a ledge, both ways: up to what is solid between its feet and its head, and up there to where nothing is under its
  // middle any more. null: that ledge is none of this.
  function free(me, ledge, x = me.x) {
    const row = rows.get(ledge);
    if (over || !row && ledge?.id !== base.id) return null;
    const all = boxes(), high = row?.high ?? 0, w = wide(me);
    let lo = -Infinity, hi = Infinity;
    for (const b of all) if (b.t > high + EDGE && b.b < high + tall(me) - EDGE) { if ((b.l + b.r) / 2 >= x) hi = Math.min(hi, b.l - w); else lo = Math.max(lo, b.r + w); }
    if (row) {
      const tops = all.filter(b => b.of === row.p && Math.abs(b.t - high) < EDGE).sort((a, b) => a.l - b.l), off = b => Math.max(b.l - x, x - b.r, 0);
      const mine = tops.reduce((best, b) => (!best || off(b) < off(best) ? b : best), null);
      if (!mine) return null;
      let [l, r] = [mine.l, mine.r];
      for (const b of tops) if (b.l <= r + EDGE && b.r > r) r = b.r;
      for (const b of [...tops].reverse()) if (b.r >= l - EDGE && b.l < l) l = b.l;
      [lo, hi] = [Math.max(lo, l), Math.min(hi, r)];
    }
    // (In a hole that is narrower than it is, it stands in the middle.)
    return lo <= hi ? { lo, hi, up: !!row } : { lo: (lo + hi) / 2, hi: (lo + hi) / 2, up: !!row };
  }
  // For the duel, which knows how far it goes there without any of this (lo to hi).
  function within(me, ledge, lo, hi) {
    const o = free(me, ledge);
    return !o ? [lo, hi] : o.up ? [o.lo, o.hi] : [Math.max(lo, o.lo), Math.min(hi, o.hi)];
  }
  // What one can land on at x, for surfaceBelow (world.js); undefined beside the surface: there it's the screen's own.
  function ledges(x) {
    const q = under();
    return over || !q || x < q.x1 || x > q.x2 ? undefined : [base, ...[...rows.keys()].filter(row => holds(row, x))];
  }
  // The highest there is to stand on at x: { ledge, high }.
  function top(x) {
    let best = { ledge: base, high: 0 };
    const all = boxes();
    for (const [ledge, { high }] of rows) if (high > best.high && holds(ledge, x, all)) best = { ledge, high };
    return best;
  }
  const spotOn = (ledge, x) => ({ ledge, dx: x - ledge.geom().x1, rest: 'stand' });
  // Somebody is put at x all at once, on the highest there (out of its bed, say), clear of what is higher beside that: not the way there from where it was.
  function puts(me, x, { ledge } = top(x)) {
    const room = free(me, ledge, x);
    falls.delete(me);
    arrive(me, spotOn(ledge, room ? clamp(x, room.lo, room.hi) : x));
    was.set(me, { dx: me.x - under().x1, up: feet(me), jump: me.jump });
  }

  // ---------- on the way ----------
  // From one place (x, up: where its feet are) to another, no further than there is room: as if it went there bit by bit, across, then up or down.
  // Gives where it gets to, and what it has run into: side (-1 or 1: a face to its left or right), on (a box it has come down on, or FLAT: the surface
  // itself), head.
  const FLAT = { t: 0 };
  function goes(me, from, to, all = boxes(), q = under(), slides = SLIDES * me.s) {
    const w = wide(me), h = tall(me), n = Math.max(1, Math.ceil(Math.max(Math.abs(to.x - from.x), Math.abs(to.up - from.up)) / (BLOCK * me.s / 3)));
    const dx = (to.x - from.x) / n;
    let { x, up } = from, side = 0, on = null, head = false;
    const beside = (b, low = up) => b.t > low + EDGE && b.b < low + h - EDGE;
    for (let i = 1; i <= n; i++) {
      if (!side) {
        let l = -Infinity, r = Infinity;
        for (const b of all) if (beside(b)) { if ((b.l + b.r) / 2 >= x) r = Math.min(r, b.l - w); else l = Math.max(l, b.r + w); }
        // (Between two faces that are closer together than it is wide: in the middle of them.)
        if (l > r) l = r = (l + r) / 2;
        const goal = clamp(x, l, r), out = goal - x;
        if (Math.abs(out) > EDGE) {
          const by = Math.min(Math.abs(out), Math.max(slides, dx * Math.sign(out)));
          slides = Math.max(0, slides - by);
          x += Math.sign(out) * by;
        } else {
          x = clamp(x + dx, l, r);
          if (Math.abs(goal + dx - x) > EDGE) side = Math.sign(dx);
        }
      }
      if (on || head) continue;
      const next = from.up + (to.up - from.up) * i / n;
      if (next < up) {
        const floor = all.filter(b => b.t <= up + EDGE && b.t > next && x >= b.l - EDGE && x <= b.r + EDGE).sort((a, b) => b.t - a.t)[0] ?? (up >= -EDGE && next < 0 && x >= q.x1 && x <= q.x2 ? FLAT : null);
        if (floor) { on = floor; up = floor.t; } else up = next;
      } else if (next > up) {
        // (Not what goes on over a face it is right beside, of which it laps over a little where there is less room than it is wide.)
        let l = x - w, r = x + w;
        for (const b of all) if (beside(b)) { if ((b.l + b.r) / 2 >= x) r = Math.min(r, b.l); else l = Math.max(l, b.r); }
        const roof = all.filter(b => b.b >= up + h - EDGE && b.b < next + h && r > b.l + EDGE && l < b.r - EDGE).sort((a, b) => a.b - b.b)[0];
        if (roof) { head = true; up = roof.b - h; } else up = next;
      }
    }
    return { x, up, side, on, head };
  }
  // How far up it is from there to the first place over it that it isn't in a block at.
  function lifts(me, { x, up }, all) {
    let to = up;
    for (const b of all.filter(o => x > o.l && x < o.r).sort((a, b) => a.b - b.b)) if (b.t > to + EDGE && b.b < to + tall(me) - EDGE) to = b.t;
    return to - up;
  }
  const rowOf = box => [...rows].find(([, row]) => row.p === box.of && Math.abs(row.high - box.t) < EDGE)?.[0];
  // In every frame, once everybody has moved: nobody is where a block is, nor has it come through one. (A big attack has the screen to itself.)
  function keeps(now) {
    const q = under();
    if (over) return;
    for (const { it } of stacks) it.frame?.(now);
    if (!q) return;
    if (D.ultra?.on) { was.clear(); falls.clear(); return; }
    const all = boxes(q);
    for (const me of D.fighters) {
      const last = was.get(me), f = D.f.get(me);
      if (me.alpha < 0.5 || me.held || me.atHome || !Number.isFinite(me.x)) { was.delete(me); falls.delete(me); continue; }
      // (What was done to its jump in the frame before counts only when something has moved it since.)
      if (last && me.jump === last.jump && last.meant !== undefined) me.jump = last.meant;
      const falling = falls.get(me);
      if (falling) {
        if (me.anchor || me.dest) falls.delete(me); else {
          const dt = clamp((now - falling.t) / 1000, 0, 0.05) || 1 / 60;
          falling.v += FALLS * me.s * dt; falling.t = now;
          me.y += falling.v * dt;
        }
      }
      // (One that has just come from nowhere is where there is room right away: on top of what is there, clear of what is beside that.)
      const is = { x: me.x, up: feet(me, q) }, from = last ? { x: q.x1 + last.dx, up: last.up } : { x: is.x, up: is.up + lifts(me, is, all) };
      const at = goes(me, from, last ? is : from, all, q, last ? undefined : Infinity), meant = me.jump;
      if (Math.abs(at.x - me.x) > 0.01) {
        me.x = at.x;
        if (me.anchor?.dx !== undefined && !me.moving) { const g = me.anchor.ledge.geom(); if (g) me.anchor = { ...me.anchor, dx: at.x - g.x1 }; }
      }
      // (Come down on a block for good, it stands on that from now on, not on what is under it all.)
      if (at.on?.of && me.anchor && !me.moving && !f?.heldBy && me.jump < EDGE) { me.anchor = spotOn(rowOf(at.on), at.x); Object.assign(me, { y: q.y - at.up, jump: 0 }); }
      else if (Math.abs(at.up - is.up) > 0.01) { if (falling && falls.has(me)) { me.y += is.up - at.up; falling.v = 0; } else me.jump += at.up - is.up; }
      if (me.anchor && !me.moving && rows.has(me.anchor.ledge) && !holds(me.anchor.ledge, me.x, all) && !f?.heldBy) loses(me);
      was.set(me, { dx: me.x - q.x1, up: feet(me, q), jump: me.jump, meant: me.jump === meant ? undefined : meant });
    }
  }

  // One frame (dt, seconds) of somebody in the air. b: how it moves, { vx, vy }, its pixels at screen size a second, up is more; up: it goes on up along a face it runs
  // into and then over its edge, else that stops it. Gives where it has come down, { ledge, x, high }, and stands there; null as long as it is up. b.side says
  // which face it has run into, b.off that it is past the end of the surface and lower than that already: then it goes on falling.
  function glides(me, b, dt) {
    const q = under(), U = env.S;
    if (!q) { b.off = true; return null; }
    const from = { x: me.x, up: feet(me, q) }, to = goes(me, from, { x: from.x + b.vx * U * dt, up: from.up + b.vy * U * dt - FLIES * U * dt * dt / 2 }, boxes(q), q);
    b.vy -= FLIES * dt;
    if (to.side) { b.side ||= to.side; if (!b.up) b.vx = 0; }
    if (to.head) b.vy = Math.min(b.vy, 0);
    falls.delete(me);
    Object.assign(me, { x: to.x, y: q.y - to.up, jump: 0, bob: 0, anchor: null, dest: null, moving: true });
    was.set(me, { dx: me.x - q.x1, up: to.up, jump: 0 });
    if (to.on) {
      b.off = false;
      const ledge = to.on.of ? rowOf(to.on) : base;
      arrive(me, spotOn(ledge, to.x));
      return { ledge, x: to.x, high: to.up };
    }
    if (to.up < -2 * U) b.off = true;
    return null;
  }
  // Through the air: thrown, or in a leap; turns: so many times round until it is down (in `ms`, where that is known). It comes down on whatever is there:
  // { ledge, x, high, side }. Beside the surface it goes on falling: null, and the duel takes it down from there.
  async function flies(g, { vx, vy, turns = 0, ms = null, up = false, each = null }) {
    const { me } = g, way = Math.sign(vx) || 1, long = ms ?? 2000 * vy / FLIES, t0 = clockNow(), b = { vx, vy, up, side: 0, off: false };
    let last = t0;
    Object.assign(me, { y: me.y - me.jump, jump: 0, bob: 0, anchor: null, dest: null, moving: true, rotAround: 'center' });
    falls.delete(me);
    try {
      for (;;) {
        await tick(g);
        const now = clockNow(), down = glides(me, b, Math.min(0.05, (now - last) / 1000));
        last = now;
        if (!down) me.rot = way * TAU * turns * Math.min(1, (now - t0) / long);
        each?.(me, now - t0);
        if (down) { pulse(me, 'squash'); return { ...down, side: b.side }; }
        if (b.off) return null;
      }
    } finally { Object.assign(me, { rot: 0, rotAround: 'feet' }); }
  }
  // How somebody leaps to x on screen: { vx, vy, ms, up } for flies, or null when it can't get there. high: what it wants to stand on there (left out: the highest
  // there is); over: so many of its pixels it goes above that and above where it is. It tries it out: higher, or quicker across, where it would not get there.
  function leap(me, x, { high = top(x).high, over: clear = 6 } = {}) {
    const U = env.S, G = FLIES * U, q = under(), from = { x: me.x, up: feet(me, q) }, all = boxes(q), ledge = [...rows].find(([row, { high: h }]) => h === high && holds(row, x, all))?.[0] ?? base, room = free(me, ledge, x);
    // (Beside something higher it stands a bit off from that.)
    const goal = clamp(x, room.lo, room.hi);
    for (let more = clear; more <= clear + 24; more += 4) {
      const vy = Math.sqrt(2 * G * (Math.max(0, high - from.up) + more * U)), t = vy / G + Math.sqrt(2 * (from.up + vy * vy / (2 * G) - high) / G);
      for (let quick = 1; quick < 3; quick *= 1.08) {
        const vx = (goal - from.x) / t * quick;
        let at = from, v = vy;
        for (let k = 0; k < t * 60 + 4; k++) {
          const to = goes(me, at, { x: at.x + vx / 60, up: at.up + v / 60 - G / 7200 }, all, q);
          v -= G / 60;
          if (to.head || to.side && v < 0) break;
          at = to;
          if (to.on) { if (Math.abs(to.up - high) < 1 && Math.abs(to.x - goal) < 3 * U) return { vx: vx / U, vy: vy / U, ms: t * 1000, up: true }; break; }
        }
      }
    }
    return null;
  }
  const leaps = async (g, x, how) => { const v = leap(g.me, x, how); return v && await flies(g, { ...v, ...how }); };
  // To a place on it: up from block to block, down in one leap, and along what it stands on at the end that is for whoever asks. False: it doesn't get there.
  async function climbs(g, x, how) {
    const { me } = g;
    for (let k = 0; k < 8; k++) {
      const here = feet(me), all = boxes(), way = Math.sign(x - me.x), higher = all.filter(b => b.t > here + EDGE && (way > 0 ? b.r > me.x && b.l < x : b.l < me.x && b.r > x)).sort((a, b) => way * (a.l - b.l) || b.t - a.t)[0];
      if (!higher && Math.abs(top(x).high - here) < EDGE) return true;
      if (!await leaps(g, higher ? (higher.l + higher.r) / 2 : x, how)) return false;
    }
    return false;
  }
  // Whether that is what all of it stands on, or something of it.
  const has = ledge => !over && !!ledge && (ledge.id === base.id || rows.has(ledge));

  // ---------- where nothing may be put, and what is in between ----------
  // Whether one of the two is in that place of a stack: where it was drawn last, or where whatever moves it has put it since.
  function taken(p, at, up) {
    const q = under();
    if (!q) return true;
    const l = q.x1 + p.at + (at - 1) * BLOCK * p.s, r = l + BLOCK * p.s, b = up * BLOCK * p.s, t = b + BLOCK * p.s;
    return D.fighters.some(me => {
      const w = me.shapes.normal.bw / 2 * me.s, last = was.get(me);
      return me.alpha >= 0.5 && [{ x: me.x, up: feet(me, q) }, ...(last ? [{ x: q.x1 + last.dx, up: last.up }] : [])].some(({ x, up: low }) => x + w > l + EDGE && x - w < r - EDGE && low < t - EDGE && low + tall(me) > b + EDGE);
    });
  }
  // Whether something solid is between two points of the screen: a blow doesn't go through it.
  function between(a, b) {
    const q = under(), n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (2 * env.S))), all = boxes(q);
    for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, up = q.y - (a.y + (b.y - a.y) * i / n); if (all.some(o => x > o.l && x < o.r && up > o.b && up < o.t)) return true; }
    return false;
  }

  // ---------- a cover ----------
  // One for me's bed, its middle `at` screen pixels from where the surface begins: the cover with its rules (makeCover in playercover.js), nothing of it built yet, and
  // the thing on the screen that draws it (cover.prop), with the bed in it and what flies off it. dir: where the other one comes from, 1 the right, -1 the left.
  // bed: draws the bed, or what is left of it (cover.bed says which). changed(how, blocks, now, from): told after this has seen to it.
  function raises(me, { at, dir, kind, room = 2, cloth = null, bed = null, changed: tells = null }) {
    const { s } = me, pieces = [], place = { it: null, at, s };
    const cover = makeCover(kind, { room, dir, taken: b => taken(place, b.at, b.up), changed(how, blocks, now, from) {
      if (['mined', 'blown', 'burnt'].includes(how)) for (const b of blocks) pieces.push({ b: { ...b }, how, from, now, toward: cover.bed && inFrontOfBed(b) ? dir : 0 });
      changed();
      tells?.(how, blocks, now, from);
    } });
    const drawsBed = bed ?? ((...how) => { if (cover.bed) drawLongBed(...how); });
    const where = () => { const q = under(); if (q) Object.assign(prop, { x: q.x1 + at, y: q.y }); return !!q; };
    const prop = cover.prop = { kind: 'playercover', owner: null, me, ledge: base, dx: at, x: 0, y: 0, cover, draw(now) {
      if (where()) drawCover(me, prop.x, prop.y, s, cover, { dir, cloth, bed: drawsBed, now });
    }, drawFront(now) {
      while (pieces[0] && now - pieces[0].now >= PIECES) pieces.shift();
      for (const p of pieces) drawPieces(me, prop.x, prop.y, s, p.b, now - p.now, { how: p.how, from: p.from, toward: p.toward, cloth });
    } };
    where();
    const off = adds(cover, { at, s });
    props.add(prop);
    cover.leaves = () => { off(); props.delete(prop); };
    return cover;
  }

  const ground = { base, adds, raises, changed, free, within, ledges, top, spotOn, puts, has, keeps, glides, flies, leap, leaps, climbs, between, boxes, feet, loses,
    // It is over, however: nobody is left standing on something that is gone. As often as it is asked for.
    ends() {
      if (over) return;
      for (const me of D.fighters) if (rows.has(me.anchor?.ledge)) Object.assign(me, { y: me.y - me.jump, jump: 0, bob: 0, anchor: null, dest: null, moving: true });
      over = true;
      D.apart = apart;
      if (D.ground === ground) D.ground = null;
    } };
  // (Once the two have been kept out of each other: that is where the duel asks every frame.)
  const { apart } = D;
  if (apart) D.apart = now => {
    apart(now);
    keeps(now);
    // (Where they were last seen, as the duel has it: with that.)
    if (D.result || D.live() || D.ultra?.on) for (const f of D.f.values()) if (f.feet < Infinity) Object.assign(f, { x: f.me.x, feet: f.me.y - f.me.jump + f.me.bob });
  };
  return ground;
}
