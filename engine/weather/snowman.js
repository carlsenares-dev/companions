// The snowmen on this page. They are the weather's, not a companion's: each belongs to the heap it stands in (field.js), goes along with that, and stays when its builders
// are long somewhere else. building.js is how two of them make one, manlook.js what it looks like. The numbers are `snowman` in snow.js.
//
//   man = { heap, at, s, u, form, look, who, n, has, snow, stage, site, beside, x, y, shown, ... }
//
// Those a person stacks of snowballs (`own`: stacks.js, stacklook.js) are among them: how all of them stand, melt, are hit and come apart is here, and what is different about
// one's shape is its `form` (BUILT is that of the companions' ones).
//
// `at` is its middle's place in the heap's own columns, as the lying ball has it (x0 - first * S + at), `s` how large its pixels are and `u` what a pixel is for everything it does (how
// far it flies, how large something is that hits it), `who` built it, `n` how many of its
// balls are in place, `has` what it wears by now, `snow` what is in each ball ({ units, got }: how much, and when it last snowed on that), `stage` how far it has melted, `done` since when it stands there finished (the time of day). One stands on a heap; a tiny one
// can stand `beside` a big one. What becomes of the one is nothing to the other: each stands, melts, is hit and falls by itself.
//
// As long as it is being built it has a `site`: the balls that are being rolled and carried, and the things for its dress in somebody's hand. All of that is the site's and
// nothing a companion's, so whatever happens to them there is one way it ends (ends): with the head on it stands there, with all that was still missing; before that it
// crumbles. The site only shows what building.js tells it: where a ball is, that one was patted, where a thing is held; every movement is made there.
//
// Its face looks (`gaze`): looksAt() is the one place that says where.
//
// What it needs of the snow it stands in is in one place, too (`ground`): how deep that is, what is taken for a ball and what comes back.
//
// Standing there and melting it asks for no frames. It is drawn from a picture that is only made again when it changes, right behind the companions (a single ball of the person's: in front of them).
import { env, clamp, hash, lerp, rand, pick, isCurrent } from '../core.js';
import { coveredAt, cut, hiding } from '../cover.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { splat, SNOW } from '../abilities/snowball.js';
import { mayLieOn } from './field.js';
import { coverAll, inFrontOf } from './hidden.js';
import { fieldGround } from './ground.js';
import { drawOver } from './heaps.js';
import { AHEAD, faceAhead } from './gaze.js';
import { STAGES, DRESS, PIECES, ballsOf, dressOf, headSquares, hatRow, loneBall, manSquares, partSquares, reachOf as wideOf, winkSquares, around, pictureOf, stamp } from './manlook.js';

const SECOND = 1000, FLOOR = 'floor', TURN = 2 * Math.PI, TINY = 1e-6;
export const BEGINS = 3;                                         // how many squares across a ball is that has just been pushed together
const PRESSED = 70;                                       // what was pressed down comes up again by a row every so often (ms)
const TURNS = 16;                                         // a ball that is rolled is drawn at so many angles
const HOPS = 380, FADES = 300;                            // how long its hat is in the air when it jumps, and takes to go when it has lain there (ms)
const NONE = [];

