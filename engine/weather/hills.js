// The form that lying snow takes: one or two broad hills on an edge, a thin layer between them, thicker here and thinner there, and an outline that is one calm line. Snow comes down where its flakes do
// (field.js), and then it settles: what stands up steeply slides down at once, and what lies there moves on slowly, as the wind packs it, until each column has its share of
// the hills of this edge. Whatever is there stays there: settling only moves snow from one column to another, so that nothing is lost and nothing is won.
// (What is only lent there, heap.lent, lies on top of that and stays where it is: lent.js.)
//
// Where it goes is decided only while it snows (shape): a stretch that comes under the sky then fills up as the others did. Once a window has changed under a dry sky (hold) each edge keeps the line its
// snow had (heap.line), until it snows again: what was covered is bare when it is uncovered, and only what stands up steeply beside it slides down there.
//
// Each stretch of an edge that snow falls on (a `run`) has its own hills, by chance: how many, where, how wide, how steep on either side, which is the tallest. The numbers
// come from the heap's `seed`, which is another one in every snowfall. A run is { from, to, n, at, over, most, full, units, hills, layer, goal, high, open }:
//   from, to   its columns, `to` is the one after the last; n: how many; at: the number of the first in the heap's pattern
//   over       whether the edge itself ends there, on either side
//   most       how high a hill can get here: less on a narrow edge, and where there is less room above it
//   full       how many units it holds with its hills as high as that: what falls brings no more, until somebody asked for more
//   tops       the same with its hills as high as they get then; stays: how many of those stay there; more: how many it holds just now, as a share of `full` (1: nobody asked); wide: how many of its columns are under the sky, or lie as if they were
//   units      how many lie on it now
//   hills, layer, open   for each column, how much of a hill there is, how thick the layer between them is beside the rest of it, and how much of the sky is over it (0 to 1)
//   laid       a stretch of the bottom that no snow falls on, but some was laid on (snowMore in field.js): it lies in hills there, too
//   base, had  what lay there already when it became a run, for each column and in all (null: nothing that its own hills aren't as high as): that never sinks for them, they come up through it
//   grown      how many units its hills hold by themselves, without that
//   goal, high how high each column gets once it has settled, worked out for what lies there now, and the highest of those
import { clamp, hash } from '../core.js';
import { leansOver, staysIn } from './ends.js';
import { wave } from './field.js';

const FLOOR = 'floor';

// Where the hills of a run are: [{ at, left, right, tall }], in columns, `tall` as a share of the tallest. The edge is cut into as many parts as there are hills, one of them wider than the other;
// in each its hill is somewhere, sometimes over the end, with a long side and a short one.
export function hillsOf({ hills: { apart, more, part, at: [first, last], half, least, tall } }, seed, n, ground) {
  const [narrow, broad] = ground ? half.floor : half.window;
  const k = ground ? Math.max(1, Math.floor(n / apart * (0.8 + 0.5 * hash(seed, 1, 60)) + hash(seed, 2, 60))) : 1 + more.filter((wide, i) => n >= wide * (0.9 + 0.2 * hash(seed, 1 + i, 60))).length;
  const parts = Array.from({ length: k }, (_, i) => part[0] + (part[1] - part[0]) * hash(seed, i, 61)), all = parts.reduce((sum, one) => sum + one, 0), highest = Math.floor(hash(seed, 3, 60) * k);
  let from = 0;
  return parts.map((share, i) => {
    const wide = share / all * n, number = which => hash(seed, i, which), half = which => Math.max(least, wide * (narrow + (broad - narrow) * number(which)));
    const hill = { at: from + wide * (first + (last - first) * number(62)), left: half(63), right: half(64), tall: i === highest ? 1 : tall[0] + (tall[1] - tall[0]) * number(65) };
    from += wide;
    return hill;
  });
}
// How much of these hills there is on a column, from 0 to 1. Where two of them meet the line goes on softly.
export function hillAt(hills, c) {
  let none = 1;
  for (const { at, left, right, tall } of hills) {
    const d = (c + 0.5 - at) / (c + 0.5 < at ? left : right);
    if (d > -1 && d < 1) none *= 1 - tall * (1 - d * d) ** 2;
  }
  return 1 - none;
}

