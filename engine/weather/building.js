// Companions build a snowman (snowman.js), in about a quarter of a minute. One alone: it pushes snow together and rolls it into a ball that grows before it, pats it firm, rolls
// a smaller one, lifts that over its head, wobbles under it and sets it on top with a hop. Then it digs out what the snowman wears and puts it on, thing by thing: coals for
// eyes and buttons, a carrot, one long stick for both arms, a hat. A step back, a look, and there they stand.
// Two do it together: each rolls a ball, the one lifts while the other holds what stands there, and a head that came down beside its place is pushed right by the other.
// Theirs has a scarf in the friend's color. They dress it by turns, each from its side, and whoever waits watches, with what it brings in its hand.
// There are three sizes, for two as for one alone: a big one of three balls, a small one of two, and a tiny one of two little balls. Which it is goes by chance, by the room there is and by who builds it, and never is it
// the same one twice in a row (likes); one that somebody chose is the largest there is room for. The big one is hard work for one alone: the last ball gets up only with the second heave. The tiny one is made with a light hand and a lot of love: they bow down to it to dress it.
// There is one on an edge, but a tiny one can come beside a big one that stands there, one of theirs or one of the person's own (bigsOn; parents.js says which, and when), by whoever is free, one or two: as close as parent and child,
// looking the same way.
//
// Whoever does it does it with the body it has: on its legs or pushing itself along (GLIDES), with its hands or with its head. Everything that isn't theirs is the site's,
// and when anything ends this, the site knows by itself what becomes of it: here is only what they do, each movement with what leads up to it and how it settles.
//
// Before it begins the whole of it is fitted into what can be seen of the edge (fit): all ways, where each of them stands before and after, and the room above. Nobody
// crosses over to the other side. The numbers are `building` in snow.js.
import { clockNow } from '../clock.js';
import { env, animate, wait, tick, clamp, hash, lerp, easeOut, isCurrent, Cancelled } from '../core.js';
import { bodyAt, cast, baseOf, handPoint, marginOn, onScreen, setShape, spanOf, spotScale, standHere, takesPlace } from '../companion.js';
import { hooks } from '../hooks.js';
import { gatherings } from '../activity.js';
import { walkStyle } from '../catalog.js';
import { travelTo } from '../travel.js';
import { stopHere } from '../pointer.js';
import { apart, mixHex, toLab } from '../color.js';
import { mainColors } from '../maincolors.js';
import * as world from '../world.js';
import { asLongAs, footing } from '../abilities/footing.js';
import { ting, glints } from '../abilities/gilded.js';
import { floatHeart } from '../abilities/hearts.js';
import { EMPTY } from '../abilities/weapons.js';
import { depthAt, heapOn } from './field.js';
import { BEGINS } from './snowman.js';
import { allSeen } from './hidden.js';
import { around, ballsOf, dressFor, dressOf, partSquares, PIECES, reachOf as reachOfMan } from './manlook.js';
import { createParents } from './parents.js';
import { armOn, hasHands, hoversBy, limbOf, mouthOf, onHead, roomFor, wayBy } from './builders.js';

// Ways to walk that jump, blink, fly or roll it out of the edge's line: a ball can't be pushed like that.
const GLIDES = new Set(['none', 'hop', 'zip', 'rubberband', 'lidwalk', 'pumpkinhop', 'bunnyhop', 'tumble', 'stiffhop']);
const UNLIKE = 0.12;                                      // how far apart the colors of its scarf and its hat are at least (OKLab)
const DYES = ['#3D86E0', '#3FB56C', '#D23FB0', '#E8842C'];     // for one that is only black and white
const LOVE = ['#FFD3E1', '#FF6F96', '#D93D6E'];           // the heart over a tiny one
const TURN = 2 * Math.PI, TINY = 1e-6, NONE = [];         // (sums of fractions of a pixel aren't exact)
// From 0 to 1: evenly at both ends; and a little too far first, then back.
const smooth = t => t * t * (3 - 2 * t), overshoot = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

let built = -Infinity, last = null;                       // the last start by two and the last size, outside builds beside a stack

// The sizes in the order somebody would like to build them, the best first, without that of the last one (`before`): never the same twice in a row. By chance (`drawn`): the first one on a page by how `often` each comes; and
// then so that in the end each has come that often all the same. (For that each two of the three follow one another in half of all, less what the third one has.)
export function inTurn(sizes, before, drawn) {
  const names = Object.keys(sizes).filter(name => sizes[name].often > 0), all = names.reduce((sum, name) => sum + sizes[name].often, 0), share = name => sizes[name].often / all;
  if (names.length < 2 || !names.includes(before)) before = null;
  const weight = name => Math.max(TINY, before ? 0.5 - (1 - share(before) - share(name)) : share(name)), draws = new Map(names.map((name, k) => [name, drawn(k) ** (1 / weight(name))]));
  return names.filter(name => name !== before).sort((a, b) => draws.get(b) - draws.get(a));
}