// upToNow() brings the field to this moment, before anything of it is changed. dismay(me, dir): one of its builders sees it fall, off to that side; false when it has no time for that.
export function createSnowmen({ kind, cast, gaze, upToNow, dismay = () => false }) {
  const { snowman: own, hits: { middle, large }, ball: { leaves }, lumps: { gravity }, clearing, steps, melting, showers: { longest } } = kind;
  const men = [], air = [], counts = { claimed: 0, finished: 0, pictures: 0 };
  let field = null, ground = null, last = null, snows = true, changed = 0;   // the field, its snow (ground.js: all that is taken, put down and stood in goes through it), the clock of the last step, whether the weather is on; and how often one of them became another, came or went

  // ---------- where it is ----------
  const xOf = ({ heap, at }) => heap.x0 - heap.first * field.S + at;
  const halfOf = man => man.balls[0].across / 2 * man.s;
  const heapStays = ({ heap }) => field.heaps.get(heap.owner) === heap;
  const heapAway = ({ heap }) => field.away.get(heap.owner) === heap;
  // Whether there is edge under all of its foot.
  const carried = ({ heap: { pieces } }, x, half) => pieces.some(({ x1, x2 }) => x1 <= x - half + TINY && x2 >= x + half - TINY);
  const ledgeOf = ({ owner }) => (owner === FLOOR ? world.FLOOR : { ownerId: owner });
  // Where windows lie over each other it is behind those in front of its edge, as whoever stands there (`behind`, engine/cover.js), and drawn cut off there: it is there for anybody as long as they leave something of it to see.
  function looksOut(man) {
    if (!world.layered()) return isSeen(man);
    const { l, t, r, b } = boxOf(man);
    return isSeen(man, hiding()) && !coverAll(man.behind, { l: Math.max(0, l), t: Math.max(world.ceiling() ?? 0, t), r: Math.min(field.W, r), b });
  }
  const boxOf = (man, by = 0) => { const reach = reachOf(man) + by; return { l: man.x - reach, t: man.y + man.balls.at(-1).top * man.s - by, r: man.x + reach, b: man.heap.y + by }; };
  // Whether all of it can be seen there: nothing in front of its foot, its middle or its head. (What is above the top of the screen is only cut off.) `only`: the windows that count, if not all.
  function isSeen({ heap, x, y, s, balls, form }, only = null) {
    const { S, W } = field, ledge = ledgeOf(heap), half = balls[0].across / 2 * s * form.shows, tall = -balls.at(-1).top * s, wins = only ?? world.windowList();
    const from = Math.floor((x - half - heap.x0) / S + TINY), to = Math.ceil((x + half - heap.x0) / S - TINY) - 1;
    for (let c = Math.max(0, from); c <= Math.min(heap.n - 1, to); c++) if (!heap.show[c]) { const at = heap.x0 + (c + 0.5) * S; if (at >= 0 && at < W && !(only && world.showsAt(ledge, at, heap.y - 1, only))) return false; }
    const top = (world.ceiling() ?? 0) + 1, seen = (px, up) => px < 0 || px > W || world.showsAt(ledge, px, Math.max(top, y - up), wins);
    return seen(x - half, 2) && seen(x + half, 2) && seen(x, tall / 2) && seen(x, tall);
  }
  const reachOf = man => (man.own ? man.form.reach(man) : wideOf(man.look) * man.s);
  const standsAt = (heap, x, half, none = 0) => ground.top(heap, x, half, none);

  // ---------- what it is made of ----------
  // What the companions' ones are like. `shows`: that part of its foot has to be seen, `foots`: and that part of it has the edge under it.
  const BUILT = {
    shows: 1, foots: 1,
    // Its balls as they are now, and no picture of that yet.
    balls(man) {
      const all = ballsOf(man.look, man.stage);
      man.n = man.site ? man.n : man.headless ? Math.max(1, all.length - 1) : all.length;
      man.picture = man.wink = null;
      return all.slice(0, Math.max(1, man.n));
    },
    // How far above the edge it stands at x: no more than `most`.
    stands: (man, most) => standsAt(man.heap, man.x, halfOf(man) * 0.6, most),
    // The snow in ball i of those there are: what is left of all that was taken for it, shared out evenly.
    snow({ snow, balls, stage }) {
      const units = snow.reduce((sum, one) => sum + one.units, 0) * (1 - stage / STAGES) / balls.length, got = Math.min(...snow.map(one => one.got));
      return units > 0 ? { units, got } : null;
    },
    // A picture of ball i alone, as it is now, and of a part of its dress.
    loose: (man, i) => pictureOf(!man.headless && i === man.balls.length - 1 && man.has.has('face') ? headSquares(man.look, man.stage) : loneBall(man.balls[i].across, man.balls[i].tall), man.s, 0.5),
    part: (man, part) => partSquares(man.look, part, man.stage, man.gaze),
    // Its head is gone.
    loses(man) {
      const i = man.balls.length - 1;
      man.snow = man.snow.map(({ units, got }) => ({ units: units * i / (i + 1), got }));
      man.has.delete('face'); man.headless = true;
      changes(man);
    },
    // Where snow stays on it that has hit it at (c, r), its squares, and is so large: more of those.
    snowed(man, c, r, size) {
      const all = manSquares(man.look, man.stage, { n: man.n, has: part => man.has.has(part) }), near = all.map(([a, b]) => [Math.hypot(a - c, b - r) + rand(0, 1.2), a, b]).sort(([a], [b]) => a - b);
      return near.filter(([d], i) => d - near[0][0] < size * 0.8 && i < 24).map(([, a, b]) => [a, b]);
    },
    draw: drawBuilt,
  };
  function changes(man) { man.balls = man.form.balls(man); man.turns++; changed++; }
  const wholeAt = look => ballsOf(look).length;
  const middleOf = ({ x, y, s, balls }, i) => ({ x: x + balls[i].dc * s, y: y + (balls[i].top + balls[i].tall / 2) * s });
  // That comes down at x on a heap, over as many columns as it is wide, most of it in the middle. What they can't hold is gone.
  function givesBack(heap, x, snow, wide) {
    if (!snow || !snows) return;
    upToNow();
    ground.put(heap, x, snow.units, snow.got, wide);
    if (heap.dirty) heap.waits = false;
  }
  // From the columns at x, `wide` page pixels of them, for a ball: at most `most` units of each in all of the building, and a little always stays.
  // (None from under the foot of another one that stands there.)
  function takes({ heap, site, snow, on }, i, x, wide) {
    const { S } = field, { taken } = site, feet = heap.stands.filter(one => one !== on), n = Math.max(1, Math.round(wide / S)), its = snow[i];
    upToNow();
    for (let k = 0; k < n; k++) {
      const at = x + (k - (n - 1) / 2) * S, { units: lies, key } = ground.deep(heap, at), had = taken.get(key) ?? 0;
      if (lies < 0 || feet.some(({ from, to }) => key >= from && key <= to)) continue;
      const { units, got } = ground.take(heap, at, Math.min(site.most - had, lies - leaves));
      if (!units) continue;
      taken.set(key, had + units);
      its.units += units; its.got = Math.min(its.got, got);
    }
    if (heap.dirty) heap.waits = false;
  }
  function specks(x, y, s, n, colors = SNOW, up = 1) {
    for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * s, y: y - rand(0, 2) * s, vx: rand(-14, 14) * s, vy: -rand(8, 24) * up * s, g: 90 * s, life: rand(300, 520), size: rand(0.5, 1), color: pick(colors), fade: 1 });
  }

  // ---------- being built ----------
  // The place for one at x on a heap, `s` page pixels to its own, for these builders with their run tokens. Gives its site, or null where one stands already (but the one `beside` which it comes) or the page
  // has enough of them. `most`: how much snow a column gives; `span`: from where to where on the page all of it goes on. `holds`, `heads`: beside one of the person's own (parents.js): it goes on for as long as the one says so, and the other
  // hears that its head is on. That happens after all else of a frame (settles), so that whatever becomes of that one by then comes first.
  function claim({ heap, x, s, look, who, gs, most, span, beside = null, holds = null, heads = null }) {
    if (!field || !snows || full(heap, beside) || !heapStays({ heap })) return null;
    const { pieces, y } = heap, site = { gs, most, holds, heads, sets: null, taken: new Map(), rolling: [], things: [], pictures: new Map(), from: { x1: pieces[0].x1, x2: pieces.at(-1).x2, y, span } };
    const man = begins({ heap, x, s, look, who, site, beside, aside: !!beside?.own, snow: ballsOf(look).map(() => ({ units: 0, got: Infinity })), by: 0, shift: 0, hat: null, wink: null, picture: null });
    counts.claimed++;
    return siteOf(man, site);
  }
  // One is there from now on, at x on a heap, with all that is said of it.
  function begins({ heap, x, s, ...more }) {
    const man = { heap, at: x - heap.x0 + heap.first * field.S, s, u: s, form: BUILT, own: false, aside: false, turns: 0, look: null, who: NONE, n: 0, has: new Set(), snow: [], stage: 0, done: null, headless: false,
      x, y: 0, units: Infinity, shown: true, behind: NONE, looked: null, mark: null, shaken: heap.shaken, born: null, clears: null, sinks: null, wobble: null, hop: null, winked: null, winks: null, mourned: false, snowed: [],
      gaze: AHEAD, nose: AHEAD, face: faceAhead(), watches: null, beside: null, glances: null, landed: null, balls: null, site: null, gift: null, company: null, on: null, ...more };
    changes(man);
    const half = halfOf(man), number = d => Math.floor((man.at + d) / field.S);
    man.on = { from: number(-half + TINY), to: number(half - TINY), thaws: null };
    (heap.stands ??= []).push(man.on);
    places(man);
    men.push(man);
    return man;
  }
  // The things for one that somebody has in a hand, as long as that is `open`: in `its` list (`things`), the site's or that of whoever brings it something (`gift`: gift.js).
  const held = ({ site, gift }) => (site ?? gift)?.things ?? NONE;
  const inHand = (man, its, open) => ({
    // One is at (x, y), its middle, turned by `rot`: a part, a piece of one, or something else made of `squares`. `behind`: it is behind the snowman, `front`: before whoever has it.
    shows(part, x, y, { rot = 0, squares = null, behind = false, front = false } = {}) {
      if (!open()) return;
      let one = its.things.find(thing => thing.part === part);
      if (!one) {
        const { list } = around(squares ?? partSquares(man.look, part));
        if (!list.length) return;
        its.things.push(one = { part, squares: list, picture: null });
      }
      Object.assign(one, { x, y, rot, behind, front });
    },
    // It is gone from the hand.
    drops(part) { if (open()) its.things = its.things.filter(thing => thing.part !== part); },
  });
  // A point on the page that goes along with the heap: a movement keeps it from its first frame to its last, and the page can scroll meanwhile (scene.js).
  const goesAlong = ({ heap }, { x, y, ...more }) => { const { x0, y: edge } = heap; return { ...more, get x() { return x + (heap.x0 - x0); }, get y() { return y + (heap.y - edge); } }; };
  // What building.js does with it. Each does nothing any more once it has ended.
  const siteOf = (man, site) => {
    const open = () => man.site === site, ballOf = i => site.rolling.find(one => one.i === i), full = i => ballsOf(man.look)[i];
    const begins = (i, x, more) => { const one = { i, x, y: 0, across: BEGINS, tall: BEGINS, angle: 0, front: null, held: false, patted: null, ...more }; one.y = groundFor(man, one); site.rolling.push(one); return one; };
    return {
      man, open, gs: site.gs,
      ends: () => { if (open()) ends(man); },
      // How large ball i will be, in page pixels: half of it.
      radius: i => full(i).across / 2 * man.s,
      // Where ball i is now, its middle, and how far it reaches to the side and up from there: { x, y, R, high }. Null when it isn't lying or carried about (any more).
      ball(i) { const one = open() && ballOf(i); return one ? goesAlong(man, { x: one.x, y: one.y, R: one.across / 2 * man.s, high: one.tall / 2 * man.s }) : null; },
      // Where the middle of ball i belongs on the others, and the middle of a part of its dress (or of a piece of one).
      spot(i) { const { top, tall, dc } = full(i); return goesAlong(man, { x: man.x + dc * man.s, y: man.y + (top + tall / 2) * man.s }); },
      placeOf(part) { const { c, r } = around(partSquares(man.look, part)); return goesAlong(man, { x: man.x + c * man.s, y: man.y + (r + 0.5) * man.s }); },
      // Ball i lies at x and rolls from there to `to` with whoever pushes it: front() is where that one's front is.
      roll(i, x, to, front) { if (open()) begins(i, x, { from: x, to, front }); },
      // It is there.
      rolled(i) { const one = open() && ballOf(i); if (one) { rollsTo(man, one, one.to); one.front = null; one.across = one.tall = full(i).across; one.y = groundFor(man, one); } },
      // Ball i is patted, or something has come down on it: it gives by so many rows for a moment, and snow falls off it.
      pat(i, by = 1) {
        if (!open()) return;
        const one = ballOf(i);
        if (one) { one.patted = { at: last, by }; specks(one.x, one.y + one.tall / 4 * man.s, man.s, 1 + by, SNOW, 0.4); }
        else if (i < man.n) { man.landed = { at: last, i, by }; const { x, y } = middleOf(man, i); specks(x, y, man.s, 1 + by, SNOW, 0.4); }
      },
      // Somebody has ball i: its middle is there now.
      holds(i, x, y) { const one = open() && ballOf(i); if (one) Object.assign(one, { held: true, front: null, x, y }); },
      // It is in place, with its weight: `shift` columns beside where it belongs (nudge brings it there).
      sets(i, shift = 0) {
        if (!open()) return;
        if (site.heads && i === wholeAt(man.look) - 1) site.sets = { i, shift }; else isSet(man, i, shift);
      },
      // The one on top is pushed so many columns nearer to where it belongs; there it settles.
      nudge(by = 1) {
        if (!open() || !man.shift) return;
        man.shift -= Math.sign(man.shift) * Math.min(Math.abs(man.shift), by); man.picture = null;
        if (!man.shift) man.landed = { at: last, i: man.n - 1, by: 1 };
      },
      ...inHand(man, site, open),
      // It is on the snowman.
      wears(part) {
        if (!open()) return;
        site.things = site.things.filter(thing => thing.part !== part);
        man.has.add(part); man.picture = null;
        if (part === 'hat') man.hop = { at: last, high: own.hop * 0.5 };
      },
      // A little snow flies up there.
      specks(x, y, n = 2) { if (open()) specks(x, y, man.s, n, SNOW, 0.5); },
      // From now on it looks at this one.
      looks(me) { if (open()) man.watches = me; },
      // It is all there: the big one beside it sees it.
      done() { if (open()) greets(man); },
      // Where the hat is, for what twinkles on it.
      hatAt: () => goesAlong(man, { x: man.x, y: man.y + (hatRow(man.look) - 2) * man.s }),
    };
  };
  function isSet(man, i, shift) {
    man.site.rolling = man.site.rolling.filter(one => one.i !== i);
    man.n = i + 1; man.shift = shift; changes(man);
    const { x, y } = middleOf(man, i), low = y + man.balls[i].tall / 2 * man.s;
    man.landed = { at: last, i, by: i ? 2 : 1 };
    specks(x + shift * man.s, low, man.s, i ? 6 : 3);
  }
  // After everything else of a frame: the heads that were set down in it are on, where nothing has come in between.
  // (Asked in every frame, also where nothing stands: nothing is made for it then.)
  const setsOne = ({ site }) => site?.sets;
  function settles() {
    if (men.length && men.some(setsOne)) for (const man of [...men]) {
      const { site } = man;
      if (!site?.sets) continue;
      const { i, shift } = site.sets;
      site.sets = null;
      if (!goesOn(man)) { ends(man); continue; }
      isSet(man, i, shift);
      site.heads();
    }
  }
  const groundFor = ({ heap, s }, { x, across, tall }) => heap.y - standsAt(heap, x, across / 4 * s) * field.S - tall / 2 * s;
  // On to where its pusher's front is, but never back: it turns by as much as it went, gets larger and takes the snow it comes over.
  function rollsTo(man, one, x) {
    const { s } = man, { from, to, i } = one, dir = Math.sign(to - from) || 1, goes = clamp((x - one.x) * dir, 0, (to - one.x) * dir);
    if (!goes) return;
    const was = one.x, R = one.across / 2 * s;
    one.x += dir * goes; one.angle += dir * goes / R;
    one.across = one.tall = Math.round(lerp(BEGINS, ballsOf(man.look)[i].across, Math.sqrt(clamp((one.x - from) / ((to - from) || 1), 0, 1))));
    if (Math.floor(was / field.S) !== Math.floor(one.x / field.S)) {
      takes(man, i, (was + one.x) / 2, Math.abs(one.x - was) + field.S);
      if (Math.random() < 0.35) specks(one.x, one.y + R, s, 1);
    }
  }
  function rolls(man, dt) {
    for (const one of man.site.rolling) {
      if (one.held) continue;
      if (one.front) { const dir = Math.sign(one.to - one.from) || 1; rollsTo(man, one, one.front() + dir * one.across / 2 * man.s); }
      const y = groundFor(man, one), step = kind.ball.follows * field.S * dt / SECOND;
      one.y += clamp(y - one.y, -step, step);
    }
  }
  // Whether snow may lie there: the weather is on, and it isn't the bottom of the screen with that switched off.
  const mayStand = heap => snows && mayLieOn(field, heap);
  // Whether building can go on: all of its builders are at it, and what it stands on is where it was.
  function goesOn({ heap, site: { gs, from, holds } }) {
    const { pieces, y, goneAt } = heap;
    return mayStand(heap) && (!holds || holds()) && goneAt == null && gs.every(isCurrent) && y === from.y && pieces.length > 0 && pieces[0].x1 === from.x1 && pieces.at(-1).x2 === from.x2;
  }
  // The one way it ends, in whatever way. (A second time that changes nothing.)
  function ends(man) {
    const { site } = man;
    if (!site) return;
    man.site = null; man.shift = 0; man.landed = null;
    if (man.n < wholeAt(man.look)) { crumbles(man, site); return; }
    for (const part of dressOf(man.look)) man.has.add(part);
    man.born = last; counts.finished++;
    greets(man);
    changes(man);
  }
  // The big one beside it looks down at it for a moment, once.
  function greets(man) {
    const { beside: big } = man;
    man.beside = null;
    if (big && men.includes(big)) big.glances = { to: man, since: last };
  }
  function crumbles(man, { rolling }) {
    const { heap, s, snow, look } = man, here = heapStays(man), falls = (i, x, y, across) => {
      splat(x, y, s, { power: 0.5 + across / 18 });
      specks(x, y + across / 2 * s, s, across, SNOW, 0.6);
      if (here && snow[i].units) givesBack(heap, x, snow[i], across * s);
    };
    ballsOf(look, 0, man.n).forEach(({ across, top }, i) => falls(i, man.x, man.y + (top + across / 2) * s, across));
    // (One that was up in somebody's hands comes down first.)
    for (const one of rolling) {
      const { i, x, y, across, tall } = one;
      if (!one.held || !here) falls(i, x, y, across);
      else flies(man, { picture: pictureOf(loneBall(across, tall), s, 0.5), x, y, R: tall / 2 * s, across, s, snow: snow[i].units ? { ...snow[i] } : null });
    }
    goes(man);
  }
  function goes(man) {
    const i = men.indexOf(man);
    if (i >= 0) men.splice(i, 1);
    man.site = null; changed++;
    const left = man.heap.stands?.filter(one => one !== man.on) ?? [];
    man.heap.stands = left.length ? left : null;
  }

  // ---------- coming apart ----------
  // A ball or the hat in the air: its middle at (x, y), `R` how far down it reaches from there. (Behind the windows that one was behind.)
  const flies = ({ behind }, more) => air.push({ behind, vx: 0, vy: 0, wait: 0, rot: 0, spin: 0, age: 0, lies: null, light: 1, snow: null, ...more });
  function hatFlies(man, vx, vy, wait = 0) {
    if (!man.has.has('hat')) return;
    const { list, c, r } = around(man.form.part(man, 'hat')), { x, y, s } = man;
    man.has.delete('hat');
    sails(man, list, x + c * s, y + (r + 0.5) * s, vx, vy, wait);
  }
  // Something light with its middle there: down it comes slowly, lies there and is gone.
  function sails(man, list, x, y, vx = 0, vy = 0, wait = 0) {
    const { s, u } = man;
    flies(man, { hat: true, picture: pictureOf(list, s, 0.5), x, y, R: (Math.max(...list.map(([, row]) => row)) + 0.5) * s, s: u, vx: vx * u, vy: -vy * u, wait, light: own.light, spin: pick([-1, 1]) });
  }
  // Whoever had something for it in a hand lets go of it.
  const letsGo = man => { for (const { squares, x, y } of held(man)) sails(man, squares, x, y); };
  // Coal, twigs, the carrot and the scarf: they fly off as what they are, square by square.
  function dressFlies(man, parts, dir, power) {
    const { s, u } = man;
    for (const part of parts) for (const piece of PIECES[part] ?? []) if (man.has.has(part)) man.has.delete(piece);
    for (const part of parts.flatMap(part => [part, ...(man.has.has(part) ? [] : PIECES[part] ?? [])])) if (man.has.has(part)) {
      for (const [c, r, color] of man.form.part(man, part)) if ((part !== 'scarf' || (c + r) % 2) && !coveredAt(man, man.x + c * s, man.y + (r + 0.5) * s)) {
        fx.emit({ kind: 'square', x: man.x + c * s, y: man.y + (r + 0.5) * s, vx: (dir * power * 0.5 + rand(-8, 8)) * u + c * 1.5 * s, vy: -rand(0.3, 1) * power * u, g: 150 * u, life: rand(500, 800), size: 1, color, fade: 0.8 });
      }
      man.has.delete(part);
    }
  }
  // (`across` is how many of its pixels, `u`, it is.)
  function ballFlies(man, i, vx, vy, wait = 0) {
    const { x, y } = middleOf(man, i), { s, u } = man, wide = man.balls[i].across * s;
    flies(man, { picture: man.form.loose(man, i), x, y, R: man.balls[i].tall / 2 * s, across: wide / u, s: u, vx: vx * u, vy: -vy * u, wait, spin: vx * u / (wide / 2), snow: man.form.snow(man, i) });
  }
  // What it stood on is gone: down it comes, one ball after the other, and its hat last.
  function falls(man) {
    man.balls.forEach((_, i) => ballFlies(man, i, rand(-4, 4), 0, i * own.apart));
    hatFlies(man, 0, 0, man.balls.length * own.apart);
    dressFlies(man, DRESS, 0, 12);
    goes(man);
  }
  // Knocked down to that side, all of it.
  function bursts(man, dir, hard) {
    const [along, up] = own.bursts, k = hard ? 1 : 0.55;
    man.balls.forEach((_, i) => { const part = (i + 1) / man.balls.length; ballFlies(man, i, dir * along * k * (0.35 + 0.65 * part) + rand(-6, 6), up * k * (0.5 + 0.5 * part) + rand(0, 8)); });
    splat(man.x, man.y + man.balls.at(-1).top * man.s / 2, man.u, { power: hard ? 1.8 : 1.2 });
    hatFlies(man, dir * 12, hard ? 95 : 70);
    dressFlies(man, DRESS, dir, up * k);
    goes(man);
  }
  function loses(man, dir) {
    const i = man.balls.length - 1, [along, up] = own.flies;
    ballFlies(man, i, dir * along, up);
    hatFlies(man, dir * 8, 80);
    man.form.loses(man, dir);
  }

  // The ground something falls on between two heights, at x: the heap, or null.
  function groundAt(x, from, to) {
    let best = null;
    for (const heap of field.heaps.values()) if (heap.goneAt == null && heap.y >= from - TINY && heap.y <= to && (!best || heap.y < best.y) && ground.deep(heap, x).units >= 0) best = heap;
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
      if (!coveredAt(one, at, heap.y - one.R / 2)) { splat(at, heap.y - one.R / 2, one.s, { power: 0.6 + one.across / 16 }); specks(at, heap.y - standsAt(heap, at, one.R) * S, one.s, one.across); }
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
    man.turns++;
    // (One with somebody in it does what a large one does, however large it is: as with whom it hits, hits.js.)
    const { met, seat } = ball, size = ball.r * env.S / man.u, big = ball.thrown && (size >= large || (!!seat && !seat.free())), dir = Math.sign(ball.vx) || Math.sign(man.x - ball.x) || 1;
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
  function snowsOn(man, ball, size) {
    // (Where the ball touched it: from its middle towards the ball of the snowman it came upon, as far as it is thick.)
    const { at } = nearest(man, ball.x, ball.y), far = at ? Math.hypot(at.x - ball.x, at.y - ball.y) : 0, by = far ? Math.min(1, size * man.u / far) : 0;
    const x = ball.x + (at ? (at.x - ball.x) * by : 0), y = ball.y + (at ? (at.y - ball.y) * by : 0);
    // (Where some stays already there is no more of it: one that never melts can be hit any number of times.)
    const lies = new Set(man.snowed.map(String));
    man.snowed.push(...man.form.snowed(man, (x - man.x) / man.s, (y - man.y) / man.s - 0.5, size).filter(at => !lies.has(String(at))));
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

  // ---------- where it looks ----------
  // At whoever it was told to look at while it is built, and for a moment after; or for a moment down at the one that was built beside it: a point on the page. Else (null) gaze.js says where.
  function looksAt(man, at) {
    if (man.company?.at) return man.company.at();
    if (man.glances) {
      const { to, since } = man.glances;
      if (at - since > own.looks || man.headless || !men.includes(to)) man.glances = null;
      // (Down and to that side, both, wherever its head is.)
      else { const { x, y } = middleOf(man, man.balls.length - 1); return { x: x + Math.sign(to.x - man.x) * 25 * man.s, y: y + 31 * man.s }; }
    }
    const me = man.watches;
    if (!me) return null;
    if ((!man.site && at - man.born > own.looks) || !cast().includes(me)) { man.watches = null; return null; }
    return { x: me.x, y: me.bbox ? (me.bbox.t + me.y) / 2 : me.y - 3 * me.s };
  }
  // Somebody keeps that one company (company.js): it is theirs alone from now on, and what its face does meanwhile is theirs to say, until ends(). Then all of that is over, and its face its own again.
  function answers(man) {
    const its = man.company = { at: null, winked: null }, open = () => man.company === its && men.includes(man);
    return {
      // It looks at the point that at() gives in each step; where that is null, wherever it would by itself.
      looks(at) { if (open()) its.at = at; },
      winks() { if (open()) man.winks = its.winked = last; },
      hops(high) { if (open() && man.has.has('hat')) man.hop = { at: last, high, by: its }; },
      ends() {
        if (man.company !== its) return;
        man.company = null;
        if (man.winks !== null && man.winks === its.winked) man.winks = null;
        if (man.hop?.by === its) man.hop = null;
      },
    };
  }
  // Its face turns there in whole squares: to a side, up or down, each -1, 0 or 1; its eyes first, then its carrot.
  const squareOf = ([x, y]) => { const { beside, above, below } = own.gaze; return [Math.abs(x) < beside ? 0 : Math.sign(x), y < -above ? -1 : y > below ? 1 : 0]; };
  function turnsFace(man, at, still, dt) {
    if (man.stage || man.headless || !man.shown || !(man.has.has('face') || man.has.has('eye0') || man.has.has('eye1'))) { if (man.face.eyes !== AHEAD || man.face.nose !== AHEAD) { man.face = faceAhead(); man.gaze = man.nose = AHEAD; } return; }
    const i = man.balls.length - 1, { eyes, nose } = gaze.turns(man.face, middleOf(man, i), man.balls[i].across / 2 * man.s, dt, { still, told: looksAt(man, at) }), its = squareOf(eyes), after = squareOf(nose);
    if (its[0] !== man.gaze[0] || its[1] !== man.gaze[1]) { man.gaze = its; man.wink = null; }
    if (after[0] !== man.nose[0] || after[1] !== man.nose[1]) man.nose = after;
  }

  // ---------- each step ----------
  // Where it stands now; it sinks with the snow under it, and is snowed in rather than lifted by what falls. (Not by a picture of that snow which is about to be made
  // anew: in the last one there is none where a window was in front of it.)
  function places(man) {
    const { heap } = man;
    man.x = xOf(man);
    if (heap.goneAt == null && !(heap.dirty && !heap.waits)) man.units = Math.min(man.units, man.form.stands(man, man.units));
    man.y = heap.y - man.units * field.S;
  }
  // `wall`: the time of day. `gap`: the last step is a while ago. `still`: nothing moves by itself. `on`: whether the weather is; `flaky`: in which snowfall flakes are in
  // the air, or null, `wet` whether it snows, and `long` whether it does for longer than any shower by chance.
  function step(at, wall, now, { on, gap, still, flaky, wet, long = false }) {
    const dt = last === null ? 0 : clamp(at - last, 0, steps.longest);
    if (field !== now) ground = now && fieldGround(now, kind.ball);
    field = now; last = at; snows = on;
    if (!men.length && !air.length) return;
    if (gap || still) air.length = 0;
    for (const man of men) if (man.watches || man.glances) looksAt(man, at);     // (also of one without a face by now: that is over in a moment, else it would go on asking for frames)
    for (let i = men.length - 1; i >= 0; i--) stands(men[i], at, wall, { gap, still, flaky, wet, long }, dt);
    if (air.length) falling(dt);
  }
  function stands(man, at, wall, { gap, still, flaky, wet, long }, dt) {
    const { heap } = man;
    if (man.looked !== field.mark && heapStays(man)) { man.looked = field.mark; man.behind = inFrontOf(ledgeOf(heap), man.behind); }
    if (man.site) {
      if (!heapStays(man) || !goesOn(man) || gap) ends(man);
      else { places(man); if (!isSeen(man)) ends(man); else rolls(man, dt); }
      if (!men.includes(man)) return;
    }
    const here = heapStays(man);
    if (!here && !heapAway(man)) { if (man.shown && !gap && !still) falls(man); else goes(man); return; }
    if (here && heap.goneAt == null) {
      const half = halfOf(man) * man.form.foots;
      if (heap.whole && !carried(man, xOf(man), half)) { man.shown = false; man.mark = null; return; }      // (its window comes back just now, and hasn't all of its size yet)
      if (!carried(man, xOf(man), half)) { if (man.shown && !gap && !still) { man.x = xOf(man); falls(man); } else goes(man); return; }
      places(man);
      if (man.mark !== field.mark || gap) { man.mark = field.mark; man.shown = looksOut(man); }
      if (heap.shaken && !man.shaken && man.shown && !still && !gap && man.n > 1) man.wobble = { at, dir: Math.random() < 0.5 ? 1 : -1 };
      man.shaken = heap.shaken;
    } else if (!here) { man.shown = false; man.mark = null; man.wobble = man.hop = null; }
    if (man.wobble && (still || at - man.wobble.at >= own.wobbles)) man.wobble = null;
    if (man.hop && (still || at - man.hop.at >= HOPS)) man.hop = null;
    if (man.landed && (still || at - man.landed.at >= man.landed.by * PRESSED)) { man.landed = null; man.by = 0; man.picture = null; }
    if (!man.own) turnsFace(man, at, still, dt);
    if (man.site) return;
    melts(man, at, wall, { gap, wet, long });
    if (!man.own && flaky !== null && man.winked !== flaky && man.shown && man.stage < 2 && !man.headless && at - man.born >= own.stood && !cast().some(me => Math.abs(me.x - man.x) < own.alone * env.S && Math.abs(me.y - man.y) < own.alone * env.S)) {
      man.winked = flaky; man.winks = at;
    }
    if (man.winks !== null && at - man.winks >= own.winks) man.winks = null;
  }
  // From when the snow under it began to melt, or there was none any more, it goes from one picture to the next. Never back. Switched off, or on the floor when no
  // snow may lie there any more, it does all that in the time the lying snow has for it (and stops doing so when it may again: only the weather's own switch is for good).
  // In snow that goes on for `long` that snow may never melt. There it begins to by itself, after about as long as it would have taken: what was left of a shower (for each another part of one), and then as long as snow lies.
  function melts(man, at, wall, { gap, wet, long }) {
    const { on: under, heap: { h } } = man;
    man.done = Math.min(man.done ?? wall, wall);           // (with the clock set back: from then on)
    if (long && under.thaws === null) {
      const from = man.done + hash(Math.round(man.at), Math.floor(man.done / SECOND), 29) * longest + melting.lies;
      if (wall >= from) under.thaws = gap ? from : wall;   // (one that is older already, from when it snowed by chance, begins now)
    }
    if (under.thaws === null && !wet && heapStays(man)) {
      let bare = true;
      for (let c = Math.max(0, under.from - man.heap.first); bare && c <= Math.min(man.heap.n - 1, under.to - man.heap.first); c++) bare = !h[c];
      if (bare) under.thaws = wall;
    }
    if (under.thaws > wall) under.thaws = wall - Math.max(0, man.stage - 1) * own.melts / (STAGES - 1);      // (the clock was set back: on from the picture it is at)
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
  // The person's own of a single ball lies in front of the companions, as it did before they let go of it.
  const isAhead = man => man.own && man.stack.length === 1;
  function drawMen(now, ahead) {
    for (const man of men) if (man.shown && isAhead(man) === ahead) { if (man.behind.length) cut(man.behind, () => drawMan(man, now), man.site || man.gift ? null : () => boxOf(man, 12 * man.s)); else drawMan(man, now); }
  }
  function drawMan(man, now) {
    for (const one of held(man)) if (one.behind) drawThing(one, man.s);
    man.form.draw(man, now);
    for (const one of held(man)) if (!one.behind && !one.front) drawThing(one, man.s);
  }
  function draw(now) {
    drawMen(now, false);
    for (const one of air) if (one.behind.length) cut(one.behind, () => drawFlying(one)); else drawFlying(one);
  }
  function drawFlying(one) {
    if (one.wait > 0) { stamp(one.picture, one.x, one.y); return; }
    one.picture = kept(one.picture, one.picture.again);
    const fades = one.lies ? clamp((own.lies - one.lies.ms) / FADES, 0, 1) : 1;
    if (fades < 1) { env.ctx.save(); env.ctx.globalAlpha = fades; }
    stamp(one.picture, one.x + (one.sway ?? 0), one.y, one.rot);
    if (fades < 1) env.ctx.restore();
  }
  // How far it is tilted now, wobbling, and how high its hat is over it.
  function tiltOf({ wobble }, now) { const t = wobble ? clamp((now - wobble.at) / own.wobbles, 0, 1) : 1; return wobble ? wobble.dir * own.tilt * Math.sin(2.5 * TURN * t) * (1 - t) ** 1.5 : 0; }
  function hopOf({ hop, u }, now) { const t = hop ? clamp((now - hop.at) / HOPS, 0, 1) : 0; return hop ? 4 * hop.high * u * t * (1 - t) : 0; }
  function drawBuilt(man, now) {
    const { x, y, s, look, stage, has, site, heap } = man, half = halfOf(man), rot = tiltOf(man, now);
    // What has just come down on it presses it, and it comes up again row by row: the ball that was hit most, those under it half as much.
    const by = man.landed ? Math.max(0, man.landed.by - Math.floor((now - man.landed.at) / PRESSED)) : 0;
    if (by !== man.by) { man.by = by; man.picture = null; }
    const press = by ? man.balls.map((_, i) => (i === man.landed.i ? by : i < man.landed.i ? Math.ceil(by / 2) : 0)) : null;
    if (man.n) {
      // (Its face is a picture of its own, one for each way it can look.)
      const its = only => manSquares(look, stage, { n: man.n, has: part => has.has(part), snowed: man.snowed, gaze: man.gaze, nose: man.nose, press, shift: man.shift, only });
      if (!man.picture?.good()) man.looks = new Map();
      man.picture = kept(man.picture, () => pictureOf(its('body'), s));
      stamp(man.picture, x, y, rot);
      const key = `${man.gaze},${man.nose}`;
      if (!man.looks.has(key)) { const squares = its('face'); if (squares.length) counts.pictures++; man.looks.set(key, squares.length ? pictureOf(squares, s) : null); }
      if (man.looks.get(key)) stamp(man.looks.get(key), x, y, rot);
      if (man.winks !== null && now - man.winks < own.winks) stamp(man.wink = kept(man.wink, () => pictureOf(winkSquares(look, stage, man.gaze), s)), x, y, rot);
      if (has.has('hat')) {
        man.hat = kept(man.hat, () => pictureOf(partSquares(look, 'hat'), s));
        const up = hopOf(man, now), slid = (hatRow(look, stage) - hatRow(look)) * s;
        // (It goes with the head, which is up there, and down with it.)
        const high = -man.balls.at(-1).top * s, down = press ? (ballsOf(look, stage, man.n, press).at(-1).top - man.balls.at(-1).top) * s : 0;
        stamp(man.hat, x + Math.sin(rot) * (high + up), y + slid - up + (1 - Math.cos(rot)) * high + down);
      }
      drawOver(field, heap, x - half, x + half);
    }
    if (!site) return;
    for (const one of site.rolling) {
      // (One that is rolled is a picture for each size and each bit it has turned; patted, it is lower and wider for a moment.)
      const p = one.patted ? Math.max(0, one.patted.by - Math.floor((now - one.patted.at) / PRESSED)) : 0, across = one.across + 2 * Math.ceil(p / 2), tall = Math.max(2, one.tall - p);
      const k = ((Math.round(one.angle / TURN * TURNS) % TURNS) + TURNS) % TURNS, key = `${across},${tall},${k}`;
      let picture = site.pictures.get(key);
      if (!picture?.good()) site.pictures.set(key, picture = pictureOf(loneBall(across, tall, k * TURN / TURNS), s, 0.5));
      stamp(picture, one.x + (across % 2 ? 0 : s / 2), one.y + (one.tall - tall + (tall % 2 ? 0 : 1)) * s / 2);
      if (!one.held) drawOver(field, heap, one.x - one.across / 4 * s, one.x + one.across / 4 * s);
    }
  }
  const drawThing = (one, s) => { one.picture = kept(one.picture, () => pictureOf(one.squares, s, 0.5)); stamp(one.picture, one.x, one.y, one.rot); };
  // What somebody has in its mouth, which is before all of them.
  function drawFront(now) { drawMen(now, true); for (const man of men) if (man.shown) for (const one of held(man)) if (one.front) cut(man.behind, () => drawThing(one, man.s)); }

  // Whether companions build none there: one of theirs (but `beside`, which is to get another one) stands in that heap or is being built there, or as many as may be are on the page, or no snow may lie there (`may`). (One `aside` of one of the
  // person's own takes only the room it stands on, and such a one has room for it wherever one of theirs is.)
  const spans = ({ from: { span: [from, to] } }, x1, x2) => to > x1 && from < x2;
  const full = (heap, beside = null, may = !!field && mayLieOn(field, heap)) => men.filter(man => !man.own).length >= own.most || (!beside?.own && men.some(man => !man.own && !man.aside && man.heap === heap && man !== beside)) || !may;
  return {
    all: men, step, settles, draw, drawFront, isAhead, boxOf, claim, nearest, hit, full,
    // For those of one's own (stacks.js): one begins, has other balls, is gone; its hat and what else it wears fly off it.
    begins, changes, goes, hatFlies, dressFlies, middleOf, heapStays, tiltOf, hopOf, specks, looksAt, answers, inHand, letsGo,
    ground: () => ground, has: man => men.includes(man),
    // (Another number whenever what stands there is another.)
    changed: () => changed,
    // Those a ball can touch now where it is. (Not where a window is in front of one: before that it goes past.)
    touchable: (x, y) => men.filter(man => man.shown && !coveredAt(man, x, y)),
    // One of those who build something was hit: that is the end of it.
    busy: me => { for (const man of [...men]) if (man.site?.gs.some(g => g.me === me)) ends(man); },
    builds: me => men.some(man => !!man.site?.gs.some(g => g.me === me)),
    // Whether one is being built there, with all that is rolled for it.
    sites: (heap, x1, x2) => men.some(man => man.heap === heap && !!man.site && spans(man.site, x1, x2)),
    // Whether a place is taken by one (`but` that one), or by what is rolled for it.
    inTheWay: (heap, x1, x2, but = null) => men.some(man => man !== but && man.heap === heap && (man.site ? spans(man.site, x1, x2) : man.x + reachOf(man) > x1 && man.x - reachOf(man) < x2)),
    // Those on that heap (but that one), as what is in the way of whoever builds there: { x, y, half, own }.
    standOn: (heap, but = null) => men.filter(man => man !== but && man.heap === heap).map(man => {
      const [from, to] = man.site?.from.span ?? [man.x - reachOf(man), man.x + reachOf(man)];
      return { x: (from + to) / 2, y: heap.y, half: (to - from) / 2, own: man.own };
    }),
    // What is being built beside one of the person's own ends now.
    endsAside() { for (const man of [...men]) if (man.site?.holds) ends(man); },
    // Whether something moves. (Building needs nothing: those who do it move.)
    moves: () => air.length > 0 || men.some(man => man.shown && (man.wobble || man.hop || man.landed || man.watches || man.glances || man.clears !== null || man.sinks !== null || (!man.site && man.heap.goneAt != null))),
    any: () => men.length + air.length > 0,
    // Gone at once.
    clear() { for (const man of [...men]) goes(man); air.length = 0; last = null; },
    // Only to look at.
    now: () => ({ men, air, ...counts }),
  };
}