// Works out the runs of a heap anew, when what shows of it, how much of it is under the sky or how high it may get has changed: but only while it snows (else: hold). `sky(c)`: whether snow comes down on that column.
export function shape(field, heap, sky) {
  const { kind } = field, { hills: own } = kind, { n, show, limit, seed, owner, usual, below } = heap, ground = owner === FLOOR, runs = [], rest = [];
  const there = c => c >= 0 && c < n && show[c] && limit[c] > 0;
  for (let a = 0; a < n; a++) {
    if (!there(a)) continue;
    let b = a;
    while (there(b)) b++;
    let free = a;                                          // (from there on no run yet)
    // In that, where snow comes down, and a little way in under what is above the rest.
    for (let from = a; from < b;) {
      while (from < b && !sky(from)) from++;
      if (from === b) break;
      let to = from, gap = 0;
      for (let c = from; c < b && gap <= 2 * own.under; c++) { if (sky(c)) { to = c + 1; gap = 0; } else gap++; }
      const run = { from: Math.max(a, from - own.under), to: Math.min(b, to + own.under), laid: false };
      runs.push(run);
      if (run.from > free) rest.push({ from: free, to: run.from, laid: true, over: [free > a, true] });
      free = run.to; from = to + 2 * own.under;
    }
    if (b > free) rest.push({ from: free, to: b, laid: true, over: [free > a, false] });
    a = b;
  }
  // (When it begins to snow, and after windows changed under a dry sky, each run begins anew, on what lies there by then.)
  const { held, first: place } = heap, old = held ? [] : heap.runs, page = field.landY.length;
  heap.held = false;
  // (Of hills further away than the page is wide the edge shows nothing again, whatever size its window gets: only moved and resized in turns it leaves them behind for good. Else there would be more of them with every turn.)
  heap.hills = heap.hills.filter(({ at }) => at >= place - page && at < place + n + page);
  // (Where snow was laid on the bottom in front of a window, that lies as if under the open sky, beside the hills there are: its own go down toward them.)
  heap.runs = (ground && field.beneath ? [...runs, ...rest] : runs).map(({ from, to, laid, over = [endsAt(from - 1), endsAt(to)] }) => {
    const run = { from, to, laid, n: to - from, seed, at: place + from, over, ends: kind.hills.ends, mark: 0 }, open = laid ? () => true : sky;
    for (let c = from; c < to; c++) run.mark = hash(run.mark * 4294967296, Math.min(usual, below[c]), open(c) ? 1 : 0);
    const same = old.find(one => one.laid === laid && one.n === run.n && one.seed === seed && one.at === run.at && one.mark === run.mark && one.over[0] === run.over[0] && one.over[1] === run.over[1]);
    return same ? Object.assign(same, { from, to }) : form(kind, heap, run, open, ground, held);
  }).sort((a, b) => a.from - b.from);
  for (const run of heap.runs) holdsMore(kind, heap, run);
  // (The edge itself ends there, or its snow does, beside a camera notch. Not where something is in front of it.)
  function endsAt(c) { return !ground && (c < 0 || c >= n || !limit[c]); }
}
function form(kind, heap, run, sky, ground, held) {
  const { hills: own } = kind, { usual, below } = heap, { from, n, at } = run, room = c => Math.min(usual, below[from + c]), hills = hillsIn(own, heap, run, ground);
  const highest = highestOn(run, usual, below), layer = ground ? 0 : own.layer.deep;
  run.most = Math.min(highest, own.narrow.from + n / (ground ? own.narrow.floor : own.narrow.window));
  run.open = soft(n, own.under / 2, c => (sky(from + c) ? 1 : 0));
  const may = soft(n, own.under / 2, c => room(c) / highest);
  run.hills = Float32Array.from(run.open, (open, c) => open * may[c] * hillAt(hills, at + c));
  // (In waves of two lengths, from 0 where it is thinnest to 1; on a hill without them.)
  const [long, longer] = own.layer.long, waves = run.open.map((_, c) => 0.6 * wave(heap.seed, (at + c) / long, 66) + 0.4 * wave(heap.seed, (at + c) / longer, 67)), low = Math.min(...waves), high = Math.max(...waves);
  const thick = waves.map((v, c) => { const all = high > low ? (v - low) / (high - low) : 0.5; return all + (0.5 - all) * Math.min(1, 1.5 * run.hills[c]); }), top = Math.max(...thick);
  run.layer = thick.map(v => v + 1 - top);
  run.runsOut = [0, 1].map(side => own.ends.least * (0.7 + 0.9 * hash(heap.seed, side, 68)));
  run.deep = layer; run.patches = own.layer.patches; run.grows = ground ? own.grows : 0; run.goal = new Float64Array(n); run.units = liesOn(heap, run);
  run.base = null; run.had = 0;
  run.wide = ground ? n : run.open.reduce((all, _, c) => all + (sky(from + c) ? 1 : 0), 0);
  run.full = run.grown = hillsOnly(run, heap, Infinity, run.most, usual);
  stays(run, heap, own, held);
  aim(run, heap, 1);                                       // (where the first of it goes)
  return run;
}
// Snow that lies on a run as it is made stays as high as it is (run.base): its hills are worked out from how much there is, not from where it lies, and settling into them it would sink in one place and rise in another. Not needed
// where they are as high as that everywhere. (If windows change while it snows, not `held`, what was on its way to somewhere lower goes on to there: heap.line.)
function stays(run, heap, { higher }, held) {
  const { h, trod, lent, line } = heap, { from, n, goal } = run, units = liesOn(heap, run), most = goal.slice();
  if (!(units > 0)) return;
  const scale = units / aim(run, heap, units), lies = Float64Array.from({ length: n }, (_, k) => Math.min(h[from + k] + trod[from + k] - lent[from + k], held ? Infinity : line[from + k]));
  // (It holds what sticks out of its hills besides them, however little that is: another page may have a little more there.)
  run.full = lies.reduce((sum, tall, k) => sum + Math.max(tall, most[k]), 0);
  if (lies.some((tall, k) => tall > goal[k] * scale + higher)) Object.assign(run, { base: lies, had: lies.reduce((sum, tall) => sum + tall, 0) });
}
const highestOn = ({ from, to }, most, below) => { let highest = 0; for (let c = from; c < to; c++) highest = Math.max(highest, Math.min(most, below[c])); return highest; };
// How much more it holds once somebody asked for more on its edge (heap.most). Its hills stay what they are and only get higher: a page that hears of that later has the same ones.
export function holdsMore(kind, heap, run) {
  const { goal, high, full, base, n } = run, { high: higher, stays } = kind.more, { usual, most, below } = heap;
  run.tops = full;
  if (most > usual) {
    run.goal = new Float64Array(n);
    hillsOnly(run, heap, Infinity, Math.min(highestOn(run, most, below), higher * run.most));
    run.tops = Math.max(full, run.goal.reduce((sum, tall, k) => sum + Math.max(tall, base ? base[k] : 0), 0));
    Object.assign(run, { goal, high });
  }
  run.stays = Math.max(full, stays * run.tops); run.more = moreOn(kind, heap, run);
}
// The hills of an edge stay where they are, whatever comes in front of it and wherever its ends go: heap.hills, their places in columns of the heap's pattern. A stretch without any gets some of its own, the first
// time that snow comes down on it; one that has got too many (of pieces that are one now) takes the first ones.
function hillsIn(own, heap, { n, at }, ground) {
  const inside = heap.hills.filter(hill => hill.at >= at && hill.at < at + n);
  if (!inside.length) {
    const made = hillsOf({ hills: own }, Math.floor(hash(heap.seed, heap.hills.length, 59) * 1e9), n, ground).map(hill => ({ ...hill, at: at + hill.at }));
    heap.hills.push(...made); inside.push(...made);
  }
  const most = ground ? Math.ceil(n / own.apart) + 1 : 1 + own.more.length, beside = heap.hills.filter(hill => !inside.includes(hill) && hill.at + hill.right > at && hill.at - hill.left < at + n);
  return [...inside.slice(0, most), ...beside];
}
// A row of n numbers, evened out twice over so many to either side.
function soft(n, reach, of) {
  let row = Float32Array.from({ length: n }, (_, c) => of(c));
  for (let turn = 0; turn < 2; turn++) { const was = row; row = was.map((_, c) => { let sum = 0; for (let d = -reach; d <= reach; d++) sum += was[clamp(c + d, 0, n - 1)]; return sum / (2 * reach + 1); }); }
  return row;
}

