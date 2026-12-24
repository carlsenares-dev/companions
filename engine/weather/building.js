// Two companions build a snowman (snowman.js), about fourteen seconds: from both sides each rolls a ball along that grows before it, the larger one lies there first, the other
// jumps on top of it with a kick, and then a head. They throw it what it wears, one thing after the other and last of all the hat, step back, look at it and are proud.
// One alone builds a smaller one, of two balls.
//
// Whoever does it does it with the body it has: with its own walk where that carries it evenly along the edge, else it pushes itself along (GLIDES); from a hand that is free, or
// from beside its body. Everything that isn't theirs is the site's, and when anything ends this, the site knows by itself what becomes of it: here is only what they do.
//
// Before it begins the whole of it is fitted into what can be seen of the edge (fit): both ways, where each of them stands before and after, and the room above. Nobody
// crosses over to the other side. The numbers are `building` in snow.js.
import { clockNow } from '../clock.js';
import { env, animate, wait, clamp, isCurrent, pick, Cancelled } from '../core.js';
import { cast, baseOf, handPoint, marginOn, onScreen, pulse, setShape, spanOf, standHere, takesPlace } from '../companion.js';
import { hooks } from '../hooks.js';
import { gatherings } from '../activity.js';
import { walkStyle } from '../catalog.js';
import { travelTo } from '../travel.js';
import { happyHop } from '../acts.js';
import { stopHere } from '../pointer.js';
import { apart, mixHex, toLab } from '../color.js';
import { mainColors } from '../maincolors.js';
import * as world from '../world.js';
import { asLongAs, footing } from '../abilities/footing.js';
import { ting, glints } from '../abilities/gilded.js';
import { handless, kickHop, leanBack } from '../abilities/snowballfight.js';
import { EMPTY } from '../abilities/weapons.js';
import { heapOn } from './field.js';
import { BEGINS } from './snowman.js';
import { ballsOf, dressFor } from './manlook.js';

// Ways to walk that jump, blink, fly or roll it out of the edge's line: a ball can't be pushed like that.
const GLIDES = new Set(['none', 'hop', 'zip', 'rubberband', 'lidwalk', 'pumpkinhop', 'bunnyhop', 'tumble', 'stiffhop']);
const UNLIKE = 0.12;                                      // how far apart the colors of its scarf and its hat are at least (OKLab)
const DYES = ['#3D86E0', '#3FB56C', '#D23FB0', '#E8842C'];     // for one that is only black and white

let built = -Infinity;                                    // when two of them last began one on this page

