// The snowmen on this page. They are the weather's, not a companion's: each belongs to the heap it stands in (field.js), goes along with that, and stays when its builders
// are long somewhere else. building.js is how two of them make one, manlook.js what it looks like. The numbers are `snowman` in snow.js.
//
//   man = { heap, at, s, look, who, n, has, snow, stage, site, x, y, shown, ... }
//
// `at` is its middle's place in the heap's own columns, as the lying ball has it (x0 - first * S + at), `s` how large its pixels are, `who` built it, `n` how many of its
// balls are in place, `has` what it wears by now, `snow` what is in each ball ({ units, got }: how much, and when it last snowed on that), `stage` how far it has melted.
//
// As long as it is being built it has a `site`: the balls that are being rolled and fly, and the things for its dress on their way. All of that is the site's and nothing a
// companion's, so whatever happens to them there is one way it ends (ends): with the head on it stands there, with all that was still missing; before that it crumbles.
//
// Standing there and melting it asks for no frames. It is drawn from a picture that is only made again when it changes, right behind the companions.
import { env, clamp, lerp, rand, pick, isCurrent } from '../core.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { splat, SNOW } from '../abilities/snowball.js';
import { columnAt, take, put, ageAt, shareOf, tallAt } from './field.js';
import { drawOver } from './heaps.js';
import { STAGES, DRESS, ballsOf, headSquares, hatRow, loneBall, manSquares, partSquares, winkSquares, around, pictureOf, stamp } from './manlook.js';

const SECOND = 1000, FLOOR = 'floor', TURN = 2 * Math.PI, TINY = 1e-6;
export const BEGINS = 3;                                         // how many squares across a ball is that has just been pushed together
const PRESSED = 160, LANDS = 0.12;                        // a ball that is set on top presses all of it down for so long (ms), by so much
const WIDE = 12;                                          // how far its arms reach from its middle, and a little more (its pixels)
const HOPS = 380, FADES = 300;                            // how long its hat is in the air when it jumps, and takes to go when it has lain there (ms)