// How the snow of a run lies once it has settled, if there are so many units of it (Infinity: as many as it holds). The first of it lies in soft low patches, where the layer is thickest; they get longer until they
// are one layer, thicker in one place than in another; and more and more of what comes goes into the hills. At the bottom of the screen, where there is no layer, those begin small and get wider (`grows`): a little snow is a small heap there,
// not a long thin line. Toward the ends of the edge (`over`) it runs out. Where snow lay already it stays (onTop). Fills run.goal, and gives how many units that are.
export const aim = (run, heap, units) => (run.base ? onTop : hillsOnly)(run, heap, units);
function hillsOnly(run, heap, units, most = run.most, highest = heap.most) {
  const { n, from, goal, hills, layer, open, deep, over, ends, runsOut, patches: [first, last], grows, grown } = run, thin = grows && units < grown ? 1 + grows * (1 - units / grown) : 1;
  const all = units === Infinity, mean = units / n, flat = all ? deep : deep * (1 - Math.exp(-mean / deep)) || 0, cut = deep ? first + (last - first) * flat / deep : 0;
  let sumLayer = 0, sumHills = 0, sum = 0, high = 0;
  for (let c = 0; c < n; c++) { sumLayer += open[c] * Math.max(0, layer[c] - cut); sumHills += goal[c] = thin > 1 ? hills[c] ** thin : hills[c]; }
  const part = sumLayer > 0 ? flat * n / sumLayer : 0, rises = all ? most - flat : sumHills > 0 ? Math.max(0, units - flat * n) / sumHills : 0;
  const beside = [from > 0 && !over[0] && heap.show[from - 1] ? heap.h[from - 1] + heap.trod[from - 1] : 0, run.to < heap.n && !over[1] && heap.show[run.to] ? heap.h[run.to] + heap.trod[run.to] : 0];
  for (let c = 0; c < n; c++) {
    // (Beside snow that nothing comes down on any more it doesn't go down to nothing.)
    let tall = Math.max(part * open[c] * Math.max(0, layer[c] - cut) + rises * goal[c], (1 - open[c]) * beside[c < n / 2 ? 0 : 1]);
    for (let side = 0; side < 2; side++) if (over[side]) {
      const far = ((side ? n - c : c + 1) - 0.5) / (runsOut[side] + ends.long * tall);
      if (far < 1) tall *= Math.sin(far * Math.PI / 2) ** 1.5;
    }
    goal[c] = Math.min(tall, highest, heap.below[from + c]);
    sum += goal[c]; high = Math.max(high, goal[c]);
  }
  run.high = high;
  return sum;
}
// What lay there stays as high as it was (run.base), and the hills come up through it as those of a snowfall on a bare edge do, whichever is higher in each column. Looked for is how much such a snowfall has brought by now, so that it is
// `units` in all: more than what came since, and less than all of it. (If somebody took some there is less than lay there: then less everywhere.)
function onTop(run, heap, units) {
  const { goal, base, had } = run, more = units > had;
  let sum = 0, part = 0, rises = 0;
  const counts = () => { sum = rises = 0; goal.forEach((tall, c) => { if (part * tall > base[c]) { sum += part * tall; rises += tall; } else sum += base[c]; }); };
  for (let low = units - had, high = units, turn = 0; more && turn < 8 && Math.abs(sum - units) > 0.01 * units; turn++) {
    const its = (low + high) / 2, all = hillsOnly(run, heap, its);
    part = all > 0 ? its / all : 0; counts();
    if (sum > units) high = its; else low = its;
  }
  // (The last bit of it: the same hills a little higher or lower.)
  for (let turn = 0; more && turn < 8 && rises > 0 && Math.abs(sum - units) > 1e-9 * units; turn++) { part = Math.max(0, part + (units - sum) / rises); counts(); }
  const keeps = more ? 1 : units / had;
  sum = run.high = 0;
  for (let c = 0; c < run.n; c++) { sum += goal[c] = Math.max(keeps * base[c], part * goal[c]); run.high = Math.max(run.high, goal[c]); }
  return sum;
}

