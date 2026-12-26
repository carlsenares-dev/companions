// A snowman of the person's own: a snowball that they let go of on lying snow stays there, another one that is set on it, or thrown softly onto it, stays on that, and a third on top. With two
// it comes to life: it gets a face, buttons and arms (stacklook.js), and looks where the pointer goes (gaze.js). The uppermost ball can be taken off again, and without it they are only balls.
//
// They are snowmen among the others (snowman.js: how they stand, melt, are hit and fall), only that those have a `stack` instead of a look:
//
//   stack    from the lowest up: { r, angle, off, snow, comes }: how large it is (as if nothing had melted), how far it has turned, how many units beside the one below it sits, what is in it, and
//            while it still comes to its place, how far from that it is and how fast ({ x, y, vy, from, at })
//   woke     since when it has a face, or null; set: when the last ball came or went; left: where the person let go of the uppermost one
//   (Its lowest ball has a `seed` besides, and `waited` and `had`: parents.js.)
//   gives    something came down on ball `i`, `by` that much: it gives, and those under it; leant: so many pixels the ball in the hand presses down on the uppermost one
//
// The ball in the hand and in the air is ball.js's. That one asks here: where would this one sit (draws), does it stay here (meets), what does it slide off, does it lie down here (lays).
// The numbers are `stack` in snow.js.
import { env, clamp, hash, rand, pick } from '../core.js';
import { clockNow } from '../clock.js';
import { idleIsHeld } from '../companion.js';
import * as world from '../world.js';
import * as fx from '../particles.js';
import { SNOW } from '../abilities/snowball.js';
import { DRESS } from './manlook.js';
import { boxesOn, drawnRadius } from './balllook.js';
import { faceAhead } from './gaze.js';
import { createStackLook } from './stacklook.js';
import { createGifts } from './gift.js';
import { createHandRoom } from './handroom.js';
import { awayFrom, besideOver, isFree } from './room.js';

const FLOOR = 'floor', ROUND = 6.5;                       // ROUND: how many of its pixels the lowest ball of a companions' snowman is from its middle to its rim