// field(): the snow, or null while there is no weather. lying(): the snowball for the person, or null.
export function createBuilding({ kind, men, field, upToNow, lying }) {
  const { building: own, playing } = kind;

  // ---------- where ----------
  // Half as wide as it is, whichever way it's turned, and how far all it is drawn with reaches to the side it pushes to (page pixels; a front that faces a way is mirrored to the left).
  const halfOf = me => Math.max(me.shapes.normal.bw, me.shapes.side.bw) / 2 * me.s, reachTo = (me, dir) => Math.max(me.shapes.normal.bw / 2, Math.abs(spanOf(me)[dir > 0 || (me.look?.design || me.design).body.faces === 'right' ? 1 : 0])) * me.s;
  // Where they can build one now, the one asked first: { heap, x, s, dress, parts, span }, or null. A part is what each of them does: { me, dir: to which side it pushes, i: which ball,
  // from, to: where that begins and ends, begins, pushed, ends: where it stands then }.
  function fit(builders) {
    const now = field(), ledge = baseOf(builders[0].anchor), heap = now && heapOn(now, ledge), edge = heap && ledge.geom();
    if (!edge || heap.goneAt != null || men.full(heap)) return null;
    upToNow();
    const { S } = now, s = Math.min(...builders.map(me => me.s)), alone = builders.length < 2, sizes = ballsOf({ alone }).map(({ across }) => across / 2 * s), begun = BEGINS / 2 * s;
    const [left, right] = [...builders].sort((a, b) => a.x - b.x), x1 = left.x, x2 = (right ?? left).x;
    // The piece of edge that shows there, up to whoever or whatever else is on it.
    const at = x => Math.floor((x - heap.x0) / S), free = c => c >= 0 && c < heap.n && heap.show[c] && heap.limit[c] === heap.max;
    let first = at(x1), last = at(x2);
    for (let c = first; c <= last; c++) if (!free(c)) return null;
    while (free(first - 1)) first--;
    while (free(last + 1)) last++;
    const piece = heap.pieces.find(one => one.x1 <= x1 && one.x2 >= x2);
    if (!piece) return null;
    let lo = Math.max(piece.x1, heap.x0 + first * S), hi = Math.min(piece.x2, heap.x0 + (last + 1) * S);
    const others = cast.filter(o => !builders.includes(o) && takesPlace(o) && Math.abs(o.y - heap.y) < own.high * s).map(o => ({ x: o.x, half: halfOf(o) })), ball = lying();
    if (ball && ball.state !== 'flying' && ball.state !== 'rolling' && Math.abs(ball.y - heap.y) < own.high * s) others.push({ x: ball.x, half: ball.r * S });
    for (const { x, half } of others) {
      if (x + half > x1 && x - half < x2) return null;
      if (x < x1) lo = Math.max(lo, x + half + S); else hi = Math.min(hi, x - half - S);
    }
    // The larger of the two pushes the larger ball. How far each could be from the middle, and what that costs it in steps.
    const big = alone || halfOf(left) >= halfOf(right) ? left : right, margin = me => marginOn(me, edge, me.s);
    const partOf = (me, dir, x) => {
      const i = me === big ? 0 : 1, half = halfOf(me), to = x - dir * (i ? sizes[0] + sizes[1] : 0), stands = begun + half, [least, most] = own.way;
      const way = clamp(((to - me.x) * dir - stands) / S, least, most), from = to - dir * way * S, begins = from - dir * stands, ends = x - dir * (own.back * s + reachTo(me, dir));
      const [a, b] = onScreen(me, me.s, Math.max(lo + half, edge.x1 + margin(me)), Math.min(hi - half, edge.x2 - margin(me)));
      if (begins < a || begins > b || ends < a || ends > b) return null;
      return { me, dir, i, from, to, begins, pushed: to - dir * (sizes[i] + half), ends, costs: Math.abs(begins - me.x) + (own.likes - way) ** 2 * S / 40 };
    };
    const places = [];
    for (let x = lo + own.clear * S; x <= hi - own.clear * S; x += S) {
      if (alone) for (const dir of [1, -1]) { const part = (x - left.x) * dir > 0 && partOf(left, dir, x); if (part) places.push({ x, parts: [part], costs: part.costs }); }
      else if (x > x1 && x < x2) {
        const parts = [partOf(left, 1, x), partOf(right, -1, x)];
        if (parts.every(Boolean)) places.push({ x, parts: parts.sort((a, b) => a.i - b.i), costs: parts[0].costs + parts[1].costs });
      }
    }
    places.sort((a, b) => a.costs - b.costs);
    const wins = world.windowList();
    const seen = (x, up) => world.showsAt(ledge, x, heap.y - up, wins), good = ({ x, parts }) => {
      const ways = [...parts.flatMap(({ from }) => from), x], from = at(Math.min(...ways)), to = at(Math.max(...ways));
      let sum = 0;
      for (let c = from; c <= to; c++) sum += heap.h[c];
      return sum / (to - from + 1) >= own.deep && piece.room >= own.high * s && seen(x, 2) && seen(x, own.high * s / 2) && seen(x, own.high * s - 1)
        && parts.every(({ me, begins, ends }) => world.visibleOn(ledge, begins, heap.y, me.s, wins) && world.visibleOn(ledge, ends, heap.y, me.s, wins));
    };
    const place = places.find(good);
    if (!place) return null;
    const ends = place.parts.flatMap(({ me, begins }) => [begins - halfOf(me), begins + halfOf(me)]);
    return { ...place, heap, ledge, s, alone, span: [Math.min(place.x - own.back * s, ...ends), Math.max(place.x + own.back * s, ...ends)] };
  }

  // ---------- who and when ----------
  // How this one would build one now, with the friend it has for it or alone: a script for its run token that says whether it came to that, or null: not here, or not now. `asked`:
  // somebody wants to see it, so it doesn't wait for the page's pace. claimed(): it has really begun.
  function plan(me, friend, { asked = false, claimed = () => {} } = {}) {
    const { wait: pace } = gatherings(), two = friend && pace < Infinity, builders = two ? [me, friend] : [me];
    if (two && !asked && !due()) return null;
    if (!fit(builders)) return null;
    const script = gs => build(gs, () => { if (two) built = clockNow(); claimed(); });
    return g => (two ? hooks.playWith?.(me, [friend], script) ?? false : script([g]));
  }

  // Whether two may begin one by themselves again.
  const due = () => clockNow() - built > own.again * gatherings().wait;
  // For two who came up for it, with the tokens they have: whether it came to that.
  const together = (gs, claimed) => build(gs, () => { built = clockNow(); claimed(); });

  // The whole of it. (Looked at once more where they are now: it may have been a while since it was planned.) False when it can't be begun any more.
  async function build(tokens, claimed) {
    const builders = tokens.map(g => g.me);
    for (const me of builders) standHere(me);
    const all = builders.every(me => me.anchor && hooks.weather?.depthAt?.(baseOf(me.anchor), me.x) >= playing.deep) && fit(builders);
    if (!all) return false;
    const { heap, ledge, x, s, alone, span } = all, look = dressFor({ ...colorsFor(builders), alone, face: pick([1, -1]) });
    const site = men.claim({ heap, x, s, look, who: builders, gs: tokens, most: own.takes, span });
    if (!site) return false;
    claimed();
    const gs = asLongAs(tokens, site.open), was = ledge.geom(), parts = all.parts.map(part => ({ ...part, g: gs[builders.indexOf(part.me)] }));
    try {
      await (alone ? byOne : byTwo)({ site, ledge, s, x }, parts);
    } catch (e) {
      if (!(e instanceof Cancelled) || !tokens.every(isCurrent)) throw e;
    } finally {
      site.ends();
      for (const { me, n } of tokens) if (me.gen === n) {
        Object.assign(me.pose, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null });
        if (me.rotAround === 'feet') Object.assign(me, { rot: 0, jump: 0 });
      }
    }
    // It ended on their way somewhere: they stay where they are on that edge, wherever it is now.
    await Promise.all(tokens.filter(({ me }) => me.moving).map(g => {
      const now = ledge.geom();
      if (now) { g.me.x += now.x1 - was.x1; g.me.y += now.y - was.y; }
      return stopHere(g, [ledge]);
    }));
    return true;
  }

  // ---------- what they do ----------
  const eyes = ({ me }, to) => { me.pose.eyes = to; };
  // It stands there turned to the front (one whose front looks to a side, to the snowman), what it carries put away.
  const ready = part => { setShape(part.me, 'normal', 'front', part.dir); part.me.pose.grip = EMPTY; eyes(part, ahead(part)); };
  const ahead = ({ dir }) => (dir > 0 ? 'right' : 'left');
  async function goTo(part, ledge, x) {
    const { me, g } = part;
    if (Math.abs(x - me.x) >= 1) {
      const there = travelTo({ ledge, dx: x - ledge.geom().x1, rest: 'stand' }, g, 'walk');
      me.pose.grip = EMPTY;        // (setting out it has taken it in its hand again)
      await there;
    }
    ready(part);
  }
  // It bends down to the snow beside it, a few times.
  const pats = ({ me, g, dir }, ms, each = () => {}) => animate(ms, g, t => { me.rot = dir * 0.1 * Math.abs(Math.sin(2 * Math.PI * t)); each(t); });
  // Along the edge to x without its own walk: it pushes itself on, again and again.
  async function glides({ me, g, dir }, x) {
    const foot = footing(me), way = x - me.x, n = Math.max(1, Math.round(Math.abs(way) / (own.shoves * me.s))), leans = Math.sign(way) || dir;
    eyes({ me }, leans > 0 ? 'right' : 'left');
    for (let k = 0; k < n; k++) {
      await animate(own.shove, g, t => { foot.by(way * (k + t * t * (3 - 2 * t)) / n); me.rot = leans * 0.13 * Math.sin(Math.PI * t); });
      await wait(own.shove / 6, g);
    }
    me.rot = 0;
  }
  const moves = (part, ledge, x) => (GLIDES.has(walkStyle(part.me.design)) ? glides(part, x) : goTo(part, ledge, x));
  // Its ball before it, from where that begins to where it belongs.
  async function pushes(part, { site, ledge }) {
    const { me, dir, i, from, to, pushed } = part;
    site.roll(i, from, to, () => me.x + dir * me.shape.bw / 2 * me.s);
    await pats(part, own.begins);
    me.rot = 0;
    await moves(part, ledge, pushed);
    site.rolled(i);
    ready(part);
  }
  // Up it goes, with a kick and a hop.
  async function kicks(part, { site }, i) {
    const { me, g, dir } = part;
    await leanBack(g, dir);
    await Promise.all([kickHop(g, dir), animate(own.flies, g, t => { site.flies(i, t); if (t > 0.3) eyes(part, ahead(part)); })]);
    site.sets(i);
    pulse(me, 'squash');
  }
  // A ball is pushed together in front of it.
  async function heaps(part, { site }, i) {
    const { me, dir } = part;
    eyes(part, ahead(part));
    await pats(part, own.heaps, t => site.heaps(i, me.x + dir * (me.shape.bw / 2 * me.s + site.radius(i)), t));
    me.rot = 0;
  }
  // It throws a thing of the dress over, from its hand or from beside its body.
  async function throws(part, { site }, thing) {
    const { me, g, dir } = part, p = me.pose, arm = dir > 0 ? 'armR' : 'armL', bare = handless(me);
    const from = () => (bare ? { x: me.x + dir * (me.shape.bw / 2 + 1) * me.s, y: me.y - (me.shape.leg + me.shape.bh * 0.4) * me.s } : handPoint(me, dir > 0 ? 'R' : 'L'));
    eyes(part, ahead(part));
    let at = null;
    const over = animate(own.throws, g, t => { at ??= from(); site.brings(thing, at, t); });
    if (bare) await Promise.all([over, kickHop(g, dir)]);
    else {
      p[arm] = 'up';
      pulse(me, 'stretch');
      await over;
      p[arm] = 'side';
    }
    site.wears(thing);
  }
  // Back from it, and a look at it: how it shines! Joy.
  async function proud(parts, { site }) {
    await Promise.all(parts.map(part => glides(part, part.ends)));
    for (const part of parts) ready(part);
    await wait(own.looks, parts[0].g);
    const { x, y } = site.hatAt(), { s } = site.man;
    ting(x, y, s); glints(x, y, s, 6, 4);
    await wait(own.looks / 2, parts[0].g);
    await Promise.all(parts.map(async ({ me, g }) => { Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'closed' }); await happyHop(g, 2); Object.assign(me.pose, { armL: 'side', armR: 'side' }); }));
  }

  async function byTwo(all, [a, b]) {
    const { site, ledge } = all;
    for (const part of [a, b]) ready(part);
    await wait(own.greets, a.g);
    await happyHop(a.g, 1);
    await Promise.all([goTo(a, ledge, a.begins), goTo(b, ledge, b.begins)]);
    // Both balls; the larger one is there first.
    let there = false;
    await Promise.all([pushes(a, all).then(() => { there = true; }), (async () => { eyes(b, ahead(b)); await wait(own.later, b.g); await pushes(b, all); while (!there) await wait(60, b.g); })()]);
    site.sets(0);
    // The second up on it, while the first of them makes room for the head.
    await Promise.all([kicks(b, all, 1), glides(a, a.me.x - a.dir * 2 * site.radius(2))]);
    await heaps(a, all, 2);
    await kicks(a, all, 2);
    for (const [part, thing] of [[a, 'face'], [b, 'buttons'], [a, 'scarf'], [b, 'arms'], [a, 'hat']]) if (thing !== 'buttons' || site.man.look.buttons) await throws(part, all, thing);
    await proud([a, b], all);
  }
  async function byOne(all, [a]) {
    const { site, ledge } = all;
    ready(a);
    await wait(own.greets, a.g);
    await goTo(a, ledge, a.begins);
    await pushes(a, all);
    site.sets(0);
    await glides(a, a.me.x - a.dir * 2 * site.radius(1));
    await heaps(a, all, 1);
    await kicks(a, all, 1);
    for (const thing of ['face', 'buttons', 'arms', 'hat']) if (thing !== 'buttons' || site.man.look.buttons) await throws(a, all, thing);
    await proud([a], all);
  }

  return { plan, fit, due, together };
}

// What it can give something in its colors: those it wears most, the colorful ones first; nothing like snow or coal.
function dyesOf({ look, design }) {
  const letters = mainColors(look.design || design), now = clockNow();
  const worn = ['main', 'second', 'bright'].map(name => letters[name] && look.color('@' + letters[name], 0, 0, now)).filter(color => /^#[0-9a-f]{6}/i.test(color ?? '')).map(color => color.slice(0, 7));
  const strong = worn.filter(color => { const [L, a, b] = toLab(color); return L > 0.35 && L < 0.95 && Math.hypot(a, b) > 0.04; });
  return strong.length ? strong : [DYES[design.id.length % DYES.length]];
}
// The hat is in the color of the one who was asked, the scarf in the other's: another one of its, where the two are alike.
function colorsFor([me, friend]) {
  const cap = dyesOf(me)[0];
  if (!friend) return { cap };
  const its = dyesOf(friend);
  return { cap, scarf: its.find(color => apart(color, cap) > UNLIKE) ?? mixHex(its[0], toLab(its[0])[0] > 0.6 ? 0.6 : 1.5) };
}
