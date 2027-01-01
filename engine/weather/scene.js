// Two build a snowman where there is no weather: on a page whose script asks for one (web/directed.js), at a place it says. How they build it (building.js), the snowman itself (snowman.js) and what it looks like
// are those of the weather. What is different is the snow: a small heap of its own comes up softly where the snowman will stand, is used up as the balls grow, and what is left lies around its foot.
//
//   build({ who: [me, friend], ledge, x, foot, within, size, heap, after, still, stays, run }) -> { built, gone, leaving, takeAway(), ends(), now() }, or null: not here, or one stands already
//
// `ledge` is what they stand on (engine/world.js) and x where on the page the snowman's middle comes. foot() says where that point is by now, as far as the page knows, also while it is scrolled out of view: { x, y }, or
// null once there is nothing to stand on any more. within(): when that is something else than `ledge` by now, the ids of all it is in there, as world.windowList() has them; else null. `size`: 'big', 'small' or 'tiny', else the largest there is room for. `heap`: false for none at all, on a page that has drawn a hill there itself; else its
// colors can be the page's own ({ top, edge, body, front }), and with `lies` it lies there whole from the first picture on, where the page has drawn the same hill until then. `after`: so many ms after it is done it goes by itself. `still`: nothing moves on this page, so it is there at once, whole. stays(me): this one is kept where it is, and nobody sends it on. run(who, script): they do this together (runtime/index.js); false: not now.
//
// built: a promise, whether it stands there, whole. takeAway(): it sinks into the ground with its snow, within a moment; a promise, for when it is gone (`gone` is the same, without its going). ends(): it is gone at once, and nobody goes a step further for it. leaving: whether it goes already.
// now(): what there is of it, { heap, men, air } (only to be read, for the tests).
//
// All of it is one thing on the stage: it steps and is drawn with the frames there are. Once the snowman stands and its face has come to rest nothing is worked out any more: its pictures are put where its foot is.
import { env, clamp, wait, asOne } from '../core.js';
import { clockNow, later } from '../clock.js';
import { arrive, baseOf, cast, marginOn, spotPoint } from '../companion.js';
import { chooseSpot, goNear } from '../acts.js';
import { hooks } from '../hooks.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import { travelTo } from '../travel.js';
import * as world from '../world.js';
import { asLongAs } from '../abilities/footing.js';
import { SNOW_WEATHER } from './snow.js';
import { createField, sync } from './field.js';
import { drawFeetRow, drawHeaps } from './heaps.js';
import { createGaze } from './gaze.js';
import { createSnowmen } from './snowman.js';
import { colorsFor, createBuilding } from './building.js';
import { ballsOf, dressFor } from './manlook.js';

// Of each size, in units: how wide and high its heap is, and what is left of that in the end.
const HILLS = {
  big: { wide: 104, high: 8, left: { wide: 46, high: 3 } },
  small: { wide: 96, high: 7, left: { wide: 44, high: 3 } },
  tiny: { wide: 60, high: 4, left: { wide: 26, high: 2 } },
};
const RISES = 1400, GOES = 1600;                          // ms in which it comes up, and in which all of it sinks away again
const WAITS = 4000, LOOKS = 250, ROOM = 1000;             // so long they wait for a place that isn't free yet, how often they look, and how often while they build whether somebody has come to rest in their way
const REACH = 64, HIGH = 40;                              // so far to either side of its middle there can be snow, and so high all of it is at most (units)
const SOFT = t => t * t * (3 - 2 * t);

let scene = null;                                         // the one there is

// The one that stands there, or is being built. (Only while it is on the stage: whatever took it off there, none is left behind that keeps the next one away.)
export const standing = () => (scene?.isOnStage() ? scene : null);

