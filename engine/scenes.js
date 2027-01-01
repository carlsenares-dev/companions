// Plays the animations in which a companion isn't alone (scene-file.js): it stands somewhere, things come beside it, and it goes among them.
// Each is an entry in its design's "plays" with the scene in it (play-pictures.js; runtime/own.js puts it there). plays.js hands over what has
// to do with one, so everybody else asks as for any animation. Only runtime/own.js loads this: a website has none.
//
// The companion hardly changes while one plays. It stands on its feet where it is, at rest and with its anchor, and only its place goes along: its
// anchor's dx and its x by what it goes to the side, its jump by how high up it is. How it looks in a step (from the side, looking left,
// sitting, with its limbs turned, or in a picture somebody drew of it, which is in a design of the scene's own: fit-scene.js) is put on in the drawing of each frame
// and off again before that is over, so nobody else ever finds it in another pose or design.
//
//   me.around     while one plays: { play, pixels, draw(now), end() }
//     pixels      how many pixels are painted for it at once, at most
//     draw(now)   draws the companion and everything around it, in place of drawCompanion (drawWhole in companion.js)
//     end(lost)   ends it, whoever asks: once, and it is all done when that returns. Whoever has to know where the companion is asks for that first.
//                 lost: what it stands on is gone, or it can't stay there
//
// However it ends, it comes down once from where its feet were seen last, and stands. More than a pixel up it has nothing under it from then on, and what
// lets it down is told so in me.inLeap, where the runtime notes every leap: `out: true` there (noteLeap in runtime/index.js, fallDown in travel.js).

import { clockNow } from './clock.js';
import { baseOf, cast, dressedPose, drawCompanion, marginOn, spotScale, standHere } from './companion.js';
import { clamp, density, env, isCurrent, tick } from './core.js';
import { pictureOn, poseOf } from './fit-scene.js';
import { keeps } from './lost.js';
import { blit } from './pixels.js';
import { heightUnder, playName, plays } from './play-pictures.js';
import { bringScenes, figureEdges, figureMiddle, ownEdges, pictureEdges, placeAt as spotAt, playHere } from './plays.js';
import { isIn, stretchHere } from './room-here.js';
import { atScale, boxOf, goalOf, mostAtOnce, paintedSize, pictureOf, placeAt, pointAt, roundOf, untilNext } from './scene-times.js';
import { fallDown } from './travel.js';
import { drawTurned } from './turned-figure.js';
import { castleLeft, FLOOR } from './world.js';

const FADE = 150, SHARE = 1 / 4;   // how long all things together take to come and to go, ms: never more than that share of the whole
const ROUNDED = 0.01;              // (what a sum of parts of a pixel is off by, at most)
const KEPT = 16e6;                 // so many pixels of its things' pictures are kept, the ones used last: 64 MB
const STEP = 1;                    // so many pixels up it only stands down, and that is no fall

const isOne = ([wide, high]) => wide === 1 && high === 1;
const selfIn = ({ rows }) => rows.find(({ is }) => is === 'self');

// ---------- playing ----------
async function play(g, its) {
  const me = g.me;
  standHere(me);
  // (Asked once more: it may have got up from where only sitting there was room.)
  if (!me.anchor || !playHere(me, playName(me.design, its))) return;
  // (An editor can have it begin at a later time: playFrom, as in plays.js.)
  const all = its.ms * its.times, from = me.playFrom?.ms ?? 0;
  const around = begin(me, its, me.playFrom !== undefined), start = clockNow() - from * (g.tempo ?? 1);
  me.playFrom = undefined;
  try {
    for (let t = from; around.goesOn();) {
      around.to(t, start + t * (g.tempo ?? 1), g.tempo ?? 1);
      if (t === all) break;
      await tick(g);
      t = Math.min(all, (clockNow() - start) / (g.tempo ?? 1));
    }
  } catch (error) {
    around.end();
    await down(g);
    throw error;
  }
  around.end();
  await down(g);
}
// (Whoever ends it by giving the companion something else to do lets it down, too.)
async function down(g) { if (isCurrent(g) && !g.me.anchor && !g.me.held) await fallDown(g); }