// upToNow() brings the field to this moment, before anything of it is changed. dismay(me, dir): one of its builders sees it fall, off to that side; false when it has no time for that.
export function createSnowmen({ kind, cast, upToNow, dismay = () => false }) {
  const { snowman: own, hits: { middle, large }, ball: { sits, leaves }, lumps: { gravity }, clearing, steps } = kind;
  const men = [], air = [], counts = { claimed: 0, finished: 0, pictures: 0 };
  let field = null, last = null, snows = true;            // the field and the clock of the last step, and whether the weather is on

  // ---------- where it is ----------
  const xOf = ({ heap, at }) => heap.x0 - heap.first * field.S + at;
  const halfOf = man => man.balls[0].across / 2 * man.s;
  const heapStays = ({ heap }) => field.heaps.get(heap.owner) === heap;
  const heapAway = ({ heap }) => field.away.get(heap.owner) === heap;
  // Whether there is edge under all of its foot.
  const carried = ({ heap: { pieces } }, x, half) => pieces.some(({ x1, x2 }) => x1 <= x - half + TINY && x2 >= x + half - TINY);
  // Whether it can be seen there: nothing in front of its foot, its middle or its head. (What is above the top of the screen is only cut off.)
  function isSeen({ heap, x, y, s, balls }) {
    const { S, W } = field, ledge = heap.owner === FLOOR ? world.FLOOR : { ownerId: heap.owner }, half = balls[0].across / 2 * s, tall = -balls.at(-1).top * s, wins = world.windowList();
    const from = Math.floor((x - half - heap.x0) / S + TINY), to = Math.ceil((x + half - heap.x0) / S - TINY) - 1;
    for (let c = Math.max(0, from); c <= Math.min(heap.n - 1, to); c++) if (!heap.show[c]) { const at = heap.x0 + (c + 0.5) * S; if (at >= 0 && at < W) return false; }
    const top = (world.ceiling() ?? 0) + 1, seen = (px, up) => px < 0 || px > W || world.showsAt(ledge, px, Math.max(top, y - up), wins);
    return seen(x - half, 2) && seen(x + half, 2) && seen(x, tall / 2) && seen(x, tall);
  }
  // How many units above the edge something stands that is so wide at x: in the snow there as that is drawn, but a little. `none`: where no column of it shows.
  function standsAt(heap, x, half, none = 0) {
    const { S } = field, drawn = heap.strip?.fine.length === 2 * heap.n, from = Math.max(0, Math.floor((x - half) / S - heap.x0 / S)), to = Math.min(heap.n - 1, Math.floor((x + half) / S - heap.x0 / S));
    let sum = 0, n = 0;
    for (let c = from; c <= to; c++) if (heap.show[c]) { sum += drawn ? tallAt(heap, c) : heap.h[c]; n++; }
    return n ? Math.max(0, Math.round(sum / n) - sits) : none;
  }

  // ---------- what it is made of ----------
  // Its balls as they are now, and no picture of that yet.
  function changes(man) {
    const all = ballsOf(man.look, man.stage);
    man.n = man.site ? man.n : man.headless ? Math.max(1, all.length - 1) : all.length;
    man.balls = all.slice(0, Math.max(1, man.n));
    man.picture = man.wink = null;
  }
  const wholeAt = look => ballsOf(look).length;
  const middleOf = ({ x, y, s, balls }, i) => ({ x, y: y + (balls[i].top + balls[i].across / 2) * s });
  // The snow in ball i of those there are: what is left of all that was taken for it, shared out evenly.
  function snowIn({ snow, balls, stage }) {
    const units = snow.reduce((sum, one) => sum + one.units, 0) * (1 - stage / STAGES) / balls.length, got = Math.min(...snow.map(one => one.got));
    return units > 0 ? { units, got } : null;
  }
  // That comes down at x on a heap, over as many columns as it is wide, most of it in the middle. What they can't hold is gone.
  function givesBack(heap, x, snow, wide) {
    if (!snow || !snows) return;
    const { S } = field, n = Math.max(1, Math.round(wide / S));
    upToNow();
    for (let i = 0; i < n; i++) put(field, heap, x + (i - (n - 1) / 2) * S, snow.units * shareOf(i, n), snow.got);
    if (heap.dirty) heap.waits = false;
  }
  // From the columns at x, `wide` page pixels of them, for a ball: at most `most` units of each in all of the building, and a little always stays.
  function takes({ heap, site, snow }, i, x, wide) {
    const { S } = field, { taken } = site, n = Math.max(1, Math.round(wide / S)), its = snow[i];
    upToNow();
    for (let k = 0; k < n; k++) {
      const at = x + (k - (n - 1) / 2) * S, c = columnAt(field, heap, at), number = heap.first + c, had = taken.get(number) ?? 0;
      if (c < 0) continue;
      const got = ageAt(field, heap, at), units = take(field, heap, at, Math.min(site.most - had, heap.h[c] - leaves));
      if (!units) continue;
      taken.set(number, had + units);
      its.units += units; its.got = Math.min(its.got, got);
    }
    if (heap.dirty) heap.waits = false;
  }
  function specks(x, y, s, n, colors = SNOW, up = 1) {
    for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * s, y: y - rand(0, 2) * s, vx: rand(-14, 14) * s, vy: -rand(8, 24) * up * s, g: 90 * s, life: rand(300, 520), size: rand(0.5, 1), color: pick(colors), fade: 1 });
  }

  // ---------- being built ----------
  // The place for one at x on a heap, `s` page pixels to its own, for these builders with their run tokens. Gives its site, or null where one stands already or the page
  // has enough of them. `most`: how much snow a column gives; `span`: from where to where on the page all of it goes on.
  function claim({ heap, x, s, look, who, gs, most, span }) {
    if (!field || !snows || men.length >= own.most || heap.stands || !heapStays({ heap })) return null;
    const man = { heap, at: x - heap.x0 + heap.first * field.S, s, look, who, n: 0, has: new Set(), snow: ballsOf(look).map(() => ({ units: 0, got: Infinity })), stage: 0, headless: false,
      x, y: 0, units: Infinity, shown: true, mark: null, shaken: heap.shaken, born: null, clears: null, sinks: null, wobble: null, hop: null, pressed: null, winked: null, winks: null, mourned: false, snowed: [],
      balls: null, picture: null, hat: null, wink: null, site: null };
    const { pieces, y } = heap, site = man.site = { gs, most, taken: new Map(), rolling: [], things: [], from: { x1: pieces[0].x1, x2: pieces.at(-1).x2, y, span } };
    changes(man);
    const half = halfOf(man), number = d => Math.floor((man.at + d) / field.S);
    heap.stands = { from: number(-half + TINY), to: number(half - TINY), thaws: null };
    places(man);
    men.push(man); counts.claimed++;
    return siteOf(man, site);
  }
  // What building.js does with it. Each does nothing any more once it has ended.
  const siteOf = (man, site) => {
    const open = () => man.site === site, ballOf = i => site.rolling.find(one => one.i === i), full = i => ballsOf(man.look)[i].across;
    const begins = (i, x, more) => { const one = { i, x, y: 0, across: BEGINS, angle: 0, front: null, flies: false, ...more }; one.y = groundFor(man, one); site.rolling.push(one); return one; };
    return {
      man, open, gs: site.gs,
      ends: () => { if (open()) ends(man); },
      // How large ball i will be, in page pixels: half of it.
      radius: i => full(i) / 2 * man.s,
      // Ball i lies at x and rolls from there to `to` with whoever pushes it: front() is where that one's front is.
      roll(i, x, to, front) { if (open()) begins(i, x, { from: x, to, front }); },
      // It is there.
      rolled(i) { const one = open() && ballOf(i); if (one) { rollsTo(man, one, one.to); one.front = null; one.across = full(i); one.y = groundFor(man, one); } },
      // Ball i is pushed together at x: so far (0 to 1), of the snow around there.
      heaps(i, x, part) {
        if (!open()) return;
        const one = ballOf(i) ?? begins(i, x), was = one.across;
        one.across = Math.round(lerp(BEGINS, full(i), part)); one.x = x; one.y = groundFor(man, one);
        if (one.across > was) { takes(man, i, x, one.across * man.s); specks(x, one.y + one.across / 2 * man.s, man.s, 3); }
      },
      // It is on its way through the air to its place on the others, so far (0 to 1).
      flies(i, t) {
        const one = open() && ballOf(i);
        if (!one) return;
        one.flies ||= { x: one.x, y: one.y };
        const { top, across } = ballsOf(man.look)[i], y = man.y + (top + across / 2) * man.s, from = one.flies, high = Math.max(0, from.y - y) + 9 * man.s;
        one.x = lerp(from.x, man.x, t);
        // (Up at first, and down onto the others from above.)
        one.y = lerp(from.y, y, t) - 4 * (high - (from.y - y) / 2) * t * (1 - t);
        one.angle = Math.sign(man.x - from.x) * TURN * t;
      },
      // It is in place, with its weight.
      sets(i) {
        if (!open()) return;
        site.rolling = site.rolling.filter(one => one.i !== i);
        man.n = i + 1; changes(man);
        const { x, y } = middleOf(man, i), low = y + man.balls[i].across / 2 * man.s;
        man.pressed = i ? last : null;
        specks(x, low, man.s, i ? 7 : 4);
      },
      // A part of its dress flies there from a point, so far (0 to 1), and is on it.
      brings(part, from, t) {
        if (!open()) return;
        let one = site.things.find(thing => thing.part === part);
        if (!one) {
          const { list, c, r } = around(partSquares(man.look, part));
          if (!list.length) return;
          site.things.push(one = { part, c, r, squares: list, picture: null, x: 0, y: 0, rot: 0 });
        }
        const to = { x: man.x + one.c * man.s, y: man.y + (one.r + 0.5) * man.s }, high = 6 * man.s + Math.max(0, from.y - to.y) * 0.35;
        one.x = lerp(from.x, to.x, t); one.y = lerp(from.y, to.y, t) - 4 * high * t * (1 - t); one.rot = Math.sign(to.x - from.x) * 0.9 * (1 - t) * Math.sin(TURN * t);
      },
      wears(part) {
        if (!open()) return;
        site.things = site.things.filter(thing => thing.part !== part);
        man.has.add(part); man.picture = null;
        if (part === 'hat') man.hop = { at: last, high: own.hop * 0.5 };
      },
      // Where the hat is, for what twinkles on it.
      hatAt: () => ({ x: man.x, y: man.y + (hatRow(man.look) - 2) * man.s }),
    };
  };
  const groundFor = ({ heap, s }, { x, across }) => heap.y - standsAt(heap, x, across / 4 * s) * field.S - across / 2 * s;
  // On to where its pusher's front is, but never back: it turns by as much as it went, gets larger and takes the snow it comes over.
  function rollsTo(man, one, x) {
    const { s } = man, { from, to, i } = one, dir = Math.sign(to - from) || 1, goes = clamp((x - one.x) * dir, 0, (to - one.x) * dir);
    if (!goes) return;
    const was = one.x, R = one.across / 2 * s;
    one.x += dir * goes; one.angle += dir * goes / R;
    one.across = Math.round(lerp(BEGINS, ballsOf(man.look)[i].across, Math.sqrt(clamp((one.x - from) / ((to - from) || 1), 0, 1))));
    if (Math.floor(was / field.S) !== Math.floor(one.x / field.S)) {
      takes(man, i, (was + one.x) / 2, Math.abs(one.x - was) + field.S);
      if (Math.random() < 0.35) specks(one.x, one.y + R, s, 1);
    }
  }
  function rolls(man, dt) {
    for (const one of man.site.rolling) {
      if (one.flies) continue;
      if (one.front) { const dir = Math.sign(one.to - one.from) || 1; rollsTo(man, one, one.front() + dir * one.across / 2 * man.s); }
      const y = groundFor(man, one), step = kind.ball.follows * field.S * dt / SECOND;
      one.y += clamp(y - one.y, -step, step);
    }
  }
  // Whether snow may lie there: the weather is on, and it isn't the bottom of the screen with that switched off.
  const mayStand = heap => snows && (heap.owner !== FLOOR || field.bottom);
  // Whether building can go on: all of its builders are at it, and what it stands on is where it was.
  function goesOn({ heap, site: { gs, from } }) {
    const { pieces, y, goneAt } = heap;
    return mayStand(heap) && goneAt == null && gs.every(isCurrent) && y === from.y && pieces.length > 0 && pieces[0].x1 === from.x1 && pieces.at(-1).x2 === from.x2;
  }
  // The one way it ends, in whatever way. (A second time that changes nothing.)
  function ends(man) {
    const { site } = man;
    if (!site) return;
    man.site = null;
    if (man.n < wholeAt(man.look)) { crumbles(man, site); return; }
    for (const part of DRESS) man.has.add(part);
    man.born = last; counts.finished++;
    changes(man);
  }
  function crumbles(man, { rolling }) {
    const { heap, s, snow, look } = man, here = heapStays(man), falls = (i, x, y, across) => {
      splat(x, y, s, { power: 0.5 + across / 18 });
      specks(x, y + across / 2 * s, s, across, SNOW, 0.6);
      if (here && snow[i].units) givesBack(heap, x, snow[i], across * s);
    };
    ballsOf(look, 0, man.n).forEach(({ across, top }, i) => falls(i, man.x, man.y + (top + across / 2) * s, across));
    for (const { i, x, y, across } of rolling) falls(i, x, y, across);
    goes(man);
  }
  function goes(man) {
    const i = men.indexOf(man);
    if (i >= 0) men.splice(i, 1);
    man.site = null;
    if (man.heap.stands) man.heap.stands = null;
  }

  // ---------- coming apart ----------
  // A ball or the hat in the air: its middle at (x, y), `R` how far down it reaches from there.
  const flies = more => air.push({ vx: 0, vy: 0, wait: 0, rot: 0, spin: 0, age: 0, lies: null, light: 1, snow: null, ...more });
  function hatFlies(man, vx, vy, wait = 0) {
    if (!man.has.delete('hat')) return;
    const { list, c, r } = around(partSquares(man.look, 'hat', man.stage)), { s, x, y } = man, rows = list.map(([, row]) => row);
    flies({ hat: true, picture: pictureOf(list, s, 0.5), x: x + c * s, y: y + (r + 0.5) * s, R: (Math.max(...rows) + 0.5) * s, s, vx: vx * s, vy: -vy * s, wait, light: own.light, spin: pick([-1, 1]) });
  }
  // Coal, twigs, the carrot and the scarf: they fly off as what they are, square by square.
  function dressFlies(man, parts, dir, power) {
    for (const part of parts) if (man.has.delete(part)) for (const [c, r, color] of partSquares(man.look, part, man.stage)) if (part !== 'scarf' || (c + r) % 2) {
      fx.emit({ kind: 'square', x: man.x + c * man.s, y: man.y + (r + 0.5) * man.s, vx: (dir * power * 0.5 + c * 1.5 + rand(-8, 8)) * man.s, vy: -rand(0.3, 1) * power * man.s, g: 150 * man.s, life: rand(500, 800), size: 1, color, fade: 0.8 });
    }
  }
  function ballFlies(man, i, squares, vx, vy, wait = 0) {
    const { x, y } = middleOf(man, i), { s } = man, across = man.balls[i].across;
    flies({ picture: pictureOf(squares, s, 0.5), x, y, R: across / 2 * s, across, s, vx: vx * s, vy: -vy * s, wait, spin: vx * s / (across / 2 * s), snow: snowIn(man) });
  }
  const squaresOf = (man, i) => (!man.headless && i === man.balls.length - 1 && man.has.has('face') ? headSquares(man.look, man.stage) : loneBall(man.balls[i].across));
  // What it stood on is gone: down it comes, one ball after the other, and its hat last.
  function falls(man) {
    man.balls.forEach((_, i) => ballFlies(man, i, squaresOf(man, i), rand(-4, 4), 0, i * own.apart));
    hatFlies(man, 0, 0, man.balls.length * own.apart);
    dressFlies(man, DRESS, 0, 12);
    goes(man);
  }
  // Knocked down to that side, all of it.
  function bursts(man, dir, hard) {
    const [along, up] = own.bursts, k = hard ? 1 : 0.55;
    man.balls.forEach((_, i) => { const part = (i + 1) / man.balls.length; ballFlies(man, i, squaresOf(man, i), dir * along * k * (0.35 + 0.65 * part) + rand(-6, 6), up * k * (0.5 + 0.5 * part) + rand(0, 8)); });
    splat(man.x, man.y + man.balls.at(-1).top * man.s / 2, man.s, { power: hard ? 1.8 : 1.2 });
    hatFlies(man, dir * 12, hard ? 95 : 70);
    dressFlies(man, DRESS, dir, up * k);
    goes(man);
  }
  function loses(man, dir) {
    const i = man.balls.length - 1, [along, up] = own.flies;
    ballFlies(man, i, squaresOf(man, i), dir * along, up);
    hatFlies(man, dir * 8, 80);
    man.snow = man.snow.map(({ units, got }) => ({ units: units * i / (i + 1), got }));
    man.has.delete('face'); man.headless = true;
    changes(man);
  }

  // The ground something falls on between two heights, at x: the heap, or null.
  function groundAt(x, from, to) {
    let best = null;
    for (const heap of field.heaps.values()) if (heap.goneAt == null && heap.y >= from - TINY && heap.y <= to && (!best || heap.y < best.y) && columnAt(field, heap, x) >= 0) best = heap;
    return best;
  }
  function falling(dt) {
    const { S, W, H } = field, pull = gravity * S;
    let left = 0;
    for (const one of air) if (!stepped(one)) air[left++] = one;
    air.length = left;
    // (Whether it is gone.)
    function stepped(one) {
      let ms = dt;
      if (one.wait > 0) { one.wait -= ms; if (one.wait > 0) return false; ms = -one.wait; }
      one.age += ms;
      if (one.lies) return (one.lies.ms += ms) >= own.lies || !field.heaps.has(one.lies.heap.owner) || one.lies.heap.y !== one.lies.y || one.lies.heap.x0 !== one.lies.x0;
      const t = ms / SECOND, g = pull * one.light, was = one.y, most = one.hat ? own.sails * one.s : Infinity;
      const vy = Math.min(Math.max(most, one.vy), one.vy + g * t);
      one.y += (one.vy + vy) / 2 * t; one.x += one.vx * t; one.vy = one.hat ? Math.min(vy, most) : vy;
      if (one.hat) {
        // Down it sails, from one side to the other.
        const sails = one.vy >= most ? Math.min(1, (one.sailed = (one.sailed ?? 0) + ms) / 400) : 0, swing = one.sailed ? one.sailed / 1100 * TURN : 0;
        one.vx *= Math.exp(-ms / 700); one.sway = one.spin * own.sways * one.s * Math.sin(swing) * sails; one.rot = one.spin * 0.4 * Math.cos(swing) * sails;
      } else one.rot += one.spin * t;
      const at = one.x + (one.sway ?? 0), heap = one.vy > 0 ? groundAt(at, was + one.R, one.y + one.R) : null;
      if (!heap) return one.y - one.R > H || at < -one.R || at > W + one.R;
      if (one.hat) { Object.assign(one, { x: at, sway: 0, y: heap.y - standsAt(heap, at, 3 * one.s) * S - one.R, rot: 0, lies: { ms: 0, heap, y: heap.y, x0: heap.x0 } }); return false; }
      splat(at, heap.y - one.R / 2, one.s, { power: 0.6 + one.across / 16 });
      specks(at, heap.y - standsAt(heap, at, one.R) * S, one.s, one.across);
      givesBack(heap, at, one.snow, 1.6 * one.across * one.s);
      return true;
    }
  }

  // ---------- hit by the person's ball ----------
  // How far a point is from the nearest of its balls, or of those of its site, and where the middle of that is.
  function nearest(man, x, y) {
    let far = Infinity, at = null;
    const is = (its, across) => { const d = Math.hypot(x - its.x, y - its.y) - across / 2 * man.s; if (d < far) { far = d; at = its; } };
    if (man.n) man.balls.forEach(({ across }, i) => is(middleOf(man, i), across));
    for (const one of man.site?.rolling ?? []) is(one, one.across);
    return { far: Math.max(0, far), at };
  }
  // What a ball does to it, and it to the ball: 'over' (it goes on), 'stop', or 'through' where it is gone already (the ball has just hit one who built it). ball.met: whom else
  // that ball has touched.
  function hit(man, ball) {
    if (!men.includes(man)) return 'through';
    const { met } = ball, size = ball.r * env.S / man.s, big = ball.thrown && size >= large, dir = Math.sign(ball.vx) || Math.sign(man.x - ball.x) || 1;
    if (man.site) { ends(man); if (!men.includes(man)) return big ? 'over' : 'stop'; }
    if (big) { bursts(man, dir, true); mourns(man, dir, met, true); return 'over'; }
    if (size < middle) {
      snowsOn(man, ball, size);
      man.wobble = { at: last, dir }; man.hop = { at: last, high: own.hop };
      return 'stop';
    }
    if (man.headless || man.balls.length < 2) bursts(man, dir, false); else loses(man, dir);
    mourns(man, dir, met, false);
    return 'stop';
  }
  // Snow stays on it where a small one burst.
  function snowsOn(man, { x, y }, size) {
    const c = (x - man.x) / man.s, r = (y - man.y) / man.s - 0.5, all = manSquares(man.look, man.stage, { n: man.n, has: part => man.has.has(part) });
    const near = all.map(([a, b]) => [Math.hypot(a - c, b - r) + rand(0, 1.2), a, b]).sort(([a], [b]) => a - b);
    man.snowed.push(...near.filter(([d], i) => d - near[0][0] < size * 0.8 && i < 24).map(([, a, b]) => [a, b]));
    man.picture = null;
  }
  // One of those who built it is still about and has seen that. (Not one the same ball has hit, or will.)
  function mourns(man, dir, met, goesOn) {
    if (man.mourned) return;
    for (const me of man.who) {
      const off = me.x - man.x;
      if (!cast().includes(me) || Math.abs(off) > own.near * env.S || Math.abs(me.y - man.heap.y) > 2 * env.S || met?.has(me) || (goesOn && off * dir > 0) || !dismay(me, Math.sign(off) || 1)) continue;
      man.mourned = true;
      return;
    }
  }

  // ---------- each step ----------
  // Where it stands now; it sinks with the snow under it, and is snowed in rather than lifted by what falls. (Not by a picture of that snow which is about to be made
  // anew: in the last one there is none where a window was in front of it.)
  function places(man) {
    const { heap } = man;
    man.x = xOf(man);
    if (heap.goneAt == null && !(heap.dirty && !heap.waits)) man.units = Math.min(man.units, standsAt(heap, man.x, halfOf(man) * 0.6, man.units));
    man.y = heap.y - man.units * field.S;
  }
  // `wall`: the time of day. `gap`: the last step is a while ago. `still`: nothing moves by itself. `on`: whether the weather is; `flaky`: in which snowfall flakes are in
  // the air, or null, and `wet` whether it snows.
  function step(at, wall, now, { on, gap, still, flaky, wet }) {
    const dt = last === null ? 0 : clamp(at - last, 0, steps.longest);
    field = now; last = at; snows = on;
    if (!men.length && !air.length) return;
    if (gap || still) air.length = 0;
    for (let i = men.length - 1; i >= 0; i--) stands(men[i], at, wall, { gap, still, flaky, wet }, dt);
    if (air.length) falling(dt);
  }
  function stands(man, at, wall, { gap, still, flaky, wet }, dt) {
    const { heap } = man;
    if (man.site) {
      if (!heapStays(man) || !goesOn(man) || gap) ends(man);
      else { places(man); if (!isSeen(man)) ends(man); else rolls(man, dt); }
      if (!men.includes(man)) return;
    }
    const here = heapStays(man);
    if (!here && !heapAway(man)) { if (man.shown && !gap && !still) falls(man); else goes(man); return; }
    if (here && heap.goneAt == null) {
      const half = man.balls[0].across / 2 * man.s;
      if (!carried(man, xOf(man), half)) { if (man.shown && !gap && !still) { man.x = xOf(man); falls(man); } else goes(man); return; }
      places(man);
      if (man.mark !== field.mark || gap) { man.mark = field.mark; man.shown = isSeen(man); }
      if (heap.shaken && !man.shaken && man.shown && !still && !gap) man.wobble = { at, dir: Math.random() < 0.5 ? 1 : -1 };
      man.shaken = heap.shaken;
    } else if (!here) { man.shown = false; man.mark = null; man.wobble = man.hop = null; }
    if (man.wobble && (still || at - man.wobble.at >= own.wobbles)) man.wobble = null;
    if (man.hop && (still || at - man.hop.at >= HOPS)) man.hop = null;
    if (man.site) return;
    melts(man, at, wall, wet);
    if (flaky !== null && man.winked !== flaky && man.shown && man.stage < 2 && !man.headless && at - man.born >= own.stood && !cast().some(me => Math.abs(me.x - man.x) < own.alone * env.S && Math.abs(me.y - man.y) < own.alone * env.S)) {
      man.winked = flaky; man.winks = at;
    }
    if (man.winks !== null && at - man.winks >= own.winks) man.winks = null;
  }
  // From when the snow under it began to melt, or there was none any more, it goes from one picture to the next. Never back. Switched off, or on the floor when no
  // snow may lie there any more, it does all that in the time the lying snow has for it (and stops doing so when it may again: only the weather's own switch is for good).
  function melts(man, at, wall, wet) {
    const { stands: under, h } = man.heap;
    if (under.thaws === null && !wet && heapStays(man)) {
      let bare = true;
      for (let c = Math.max(0, under.from - man.heap.first); bare && c <= Math.min(man.heap.n - 1, under.to - man.heap.first); c++) bare = !h[c];
      if (bare) under.thaws = wall;
    }
    if (!snows) man.clears ??= at;
    man.sinks = mayStand(man.heap) ? null : man.sinks ?? at;
    const since = man.clears ?? man.sinks;
    let due = under.thaws === null || wall < under.thaws ? 0 : 1 + Math.floor((wall - under.thaws) / (own.melts / (STAGES - 1)));
    if (since !== null) due = Math.max(due, Math.floor((at - since) / clearing.heaps * (STAGES + 1)));
    if (due <= man.stage) return;
    if (due >= STAGES) { goes(man); return; }
    man.stage = due; man.snowed = [];
    changes(man);
  }

  // ---------- drawing ----------
  // A picture as it is, or made anew: there is none yet, the screen has other pixels now, or the browser has lost it.
  function kept(was, make) {
    if (was?.good()) return was;
    counts.pictures++;
    return make();
  }
  function draw(now) {
    for (const man of men) if (man.shown) drawMan(man, now);
    for (const one of air) if (one.wait <= 0) {
      one.picture = kept(one.picture, one.picture.again);
      const fades = one.lies ? clamp((own.lies - one.lies.ms) / FADES, 0, 1) : 1;
      if (fades < 1) { env.ctx.save(); env.ctx.globalAlpha = fades; }
      stamp(one.picture, one.x + (one.sway ?? 0), one.y, one.rot);
      if (fades < 1) env.ctx.restore();
    } else stamp(one.picture, one.x, one.y);
  }
  function drawMan(man, now) {
    const { x, y, s, look, stage, has, wobble, hop, pressed, site, heap } = man, half = halfOf(man);
    const t = wobble ? clamp((now - wobble.at) / own.wobbles, 0, 1) : 1, rot = wobble ? wobble.dir * own.tilt * Math.sin(2.5 * TURN * t) * (1 - t) ** 1.5 : 0;
    const k = pressed === null ? 1 : clamp((now - pressed) / PRESSED, 0, 1), tall = k < 1 ? 1 - LANDS * Math.sin(Math.PI * k) : 1;
    if (man.n) {
      man.picture = kept(man.picture, () => pictureOf(manSquares(look, stage, { n: man.n, has: part => has.has(part), snowed: man.snowed }), s));
      stamp(man.picture, x, y, rot, tall);
      if (man.winks !== null && now - man.winks < own.winks) stamp(man.wink = kept(man.wink, () => pictureOf(winkSquares(look, stage), s)), x, y, rot);
      if (has.has('hat')) {
        man.hat = kept(man.hat, () => pictureOf(partSquares(look, 'hat'), s));
        const up = hop ? 4 * hop.high * s * clamp((now - hop.at) / HOPS, 0, 1) * (1 - clamp((now - hop.at) / HOPS, 0, 1)) : 0, slid = (hatRow(look, stage) - hatRow(look)) * s;
        // (It goes with the head, which is up there.)
        const high = -man.balls.at(-1).top * s;
        stamp(man.hat, x + Math.sin(rot) * (high + up), y + slid - up + (1 - Math.cos(rot)) * high + (1 - tall) * high);
      }
      drawOver(field, heap, x - half, x + half);
    }
    if (!site) return;
    for (const one of site.rolling) {
      if (one.drawn !== one.across) { one.drawn = one.across; one.picture = null; }
      one.picture = kept(one.picture, () => pictureOf(loneBall(one.across), s, 0.5));
      stamp(one.picture, one.x, one.y, one.angle % TURN);
      if (!one.flies) drawOver(field, heap, one.x - one.across / 4 * s, one.x + one.across / 4 * s);
    }
    for (const one of site.things) { one.picture = kept(one.picture, () => pictureOf(one.squares, s, 0.5)); stamp(one.picture, one.x, one.y, one.rot); }
  }

  return {
    step, draw, claim, nearest, hit,
    // Those a ball can touch now.
    touchable: () => men.filter(man => man.shown),
    // One of those who build something was hit: that is the end of it.
    busy: me => { for (const man of [...men]) if (man.site?.gs.some(g => g.me === me)) ends(man); },
    // Whether one stands in that heap or is being built there, or as many as may be are on the page, or no snow may lie there; and whether a place is taken by one, or by what is rolled for it.
    full: heap => men.length >= own.most || !!heap.stands || (heap.owner === FLOOR && !field?.bottom),
    inTheWay: (heap, x1, x2) => men.some(man => man.heap === heap && (man.site ? man.site.from.span[1] > x1 && man.site.from.span[0] < x2 : man.x + WIDE * man.s > x1 && man.x - WIDE * man.s < x2)),
    // Whether something moves. (Building needs nothing: those who do it move.)
    moves: () => air.length > 0 || men.some(man => man.shown && (man.wobble || man.hop || man.clears !== null || man.sinks !== null || (!man.site && man.heap.goneAt != null))),
    any: () => men.length + air.length > 0,
    // Gone at once.
    clear() { for (const man of [...men]) goes(man); air.length = 0; last = null; },
    // Only to look at.
    now: () => ({ men, air, ...counts }),
  };
}