export function build({ who, ledge, x, foot, within = () => null, size = null, heap: snow = true, after = null, still = false, stays: isKept = () => false, run }) {
  if (standing() || hooks.weather) return null;           // (where there is weather, there is its own snow to build one of)
  scene?.ends();
  const kind = kindFor(size, snow), men = createSnowmen({ kind, cast: () => (man?.site ? cast : []), gaze: createGaze({ kind, cast: () => (man?.site ? cast : []) }), upToNow() {} });
  let field = fieldAt(kind, ledge, x), heap = field && [...field.heaps.values()][0];
  if (!heap) return null;
  // man, site: the snowman and what is being built of it, once they begin. at: where its foot was in the last frame, leaves: since when it sinks, sunk: how high the snow was then.
  let man = null, site = null, last = null, at = foot(), leaves = null, sunk = null, isDone = false, rests = false, falls = false, over = false, runs = null, rolled = false, apart = null, tried = -Infinity, looked = -Infinity, forgets = () => {}, gone = () => {}, told = () => {};
  const built = new Promise(resolve => { told = resolve; }), away = new Promise(resolve => { gone = resolve; });
  // (The snowman's place is asked for once, and is the scene's to know from then on.)
  const claims = { ...men, claim(how) { site = men.claim(how); man = site?.man ?? null; return site; } };
  const building = createBuilding({ kind, men: claims, field: () => (over ? null : field), upToNow() {}, lying: () => null, another: () => false, waits: () => false, drawn: () => 0.5 });
  const how = { asked: true, get at() { return (foot() ?? at).x; } };   // (where that is by then)

  // ---------- where ----------
  // (Whoever is free steps aside.)
  const stays = o => isKept(o) || !(hooks.joins?.(o) ?? false), [place] = still ? [null] : building.placesFor(ledge, who, stays, { ...how, enough: 0 });
  const its = still ? sizeStill() : place?.size;
  if (!its || !at) return null;
  const hill = profile(HILLS[its]), left = profile(HILLS[its].left);

  // What is left of a hill that wide and high for each column. It runs out before the edge does, at either end by itself: nowhere it ends like something cut off.
  function profile({ wide, high }) {
    const { S } = field, { x0, n, pieces } = heap, ends = [x - pieces[0].x1, pieces.at(-1).x2 - x].map(px => Math.min(wide / 2, px / S - 1));
    return Float64Array.from({ length: n }, (_, c) => { const far = (x0 + (c + 0.5) * S - x) / S, u = Math.abs(far) / ends[far < 0 ? 0 : 1]; return u < 1 ? high * Math.min(1, 1.06 * Math.cos(u * Math.PI / 2) ** 2) : 0; });
  }
  // The largest that has room there as it is, with nobody who has to move for it.
  function sizeStill() {
    const { S } = field, s = Math.min(...who.map(me => me.s));
    return Object.keys(kind.building.sizes).filter(name => kind.building.sizes[name].often).find(name => {
      const { high, clear } = kind.building.sizes[name], room = clear * s;
      return heap.pieces.some(one => one.x1 <= x - room && one.x2 >= x + room && one.room >= high * s) && [2, high / 2, high - 1].every(up => world.showsAt(ledge, x, heap.y - up * s))
        && !cast.some(o => o.alpha > 0 && Math.abs(o.y - heap.y) < high * S && Math.abs(o.x - x) < o.shapes.normal.bw / 2 * o.s + room - 4 * s);
    });
  }

  // ---------- its snow ----------
  // How high it is allowed to lie by now: up it comes, and down it goes by as much as is in the balls. (What is dug out of it besides is gone from there.)
  function lies(now) {
    if (snow === false) return;
    const up = still || snow?.lies ? 1 : SOFT(clamp((now - since) / RISES, 0, 1)), used = man ? usedUp() : 0, { h, line, n } = heap;
    if (up === raised && used === taken) return;
    for (let c = 0; c < n; c++) {
      const most = (hill[c] + (Math.min(left[c], hill[c]) - hill[c]) * used) * up;
      h[c] = up > raised ? most : Math.min(h[c], most);
      line[c] = h[c];
    }
    raised = up; taken = used;
    heap.dirty = true; heap.waits = false;
  }
  let since = clockNow(), raised = -1, taken = 0;
  // The part of all its snow that is in the balls, those that are being rolled as well.
  function usedUp() {
    const all = ballsOf(man.look).map(({ across }) => across ** 2);
    let sum = 0;
    for (let i = 0; i < Math.min(man.n, all.length); i++) sum += all[i];
    for (const { i, across } of man.site?.rolling ?? []) sum += Math.min(all[i], across ** 2);
    return Math.max(taken, Math.min(1, sum / all.reduce((a, b) => a + b)));
  }

  // ---------- each frame ----------
  const things = { owner: { sleeping: false }, layer: -0.5, redraw: () => (rests ? 'still' : 'active'),
    draw: now => shows(() => { step(now); if (!over) uncovered(() => { drawHeaps(field, now, 0); men.draw(now); }); }),
    drawFront: now => shows(() => uncovered(() => { drawFeetRow(field, cast); men.drawFront(now); })) };
  function shows(draws) { if (!over) try { draws(); } catch (e) { ends(); throw e; } }
  // What the page has put in front of it since (a dialog, a header that stays where it is as the page scrolls) covers it: whatever has a higher number than what it stands on. The page counts those numbers anew at each
  // look, so an old one says nothing. Is that not there any more, it is in front of all it is in by now, and of all that lay behind it until then.
  const beside = new Set(), behind = new Set([ledge.ownerId]);      // (what they built on, too: he may stand lower than its top edge by then)
  let isKnown = false;
  function inFront() {
    const [{ x1 }] = heap.pieces, l = x1, r = heap.pieces.at(-1).x2, t = heap.y - HIGH * field.S, b = heap.y, all = world.windowList();
    const near = all.filter(w => w.l < r && w.r > l && w.t < b && w.b > t && !beside.has(w.id)), ids = within(), own = ids ? null : all.find(w => w.id === ledge.ownerId);
    if (own) {
      isKnown = true;
      for (const { id, z } of near) if (z > own.z) behind.delete(id); else behind.add(id);
      return near.filter(w => w.z > own.z);
    }
    if (!near.length || !(isKnown || ids)) return [];
    const its = all.filter(w => behind.has(w.id) || ids?.includes(w.id)), level = Math.max(...its.map(w => w.z));
    return near.filter(w => w.z > level && !its.includes(w));
  }
  for (const { id } of inFront()) beside.add(id);
  function uncovered(draws) {
    const holes = inFront(), { ctx, W, H } = env;
    if (!holes.length) { draws(); return; }
    ctx.save();
    for (const { l, t, r, b } of holes) { ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(l, t, r - l, b - t); ctx.clip('evenodd'); }
    try { draws(); } finally { ctx.restore(); }
  }

  function step(now) {
    if (now === last) return;
    last = now;
    if (env.S !== field.S) { ends(); return; }              // (the page is another one now, with squares of another size)
    const to = falls ? null : foot();
    if (!to) { drops(now); return; }
    if (to.x !== at.x || to.y !== at.y) { moves(to.x - at.x, to.y - at.y); at = to; }
    if (rests) return;
    if (leaves !== null) {
      // (The snow and what stands in it, in the same time: the snowman by its pictures of that, snowman.js.)
      const part = clamp((now - leaves) / GOES, 0, 1);
      if (part >= 1 || !men.any() && !raised) { ends(); return; }
      heap.h.forEach((_, c) => { heap.h[c] = sunk[c] * (1 - SOFT(part)); }); heap.dirty = true; heap.waits = false;
    } else lies(now);
    men.step(now, 0, field, { on: leaves === null, gap: false, still, flaky: null, wet: true });
    if (man?.n || man?.site?.rolling.length) rolled = true;
    if (man?.site && now - looked > ROOM) { looked = now; if (inWay().some(o => !o.moving)) makesRoom(); }
    if (leaves !== null || man?.site) return;
    // (They were called away in the middle of it, or before they began.)
    if (man && !men.has(man)) { if (rolled) { fails(); return; } man = null; }
    if (!man && runs && who.some((me, k) => me.gen !== runs[k])) { if (!again(now)) fails(); return; }
    // (How high its foot stands is known once the snow is drawn.)
    if (!man || heap.dirty) return;
    done();
    // (Till it has looked long enough at who made it, and its face has come to rest.)
    rests = !men.moves() && man.face.eyes === man.face.nose;
  }
  // All of it goes along with the page.
  function moves(dx, dy) {
    const along = one => { one.x += dx; one.y += dy; }, aside = (one, keys) => { for (const key of keys) one[key] += dx; };
    aside(heap, ['x0', 'from', 'to', 'restX']); heap.y += dy; heap.restY += dy;
    heap.pieces = heap.pieces.map(one => ({ ...one, x1: one.x1 + dx, x2: one.x2 + dx }));
    for (const one of men.now().men) along(one);
    for (const one of men.now().air) along(one);
    if (!man?.site) return;
    const { from, rolling, things: held } = man.site;
    aside(from, ['x1', 'x2']); from.y += dy; from.span = from.span.map(end => end + dx);
    for (const one of rolling) { along(one); aside(one, ['from', 'to']); }
    held.forEach(along);
    for (const part of site.parts ?? []) { aside(part, ['begins', 'near', 'ends']); for (const roll of part.rolls) aside(roll, ['from', 'to', 'begins', 'pushed']); }
  }
  // What it stood on is gone: its snow with that, and down it comes, as when a window is closed.
  function drops(now) {
    if (!falls) { falls = true; field.heaps.clear(); told(false); }
    men.step(now, 0, field, { on: true, gap: false, still, flaky: null, wet: true });
    if (!men.any()) ends();
  }

  // ---------- its end ----------
  function done() {
    if (isDone) return;
    isDone = true;
    told(true);
    if (after !== null) forgets = afterwards(takeAway, after);
  }
  // It wasn't built: what lies there of it goes.
  function fails() { told(false); takeAway(); }
  function takeAway() {
    if (over || leaves !== null) return away;
    told(false);                                          // (nothing any more once it is done)
    if (still) { ends(); return away; }
    leaves = last ?? clockNow(); sunk = heap.h.slice(); rests = false;
    return away;
  }
  function ends() {
    if (over) return;
    over = true; scene = null;
    props.delete(things);
    men.clear();
    forgets();
    told(false); gone();
  }

  // ---------- who builds it ----------
  scene = { built, gone: away, takeAway, ends, isOnStage: () => props.has(things), get leaving() { return falls || leaves !== null; }, now: () => ({ heap, ...men.now() }) };
  props.add(things);
  try { if (still) stands(); else begin(); }
  catch (error) { ends(); throw error; }
  return scene;

  function begin() {
    makesRoom();
    const isOn = run(who, asOne(async tokens => {
      const gs = asLongAs(tokens, () => !over && leaves === null);
      await Promise.all(gs.map(async (g, k) => { await goes(g, place.at[k]); if (who[1 - k].x !== g.me.x) g.me.pose.eyes = who[1 - k].x > g.me.x ? 'right' : 'left'; }));
      // (Not before the heap is there, and whoever stood in the way has left.)
      for (let tries = 0; !(raised === 1 || snow === false) || !(await building.together(gs, how)); tries++) {
        if (tries * LOOKS > WAITS) { fails(); return; }
        if (tries % 6 === 5) makesRoom();
        await Promise.all(gs.map(g => wait(LOOKS, g)));
      }
    }));
    if (isOn === false) fails();
    runs = who.map(me => me.gen);
  }
  // Nothing is rolled yet, and one of them does something else. Whoever only comes down, or goes to what they build on, because the page has just laid that under both, is still with it: once both are on their feet and free
  // they begin anew. Not the one that is held, has left or is sent somewhere else, and nobody waits for long.
  function again(now) {
    const goesTo = me => (isFree(me) || !me.dest ? null : baseOf(me.dest).id), isComing = me => (me.fall && me.fall.from === undefined) || goesTo(me) === ledge.id || landing(me);
    // (Down already, and it still puts away what it came down with.)
    const landing = me => { const at = goesTo(me) && spotPoint(me, me.dest); return !!at && Math.hypot(at.x - me.x, at.y - me.y) < 1; };
    const isAway = me => !cast.includes(me) || me.held || me.atHome || me.evil || !!duelOn()?.fighters.includes(me);
    if (apart === null || who.some(isComing)) { apart = now; tried = -Infinity; }
    if (now - apart > (who.some(goesTo) ? LOOKS : WAITS) || who.some(isAway)) return false;
    // (Did that come to nothing at once, as with something of the page in front of the place, it isn't tried in every frame.)
    if (now - tried > ROOM && who.every(me => me.anchor && isFree(me))) { tried = now; begin(); }
    return true;
  }

  // To its place there. Whoever stands at that height already, on something else, is on this from now on.
  async function goes(g, to) {
    const { me } = g, q = ledge.geom();
    if (!q) return;
    if (me.anchor && baseOf(me.anchor).id !== ledge.id && Math.abs(me.y - q.y) < 1 && me.x >= q.x1 && me.x <= q.x2) arrive(me, { ledge, dx: me.x - q.x1, rest: 'stand' });
    await travelTo({ ledge, dx: to - q.x1, rest: 'stand' }, g);
  }
  // From where to where they work.
  function works() { const { S } = field; return [Math.min(...place.at) + at.x - x - 14 * S, Math.max(...place.at) + at.x - x + 14 * S]; }
  // Who is there, or so near to it, and free to go. (Not whoever the page has do something, or keeps there.)
  function inWay(near = 0) { const [from, to] = works(); return cast.filter(o => !who.includes(o) && o.anchor && !stays(o) && Math.abs(o.y - at.y) < HIGH / 4 * field.S && o.x > from - near && o.x < to + near); }
  // They go a little further along, or somewhere else.
  function makesRoom() {
    const { S } = field, [from, to] = works();
    for (const one of inWay(8 * S)) run([one], async tokens => {
      // (Along what it stands on, be that something else than they do.)
      const [g] = asLongAs(tokens, () => !over || leaves !== null), { me } = g, own = me.anchor && baseOf(me.anchor), q = own?.geom(), margin = q && marginOn(me, q, me.s) + 2 * S;
      const beside = q ? [from - margin, to + margin].filter(px => px >= q.x1 + margin && px <= q.x2 - margin).sort((a, b) => Math.abs(a - me.x) - Math.abs(b - me.x)) : [];
      const spot = beside.length ? { ledge: own, dx: beside[0] - q.x1, rest: 'stand' } : chooseSpot(me, { filter: one => one.id !== ledge.id, near: me });
      await (spot ? travelTo(spot, g) : goNear(g));
    });
  }
  // Whole at once, with nobody who builds it.
  function stands() {
    lies(clockNow()); men.step(clockNow(), 0, field, { on: true, gap: false, still, flaky: null, wet: true });
    const [me] = who, s = Math.min(...who.map(one => one.s)), look = dressFor({ ...colorsFor(who), size: its, face: Math.sign(me.x - x) || 1 });
    claims.claim({ heap, x, s, look, who, gs: [], most: 0, span: [x, x] });
    man.n = ballsOf(look).length;
    site.ends();
  }
}