// What is around it from now on. Its place in the round, and that of every thing, is worked out once a frame and kept for the drawing.
function begin(me, its, resumed) {
  const { anchor, s } = me, self = its.scene.rows.findIndex(({ is }) => is === 'self'), all = its.ms * its.times, fade = Math.min(FADE, all * SHARE);
  const things = paintedAt(s);
  let x = 0, now = null, rows = its.scene.rows;                // how far to the side it is from where it began, in its squares; { places, order, alpha }; and the rows on this screen
  let shown = { right: 0, feet: 0 };                           // where it was in the last picture: that x, and how high up its feet, in pixels
  const around = me.around = { play: its, pixels: pixelsOf(me, its, s), draw, end };
  me.steady = true;                                            // (no bobbing)

  // As it is t ms after it began. The clock says `at` then, and goes `tempo` as fast.
  function to(t, at, tempo) {
    ({ rows } = atScale(its.scene, s, density()));
    const ms = t < all ? t % its.ms : its.ms, places = rows.map(row => placeAt(row, ms)), [right, up] = places[self].at, by = (right - x) * s;
    anchor.dx += by; me.x += by; me.jump = up * s;             // (by the difference: what it stands on may have been moved)
    x = right;
    const planes = places.map(({ step }, i) => PLANES[rows[i].steps[step].plane] ?? 0), order = rows.map((_, i) => i).sort((a, b) => planes[a] - planes[b] || a - b);
    now = { places, order, alpha: clamp(Math.min(resumed ? fade : t, all - t) / fade, 0, 1) };
    // When something else is to be seen: at once while anything glides, comes or goes.
    const still = now.alpha < 1 ? 0 : Math.min(...rows.map(row => untilNext(row, ms)), its.ms - ms, all - fade - t);
    me.nextPicture = at + still * tempo;
    if (t === all) shown = here();                             // (over by itself, it goes on from its end)
  }
  // (One that sits up there has its body at that height, and its legs hang from it.)
  function here() {
    const { sit, side } = rows[self].steps[now.places[self].step];
    return { right: x, feet: me.jump - (sit ? me.shapes[side ? 'side' : 'normal'].leg * s : 0) };
  }
  // (Whoever is put somewhere else, or on a surface with another scale, isn't where all this is.)
  function goesOn() { return me.around === around && me.anchor === anchor && plays(me, its) && me.s === s && spotScale(me, anchor) === s; }
  function end(lost = false) {
    if (me.around !== around) return;
    me.around = null;
    things.forget();
    // (What it would have done next hasn't been seen yet.)
    const { feet } = shown, by = (shown.right - x) * s, leap = me.inLeap;
    if (me.anchor === anchor) { anchor.dx += by; me.x += by; }
    Object.assign(me, { steady: false, nextPicture: Infinity, jump: 0, inLeap: null });
    if (!me.anchor || !lost && feet <= STEP + ROUNDED) return; // (somebody has taken it off there already)
    const on = baseOf(me.anchor), geo = on.geom(), end = geo && clamp(me.x, geo.x1, geo.x2);
    if (geo && Math.abs(end - me.x) <= 2 * ROUNDED) me.x = end;   // (at the very end of it, it is still over it)
    me.y -= lost ? Math.max(0, feet) : feet; me.anchor = null;
    me.inLeap = { pace: 0, ...leap, y: me.y, at: clockNow(), on: lost ? null : on, out: true };
  }

  // (Asked once more: its size and its skin can change between two frames, also while everything is paused.)
  function draw(time) {
    if (!goesOn()) { end(); drawCompanion(me, time); return; }
    const dpr = density(), on = v => Math.round(v * dpr) / dpr, ground = on(me.y);       // (whole pixels of the screen)
    for (const i of now.order) {
      const row = rows[i], place = now.places[i], { step: n, gone } = place, step = row.steps[n];
      if (gone) continue;
      if (i === self) { drawSelf(me, its, step, { ...place, painted: paintedSize(row, n), middle: middleOf(me, row, step) }, time); continue; }
      const picture = row.pictures[step.pic], { art: { length: h, 0: { length: w } } } = picture, [left, top] = pointAt(0, h, { ...place, w, h, by: step.by });
      env.ctx.globalAlpha = me.alpha * now.alpha;
      if (env.ctx.globalAlpha > 0) things.put(picture, row.colors, paintedSize(row, n), me.x + (left - x) * s, ground - top * s, place, now);
      env.ctx.globalAlpha = 1;
    }
    things.tidy(now);
    shown = here();
  }
  return { to, goesOn, end };
}
const PLANES = { behind: -1, front: 1 };