// `men`: snowman.js. `things`: the runtime's. lifts(pt, { x, y, r, angle }): that ball is in the hand from now on (ball.js), or null.
export function createStacks({ kind, men, gaze, things, lifts, building, resting }) {
  const own = kind.stack, { ball: balls, mounds: { fine } } = kind, SECOND = 1000;
  const mine = [];                                       // those there are, the oldest first
  let field = null, last = 0;
  const { form, placeFor, alive, giftSquares } = createStackLook({ kind, men, ground: men.ground, field: () => field });
  const gifts = createGifts({ kind, men, mine, alive, squaresOf: giftSquares, building, resting });

  const sizeOf = ({ stage }, { r }) => r * own.melts[stage][0];      // (how large it is by now)
  const ledgeOf = ({ heap: { owner } }) => (owner === FLOOR ? world.FLOOR : { ownerId: owner });
  const isThere = man => man.shown && man.leaves === null && man.heap.goneAt == null && men.heapStays(man);
  const newBall = (r, angle, more) => ({ r, angle, off: 0, snow: { units: balls.holds * r * r * kind.lumps.leaves, got: field.fell }, comes: null, ...more });

  // ---------- one more on it ----------
  // Where the middle of a ball of r units belongs on that one, or null: there are as many as may be, it would get too high, or a window in front reaches into its place.
  function placeOn(man, r) {
    if (!isThere(man) || man.stack.length >= own.high || man.stage >= own.bare) return null;
    const place = placeFor(man, r), sky = world.ceiling() ?? 0, R = drawnRadius(r), ledge = ledgeOf(man);
    return man.y - place.high >= sky && place.high <= own.page * field.H && world.showsAt(ledge, place.x, Math.max(sky + 1, place.y)) && isFree(ledge, { l: place.x - R, t: man.y - place.high, r: place.x + R, b: place.y + R }) ? place : null;
  }
  const topOf = man => { const i = man.balls.length - 1; return { ...men.middleOf(man, i), R: man.balls[i].across / 2 * man.s }; };
  // For a ball of r units in the hand, with its middle at (x, y): the one it is near enough to that it belongs there, let go, and how far it is drawn to its place already: { man, x, y }; or null.
  function draws(r, x, y) {
    let best = null, least = 1;
    for (const man of mine) {
      const place = placeOn(man, r);
      if (!place) continue;
      const { wide: [low, up], high, most } = own.pulls, { R } = topOf(man), its = drawnRadius(r), dx = place.x - x, dy = place.y - y, far = Math.hypot(dx / (low * R + up * its), dy / (high * (R + its)));
      if (far < least) { least = far; const part = most * (1 - far * far) ** 1.5; best = { man, x: dx * part, y: dy * part, over: -dy * (1 - part) }; }
    }
    if (best) best.man.leans = Math.max(0, best.over);
    return best;
  }
  // That ball is on it now, wherever its middle is ({ x, y, r, angle, vy, left }): it comes to its place by itself.
  function sets(man, { x, y, r, angle, vy = 0, left = null }) {
    const place = placeFor(man, r), { S } = field, under = topOf(man).R / S, off = clamp((x - place.x) / S * own.rests[0], -own.rests[1] * under, own.rests[1] * under);
    asleep(man);
    undressed(man, Math.sign(place.x - x) || pick([-1, 1]));
    man.stack.push(newBall(r / own.melts[man.stage][0], angle, { off: Math.round(off * fine) / fine }));
    man.left = left; man.snowed = [];
    men.changes(man);
    const at = men.middleOf(man, man.stack.length - 1);
    if (idleIsHeld()) man.set = last; else { man.stack.at(-1).comes = { x: x - at.x, y: y - at.y, vy: Math.max(0, vy), from: x - at.x, at: last }; man.set = Infinity; }
  }
  // One that is stuck between them (ball.js) goes onto the nearest that it touches and that has room for it. Whether there is one.
  function takesIn(ball) {
    const reach = drawnRadius(ball.r) + 2 * field.S, near = mine.map(man => { const { x, y, R } = topOf(man); return { man, far: Math.hypot(ball.x - x, ball.y - y) - R }; }).filter(({ man, far }) => far <= reach && placeOn(man, ball.r));
    if (!near.length) return false;
    sets(near.reduce((a, b) => (b.far < a.far ? b : a)).man, { ...ball, vy: 0, left: null });
    return true;
  }
  // One that comes down there is a new one, if there may be more: for that the oldest that is only one ball goes.
  function lays({ heap, x, r, angle, units, left }) {
    if (!field || !men.heapStays({ heap })) return false;
    const there = mine.filter(man => man.leaves === null);
    if (there.length >= own.most) {
      const oldest = there.find(man => man.stack.length < 2);
      if (!oldest) return false;
      oldest.leaves = last;
    }
    mine.push(men.begins({ heap, x, units, s: field.S / fine, u: Math.min(field.S, drawnRadius(r) / ROUND), own: true, form, stack: [newBall(r, angle, { seed: hash(Math.round(last), Math.round(x), 23), waited: 0, had: false })],
      woke: null, set: last, left, gives: null, leans: 0, leant: 0, sunk: 0, leaves: null, face: faceAhead(), faces: pick([-1, 1]), blinks: Infinity, gets: null }));
    return true;
  }
  // What it was given falls off it.
  function undressed(man, dir) { men.hatFlies(man, dir * 10, 40); men.dressFlies(man, ['scarf'], dir, 14); }
  // It isn't awake any more: only balls.
  function asleep(man) {
    man.woke = null; man.winks = null; man.blinks = Infinity;
    for (const part of ['face', 'buttons', 'arms']) man.has.delete(part);
  }
  // The uppermost is gone from it.
  function pops(man) {
    asleep(man);
    man.stack.pop();
    man.left = null; man.snowed = [];
    if (!man.stack.length) { men.goes(man); return; }
    man.set = last;
    men.changes(man);
  }
  form.loses = (man, dir) => { men.dressFlies(man, DRESS, dir, 40); pops(man); };

  // ---------- a ball that comes past ----------
  // Whether that one goes too fast, or has come down from too high, to stay on another or to roll off it: it hits what it meets.
  const isHard = ({ let: how, y, top, vx }) => how !== 'gently' && (Math.abs(vx) > own.slow * field.S || (y - top) / field.S > balls.breaks);
  const each = function* (at, high) { for (const man of men.touchable(at, high)) for (const i of man.balls.keys()) yield { man, ...men.middleOf(man, i), R: man.balls[i].across / 2 * man.s }; };
  // On its way, a piece of `s` seconds further, it would be at (x, y), so fast. 'stays': it is on one of them now. Else where it is and how fast when it slides off what it touches there; or null.
  function meets(ball, { x, y, vx, vy }, s) {
    if (isHard({ ...ball, y, vx })) return null;
    const { S } = field, R = drawnRadius(ball.r);
    for (const man of vy > 0 ? mine : []) {
      const top = topOf(man), dx = x - top.x;
      if (Math.abs(dx) > own.holds * top.R || ball.y >= top.y || y < top.y - Math.sqrt((R + top.R) ** 2 - dx * dx) || !placeOn(man, ball.r)) continue;
      sets(man, { ...ball, x, y, vy, left: null });
      return 'stays';
    }
    let slid = null;
    for (const { x: cx, y: cy, R: its } of each(x, y)) {
      const dx = x - cx, dy = y - cy, far = Math.hypot(dx, dy) || 1, in_ = own.touches * (R + its) - far;
      if (in_ <= 0) continue;
      // Out of it again, but not all at once, and on along its side; what comes down right on top goes off to one side.
      const nx = dx / far, ny = dy / far, out = Math.min(in_, own.slides.out * S * s), into = vx * nx + vy * ny;
      if (into < 0) { vx -= (1 + own.slides.bounce) * into * nx; vy -= (1 + own.slides.bounce) * into * ny; }
      if (ny < 0) { const to = Math.abs(nx) > 0.02 ? Math.sign(nx) : Math.sign(vx) || ball.aside || (ball.aside = pick([-1, 1])); vx += to * own.slides.off * S * s; }
      x += nx * out; y += ny * out;
      slid = { x, y, vx, vy };
    }
    return slid;
  }
  // On the ground, or about to lie there: to which side it has to make way for one that stands there, or 0.
  function pushes(ball) {
    const R = drawnRadius(ball.r);
    for (const { x, y, R: its } of each(ball.x, ball.y)) if (Math.hypot(ball.x - x, ball.y - y) < own.touches * (R + its)) return Math.sign(ball.x - x) || 1;
    return 0;
  }

  // ---------- taken off again ----------
  const slots = Array.from({ length: own.most }, (_, i) => {
    const slot = { man: null, x: 0, y: 0, r: 0, top: 0, mark: 0, boxes: null, clicked: null };
    return Object.assign(slot, { thing: { id: `snowman-${i + 1}`, lets: true, get front() { return !!slot.man && men.isAhead(slot.man); }, box: () => besideOver(slot.boxes), down: pt => down(slot, pt),
      // (The person let go of it there just now, and may take it right up again.)
      placed: () => slot.man?.left != null && clockNow() - slot.man.set < kind.press.fresh && Math.abs(slot.x - slot.man.left) < drawnRadius(slot.r) } });
  });
  // The middle of the uppermost ball where it is drawn, also while it still comes to its place.
  function shownTop(man) { const i = man.stack.length - 1, { comes: way } = man.stack[i], { x, y } = men.middleOf(man, i); return { x: x + (way?.x ?? 0), y: y + (way?.y ?? 0) }; }
  const leaves = createHandRoom({ men, placeOn, ledgeOf, topOf(man) { const r = sizeOf(man, man.stack.at(-1)); return { ...shownTop(man), r, R: drawnRadius(r) }; } });
  const isHome = ({ comes: way }) => !way || Math.hypot(way.x, way.y) <= field.S;
  // The uppermost ball of each takes a press where it is drawn (as long as it gives, not where its upper rim goes down to). While its window moves, or it does, none.
  function boxes() {
    for (const slot of slots) if (slot.man && !mine.includes(slot.man)) Object.assign(slot, { man: null, boxes: null });
    for (const man of mine) if (!slots.some(slot => slot.man === man)) { const free = slots.find(slot => !slot.man); if (free) Object.assign(free, { man, r: 0 }); }
    for (const slot of slots) {
      const { man } = slot;
      if (!man) continue;
      const r = sizeOf(man, man.stack.at(-1)), { x, y } = shownTop(man), { mark } = field, R = drawnRadius(r), top = Math.max(world.ceiling() ?? 0, y - R + 2 * R * Math.max(0, man.gives?.by ?? 0)), still = slot.r === r ? Math.abs(x - slot.x) <= 0.5 && Math.abs(y - slot.y) <= field.S : isHome(man.stack.at(-1));
      if (!isThere(man) || !still || man.wobble) slot.boxes = null;
      else if (!slot.boxes || slot.x !== x || slot.y !== y || slot.r !== r || slot.top !== top || slot.mark !== mark) slot.boxes = awayFrom(ledgeOf(man), boxesOn(r, x, y, top), kind.press.beside * env.unit, field.S);
      Object.assign(slot, { x, y, r, top, mark });
    }
  }
  // Two clicks without a move, both on this same ball, are meant for what lies behind it: it gives way (runtime/README.md). One that was taken and set down again in between is meant itself.
  function clicked(slot) {
    const on = slot.man?.stack.at(-1), at = clockNow();
    if (on && slot.clicked?.on === on && at - slot.clicked.at < kind.press.twice) things.lets(slot.thing);
    slot.clicked = { on, at };
  }
  function down(slot, pt) {
    const { man } = slot;
    let hand = null, moves = false;
    if (man) man.gives = { at: last, i: man.stack.length - 1, by: own.gives.pressed };
    // (A host can tell of the release before the last moves.)
    function move(at) {
      if (!moves && Math.hypot(at.x - pt.x, at.y - pt.y) >= kind.press.begins * env.unit) { moves = true; hand = takes(man, pt); }
      hand?.move(at);
    }
    return { move, up(at) { move(at); hand?.up(at); if (!moves) clicked(slot); }, cancel() { hand?.cancel(); } };
  }
  function takes(man, pt) {
    if (!mine.includes(man) || !isThere(man)) return null;
    const i = man.stack.length - 1, top = man.stack[i], { x, y } = shownTop(man), hand = lifts(pt, { x, y, r: sizeOf(man, top), angle: top.angle });
    if (!hand) return null;
    men.specks(x, y + drawnRadius(sizeOf(man, top)) * 0.9, field.S, 3, undefined, 0.5);
    men.dressFlies(man, ['face', 'buttons', 'arms'], 0, 14);
    undressed(man, pick([-1, 1]));
    pops(man);
    if (man.stack.length) man.gives = { at: last, i: man.stack.length - 1, by: own.gives.freed };
    return hand;
  }

  // Snow that is pressed out to both sides where one comes down on another, `half` as wide.
  function sprays(x, y, half, n) {
    const { S } = field;
    for (let k = 0; k < n; k++) {
      const side = k % 2 ? 1 : -1;
      fx.emit({ kind: 'square', x: x + side * half * rand(0.45, 0.85), y: y - rand(0, 1.5) * S, vx: side * rand(6, 26) * S, vy: -rand(8, 26) * S, g: 110 * S, life: rand(380, 620), size: rand(0.6, 1.3), color: pick(SNOW), fade: 1 });
    }
  }

  // ---------- each step ----------
  // A ball that is new on it comes down onto its place, and to the middle of that; there both give.
  function comes(man, i, at, dt) {
    const one = man.stack[i], { comes: way } = one, { S } = field, t = dt / SECOND, was = way.x, part = clamp((at - way.at) / own.settles, 0, 1);
    way.x = way.from * (1 - part * part * (3 - 2 * part));
    one.angle += (way.x - was) / drawnRadius(sizeOf(man, one));
    if (way.y > 0) way.y = Math.max(0, way.y - own.slides.out * S * t);
    else if (way.y < 0) { way.y += (way.vy + balls.gravity * S * t / 2) * t; way.vy += balls.gravity * S * t; }
    if (way.y >= 0 && !way.down) {
      // It is there.
      const { x, y } = men.middleOf(man, i), { across, tall } = man.balls[i], speed = way.vy / S;
      way.down = true; way.y = Math.max(0, way.y);
      man.gives = { at, i, by: own.gives.press * clamp(speed / own.gives.fast, 0.6, 1.2) };
      sprays(x + way.x, y + tall / 2 * man.s, Math.min(across, man.balls[i - 1]?.across ?? across) / 2 * man.s, clamp(Math.round(across / fine * 0.7), 5, 14));
    }
    if (way.down && way.y === 0 && part === 1) { one.comes = null; man.set = at; }
  }
  // `dt` ms later. `takes`: its balls can be taken.
  function step(at, now, dt, { still, takes: open }) {
    field = now; last = at;
    gifts.step(at, now);
    for (let i = mine.length - 1; i >= 0; i--) if (!men.has(mine[i])) mine.splice(i, 1);
    for (const man of [...mine]) {
      for (const [i, { comes: way }] of man.stack.entries()) if (way) { if (still) { man.stack[i].comes = null; man.set = at; } else comes(man, i, at, dt); }
      man.leant = Math.max(man.leans, still || man.leant < 0.5 ? 0 : man.leant * Math.exp(-dt / own.gives.up)); man.leans = 0;
      if (man.gives && (still || at - man.gives.at >= own.gives.lasts)) man.gives = null;
      if (man.leaves !== null) { man.sunk += still ? 1 : dt / balls.sinks; if (man.sunk >= 1) { men.goes(man); continue; } }
      if (man.woke === null && man.stack.length > 1 && at - man.set >= own.wakes.after) {
        man.woke = still ? -Infinity : at; gifts.wakes(man); man.blinks = at + 2 * SECOND;
        for (const part of ['face', 'buttons', 'arms']) man.has.add(part);
      }
      if (alive(man) && man.shown) {
        const { x, y, R } = topOf(man);
        gaze.turns(man.face, { x, y }, R, dt, { still, told: men.looksAt(man, at) });
        if (at >= man.blinks) { if (!still) man.winks = at; man.blinks = at + rand(...own.blinks); }
      }
    }
    if (!open) { for (const slot of slots) Object.assign(slot, { man: null, boxes: null }); return; }
    for (const { thing } of slots) things.add(thing);
    boxes();
  }

  return {
    step, draws, sets, lays, meets, pushes, takesIn, isHard, notice: gifts.notice, leaves,
    // What it needs of the next frame.
    level: () => (mine.some(man => man.shown && (man.gives || man.leant || man.leaves !== null || man.stack.some(({ comes: way }) => way) || (man.stack.length > 1 && last - (man.woke ?? last) < own.wakes.lasts))) ? 'active' : 'still'),
    clear() { mine.length = 0; field = null; for (const slot of slots) Object.assign(slot, { man: null, boxes: null }); },
  };
}