// Whether it leads its own life just now, and does nothing for anybody.
const isFree = me => me.idle || me.living === me.gen;
// what(), so many ms from now; the function that comes back keeps that from happening. (Outside of build(): so what is forgotten isn't kept until then.)
function afterwards(what, ms) {
  const its = { what };
  later(() => its.what?.(), ms);
  return () => { its.what = null; };
}

// ---------- its own snow ----------
// The weather's numbers, but that they begin on however little lies there; all of it is gone in a moment, and only the size that is wanted can be built.
function kindFor(size, colors) {
  const { playing, building, clearing } = SNOW_WEATHER;
  return { ...SNOW_WEATHER, playing: { ...playing, deep: 0 }, clearing: { ...clearing, heaps: GOES }, colors: { ...SNOW_WEATHER.colors, ...colors },
    building: { ...building, sizes: Object.fromEntries(Object.entries(building.sizes).map(([name, one]) => [name, { ...one, deep: 0, often: !size || size === name ? 1 : 0 }])) } };
}
// A field with that one edge in it, as far as this needs it: for field.js it is the top of a window, the only one there is. Null where nothing can stand.
function fieldAt(kind, ledge, x) {
  const { S, W, H } = env, q = ledge.geom(), owner = ledge.ownerId ?? ledge.id;
  if (!q) return null;
  // (Whole squares to either side of its middle: so a page knows where each of them is.)
  const reach = px => Math.min(REACH, Math.floor(px / S)) * S, x1 = x - reach(x - q.x1), x2 = x + reach(q.x2 - x);
  if (!(x > x1 && x < x2)) return null;
  const field = createField(kind, S, W, H, 0), edge = { id: ledge.id, ownerId: owner, kind: 'edge', x1, x2, y: q.y, room: q.room }, window = { id: owner, z: 0, l: x1, t: q.y, r: x2, b: q.y + S };
  sync(field, { windowList: () => [window], coversAll: () => false, surfacesNow: () => ({ surfaces: [edge], floor: { x1: 0, x2: W, y: H } }), ceiling: () => 0, floorRest: () => null, FLOOR: world.FLOOR, showsAt: (_, px, py) => world.showsAt(ledge, px, py) }, 0, true);
  field.heaps.delete('floor');
  return field;
}