// How high above its feet the point is that it turns about in that step: the middle of what shows, or its feet.
function middleOf(me, row, step) {
  const picture = pictureOf(row, step);
  if (step.by === 'feet') return 0;
  return picture ? heightUnder(me.look.design || me.design, step.side ? 'side' : 'front') + picture.art.length / 2 : figureMiddle(me, step);
}
const PUT_ON = ['sit', 'variant', 'armL', 'armR', 'legTurns', 'tail', 'wrist'];             // (of its pose)
function drawSelf(me, { drawn }, { side, left, sit, pic }, { joints, turn, size, painted, middle }, time) {
  const { view, face, shape, design, look, hit, bbox } = me, was = { ...me.pose }, seen = side ? 'side' : 'front';
  try {
    Object.assign(me, { view: seen, face: left ? -1 : 1 });
    if (pic === undefined) {
      me.shape = { ...me.shapes[side ? 'side' : 'normal'] };
      Object.assign(me.pose, { sit: !!sit }, poseOf(look.design || design, seen, joints));
    } else {
      const { variant, ...its } = pictureOn(me, drawn, seen, pic);
      Object.assign(me, its);
      me.pose.variant = variant;
    }
    if (turn || !isOne(size) || !isOne(painted)) return drawTurned(me, time, { turn, size, painted, middle });
    drawCompanion(me, time);
  } catch (error) {
    Object.assign(me, { hit, bbox });
    throw error;
  } finally {
    Object.assign(me, { view, face, shape, design, look });
    for (const part of PUT_ON) me.pose[part] = was[part];
  }
}

// The things of one play. Each drawing is painted once for each size it is shown at, upright, and put down again and again.
function paintedAt(s) {
  const pictures = new Map(), used = new Set(), off = keeps(clear);   // a picture of a row -> its size as text -> { canvas, dpr, at, drop }; all of these, the one used last at the end
  function clear() { for (const one of [...used]) one.drop(); }
  function paintedOf(picture, colors, [wide, high]) {
    if (!pictures.has(picture)) pictures.set(picture, new Map());
    const dpr = density(), sizes = pictures.get(picture), key = `${wide} ${high}`, kept = sizes.get(key);
    if (kept?.dpr === dpr) return kept;
    kept?.drop();
    const { art } = picture, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), squares = art.flatMap((line, r) => [...line].flatMap((ch, c) => (colors[ch] ? [[c, r, colors[ch]]] : [])));
    canvas.width = Math.ceil(art[0].length * wide * s * dpr - ROUNDED); canvas.height = Math.ceil(art.length * high * s * dpr - ROUNDED);
    if (wide === 1 && high === 1) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); blit(squares, 0, 0, s, 0, null, null, ctx); } else {
      // (Each edge on a whole pixel, also where only one of the two is 1 at a scale between two.)
      const x = c => Math.round(c * wide * s * dpr), y = r => Math.round(r * high * s * dpr);
      for (const [c, r, color] of squares) { ctx.fillStyle = color; ctx.fillRect(x(c), y(r), x(c + 1) - x(c), y(r + 1) - y(r)); }
    }
    const one = { canvas, dpr, at: null, drop() { canvas.width = 0; sizes.delete(key); used.delete(one); } };   // (it gives its memory back at once)
    sizes.set(key, one);
    return one;
  }
  return {
    // painted: the size it is painted at (paintedSize). (x, y): where its upper left corner is. Upright and in that size it is put down as it is, on
    // the screen's pixels. at: the moment it is put down for.
    put(picture, colors, painted, x, y, { turn, size: [wide, high] }, at) {
      const one = paintedOf(picture, colors, painted), { canvas } = one, dpr = density(), on = v => Math.round(v * dpr) / dpr, { ctx } = env, w = canvas.width / dpr, h = canvas.height / dpr;
      one.at = at; used.delete(one); used.add(one);
      if (!turn && wide === painted[0] && high === painted[1]) { ctx.drawImage(canvas, on(x), on(y), w, h); return; }
      ctx.save();
      ctx.translate(x, y); ctx.rotate(turn);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(canvas, 0, 0, w * wide / painted[0], h * high / painted[1]);
      ctx.restore();
    },
    // Lets go of the ones that weren't used for longest, but of none that is in the picture of this moment.
    tidy(at) {
      let all = 0;
      for (const { canvas } of used) all += canvas.width * canvas.height;
      for (const one of [...used]) {
        if (all <= KEPT || one.at === at) return;
        all -= one.canvas.width * one.canvas.height;
        one.drop();
      }
    },
    forget() { off(); clear(); },
  };
}