// field(): the snow, or null while there is no weather. lying(): the snowball for the person, or null. another(asked): whether this snowfall has one to come (one beside a big one is besides). drawn(k): by chance a number from 0 to 1 for each k, the same ones till the next snowman is begun.
// waits(): somebody chose a play that is on, or waits for its snow: until it is over no big one gets a tiny one beside it but by those who chose. handFree(), leaves(): see parents.js; only where the person has snowmen of their own.
export function createBuilding({ kind, men, field, upToNow, lying, another, waits, drawn, handFree, leaves }) {
  const { building: own, playing, up: { every } } = kind;
  const SIZES = Object.keys(own.sizes);                  // from the largest to the smallest
  const parents = createParents({ kind, men, handFree, leaves });
  let bigs = 0;                                          // how many big ones were finished

  // Which sizes there may be now, the one they'd like best first. `asked`: somebody wants to see one, so the last one's size is there, too, after all others.
  const likes = (asked = false) => { const all = inTurn(own.sizes, last, drawn); return asked && last && !all.includes(last) && own.sizes[last].often ? [...all, last] : all; };

  // The big ones on a heap that get a tiny one beside them now: each one's time has come (parents.js), and it stands on an edge that is long enough, enough of which stays free with both of them on it, to press into and to walk on.
  // `asked`: see plan. By itself none comes while waits() says so, and beside one of the person's own nobody builds who was asked to. `beside`: beside which: 'big', any that stands there; 'own', one of the person's; or just that one;
  // null, none of the person's; undefined, whatever there is. For one `alone`, or two.
  function bigsOn(heap, { asked = false, beside, alone = true } = {}) {
    if ((asked !== true && waits()) || heap.goneAt != null) return NONE;
    const isMeant = man => (man.own ? !asked && beside !== null && (beside === undefined || beside === 'big' || beside === 'own' || beside === man) && parents.isTime(alone, true) : (beside === undefined || beside === 'big' || beside === null) && (!!asked || parents.isTime(alone, false)));
    return men.all.filter(man => man.heap === heap && isMeant(man) && parents.isDue(man) && !men.full(heap, man) && staysFree(heap, man));
  }
  function staysFree(heap, big) {
    const { edge, free } = own.beside, { S, W } = field(), { n, x0, show } = heap, from = Math.max(0, Math.ceil(-x0 / S)), to = Math.min(n, Math.floor((W - x0) / S));      // (what of it is on the page)
    if (to - from < edge) return false;
    let left = -parents.takes(big) / S;
    for (let c = from; c < to; c++) if (show[c] && !men.inTheWay(heap, x0 + c * S, x0 + (c + 1) * S)) left++;
    return left >= free * (to - from);
  }
  const isParent = (big, alone = true) => men.has(big) && !!field() && bigsOn(big.heap, { beside: big.own ? big : null, alone }).includes(big), besideDue = () => !!field() && men.all.some(man => (man.own || man.awaits) && isParent(man));
  // What they could build on that edge now, what they'd like best first: { size, big: beside which, or null, after: how many sizes they'd like better }. (Beside a big one it is a tiny one, whatever the last one was; where one of theirs
  // stands there is no other.) For somebody who chose it that is the largest one, only that a big one takes one `alone` too long.
  function wishesOn(ledge, { asked = false, beside }, alone) {
    const now = field(), heap = now && heapOn(now, ledge);
    if (!heap) return NONE;
    const bigs = asked === 'gift' ? NONE : bigsOn(heap, { asked, beside, alone }).map(big => ({ size: 'tiny', big, after: asked === true ? SIZES.length : 0 }));
    if ((beside !== undefined && beside !== null) || bigs.some(({ big }) => !big.own)) return bigs;
    const sizes = asked === true ? SIZES.filter(size => own.sizes[size].often > 0 && !(alone && size === 'big')) : (asked === 'any' || parents.isTime(alone, false)) && (asked === 'gift' || another(asked)) ? likes(asked) : NONE;
    return [...bigs, ...sizes.map((size, k) => ({ size, big: null, after: asked === true ? SIZES.indexOf(size) : k }))];
  }

  // ---------- where ----------
  // Half as wide as it is, whichever way it's turned, and how far all it is drawn with reaches to the side it pushes to (page pixels; a front that faces a way is mirrored to the left).
  const halfOf = (me, s = me.s) => Math.max(me.shapes.normal.bw, me.shapes.side.bw) / 2 * s, reachTo = (me, dir, s = me.s) => Math.max(me.shapes.normal.bw / 2, Math.abs(spanOf(me)[dir > 0 || (me.look?.design || me.design).body.faces === 'right' ? 1 : 0])) * s;
  // The free stretches of an edge for a snowman `high` page pixels high: what shows of it, up to whoever or whatever else is on it. [{ x1, x2 }]. others: those that stand there and stay. `clear`: how far its middle stays from their ends. `big`: the one it comes beside.
  // (At the bottom of the screen where none may lie: what could, for those who were asked to.)
  function stretches({ S, bottom }, heap, high, others, clear, big = null) {
    const { x0, n, show, limit, below, owner, usual } = heap, room = owner === world.FLOOR.id && !bottom ? below : limit, free = c => c >= 0 && c < n && show[c] && room[c] >= usual, all = [], ball = lying();
    for (const { x1, x2, room } of heap.pieces) {
      if (room < high) continue;
      for (let c = Math.floor((x1 - x0) / S), last = Math.floor((x2 - x0) / S); c <= last; c++) {
        if (!free(c)) continue;
        const from = c;
        while (c < last && free(c + 1)) c++;
        all.push({ x1: Math.max(x1, x0 + from * S), x2: Math.min(x2, x0 + (c + 1) * S) });
      }
    }
    const things = others.map(o => ({ x: o.x, y: o.y, half: halfOf(o) }));
    if (ball && ball.state !== 'flying' && ball.state !== 'rolling') things.push({ x: ball.x, y: ball.y, half: ball.r * S });
    // (To the person's own ones it keeps as far as the largest does, however small it is.)
    things.push(...men.standOn(heap, big).map(one => ({ ...one, half: one.half + (one.own ? (own.sizes.big.clear - clear) * S : 0) })));
    return things.filter(({ y }) => Math.abs(y - heap.y) < high).reduce((left, { x, half }) => left.flatMap(one => (x + half + S <= one.x1 || x - half - S >= one.x2 ? [one]
      : [{ x1: one.x1, x2: x - half - S }, { x1: x + half + S, x2: one.x2 }].filter(({ x1, x2 }) => x2 > x1))), all);
  }
  // Where on an edge these can build one of that size (beside `big`: see wishesOn), one place after the other, what costs them least first: { heap, ledge, x, s, size, parts, costs }. A part is what each of them does: { me, dir: to which side it pushes,
  // rolls: the balls it makes, one after the other, [{ i: which, from, to: where that begins and ends, begins, pushed: where it stands then }], begins: where it goes first, near: where it stands beside it, ends: and in the
  // end }. They stand there, and it comes between them; or they are only coming (`stays(o)`: who of the others won't have stepped aside by then), and it can be anywhere. `asked`: see plan. `enough`: how much snow there has to be on average.
  // `at`: only with its middle just there on the page.
  function* placesOn(ledge, builders, { size, big = null }, { stays = null, enough = own.sizes[size].deep, at: wanted = null } = {}) {
    const now = field(), heap = now && heapOn(now, ledge), edge = heap && ledge.geom();
    if (!edge || heap.goneAt != null) return;
    if (!big && men.full(heap, null, enough === 0 || undefined)) return;
    upToNow();
    const { S } = now, alone = builders.length < 2, sizeOf = me => (stays ? spotScale(me, { ledge }) : me.s), smaller = Math.min(...builders.map(sizeOf)), s = big ? parents.sizeFor(big, smaller) : smaller, { clear, way: [least, most], likes, short, back, ...needs } = own.sizes[size], high = needs.high * s;
    if (!s || (alone && size === 'big' && !reaches(builders[0], s))) return;
    const balls = ballsOf({ size }), sizes = balls.map(({ across }) => across / 2 * s), begun = BEGINS / 2 * s, [left, right] = [...builders].sort((a, b) => a.x - b.x), x1 = left.x, x2 = (right ?? left).x;
    const others = cast.filter(o => !builders.includes(o) && takesPlace(o) && (!stays || stays(o)));
    let free = stretches(now, heap, high, others, clear, big);
    // (Nothing between the two.)
    if (!stays) free = free.filter(one => one.x1 <= x1 + S && one.x2 >= x2 - S);
    if (!free.length) return;
    // The larger of the two pushes the larger ball, and makes the head, too, a little way behind where it stood. Of two balls the other's is the head: that is the lower one's, since there is little room above who has it on its own.
    const large = me => (size === 'big' ? 2 * halfOf(me, 1) : me.shapes.normal.bh + me.shapes.normal.leg) * sizeOf(me), first = alone || large(left) >= large(right) ? left : right;
    const makes = me => (alone ? balls.map((_, i) => i) : size === 'big' ? (me === first ? [0, 2] : [1]) : me === first ? [0] : [1]);
    // What doesn't depend on the place: how far from the edge of a ball it stands of which half is `r`, and of a new one that it rolls till it is as large as that (`from`); and how far from the snowman's when it stands right beside all of that. (Its head and its hat are seen whole, whoever is taller.)
    const frontAt = (me, dir, r) => { const half = r / sizeOf(me); return (me.shapes.normal.bw / 2 - roomFor(me, dir, [{ wide: half, tall: half, up: half }], { low: hoversBy(me) })) * sizeOf(me); };
    const frontFor = (me, dir, r) => ({ from: Math.max(frontAt(me, dir, begun), frontAt(me, dir, r)), to: frontAt(me, dir, r) });
    // (Bowed down to a tiny one it is lower than that, with all that sticks out of it.)
    const its = me => balls.map(({ across, tall, top }, k) => { const high = tall + (k < balls.length - 1 ? 0 : size === 'tiny' ? 3 : 5); return { wide: across / 2 * s / sizeOf(me), tall: high / 2 * s / sizeOf(me), up: (high / 2 - top - tall) * s / sizeOf(me), blunt: k > 0 }; });
    const beside = (me, dir) => sizes[0] + (me.shapes.normal.bw / 2 - Math.min(...(size === 'tiny' ? [0, lower(me)] : [0]).map(low => roomFor(me, dir, its(me), { ever: true, low })))) * sizeOf(me);
    const bodies = new Map(), bodyOf = (me, dir) => {
      const key = me === left ? dir : 2 * dir;
      if (!bodies.has(key)) { const its = sizeOf(me), reach = reachTo(me, dir, its), mine = makes(me);
        bodies.set(key, { mine, its, half: halfOf(me, its), margin: marginOn(me, edge, its), fronts: mine.map(i => frontFor(me, dir, sizes[i])), beside: beside(me, dir), reach, tail: Math.max(0, reach - reachTo(me, -dir, its)) }); }
      return bodies.get(key);
    };
    const partOf = (me, dir, x, one) => {
      const { mine: [i, ...more], its, half, margin, fronts: [front, ...others], beside, reach, tail } = bodyOf(me, dir), to = x - dir * (i ? sizes[0] + sizes[1] : 0);
      // (Whoever has the big one behind it works before that, and in the end stands on its other side.)
      const ends = big && (x - big.x) * dir > 0 ? big.x - dir * (parents.endsAt(big, -dir) + reach) : x - dir * (back * s + reach);
      const [a, b] = onScreen(me, its, Math.max(one.x1 + half, edge.x1 + margin), Math.min(one.x2 - half, edge.x2 - margin)), ofWay = at => ((to - at) * dir - begun - front.from) / S;
      const way = clamp(stays ? likes : ofWay(me.x), least, clamp(ofWay(dir > 0 ? a : b), least, most)), from = to - dir * way * S, begins = from - dir * (begun + front.from);
      const rolls = [{ i, from, to, begins, pushed: to - dir * (sizes[i] + front.to) }, ...more.map((i, k) => {
        const to = x - dir * (sizes[0] + sizes[i]), from = to - dir * short * sizes[i] / sizes.at(-1) * S;
        return { i, from, to, begins: from - dir * (begun + others[k].from), pushed: to - dir * (sizes[i] + others[k].to) };
      })];
      if ([ends, ...rolls.map(({ begins }) => begins)].some(at => at < a - TINY || at > b + TINY)) return null;
      return { me, dir, rolls, begins, near: x - dir * beside, ends, half, costs: Math.abs(begins - me.x) + (likes - way) ** 2 * S / 40 + own.tails * tail };
    };
    // (Beside a big one: on this side of it or on that. One alone comes from without.)
    const places = [], step = stays ? every * S : S;
    function* along({ x1, x2 }) {
      const from = x1 + clear * S, to = x2 - clear * S;
      if (big) { for (const x of [parents.childAt(big, -1, s), parents.childAt(big, 1, s)]) if (x >= from && x <= to) yield x; } else if (wanted !== null) { if (wanted >= from && wanted <= to) yield wanted; } else for (let x = from; x <= to; x += step) yield x;
    }
    for (const one of free) for (const x of along(one)) {
      if (alone) for (const dir of [1, -1]) { const part = (stays || (x - left.x) * dir > 0) && !(big && (x - big.x) * dir > 0) && partOf(left, dir, x, one); if (part) places.push({ x, parts: [part], costs: part.costs }); }
      else if (stays || (x > x1 && x < x2)) {
        const parts = [partOf(left, 1, x, one), partOf(right, -1, x, one)];
        if (parts.every(Boolean)) places.push({ x, parts: parts.sort((a, b) => a.rolls[0].i - b.rolls[0].i), costs: parts[0].costs + parts[1].costs });
      }
    }
    places.sort((a, b) => a.costs - b.costs);
    // (Beside one of the person's own: all of it, and whoever builds, wherever they stand meanwhile and after.)
    const boxesOf = ({ x, parts }) => [{ l: x - reachOfMan({ size }) * s, t: heap.y - high, r: x + reachOfMan({ size }) * s, b: heap.y }, ...parts.flatMap(({ me, near, ends, rolls }) => {
      const all = [near, ends, ...rolls.flatMap(({ begins, pushed }) => [begins, pushed])].map(at => bodyAt(me, at, heap.y, sizeOf(me)));
      const box = { l: Math.min(...all.map(({ l }) => l)), t: all[0].t, r: Math.max(...all.map(({ r }) => r)), b: heap.y };
      return [box, ...wayBy(me, box, { s: sizeOf(me) })];
    })];
    const wins = world.windowList(), seen = (x, up) => world.showsAt(ledge, x, heap.y - up, wins), at = x => Math.floor((x - heap.x0) / S);
    for (const place of places) {
      const { x, parts } = place, ways = [...parts.map(({ rolls }) => rolls[0].from), x], from = at(Math.min(...ways)), to = at(Math.max(...ways));
      let sum = 0;
      for (let c = from; c <= to; c++) sum += heap.h[c];
      if (sum / (to - from + 1) >= enough && [2, high / 2, high - 1].every(up => seen(x, up))
        && parts.every(({ me, ends, rolls }) => [ends, ...rolls.map(({ begins }) => begins)].every(at => world.visibleOn(ledge, at, heap.y, sizeOf(me), wins))) && (!big?.own || parents.leaves(big, boxesOf(place)))) yield { ...place, heap, ledge, s, size, big };
    }
  }
  // Whether one alone gets the last ball of a big one up there, whose pixels are `s`: from on its head, with a hop that isn't too high for it. (Its head as high as it is where it stands.)
  function reaches(me, s) {
    const { top, tall } = ballsOf({ size: 'big' }).at(-1), head = (me.y - me.jump - onHead(me).y) / me.s;
    return -(top + tall) * s / me.s - head + 2 <= own.reaches;
  }
  // Where they can build one now from where they stand, the one asked first, of the first size that there is room for: such a place with `alone`, and `span`: from where to where all of it goes on. Or null.
  // `asked`: see plan. `waits`: more snow is about to lie there, so they wait for that where a larger one would only need more of it. `fits(x1, x2)`: only where all of it may go on between there. `at`: see placesOn. `beside`: see bigsOn.
  function fit(builders, { asked = false, waits = false, fits = () => true, at = null, beside } = {}) {
    const alone = builders.length < 2, ledge = baseOf(builders[0].anchor);
    for (const wish of wishesOn(ledge, { asked, beside }, alone)) {
      const spanOfAll = ({ x, s, parts }) => { const { back } = own.sizes[wish.size], ends = parts.flatMap(({ rolls, half }) => rolls.flatMap(({ begins }) => [begins - half, begins + half])); return [Math.min(x - back * s, ...ends), Math.max(x + back * s, ...ends)]; };
      let found = null;
      for (const place of placesOn(ledge, builders, wish, { at })) { const span = spanOfAll(place); if (fits(...span)) { found = { ...place, alone, span }; break; } }
      if (!found && waits && !placesOn(ledge, builders, wish, { at, enough: 0 }).next().done) return null;
      if (found) return found;
    }
    return null;
  }

  // Where on that edge two who come there, or one alone, could build one: [{ x, at: where each of them begins, size, big: the one of the person's own it is beside, or null, after: how many sizes they'd like better, costs }]. stays(o): who of the others won't have stepped aside by then.
  // `asked`: see plan; then all that are larger are better, and one beside a big one is the last there is. `enough`, `at`: see placesOn.
  function placesFor(ledge, builders, stays, { asked = false, enough, at = null } = {}) {
    return wishesOn(ledge, { asked }, builders.length < 2).flatMap(wish => Array.from(placesOn(ledge, builders, wish, { stays, enough, at }), ({ x, parts, costs }) => (
      { x, size: wish.size, big: wish.big?.own ? wish.big : null, after: wish.after, costs, at: builders.map(me => parts.find(part => part.me === me).begins) })));
  }

  // ---------- who and when ----------
  // How this one would build one now, with the friend it has for it or alone: a script for its run token that says whether it came to that, or null: not here, or not now. `asked`:
  // somebody wants to see it, so it doesn't wait for the page's pace: 'any', as it would come by itself; true, just this was chosen, so it is the largest there is room for (sizesOn) and counts for nothing that comes by itself.
  // 'gift', it has a ball that nobody took (endings.js): then it needs only snow for one and room, not this snowfall's moment. claimed(beside): it has really begun, beside a big one or not. `fits`: see fit. `beside`: see bigsOn; what it
  // found one of the person's own for is that one's, and nothing else comes of it when that can't be any more.
  function plan(me, friend, { asked = false, claimed = () => {}, fits, beside } = {}) {
    const { wait: pace } = gatherings(), joins = friend && pace < Infinity, heap = me.anchor && field() && heapOn(field(), baseOf(me.anchor));
    // (Beside a big one whoever is free: one alone, too, where the two can't.)
    const all = [...(joins && (asked || due()) ? [{ who: [me, friend], beside }] : []), ...(!joins ? [{ who: [me], beside }] : heap && bigsOn(heap, { asked, beside }).length ? [{ who: [me], beside: beside === undefined ? 'big' : beside }] : [])];
    let found = null;
    const its = all.find(({ who, beside }) => (found = fit(who, { asked, fits, beside })));
    if (!its) return null;
    const two = its.who.length > 1, big = found.big?.own ? found.big : null, script = gs => together(gs, { asked, claimed, fits, beside: big });
    const play = g => (two ? hooks.playWith?.(me, [friend], script) ?? false : script([g]));
    play.others = its.who.slice(1);
    return play;
  }

  // Whether two may begin one by themselves again.
  const due = () => clockNow() - built > own.again * gatherings().wait;
  // For those who are there for it, one or two, with the tokens they have: whether it came to that. (`waits`: see fit.)
  const together = (gs, { claimed = () => {}, ...how } = {}) => build(gs, claimed, how);

  // The whole of it. (Looked at once more where they are now: it may have been a while since it was planned.) False when it can't be begun any more.
  async function build(tokens, claimed, how) {
    const seen = allSeen(tokens), builders = tokens.map(g => g.me), runs = builders.map(me => me.gen);
    for (const me of builders) standHere(me);
    const all = builders.every(me => me.anchor && deepUnder(me) >= playing.deep) && fit(builders, how);
    if (!all) return false;
    const { heap, ledge, x, s, size, alone, span, big } = all, look = dressFor({ ...colorsFor(builders), size, rows: rowsAt(x, size), face: big ? parents.facing(big) : -all.parts.find(({ me }) => me === builders[0]).dir });
    const site = men.claim({ heap, x, s, look, who: builders, gs: seen, most: own.takes, span, beside: big, ...(big?.own && parents.begins(big)) });
    if (!site) return false;
    if (!alone && !big?.own) built = clockNow();
    if (how.asked !== true && !big?.own) last = size;
    if (!how.asked || how.asked === 'gift') parents.notes(!!big?.own);
    if (big && !big.own) big.awaits = false;
    claimed(!!big);
    const gs = asLongAs(seen, site.open), parts = site.parts = all.parts.map(part => ({ ...part, g: gs[builders.indexOf(part.me)] }));      // (the site's to know, for a page that moves sideways meanwhile: scene.js)
    try {
      await (size === 'tiny' ? tinyOne : alone ? byOne : byTwo)({ site, ledge, s, x, size }, parts);
    } catch (e) {
      if (!(e instanceof Cancelled) || !tokens.every(isCurrent)) throw e;
    } finally {
      site.ends();
      if (size === 'big' && men.has(site.man)) site.man.awaits = bigs++ % 2 === 0;
      // (Whoever is still in the run it came with, also when the other one has left and its token says no for both.)
      for (const [k, me] of builders.entries()) if (me.gen === runs[k]) {
        straight(me);
      }
    }
    await staysOn(tokens, ledge);
    return true;
  }
  const deepUnder = me => { const now = field(), heap = now && heapOn(now, baseOf(me.anchor)); return heap ? depthAt(now, heap, me.x) : 0; };
  // One is a row higher or lower than the next, by its place, and never as high as another of its size that stands there.
  function rowsAt(x, size) {
    const rows = [-1, 0, 1], others = men.now().men.filter(({ look }) => look?.size === size).map(({ look }) => look.rows), k = Math.floor(hash(Math.round(x / env.S), 3, 11) * rows.length);
    return [0, 1, 2].map(i => rows[(k + i) % rows.length]).find((one, i) => i === rows.length - 1 || !others.includes(one));
  }
  // It ended on their way somewhere: they stay where they are on that edge. (The runtime takes along whoever moves along one: goAlong in runtime/index.js.)
  const staysOn = (tokens, ledge) => Promise.all(tokens.filter(({ me }) => me.moving).map(g => stopHere(g, [ledge])));

  // It stands there as anybody does.
  function straight(me) {
    Object.assign(me.pose, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null, blink: false, legs: 'stand' });
    me.bob = 0; me.nextMorph = 0;
    setShape(me, 'normal', 'front');
    if (me.rotAround === 'feet') Object.assign(me, { rot: 0, jump: 0 });
  }
  // One who stands there gets something out of the snow for a snowman of the person's own and puts it on that (gift.js). `site`: of what is said of one above, what this needs; `near`, `ends`: where it
  // stands for that and after, turned to it (`dir`). It goes on for as long as open() says so.
  async function brings(g, open, { site, ledge, thing, squares, dir, near, ends }) {
    const { me } = g, [its] = asLongAs([g], open), part = { me, g: its, dir, ends }, run = me.gen;
    standHere(me);
    try {
      ready(part);
      await goTo(part, ledge, near);
      await puts(part, { site }, thing, await fetches(part, { site }, thing, { squares, digs: 1, shakes: true }), { squares, firm: false, over: thing === 'hat' ? 4 : 2 });
      await proud([part], { site });
    } catch (e) {
      if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
    } finally { if (me.gen === run) straight(me); }
    await staysOn([g], ledge);
  }
  // How far its middle is from that of a snowman when it stands right beside all its balls, or `leans` on them (roomFor).
  function besideOf(me, dir, { balls, s }, leans = 0) {
    const k = s / me.s, wide = Math.max(...balls.map(({ across, dc }) => across / 2 + Math.abs(dc)));
    return wide * s + (me.shapes.normal.bw / 2 - roomFor(me, dir, balls.map(({ across, tall, top, dc }, i) => ({ wide: (across / 2 + Math.abs(dc)) * k, tall: tall / 2 * k, up: -(top + tall / 2) * k, blunt: i > 0 })), { low: hoversBy(me), leans })) * me.s;
  }

  // ---------- what they do ----------
  // Every one of these is told in what a body does (it leans, pushes, lifts, pats, holds something and puts it on), with whatever body it has: hands where it has some,
  // steps where it has legs. Whatever it holds is the site's (snowman.js) and is shown where this says, frame by frame.
  const { coal, twig } = kind.colors.man;
  const COAL = [[0, 0, coal]], STICK = Array.from({ length: 11 }, (_, c) => [c, 0, twig]);
  const hasLegs = me => !GLIDES.has(walkStyle(me.design)) && me.shapes.normal.leg > 0;
  const ahead = ({ dir }) => (dir > 0 ? 'right' : 'left');
  const topOf = me => me.y - me.jump - (me.shape.leg + me.shape.bh) * me.s;
  // How high up on the page it reaches with what it puts something on with: its hands, its mouth or its head.
  // (From its mouth it goes there with a toss of the head.)
  const reachOf = me => { const head = onHead(me).y, mouth = mouthOf(me); return hasHands(me) ? topOf(me) - 2 * me.s : mouth ? (mouth.y + head) / 2 : head; };
  // How high it has to hop for something up there: what it doesn't reach standing.
  const hopFor = ({ me }, y) => { const up = reachOf(me) - y; return up < me.s ? 0 : Math.min(up + me.s, own.jumps * me.s); };
  const eyes = ({ me }, to) => { me.pose.eyes = to; };
  // Its eyes on a point.
  function looksAt({ me }, x, y) {
    const dx = (x - me.x) / me.s, up = (topOf(me) - y) / me.s;
    me.pose.eyes = up > 3 && Math.abs(dx) < up ? 'up' : up < -12 && Math.abs(dx) < -up ? 'down' : dx > 2 ? 'right' : dx < -2 ? 'left' : up > 1 ? 'up' : 'center';
  }
  // Its arms: both, or the one on a side. (Whoever has none does without.)
  const arms = ({ me }, pose) => { if (hasHands(me)) me.pose.armL = me.pose.armR = pose; };
  const arm = ({ me }, side, pose) => { if (hasHands(me)) me.pose[`arm${armOn(me, side)}`] = pose; };
  // Its arm goes down to the snow: an arm longer than that is turned outward.
  function digsWith(part, side) {
    const { me } = part, limb = limbOf(me, side), high = limb && me.y - me.jump - limb.y;
    arm(part, side, 'down');
    if (limb && limb.long > high) me.pose[limb.which] = limb.turn(-side * (Math.acos(clamp((high - limb.thick) / limb.long, 0, 1)) + own.bends));
  }
  // Its near arm goes out towards a point, by so much of the way there from how it hangs (0 to 1), where it has one that turns and a free hand. (One so long that it would end in the ground goes out further, as high as that point.)
  function aims(part, to, u) {
    const { me, dir } = part, limb = limbOf(me, dir);
    if (!limb || limb.full) return;
    if (u < 0.01) { part.hangs = null; me.pose[limb.which] = 'side'; return; }
    part.hangs ??= limb.angle;
    const x = to.x - limb.x, y = to.y - limb.y, deep = y > 0 && limb.y + limb.long * y / Math.hypot(x, y) > me.y;
    const way = Math.atan2(deep ? -dir * Math.sqrt(Math.max(0, limb.long ** 2 - y ** 2)) : -x, y) - part.hangs;
    me.pose[limb.which] = limb.turn(part.hangs + u * Math.atan2(Math.sin(way), Math.cos(way)));
  }
  // It leans by so much: over its lower corner, which stays on the ground (and so high off it besides). A wide one leans less: its middle never comes up by more than
  // two of its pixels. One that hovers comes down to the snow for what it does there, no part of it into that: `part.low`, 1 is all the way.
  const tilt = ({ me, low = 0 }, rot, jump = 0) => {
    const most = Math.asin(Math.min(1, 4 / me.shape.bw));
    me.rot = clamp(rot, -most, most);
    me.jump = jump + (Math.sin(Math.abs(me.rot)) * (hoversBy(me) ? reachTo(me, Math.sign(me.rot)) / me.s : me.shape.bw / 2) - low * hoversBy(me)) * me.s;
  };
  // One that hovers comes down to the snow, or up again (`to` is 0), as far as it is at t of that.
  const sinks = (part, t, to = 1) => { part.low = to ? Math.max(part.low ?? 0, smooth(t)) : Math.min(part.low ?? 0, 1 - smooth(t)); };
  // Squashed or stretched for so long, then it comes back by itself.
  const shaped = (me, name, ms) => { me.shape = { ...(me.shapes[name] || me.shapes.normal) }; me.nextMorph = clockNow() + ms; };
  // It stands there turned to the front (one whose front looks to a side, to the snowman), what it carries put away.
  const ready = part => { setShape(part.me, 'normal', 'front', part.dir); part.me.pose.grip = EMPTY; eyes(part, ahead(part)); };
  // Its feet while it goes somewhere by this: step() once a frame, done() when it is there.
  function stepping(me) {
    const p = me.pose, legs = hasLegs(me);
    let last = clockNow(), b = false;
    return { step() { if (legs && clockNow() - last >= own.steps) { last = clockNow(); b = !b; p.legs = b ? 'walkB' : 'walkA'; me.bob = b ? -Math.max(1, Math.round(me.s * 0.4)) : 0; } },
      done() { p.legs = 'stand'; me.bob = 0; } };
  }
  async function goTo(part, ledge, x) {
    const { me, g } = part;
    if (Math.abs(x - me.x) >= 1) {
      const there = travelTo({ ledge, dx: x - ledge.geom().x1, rest: 'stand' }, g, 'walk');
      me.pose.grip = EMPTY;        // (setting out it has taken it in its hand again)
      await there;
    }
    ready(part);
  }
  // A few steps along the edge to x without turning away from what it looks at: in small quick steps, or, without legs, with a little push of its body.
  async function shuffles(part, x, ms, each = () => {}) {
    const { me, g } = part, foot = footing(me), way = x - me.x, feet = stepping(me), leans = Math.sign(way);
    if (Math.abs(way) < 0.5) return;
    await animate(ms, g, t => {
      foot.by(way * smooth(t));
      if (hasLegs(me)) feet.step(); else { me.rot = leans * 0.1 * Math.sin(Math.PI * t); me.jump = hoversBy(me) ? 0 : 1.2 * me.s * Math.sin(Math.PI * t); }
      each(t);
    });
    feet.done();
    if (!hasLegs(me)) Object.assign(me, { rot: 0, jump: 0 });
  }
  // It bends down to the snow before it and pushes some together, a few times: a small ball lies there.
  async function scoops(part, { site }, i, x) {
    const { me, g, dir } = part, R = BEGINS / 2 * site.man.s;
    eyes(part, ahead(part)); digsWith(part, dir);
    await animate(170, g, t => { sinks(part, t); tilt(part, dir * own.bends * smooth(t)); });
    for (let k = 0; k < own.scoops; k++) {
      await animate(120, g, t => tilt(part, dir * (own.bends - 0.07 * Math.sin(Math.PI * t))));
      site.specks(x, me.y - R, 2);
    }
  }
  // Its ball before it, from where that begins to where it belongs: it leans into it, with small quick steps; the ball grows, and the larger it is the slower it goes.
  // With a last heave it is there, and it stands up again.
  async function pushes(part, { site, size }, { i, from, to, pushed }) {
    const { me, g, dir } = part, foot = footing(me), way = pushed - me.x, feet = stepping(me), [least, most] = own.sizes[size].way, [quick, long] = own.pushes;
    const ms = lerp(quick, long, clamp((Math.abs(to - from) / env.S - least) / (most - least), 0, 1)) * (i ? 0.75 : 1) * (size === 'tiny' ? own.light : 1), [lean, deep] = own.leans;
    await scoops(part, { site }, i, from);
    // (Where the ball touches it: a large one can lie over toes that a small one lies before, so as it grows it comes nearer. And squashed it is wider.)
    const small = BEGINS / 2 * site.man.s, large = site.radius(i), first = from - me.x - dir * small, last = to - pushed - dir * large;
    const front = () => lerp(first, last, clamp(((site.ball(i)?.R ?? small) - small) / (large - small), 0, 1));
    site.roll(i, from, to, () => me.x + front() + dir * (me.shape.bw - me.shapes.normal.bw) / 2 * me.s);
    arm(part, dir, 'hold');
    const shoves = Math.max(2, Math.round(Math.abs(way) / (own.shoves * me.s)));
    let shove = -1;
    await animate(ms, g, t => {
      const p = 1 - (1 - t) ** own.slows;
      if (hasLegs(me)) { foot.by(way * p); feet.step(); tilt(part, dir * lerp(lean, deep, t)); }
      else {
        // (It pushes itself on, again and again, each time a little less far.)
        const k = Math.min(shoves - 1, Math.floor(t * shoves)), u = t * shoves - k, at = n => 1 - (1 - n / shoves) ** own.slows;
        if (k > shove) { shove = k; shaped(me, 'squash', 110); }
        foot.by(way * lerp(at(k), at(k + 1), smooth(u)));
        tilt(part, dir * (lean + (deep - lean) * Math.sin(Math.PI * u)));
      }
    });
    feet.done();
    foot.by(way);
    site.rolled(i);
    site.pat(i, 1);
    // (Upright again: a little too far back first.)
    const rot = me.rot;
    arm(part, dir, 'side');
    await animate(own.heave, g, t => { sinks(part, t, 0); tilt(part, rot * (1 - overshoot(t))); });
    tilt(part, 0);
  }
  // It pats ball i, which is before it, firm: a quick dip each time, the ball gives, and snow falls off.
  async function pats(part, { site }, i, n = own.pats) {
    const { me, g, dir } = part;
    for (let k = 0; k < n; k++) {
      arm(part, dir, 'reach');
      await animate(own.pat * 0.4, g, t => tilt(part, -dir * 0.05 * t));
      arm(part, dir, 'hold');
      site.pat(i, 1);
      await animate(own.pat * 0.6, g, t => tilt(part, dir * 0.13 * Math.sin(Math.PI * (0.5 + t / 2))));
      tilt(part, 0);
      if (k < n - 1) await wait(50 + 40 * k, g);
    }
    arm(part, dir, 'side');
  }
  // Ball i lies before it: down it goes for it, and up comes the ball, over its front onto its head, a little too far back, so that it has to wobble under it for a moment
  // till it has it (`sure`: for less long, it has done this before). `twice`: it gets up there only with the second heave. Gives what holds it there from now on: at() is the ball's middle, keep() puts it there (once a frame, in
  // whatever it does next).
  async function lifts(part, { site }, i, sure = 1, twice = false) {
    const { me, g, dir } = part;
    if (twice) await slips(part, { site }, i);
    const lies = site.ball(i);
    if (!lies) return null;
    const { R, high } = lies, s = me.s, carry = { dx: 0 }, foot = footing(me), feet = stepping(me);
    const at = () => { const { x, y } = onHead(me); return { x: x + carry.dx, y: y - high + (hasHands(me) ? 0 : 0.5 * s) }; }, keep = () => { const q = at(); site.holds(i, q.x, q.y); };
    looksAt(part, lies.x, lies.y); arms(part, 'hold');
    shaped(me, 'squash', own.crouches);
    await animate(own.crouches, g, t => tilt(part, dir * 0.1 * smooth(t)));
    shaped(me, 'stretch', own.lifts);
    await animate(own.lifts, g, t => {
      // (A quarter of the way round its upper corner; what is too much of that goes back over its head.)
      const u = overshoot(t), a = Math.min(u, 1) * Math.PI / 2;
      carry.dx = 0;
      const to = at(), far = u > 1 ? -dir * (u - 1) * 9 * s : 0;
      site.holds(i, lerp(lies.x, to.x, 1 - Math.cos(a)) + far, lerp(lies.y, to.y, Math.sin(a)));
      carry.dx = far;
      tilt(part, dir * 0.1 * (1 - t) - dir * 0.1 * Math.sin(Math.PI * t) * t);
      if (t > 0.5) { arms(part, 'up'); eyes(part, 'up'); }
    });
    // It sways, and the feet go after it.
    const sways = (twice ? own.reels : own.sways) * s, from = carry.dx;
    if (twice) eyes(part, 'wide');
    await animate(own.wobbles * (twice ? 1.5 : sure), g, t => {
      const swing = Math.cos(TURN * 1.5 * t) * (1 - t) ** 1.5, lag = Math.cos(TURN * 1.5 * Math.max(0, t - 0.1)) * (1 - t) ** 1.5;
      carry.dx = from * (1 - t) - dir * sways * swing * Math.min(1, 6 * t);
      foot.by(-dir * sways * 0.7 * lag * Math.min(1, 4 * t));
      me.rot = (carry.dx / s) * 0.03;
      feet.step(); keep();
    });
    feet.done();
    tilt(part, 0); carry.dx = 0; foot.by(0); keep();
    return { at, keep, R, high };
  }
  // The first go of two: up it comes a little way before its front, the arms shake, there is no more in them, and down it slips. It just catches it, an arm's length over the snow, and takes a breath.
  async function slips(part, { site }, i) {
    const { me, g, dir } = part, s = me.s, lies = site.ball(i);
    if (!lies) return;
    let up = Math.min(me.shape.bh * 0.5, 8) * s;
    const { high } = lies, holds = (u, off = 0) => site.holds(i, lies.x - dir * 1.5 * s * Math.min(1, u) + off, lies.y - up * u);
    looksAt(part, lies.x, lies.y); arms(part, 'hold');
    shaped(me, 'squash', own.crouches);
    await animate(own.crouches, g, t => tilt(part, dir * 0.1 * smooth(t)));
    // (With hands: till it lies on its arms.)
    if (hasHands(me)) up = clamp(lies.y + high - handPoint(me, armOn(me, dir)).y, 2 * s, up);
    shaped(me, 'stretch', own.tries + own.shake * 0.6);
    await animate(own.tries, g, t => { holds(easeOut(t)); tilt(part, dir * lerp(0.1, -0.08, smooth(t))); if (t > 0.4) eyes(part, 'closed'); });
    await animate(own.shake, g, t => { holds(1 - 0.12 * t * t, Math.sin(TURN * 5 * t) * 0.35 * s); tilt(part, -dir * 0.08 + 0.02 * Math.sin(TURN * 5 * t + 1)); });
    eyes(part, 'wide');
    await animate(own.slips, g, t => { holds(lerp(0.88, 0.2, t * t)); tilt(part, dir * lerp(-0.08, 0.16, t)); });
    shaped(me, 'squash', own.breath * 0.7);
    site.specks(lies.x, lies.y, 4);
    await animate(own.breath, g, t => { holds(0.2 - 0.12 * Math.sin(Math.PI * Math.min(1, 2 * t))); tilt(part, dir * lerp(0.16, 0.06, overshoot(t))); });
    await wait(own.breath, g);
    eyes(part, 'closed');
    await wait(own.breath * 0.6, g);
  }
  // With it up there to x: slowly, in small steps.
  const carries = (part, x, load) => shuffles(part, x, Math.max(200, Math.abs(x - part.me.x) / part.me.s / own.carries * 1000), load.keep);
  // A hop with weight: down first, up quickly and ever slower, a moment up there, down ever faster, and it gives where it lands. each(t, phase) once a frame (t: from 0 where
  // it leaves the ground to 1 at the top and after); top() once, up there. `quick`: all of it in so much of the time (the second of two is never like the first).
  async function hops(part, up, each = () => {}, top = () => {}, { hang = 80, quick = 1 } = {}) {
    const { me, g } = part, rise = own.hops * clamp(0.55 + 0.65 * up / (own.jumps * me.s), 0.6, 1.2) * quick, down = own.crouches * 0.7 * quick;
    shaped(me, 'squash', down);
    await animate(down, g, () => each(0, 'down'));
    shaped(me, 'stretch', rise);
    await animate(rise, g, t => { me.jump = up * easeOut(t); each(t, 'up'); });
    top();
    await animate(hang * quick, g, () => { me.jump = up; each(1, 'top'); });
    await animate(rise * 0.8, g, t => { me.jump = up * (1 - t * t); each(1, 'fall'); });
    me.jump = 0;
    shaped(me, 'squash', 120);
    await animate(120, g, () => each(1, 'land'));
  }
  // And onto the others with it: up with a hop, and on the way up it pushes it over to where it belongs (or `shift` columns beside that). The ball is down first and gives;
  // then it lands itself.
  async function setsOn(part, { site }, i, load, shift = 0, landed = () => {}) {
    const { me, g, dir } = part, s = me.s, spot = site.spot(i), to = { get x() { return spot.x + shift * site.man.s; }, get y() { return spot.y; } }, over = (to.y - load.at().y) / s;
    if (over > own.bows) {
      // (Its head is higher than that: it bows, and off that the ball rolls down onto its place.)
      arms(part, 'reach'); looksAt(part, to.x, to.y);
      const tall = me.y - topOf(me);
      await animate(own.lets + 12 * over, g, t => {
        tilt(part, dir * own.bends * Math.sin(Math.PI * Math.min(1, 0.62 * smooth(t))));
        const u = clamp((t - 0.25) / 0.75, 0, 1), q = load.at();
        site.holds(i, lerp(q.x + Math.sin(me.rot) * tall, to.x, easeOut(u)), lerp(q.y, to.y, u * u));
      });
      site.sets(i, shift); landed();
      const rot = me.rot;
      await animate(own.heave, g, t => tilt(part, rot * (1 - overshoot(t))));
      tilt(part, 0); arms(part, 'side');
      return;
    }
    const up = clamp(load.at().y - to.y + 2 * s, 1.5 * s, own.jumps * s);
    await hops(part, up, t => {
      const u = smooth(clamp((t - 0.35) / 0.65, 0, 1)), q = load.at();
      if (t >= 1) return;
      if (u > 0) { arms(part, 'reach'); looksAt(part, to.x, to.y); }
      site.holds(i, lerp(q.x, to.x, u), lerp(q.y, to.y, u) - 1.5 * s * Math.sin(Math.PI * u));
    }, () => { site.sets(i, shift); landed(); }, { hang: 110 });
    arms(part, 'side');
  }
  // The one on top has come down beside its place: a look at it, and with a hop it is pushed there, in two little pushes.
  async function nudges(part, { site }) {
    const { me, g, dir } = part, s = me.s, top = site.spot(site.man.n - 1), up = clamp(topOf(me) - top.y + 2 * s, 2 * s, own.jumps * s);
    eyes(part, 'wide');
    await wait(own.oh, g);
    looksAt(part, top.x, top.y);
    let again = false;
    await hops(part, up, (t, phase) => {
      if (t > 0.5) arm(part, dir, 'reach');
      if (phase === 'fall' && !again) { again = true; site.nudge(own.off); }
    }, () => site.nudge(Math.ceil(own.off / 2)), { hang: 170 });
    site.nudge(own.off);
    arm(part, dir, 'side');
  }
  // It leans against what stands there and holds it, for as long as `until` takes; its eyes on whatever point() is. When that is over it gets a jolt.
  async function steadies(part, point, until) {
    const { me, g, dir } = part;
    let over = false;
    until.then(() => { over = true; }, () => { over = true; });
    arms(part, 'hold');
    await animate(160, g, t => tilt(part, dir * 0.12 * smooth(t)));
    while (!over) { const q = point(); if (q) looksAt(part, q.x, q.y); await tick(g); }
    shaped(me, 'squash', 110);
    await animate(200, g, t => tilt(part, dir * 0.12 * (1 - overshoot(t))));
    tilt(part, 0); arms(part, 'side');
  }
  // It only watches, as long as `until` takes: its eyes on whatever point() is.
  async function watches(part, point, until) {
    let over = false;
    until.then(() => { over = true; }, () => { over = true; });
    while (!over) { const q = point(); if (q) looksAt(part, q.x, q.y); await tick(part.g); }
  }

  // Where it holds a small thing, `tall` page pixels high: over the hand on that side; without hands in its mouth, from which it hangs, or on its head.
  const inMouth = me => mouthOf(me) !== null;
  const holdAt = ({ me }, side, tall) => () => {
    if (!hasHands(me)) {
      const mouth = mouthOf(me), head = !mouth && onHead(me);
      return mouth ? { x: mouth.x, y: Math.min(mouth.y + (tall - me.s) / 2, me.y - tall / 2) } : { x: head.x, y: head.y - Math.min(tall / 2, 1.5 * me.s) };
    }
    const { x, y } = handPoint(me, armOn(me, side));
    return { x: x + Math.sign(x - me.x) * 0.5 * me.s, y: y - 1.5 * me.s };
  };
  // It turns to the snow behind it, bends down and digs: up it comes with a thing for the snowman (`part`, or `squares` of its own), holds it up and looks at it. `tugs`: it
  // is stuck in there, and comes out with a jerk. Gives where it holds it: at().
  async function fetches(part, { site }, thing, { squares = null, tugs = false, digs = own.digs, shakes = false } = {}) {
    const { me, g, dir } = part, s = me.s, side = -dir, front = inMouth(me), at = holdAt(part, side, around(squares ?? partSquares(site.man.look, thing)).tall * site.man.s);
    const show = (rot = 0) => { const q = at(); site.shows(thing, q.x, q.y, { rot, squares, front }); };
    eyes(part, side > 0 ? 'right' : 'left'); digsWith(part, side);
    await animate(160, g, t => { sinks(part, t); tilt(part, side * own.bends * smooth(t)); });
    const snow = () => site.specks(me.x + side * (me.shape.bw / 2 + 1) * s, me.y - s, 2);
    for (let k = 0; k < (tugs ? 1 : digs); k++) { await animate(100, g, t => tilt(part, side * (own.bends - 0.06 * Math.sin(Math.PI * t)))); snow(); }
    if (tugs) {
      // (It doesn't come; it does.)
      shaped(me, 'squash', 240);
      await animate(240, g, t => tilt(part, side * (own.bends + 0.04 * Math.sin(TURN * 1.5 * t))));
      shaped(me, 'stretch', 160); snow();
    }
    arm(part, side, 'up');
    await animate(own.comes, g, t => { sinks(part, t, 0); tilt(part, side * own.bends * (1 - overshoot(t)), tugs ? 2 * s * Math.sin(Math.PI * t) : 0); show(tugs ? side * 0.5 * (1 - t) : 0); });
    Object.assign(me, { rot: 0, jump: 0 });
    eyes(part, hasHands(me) || front ? (side > 0 ? 'right' : 'left') : 'up');
    // (Snow is on it: shaken off.)
    if (shakes) { const q = at(); site.specks(q.x, q.y, 3); await animate(150, g, t => show(0.5 * Math.sin(TURN * 1.5 * t) * (1 - t))); }
    await animate(own.shows, g, () => show());
    return at;
  }
  // And puts it on: with a hop where that is higher than it can reach. The thing goes from where it is held to its place, a little too far and back (`firm`), or in an arc from
  // above (`over`, so many of its pixels high: it lets go of it that far below, and hops less high); `wears` is what the snowman has on then.
  async function puts(part, { site }, thing, at, { to = site.placeOf(thing), wears = [thing], firm = true, over = 0, squares = null, behind = false, lands = () => {} } = {}) {
    const { me, g, dir } = part, s = me.s, up = hopFor(part, to.y + over * s), side = -dir, front = !behind && inMouth(me);
    let on = false;
    const goes = u => {
      if (on) return;
      // (From a mouth it goes out to the side first: up it goes beside its face.)
      const from = at(), e = firm ? overshoot(u) : smooth(u), out = front ? Math.max(e, smooth(Math.min(1, 1.8 * u))) : e, rises = front && !firm ? smooth(clamp((u - 0.3) / 0.7, 0, 1)) : e;
      site.shows(thing, lerp(from.x, to.x, out), lerp(from.y, to.y, rises) - over * s * Math.sin(Math.PI * u), { rot: side * 0.4 * (1 - u), squares, behind, front });
    };
    const there = () => { on = true; arm(part, side, 'side'); site.drops(thing); for (const one of wears) site.wears(one); lands(); };
    looksAt(part, to.x, to.y);
    if (up) await hops(part, up, goes, there, { hang: firm ? 120 : 80 });
    else {
      await animate(own.puts, g, t => { tilt(part, dir * 0.09 * Math.sin(Math.PI * t)); goes(Math.min(1, t / 0.6)); if (t >= 0.6 && !on) there(); });
      tilt(part, 0);
    }
  }
  // Coals from its hand, one after the other and no two as quickly: a jab each. Those that are high up go in with one hop, jab, jab, while it is up there.
  async function pokes(part, { site }, pieces, at) {
    const { me, g, dir } = part, side = -dir, s = me.s, front = inMouth(me), high = pieces.filter(piece => hopFor(part, site.placeOf(piece).y)), low = pieces.filter(piece => !high.includes(piece));
    const held = () => { const from = at(); site.shows('coal', from.x, from.y, { squares: COAL, front }); };
    const there = piece => { const to = site.placeOf(piece); site.drops('coal'); site.wears(piece); site.specks(to.x, to.y + s, 1); };
    const goes = (piece, u) => { const from = at(), to = site.placeOf(piece); site.shows('coal', lerp(from.x, to.x, smooth(u)), lerp(from.y, to.y, smooth(u)), { squares: COAL, front }); };
    if (high.length) {
      const up = Math.max(...high.map(piece => hopFor(part, site.placeOf(piece).y))), each = 130, hang = 60 + each * (high.length - 1);
      let k = 0, since = 0;
      looksAt(part, site.placeOf(high[0]).x, site.placeOf(high[0]).y);
      await hops(part, up, (t, phase) => {
        if (k >= high.length) return;
        if (phase === 'down' || phase === 'up') { goes(high[0], t); return; }
        // (Up there: one is in, the hand comes back a little, and in goes the next.)
        if (phase !== 'top') { while (k < high.length) there(high[k++]); return; }
        if (!since) { since = clockNow(); there(high[k++]); return; }
        const u = (clockNow() - since) / each - (k - 1);
        goes(high[k], 0.5 + 0.5 * clamp(u, 0, 1));
        if (u >= 1) there(high[k++]);
      }, () => {}, { hang });
      while (k < high.length) there(high[k++]);
    }
    for (const [n, piece] of low.entries()) {
      const to = site.placeOf(piece);
      let on = false;
      held(); looksAt(part, to.x, to.y);
      if (n || high.length) await wait(30 + 40 * (n % 2), g);
      await animate(own.pokes * (n % 2 ? 0.75 : 0.9), g, t => { tilt(part, dir * 0.1 * Math.sin(Math.PI * t)); aims(part, to, Math.sin(Math.PI * t)); if (!on) goes(piece, Math.min(1, t / 0.5)); if (t >= 0.5 && !on) { on = true; there(piece); } });
      tilt(part, 0);
    }
    arm(part, side, 'side');
  }
  // What each of them puts on. Where two dress it, turn(part) waits, with the thing in its hand and its eyes on the snowman, until the other is done, and gives what says
  // that it is done itself.
  const piecesOf = ({ man: { look } }, part) => (part === 'buttons' ? PIECES.buttons.slice(0, look.buttons) : PIECES[part]);
  const eyesFor = ({ dir }) => [`eye${dir > 0 ? 0 : 1}`, `eye${dir > 0 ? 1 : 0}`];
  const atOnce = async () => () => {};                    // (the turn of one alone: at once)
  async function eyesOf(part, all, turn = atOnce) {
    const at = await fetches(part, all, 'coal', { squares: COAL }), done = await turn(part);
    await pokes(part, all, eyesFor(part), at);
    all.site.looks(part.me);
    done();
  }
  async function buttons(part, all) {
    await pokes(part, all, piecesOf(all.site, 'buttons'), await fetches(part, all, 'coal', { squares: COAL, digs: 1 }));
    all.site.wears('buttons');
  }
  // (One alone has both in one hand.)
  async function coals(part, all) {
    await pokes(part, all, [...eyesFor(part), ...piecesOf(all.site, 'buttons')], await fetches(part, all, 'coal', { squares: COAL }));
    all.site.wears('buttons');
    all.site.looks(part.me);
  }
  // The carrot is pushed in: too far at first. `stuck`: it is pulled out of the ground like one, and doesn't come at once (the one mishap of one alone; two have theirs
  // with the head).
  async function carrot(part, all, turn = atOnce, stuck = false) {
    const at = await fetches(part, all, 'carrot', { tugs: stuck, digs: 1 }), done = await turn(part);
    await puts(part, all, 'carrot', at, { wears: ['carrot', 'face'], lands: () => all.site.pat(all.site.man.n - 1, 1) });
    done();
  }
  // One long stick for both arms: in on its side, and out it comes on the other.
  async function stick(part, all, turn = atOnce) {
    const { site } = all, { dir } = part, s = site.man.s, near = site.placeOf(`arm${-dir}`), far = site.placeOf(`arm${dir}`);
    const at = await fetches(part, all, 'stick', { squares: STICK, digs: 1 }), done = await turn(part);
    // (Held level before the snowman, then through it, behind its snow.)
    await puts(part, all, 'stick', at, { to: { get x() { return site.man.x; }, get y() { return (near.y + far.y) / 2 + s; } }, wears: [], firm: false, squares: STICK, behind: true, lands: () => {
      site.wears(`arm${-dir}`); site.wears(`arm${dir}`); site.wears('arms');
      site.specks(far.x, far.y, 4); site.pat(Math.max(0, site.man.n - 2), 1);
    } });
    done();
    eyes(part, 'wide');
    await wait(200, part.g);
    looksAt(part, far.x, far.y);
  }
  async function scarf(part, all, turn = atOnce) {
    const at = await fetches(part, all, 'scarf', { digs: 1, shakes: true }), done = await turn(part);
    await puts(part, all, 'scarf', at, { firm: false, over: 2 });
    done();
  }
  async function hat(part, all, turn = atOnce) {
    const at = await fetches(part, all, 'hat', { digs: 1, shakes: true }), done = await turn(part);
    await puts(part, all, 'hat', at, { firm: false, over: 4 });
    done();
  }

  // A step back from it, and a look: it looks back. How it shines! One hop for joy, then they stand beside it, look ahead, and blink.
  // (`hop`: else they are glad without one.)
  async function proud(parts, { site }, hop = true) {
    const { man } = site, head = () => site.spot(man.n - 1), [first] = parts;
    site.looks(first.me);
    await Promise.all(parts.map(async (part, k) => {
      const { me, g } = part;
      await wait(k * 130, g);
      await shuffles(part, part.ends, Math.max(own.backs, Math.abs(part.ends - me.x) / me.s / own.carries * 1000), () => looksAt(part, head().x, head().y));
      tilt(part, 0);
      looksAt(part, head().x, head().y);
    }));
    site.done?.();                                         // (one of the person's own that got something has nobody beside it)
    await wait(own.looks * (parts.length > 1 ? 0.45 : 1), first.g);
    const { x, y } = site.hatAt();
    ting(x, y, man.u); glints(x, y, man.u, 4, 3);
    if (hop) await Promise.all(parts.map(async (part, k) => {
      const { me, g } = part;
      await wait(140 + k * 150, g);
      await hops(part, (k ? 3 : 4) * me.s, (t, phase) => { if (phase === 'up') { arms(part, 'up'); me.pose.eyes = 'closed'; } }, () => {}, { hang: 40 });
      arms(part, 'side');
    }));
    // (They look at each other, the one a moment before the other.)
    if (parts.length > 1) {
      const [a, b] = parts;
      looksAt(a, b.me.x, topOf(b.me)); await wait(110, a.g); looksAt(b, a.me.x, topOf(a.me));
      await wait(240, a.g);
    } else { looksAt(first, head().x, head().y); await wait(280, first.g); }
    await Promise.all(parts.map(async ({ me, g }, k) => {
      await wait(k * 150, g);
      me.pose.eyes = 'center';
      await wait(k ? 170 : 230, g);
      me.pose.blink = true;
      await wait(own.blinks, g);
      me.pose.blink = false;
    }));
    await wait(120, first.g);
  }

  // Two look at each other: yes! A little hop, the one after the other, and each goes to where it begins.
  async function agree({ ledge }, a, b) {
    for (const part of [a, b]) ready(part);
    looksAt(a, b.me.x, topOf(b.me));
    await wait(own.greets * 0.4, a.g);
    looksAt(b, a.me.x, topOf(a.me));
    await wait(own.greets * 0.4, a.g);
    await Promise.all([a, b].map(async (part, k) => { await wait(k * 110, part.g); await hops(part, 2.5 * part.me.s, () => {}, () => {}, { hang: 0, quick: 0.8 }); }));
    await Promise.all([goTo(a, ledge, a.begins), goTo(b, ledge, b.begins)]);
  }
  // Both balls; the larger one is there first, and is patted firm.
  async function bothRoll(all, a, b, n) {
    const { site } = all, body = (async () => { await pushes(a, all, a.rolls[0]); await pats(a, all, 0, n); site.sets(0); })();
    const other = (async () => { await watches(b, () => site.ball(0), wait(280, b.g)); await pushes(b, all, b.rolls[0]); })();
    body.catch(() => {});
    await Promise.all([other, body.then(() => watches(a, () => site.ball(1), other))]);
  }
  // Whose turn it is to put something on: whoever asks for it waits, its eyes on point(), till the one before is done.
  function byTurns(point) {
    let last = Promise.resolve();
    return { turn: async part => { const before = last; let done; last = new Promise(free => { done = free; }); await watches(part, point, before); return done; }, rest: part => watches(part, point, last) };
  }

  // The larger one rolls the body, the other a ball for its middle and lifts it on, while the first holds what stands there. Then the first makes the head and lifts it up,
  // a little too far over: the other, who holds the snowman now, pushes it right. Meanwhile and after they dress it by turns, and whoever waits watches.
  // (Of a small one the other's ball is the head already, and it is the first who pushes that right.)
  async function byTwo(all, [a, b]) {
    const { site, size } = all, small = size === 'small', head = small ? 1 : 2, face = () => site.spot(head);
    await agree(all, a, b);
    await bothRoll(all, a, b, own.pats);
    // The second one up on it. (A small one's body gets its buttons meanwhile, before it is held.)
    const lifted = (async () => { const load = await lifts(b, all, 1); await carries(b, b.near, load); await setsOn(b, all, 1, load, small ? b.dir * own.off : 0); })();
    lifted.catch(() => {});
    if (small) { await shuffles(a, a.near, 200); await buttons(a, all); }
    await Promise.all([lifted, steadies(a, () => site.ball(1) ?? site.spot(1), lifted)]);
    // The head: made behind the first one, and lifted on. Meanwhile the other pats the middle firm, gives it its buttons and then holds it all.
    if (!small) {
      const made = (async () => {
        await shuffles(a, a.rolls[1].begins, 420, () => looksAt(a, site.man.x, site.spot(1).y));
        await pushes(a, all, a.rolls[1]);
        const load = await lifts(a, all, head, 0.6);
        await carries(a, a.near, load);
        await setsOn(a, all, head, load, a.dir * own.off);
      })();
      made.catch(() => {});
      await pats(b, all, 1, 1);
      await buttons(b, all);
      await Promise.all([made, steadies(b, () => site.ball(head) ?? site.spot(head), made)]);
    }
    // Its dress, each from its own side and by turns (whoever has something in its hand waits with it and watches): the one who set the head on sees what it has done
    // and gets coals for the eyes, while the other pushes the head right. Then it goes on with what is high up, the carrot and the hat, and the other
    // brings the scarf and a stick for its arms.
    const [one, other] = small ? [b, a] : [a, b], { turn, rest } = byTurns(face);
    await Promise.all([
      (async () => { eyes(one, 'wide'); await wait(own.oh, one.g); await eyesOf(one, all, turn); for (const thing of [carrot, hat]) await thing(one, all, turn); await rest(one); })(),
      (async () => { const done = await turn(other); await nudges(other, all); done(); for (const thing of [scarf, stick]) await thing(other, all, turn); await rest(other); })(),
    ]);
    await proud([a, b], all);
  }
  // One alone: a ball after the other, each lifted onto the last one. The third of a big one is too heavy for it at first.
  async function byOne(all, [a]) {
    const { site, ledge, size } = all, big = size === 'big';
    ready(a);
    eyes(a, 'down');
    await wait(own.greets, a.g);
    await goTo(a, ledge, a.begins);
    const [body, ...others] = a.rolls;
    await pushes(a, all, body);
    await pats(a, all, 0);
    site.sets(0);
    for (const roll of others) {
      const { i } = roll, last = i === a.rolls.length - 1;
      await shuffles(a, roll.begins, 420, () => looksAt(a, site.man.x, site.spot(i - 1).y));
      await pushes(a, all, roll);
      const load = await lifts(a, all, i, last ? 1 : 0.6, big && last);
      await carries(a, a.near, load);
      await setsOn(a, all, i, load);
      if (big && !last) await pats(a, all, i, 1);
    }
    await coals(a, all);
    await carrot(a, all, atOnce, !big);
    await stick(a, all);
    await hat(a, all);
    await proud([a], all);
  }

  // ---------- a tiny one ----------
  // Bowed down to something small: its body lower by two rows. (Whoever is small itself stays as it is.)
  const lower = me => clamp(me.shapes.normal.bh - 8, 0, 2), bowed = me => { const { bw, bh, leg } = me.shapes.normal, by = lower(me); return { bw: bw + Math.min(by, 1), bh: bh - by, leg }; };
  async function bows(part, on = true) {
    const { me, g, dir } = part;
    if (on) me.target = { ...bowed(me), view: 'front', face: dir }; else setShape(me, 'normal', 'front', dir);
    await wait(own.bow, g);
  }
  // A little ball before it: it bends down to it, takes it up in its hand or in its mouth, and has its eyes on it. (Whoever has neither has it on its head, like a large one.) Gives what holds it there, as lifts does.
  async function takesUp(part, all, i) {
    const { site } = all, { me, g, dir } = part, lies = site.ball(i);
    if (!lies) return null;
    if (!hasHands(me) && !inMouth(me)) return lifts(part, all, i, 0.5);
    const { R, high } = lies, hand = holdAt(part, dir, 2 * high), at = () => { const q = hand(); return hasHands(me) ? { x: q.x + dir * R * 0.5, y: q.y + me.s - high } : q; }, keep = () => { const q = at(); site.holds(i, q.x, q.y); looksAt(part, q.x, q.y); };
    looksAt(part, lies.x, lies.y); digsWith(part, dir);
    await animate(own.bow, g, t => { sinks(part, t); tilt(part, dir * own.bends * smooth(t)); });
    site.specks(lies.x, lies.y + high, 2);
    arm(part, dir, 'hold');
    await animate(own.lifts, g, t => {
      sinks(part, t, 0); tilt(part, dir * own.bends * (1 - overshoot(t)));
      const to = at(), u = smooth(t);
      site.holds(i, lerp(lies.x, to.x, u), lerp(lies.y, to.y, u)); looksAt(part, to.x, to.y);
    });
    tilt(part, 0); keep();
    return { at, keep, R, high, light: true };
  }
  // And onto the other with it, in a little arc and ever slower, so that nothing breaks; there it gets a pat.
  async function setsDown(part, all, i, load) {
    if (!load.light) { await setsOn(part, all, i, load); return; }
    const { site } = all, { me, g, dir } = part, to = site.spot(i);
    await animate(own.down, g, t => {
      const u = easeOut(t), from = load.at();
      site.holds(i, lerp(from.x, to.x, u), lerp(from.y, to.y, u * u) - 1.5 * me.s * Math.sin(Math.PI * u)); looksAt(part, to.x, to.y);
      tilt(part, dir * 0.14 * smooth(t));
    });
    site.sets(i);
    const rot = me.rot;
    await animate(own.heave, g, t => tilt(part, rot * (1 - overshoot(t))));
    tilt(part, 0); arm(part, dir, 'side');
  }
  // It strokes it over the head, its eyes shut, and a heart goes up.
  async function strokes(part, { site }) {
    const { me, g, dir } = part, head = site.spot(site.man.n - 1), s = site.man.s, top = site.hatAt();
    for (let k = 0; k < own.strokes; k++) {
      let on = false;
      looksAt(part, head.x, head.y);
      await animate(own.stroke, g, t => {
        const u = Math.sin(Math.PI * t);
        tilt(part, dir * 0.1 * u); aims(part, { x: head.x - dir * s * (1 - 2 * t), y: top.y + s }, u);
        if (t > 0.45 && !on) { on = true; me.pose.eyes = 'closed'; site.pat(site.man.n - 1, 1); }
      });
      tilt(part, 0);
      if (!k) await wait(60, g);
    }
    arm(part, dir, 'side');
    floatHeart(me, (head.x + me.x) / 2, Math.min(top.y - 2 * s, topOf(me) - 2 * me.s), { size: 1, vx: -dir, colors: LOVE });
    await wait(own.looks, g);
  }
  // Two make a ball each and the one sets them together, or one alone makes both. Down they go to it, and it gets its eyes, its carrot and what it wears; two do that by turns.
  async function tinyOne(all, [a, b = null]) {
    const { site, ledge } = all, face = () => site.spot(1), wears = { scarf, hat }[dressOf(site.man.look).at(-1)], up = b ?? a;
    if (b) { await agree(all, a, b); await bothRoll(all, a, b, 1); } else {
      ready(a); eyes(a, 'down');
      await wait(own.greets * 0.6, a.g);
      await goTo(a, ledge, a.begins);
      await pushes(a, all, a.rolls[0]); await pats(a, all, 0, 1); site.sets(0);
      await shuffles(a, a.rolls[1].begins, 260, () => looksAt(a, site.man.x, site.spot(0).y));
      await pushes(a, all, a.rolls[1]);
    }
    const set = (async () => { const load = await takesUp(up, all, 1); await shuffles(up, up.near, 260, load.keep); await setsDown(up, all, 1, load); })();
    set.catch(() => {});
    await Promise.all([set, b && (async () => { await shuffles(a, a.near, 200); await bows(a); await watches(a, () => site.ball(1) ?? face(), set); })()]);
    await bows(up);
    if (!b) { for (const thing of [eyesOf, carrot, wears]) await thing(a, all); await strokes(a, all); } else {
      const { turn, rest } = byTurns(face);
      await Promise.all([
        (async () => { await eyesOf(b, all, turn); await wears(b, all, turn); await rest(b); })(),
        (async () => { await wait(own.greets, a.g); await carrot(a, all, turn); await rest(a); })(),
      ]);
    }
    await Promise.all([a, ...(b ? [b] : [])].map(part => bows(part, false)));
    await proud(b ? [a, b] : [a], all, !!b);
  }

  // What somebody does who builds one, for those who do something else with one (moments.js): each for a part, { me, g, dir }.
  const does = { ready, goTo, shuffles, looksAt, eyes, arm, arms, aims, tilt, sinks, hops, shaped, straight, topOf };
  return { does, plan, fit, placesFor, due, besideDue, isParent, together, brings, besideOf, leaves: parents.leaves, step: parents.step, clear: parents.clear };
}

// What it can give something in its colors: those it wears most, the colorful ones first; nothing like snow or coal.
function dyesOf({ look, design }) {
  const letters = mainColors(look.design || design), now = clockNow();
  const worn = ['main', 'second', 'bright'].map(name => letters[name] && look.color('@' + letters[name], 0, 0, now)).filter(color => /^#[0-9a-f]{6}/i.test(color ?? '')).map(color => color.slice(0, 7));
  const strong = worn.filter(color => { const [L, a, b] = toLab(color); return L > 0.35 && L < 0.95 && Math.hypot(a, b) > 0.04; });
  return strong.length ? strong : [DYES[design.id.length % DYES.length]];
}
// The hat is in the color of the one who was asked, the scarf in the other's: another one of its, where the two are alike.
export function colorsFor([me, friend]) {
  const cap = dyesOf(me)[0];
  if (!friend) return { cap };
  const its = dyesOf(friend);
  return { cap, scarf: its.find(color => apart(color, cap) > UNLIKE) ?? mixHex(its[0], toLab(its[0])[0] > 0.6 ? 0.6 : 1.5) };
}