// So many units more on a heap at once, already where they'd lie once it has settled: on each run as much of that as it has room for, and there where its hills lack the most. `add(c, units)` puts them down.
export function fill(heap, more, add) {
  const rooms = heap.runs.map(run => Math.max(0, roomOn(heap, run) - liesOn(heap, run))), room = rooms.reduce((a, b) => a + b, 0);
  heap.runs.forEach((run, i) => { if (rooms[i]) raise(heap, run, Math.min(1, more / room) * rooms[i], add); });
}
// The same on one of its runs. (It only gets more: no column sinks for it.)
export function raise(heap, run, comes, add) {
  const { h, trod, lent, limit } = heap;
  run.units = liesOn(heap, run) + comes;
  const scale = run.units / aim(run, heap, run.units), lacks = Array.from(run.goal, (tall, c) => Math.max(0, tall * scale - h[run.from + c] - trod[run.from + c] + lent[run.from + c])), all = lacks.reduce((a, b) => a + b, 0);
  lacks.forEach((units, k) => { const c = run.from + k, here = Math.min(units * comes / all, limit[c] - h[c] - trod[c]); if (here > 0) add(c, here); });
}
// How many units it holds just now, as a share of what it holds when nobody asked for more: that goes up with how much was asked for, ever slower.
export const moreOn = ({ more: { slower } }, { asked }, { full, stays, wide }) => (asked && full > 0 ? 1 + (stays / full - 1) * (1 - Math.exp(-asked * wide / full / slower)) : 1);
// How many units there is room for on it at most, for whatever comes there.
export const roomOn = ({ most, usual }, { full, tops }) => (most > usual ? tops : full);
export function liesOn({ h, trod, lent }, { from, to }) { let units = 0; for (let c = from; c < to; c++) units += h[c] + trod[c] - lent[c]; return units; }