// ---------- room ----------
// How far all of it goes, from where its feet are as it begins: { left, right, up, down }, in its squares. legs: how far down where its legs count,
// too, as they hang from it while it sits. That is nothing to anybody at the edge of a window: everyone hangs its legs over that.
// Worked out when it is first asked for, and kept for as long as it wears that.
const boxes = new WeakMap();                                   // a scene as it is at that scale -> { look, drawn, on: those it was worked out for, box }
function edgesOf(me, its, worn, s, dpr) {
  const scene = atScale(its.scene, s, dpr), { drawn } = its, { look } = me, on = `${worn.body} ${worn.head} ${me.pose.form ?? ''}`, kept = boxes.get(scene);
  if (kept?.look === look && kept.drawn === drawn && kept.on === on) return kept.box;
  const box = boxFor(me, { scene, drawn }, worn);
  boxes.set(scene, { look, drawn, on, box });
  return box;
}
// How its limbs are in step i, so often that none turns more than LOOK from one time to the next. (A soft glide is never more than twice as fast as
// an even one.) null: as they are at rest.
const LOOK = 0.4;
function movedIn(me, self, i) {
  const step = self.steps[i], view = step.side ? 'side' : 'front', from = self.steps.slice(0, i).reduce((ms, step) => ms + step.ms, 0), design = me.look.design || me.design;
  const at = k => placeAt(self, from + step.ms * k).joints, first = at(0), last = at(1 - 1e-6), parts = Object.keys({ ...first, ...last });
  if (!parts.some(part => first[part] || last[part])) return null;
  const by = part => Math.abs((last[part] ?? 0) - (first[part] ?? 0)), full = new Set(parts.filter(part => by(part) >= 2 * Math.PI));
  const most = Math.max(0, ...parts.filter(part => !full.has(part)).map(by)), looks = Math.ceil(2 * most / LOOK);
  const poses = [first, ...Array.from({ length: looks }, (_, n) => (n === looks - 1 ? last : at((n + 1) / looks)))].map(joints => poseOf(design, view, joints));
  return { poses, circles: full.size ? (layers, add) => circlesOf(full, layers, add) : undefined };
}
// A joint that goes all the way around covers the same circle however often it turns. Include the reach to the wrist or the tail's bend.
function circlesOf(full, layers, add) {
  const limbs = layers.flatMap(({ limb, of = limb }) => of ?? []);
  let leg = 0;
  for (const limb of limbs) {
    const { kind, which, pivot, ox, oy, w, n } = limb;
    const part = kind === 'leg' ? `leg${leg++}` : kind === 'arm' || kind === 'item' ? `arm${which}` : kind;
    let root = limb;
    if (kind === 'item' && full.has(part)) root = limbs.find(one => one.kind === 'arm' && one.which === which);
    else if (kind === 'tail' && full.has(part)) root = limbs.find(one => one.kind === 'tail');
    else if (!full.has(part) && !(kind === 'item' && full.has('held'))) continue;
    const [x, y] = root.pivot, radius = Math.hypot(pivot[0] - x, pivot[1] - y) + Math.hypot(Math.max(-ox, ox + w), Math.max(-oy, oy + n));
    add(radius - x, radius + x, radius - y, radius + y);
  }
}
// How far the companion itself goes in step i, as it is or in the picture of it: with its hat, which can be higher than the picture's paper.
function selfEdges(me, { drawn }, self, i, worn) {
  const step = self.steps[i], moved = step.pic === undefined ? movedIn(me, self, i) : null;
  // (Where a turned limb is, is only known to about a square.)
  if (moved) return Object.fromEntries(Object.entries(figureEdges(me, step, worn, moved.poses, moved.circles)).map(([side, n]) => [side, n + 1]));
  if (step.pic === undefined) return figureEdges(me, step, worn);
  const view = step.side ? 'side' : 'front', { design, look } = pictureOn(me, drawn, view, step.pic);
  return pictureEdges(Object.assign(Object.create(me), { design, look }), drawn[view], step.pic, worn);
}
// The same for a step in which it is turned or has another size at some time: how far its corners go from where it began, where pointAt has them, looked at so
// often that it never turns more than LOOK from one time to the next. Everything between two of them counts, and a square more all around. own: selfEdges
function turnedEdges(self, i, own, middle) {
  const step = self.steps[i], from = self.steps.slice(0, i).reduce((ms, step) => ms + step.ms, 0), at = k => placeAt(self, from + step.ms * k), first = at(0), last = at(1 - 1e-6);
  const looks = Math.max(1, Math.ceil(2 * Math.abs(last.turn - first.turn) / LOOK)), all = [first, ...Array.from({ length: looks - 1 }, (_, n) => at((n + 1) / looks)), last];
  const ways = !step.left ? [false] : step.side ? [true] : [false, true], corners = [-own.left, own.right].flatMap(x => [-own.down, own.up].map(y => [x, y]));
  const seen = all.map(place => {
    const points = ways.flatMap(mirrored => corners.map(([x, y]) => pointAt(x, y, { ...place, at: [0, 0], w: 0, h: 2 * middle, by: step.by, self: true, mirrored }))), more = Math.max(1, ...place.size);
    return [0, 1].map(axis => ({ at: place.at[axis], least: Math.min(...points.map(p => p[axis])) - more, most: Math.max(...points.map(p => p[axis])) + more }));
  });
  const [[left, right], [down, up]] = [0, 1].map(axis => seen.slice(1).reduce(([least, most], { [axis]: b }, n) => {
    const a = seen[n][axis];
    return [Math.min(least, Math.min(a.at, b.at) + Math.min(a.least, b.least)), Math.max(most, Math.max(a.at, b.at) + Math.max(a.most, b.most))];
  }, [Infinity, -Infinity]));
  return { left: -left, right, up, down: -down };
}
function boxFor(me, { scene, drawn }, worn) {
  const design = me.look.design || me.design, self = selfIn(scene), all = boxOf(scene, drawn ? { front: heightUnder(design, 'front'), side: heightUnder(design, 'side') } : {}), box = { ...all, legs: all.down };
  self.steps.forEach((step, i) => {
    const own = selfEdges(me, { drawn }, self, i, worn), most = Math.max(own.left, own.right), next = self.steps[goalOf(self, i)];
    if ([step, next].some(({ turn }) => turn) || !isOne(paintedSize(self, i)) || !isOne(placeAt({ steps: [step] }, 0).size)) {
      const middle = middleOf(me, self, step), all = turnedEdges(self, i, own, middle), bare = step.sit ? turnedEdges(self, i, { ...own, down: 0 }, middle) : all;
      for (const side of ['left', 'right', 'up']) box[side] = Math.max(box[side], all[side]);
      box.down = Math.max(box.down, bare.down); box.legs = Math.max(box.legs, all.down);
      return;
    }
    // (Whether one that looks left is mirrored from the front, too, is for its design to say: both ways count.)
    const { left, right } = !step.left ? own : step.side ? { left: own.right, right: own.left } : { left: most, right: most };
    for (const { at: [x, up] = [0, 0] } of [step, next]) {
      box.left = Math.max(box.left, left - x); box.right = Math.max(box.right, right + x); box.up = Math.max(box.up, up + own.up);
      box.down = Math.max(box.down, (step.sit ? 0 : own.down) - up); box.legs = Math.max(box.legs, own.down - up);
    }
  });
  return box;
}
// s: the scale it has there.
function edges(me, its, worn, fault, s = me.s, dpr = density()) { try { return edgesOf(me, its, worn, s, dpr); } catch (error) { fault(me, its, error); return null; } }