// How different the hills of two heaps look, from 0: how far apart their highest places are, as a share of each edge, and 0.25 more for another number of hills.
export function unlikeness(a, b) {
  const [[x, n], [y, m]] = [a, b].map(({ runs, n: wide }) => {
    let top = 0, at = 0, all = 0;
    for (const { from, hills } of runs) for (let c = 0; c < hills.length; c++) { if (hills[c] > top) { top = hills[c]; at = from + c; } if (hills[c] > 0.3 && hills[c] > (hills[c - 1] ?? 0) && hills[c] >= (hills[c + 1] ?? 0)) all++; }
    return [at / wide, all];
  });
  return Math.abs(x - y) + (n === m ? 0 : 0.25);
}

export const runAt = ({ runs }, c) => { for (const run of runs) if (c >= run.from && c < run.to) return run; return null; };

// It settles from `since` to `until`. `move(c, units, trod, calm)` writes down how high a column is now; `thaws(got)`: whether snow as old as that melts already: such a stretch stays as it is, and only gets lower everywhere. Gives whether
// anything of it is still on its way that one could see. (`calm`, for move: nothing slides down just now.)
export function slump(field, heap, since, until, move, thaws) {
  const { kind: { hills: own } } = field, { settles, quick, slides, fades, fills, still, evens } = own, { h, trod, lent, feet, runs, n, got, limit, cap, line, held } = heap, ms = until - since;
  const lays = (from, to) => { for (let c = from; c < to; c++) line[c] = lies[c]; };      // (it stays as it is there)
  let busy = false, quickly = false, next = 0;
  if (lies.length < n) { lies = new Float64Array(n + 64); off = new Float64Array(n + 64); under = new Uint8Array(n + 64); }
  under.fill(held ? 0 : 1, 0, n);
  for (let c = 0; c < n; c++) lies[c] = h[c] + trod[c] - lent[c];
  // Toward the hills.
  for (const run of runs) {
    const { from, to } = run;
    let units = 0, last = 0;
    lays(next, from); next = to; under.fill(0, from, to);
    for (let c = from; c < to; c++) { units += lies[c]; if (h[c]) last = Math.max(last, got[c]); }
    run.units = units;
    if (!(units > 0) || thaws(last) || !lines(heap, run, units)) { lays(from, to); continue; }
    // (The first of it is blown there sooner: it is light.)
    const part = 1 - Math.exp(-ms / settles / clamp(units / (to - from), quick, 1));
    for (let c = from; c < to; c++) {
      off[c] = lies[c] - line[c];
      if (Math.abs(off[c]) > still) busy = true;
      if (!h[c]) got[c] = last;                              // (as old as what lies beside it)
    }
    // What is too much or too little somewhere spreads to its sides at once: a bump gets wide and low, a hollow too.
    for (let turn = Math.min(slides.most, Math.ceil(ms / slides.each)); turn > 0; turn--) {
      let more = 0;
      for (let c = from; c < to; c++) { const now = off[c], next = c + 1 < to ? evens * (now - off[c + 1]) : 0; off[c] = now - next + more; more = next; }
    }
    let sum = 0;
    for (let c = from; c < to; c++) sum += lies[c] = Math.max(0, line[c] + (1 - part) * off[c]);
    // (A deep hollow gets wider than there is snow beside it: that is then missing from all of it.)
    if (sum > units) for (let c = from; c < to; c++) lies[c] *= units / sum;
  }
  lays(next, n);
  leansOver(field, heap, under);
  if (goesOn(heap, lies, ms, own)) busy = quickly = true;
  // (Where it lies for good, and what lay there before: what slides stays down.)
  if (held) goesOn(heap, line, ms, own); else for (const run of runs) if (run.base) goesOn(heap, run.base, ms, own, run);
  for (const run of runs) fits(lies, run, held || run.base ? cap : limit);
  if (heap.loose) staysIn(field, heap, lies);             // (where somebody put some it doesn't settle out over an end, either)
  // The prints fill up in steps, all of them on a heap at once, for each step is a new picture of it; none does while somebody stands in it.
  const steps = at => Math.floor((at + heap.seed % fills.each) / fills.each), stays = Math.exp((steps(since) - steps(until)) * fills.each / fades);
  for (let c = 0; c < n; c++) {
    let print = trod[c];
    if (stays < 1 && !(feet[c] >= since)) { print *= stays; if (print < fills.least) print = 0; }
    if (lent[c] && lies[c] + lent[c] > cap[c]) lent[c] = Math.max(0, cap[c] - lies[c]);       // (where there is no room for both, what is only lent gives way)
    const all = lies[c] + lent[c], pressed = Math.min(print, all / 2), units = all - pressed;
    if (units !== h[c] || pressed !== trod[c]) move(c, units, pressed, !quickly);
  }
  return busy;
}
// Down from what is too steep, in a row of heights, a little further with every turn. Whether some of it still is. (Of the whole heap, or of the columns of one run: the row begins with the first of them.)
function goesOn({ h, got, n, show, limit }, row, ms, { steep, soft, slides: { each, most } }, { from: first, to: end } = { from: 0, to: n }) {
  for (let turn = Math.min(most, Math.ceil(ms / each)); turn > 0; turn--) {
    let steeper = false;
    for (let c = first + 1; c < end; c++) {
      if (!show[c] || !show[c - 1] || !limit[c] || !limit[c - 1] || (under[c] === 2 && under[c - 1] === 2)) continue;
      const over = row[c - 1 - first] - row[c - first], more = Math.abs(over) - (under[c] === 1 ? soft : steep), to = over > 0 ? c : c - 1, from = over > 0 ? c - 1 : c;
      if (more <= 0.01 || row[to - first] >= limit[to]) continue;
      const go = Math.sign(over) * Math.min(more / 3, limit[to] - row[to - first]);
      row[c - 1 - first] -= go; row[c - first] += go; steeper = true;
      if (!h[to] && row === lies) got[to] = got[from];       // (as old as what it comes from)
    }
    if (!steeper) return false;
  }
  return true;
}
// What would be higher somewhere than there is room for goes to where there is still some.
function fits(row, { from, to }, limit) {
  let over = 0, room = 0;
  for (let c = from; c < to; c++) if (row[c] > limit[c]) over += row[c] - limit[c]; else room += limit[c] - row[c];
  if (!(over > 1e-9) || !(room > 0)) return;
  const goes = Math.min(1, room / over), comes = Math.min(1, over / room);
  for (let c = from; c < to; c++) row[c] += (limit[c] - row[c]) * (row[c] > limit[c] ? goes : comes);
}
// Fills `line` for a run with so many units: how high each column gets there. As its hills say; or, as long as the windows have changed since it last snowed (`held`), as it was then, with as much more or less of
// it everywhere as there is now. Whether there is anything to go by.
function lines(heap, run, units) {
  const { held, line, cap } = heap, { from, to, goal } = run;
  let all = 0;
  if (held) for (let c = from; c < to; c++) all += line[c]; else all = aim(run, heap, units);
  if (!(all > 0)) return false;
  const scale = units / all;
  for (let c = from; c < to; c++) line[c] = (held ? line[c] : goal[c - from]) * scale;
  if (held) fits(line, run, cap);
  return true;
}
// The windows change, and it doesn't snow: from now on, until it does, its hills stay what they are, whatever is in front of them, over them or no longer there. What was covered when it last snowed, or
// wasn't there, belongs to no run: nothing goes there but what slides down beside it. What lies there lies there for good. Only a run
// that was settling yet when the windows changed (some column of it is about a unit or more from its place) goes on to where it was going.
export function hold(field, heap) {
  if (heap.held) return;
  const { hills: { settles }, steps: { falling: ms } } = field.kind, { n, h, trod, lent, line, limit, runs } = heap, moving = new Set();
  slump(field, heap, 0, ms, (c, units, pressed) => { if (Math.abs(units + pressed - h[c] - trod[c]) > ms / settles) moving.add(runAt(heap, c)); }, () => false);
  for (let c = 0; c < n; c++) if (!moving.has(runAt(heap, c))) line[c] = h[c] + trod[c] - lent[c];
  for (const run of runs) if (moving.has(run)) fits(line, run, limit);
  heap.held = true;
}
let lies = new Float64Array(0), off = new Float64Array(0), under = new Uint8Array(0);