// The x its feet can begin at: there and at every place they go to they are on the surface, and on the screen. Where they end elsewhere than they
// began, it stays: no nearer to an end than anybody does.
function wayFor(me, { scene }, { s, ledge }) {
  const geo = isSurface(ledge) && ledge.geom();
  if (!geo) return null;
  const self = selfIn(scene), xs = [0, ...self.steps.map(({ at = [0] }) => at[0])], end = placeAt(self, roundOf(scene)).at[0], margin = marginOn(me, geo, s);
  const lo = Math.max(geo.x1, 0), hi = Math.min(geo.x2, env.W, ledge === FLOOR ? castleLeft() : Infinity);
  return between([lo - Math.min(...xs) * s, hi - Math.max(...xs) * s], end ? [geo.x1 + margin - end * s, geo.x2 - margin - end * s] : ALL);
}
const ALL = [-Infinity, Infinity];
const isSurface = ledge => !!ledge && !['top', 'air'].includes(ledge.kind);   // (not on somebody's head, and not in the air)
const between = (a, b) => { const both = a && b && [Math.max(a[0], b[0]), Math.min(a[1], b[1])]; return both && both[0] <= both[1] + ROUNDED ? both : null; };
const isAbout = (x, stretch) => !!stretch && isIn(x, [stretch[0] - ROUNDED, stretch[1] + ROUNDED]);
// The same where there is room for all of it.
function placesFor(me, its, place, fault) {
  const way = wayFor(me, its, place), box = way && edges(me, its, dressedPose(me).outfit, fault, place.s);
  if (!box) return null;
  const geo = place.ledge.geom(), legs = place.ledge === FLOOR || geo?.room != null || geo?.inside;
  return between(way, stretchHere({ ...box, down: legs ? box.legs : box.down }, ownEdges(me, { view: 'front' }), place));
}
// How much all of them on the screen paint at once. One that would be too much isn't chosen as long as the others play, also when somebody asks for it.
const MOST = { scenes: 4, pixels: 8e6 }, FIGURE = 400;         // (FIGURE: the squares a companion's own figure counts as in mostAtOnce)
function pixelsOf(me, { scene }, s) {
  const { left, right, up, down } = ownEdges(me, { view: 'front' }), larger = Math.max(1, (left + right) * (up + down) / FIGURE);
  return mostAtOnce(atScale(scene, s, density())) * larger * (s * density()) ** 2;
}
function isTooMuch(me, its, s) {
  const others = cast.filter(one => one !== me && one.around);
  return others.length >= MOST.scenes || others.reduce((all, { around }) => all + around.pixels, pixelsOf(me, its, s)) > MOST.pixels;
}
const room = (me, its, place, fault, asked) => !isTooMuch(me, its, place.s) && isAbout(place.x, wayFor(me, its, place)) && (asked || isAbout(place.x, placesFor(me, its, place, fault)));

// The nearest place for one somebody asked for: with room for all of it, on what it stands on or else on the floor, or at least a way for its feet.
function spot(me, its, fault) {
  if (isTooMuch(me, its, me.s)) return null;
  const { anchor } = me, here = anchor && anchor.rest !== 'hang' ? baseOf(anchor) : null;
  for (const stretchOn of [placesFor, wayFor]) for (const ledge of here && here !== FLOOR ? [here, FLOOR] : [FLOOR]) {
    const geo = ledge.geom(), place = geo && isSurface(ledge) && spotAt(me, { ledge, dx: 0, rest: 'stand' }), stretch = place && stretchOn(me, its, place, fault);
    if (!stretch) continue;
    if (ledge === here && isAbout(me.x, stretch)) return anchor;
    return { ledge, dx: clamp(me.x, ...stretch) - geo.x1, rest: 'stand' };
  }
  return null;
}
bringScenes({ idle: play, room, edges, spot });
