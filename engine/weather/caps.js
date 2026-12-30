// Snow on companions that keep still while it snows: after a while the first of it lies on whoever stands, sits or sleeps in the open, column by
// column, and slowly more, whether any lies under its feet or not. As soon as that one moves from its place, jumps, is taken up, is hit or changes its shape, all of it falls off and stays behind.
//
// It lies on the highest square that can be seen of each column of its drawing, as that is at the moment, with its hat and its hair. Each frame says
// where that is (me.hit and me.rig, the last drawing): so it goes along with whatever somebody does in its place, and is never beside or inside it.
// Nothing asks for a frame because of it: it is drawn on those that come anyway, and what falls off are particles.
import { env, hash, rand } from '../core.js';
import { FARTHEST } from '../rig.js';
import { colorOf } from '../pixels.js';
import { opaque } from '../color.js';
import { SEEN, meetsRound } from '../clickable.js';
import { itemAt } from '../props.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { cut, drawnIn } from '../cover.js';

const WIDE = 2 * FARTHEST, NONE = 1000;                                   // (columns from FARTHEST left of its middle; the top of one with nothing in it)
// Things of its own with which somebody gets none: snow that settles on the ones asleep in it (snowdrift.js, snowcurl.js), and what has a lid.
const OWN = new Set(['snowcap', 'snowcover', 'octoJar', 'cookieJar', 'tapecase', 'egg']);
// None stays on one that is hot all through ("hot" in its body), awake or asleep. (Where only a part of it is, its embers say so: melts.)
const isHot = me => !!(me.look.design || me.design).body.hot;

// What a drawing is like from above, worked out anew only for another drawing: the top of each column, whether snow holds there (one that goes over thin or
// clear things, a hand, a limb: no), which of the rows below the top are filled (a bit for each), and how many rows of snow may lie there.
const createView = () => ({ l: 0, r: -1, top: new Int16Array(WIDE).fill(NONE), holds: new Uint8Array(WIDE), under: new Uint8Array(WIDE), room: new Uint8Array(WIDE) });

export function createCaps({ kind: { caps: kind, colors, clearing } }) {
  let all = new WeakMap(), scratch = createView(), turn = 0, frame = 0, before = null;
  const front = [], spot = { x: 0, y: 0 };                // (who is in front of the one whose snow is being drawn, the first `fronts` of them; a place on the page. Both are used
  let fronts = 0;                                         // again and again: nothing is made in a frame that has to be cleaned up.)
  // One companion's: where it was when it began to keep still (x, y, view, face, rot), its last drawing (px, hold) and that from above (seen), how long it
  // has snowed on it since (got, ms), and since when not any more (dry). Of each column: how many rows lie on it (h), its top when it began to keep still
  // (was), and when that was (from, of got). lies: how many rows there are in all. frame: in which one it was here last; looked: when its drawing was last looked at.
  const capOf = me => {
    let cap = all.get(me);
    if (!cap) all.set(me, cap = { still: false, x: 0, y: 0, view: '', face: 0, rot: 0, seed: 0, px: null, hold: null, seen: createView(), got: 0, dry: 0, lies: 0, frame: 0, looked: 0,
      h: new Uint8Array(WIDE), was: new Int16Array(WIDE), from: new Float64Array(WIDE), at: { x: 0, y: 0, pivot: 0, rot: 0, s: 1 } });
    return cap;
  };

  // Where snow could come to lie: it is all there, rests on something with its head up and does nothing that takes it from its place. (One at home isn't
  // drawn, so it has no `hit`; one that walks, flies or is held has no `anchor`.)
  const keeps = me => !!me.hit && !!me.anchor && me.anchor.rest !== 'hang' && !isHot(me) && me.alpha >= 1 && !(me.sink > 0) && !me.dancing && Math.abs(me.rot) <= kind.slopes
    && Math.max(Math.abs(me.jump), Math.abs(me.bob)) <= kind.hops * me.s;
  // (It turns to another side from when it begins to: `target`.)
  const stays = (me, cap) => cap.still && Math.abs(me.x - cap.x) <= kind.nudge && Math.abs(me.y - cap.y) <= kind.nudge && Math.abs(me.rot - cap.rot) <= kind.turns
    && me.view === cap.view && me.face === cap.face && me.target.view === cap.view && me.target.face === cap.face;
  const apart = me => { for (const prop of props) if (prop.owner === me && OWN.has(prop.kind)) return true; return false; };

  function begins(me, cap) {
    Object.assign(cap, { still: true, x: me.x, y: me.y, view: me.view, face: me.face, rot: me.rot, seed: ++turn, px: null });
    bare(cap);
  }
  // Nothing lies on it, and the time it takes until something does begins now.
  function bare(cap) { cap.got = cap.dry = cap.lies = 0; cap.h.fill(0); cap.from.fill(0); }

  // Once a frame, right after the companions are drawn. `snows`: it does now, by the clock. inside(me): none comes down where that one is.
  function draw(cast, wall, snows, inside, until) {
    const went = before === null ? 0 : Math.max(0, wall - before);
    before = wall; frame++;
    for (const me of cast) {
      const cap = capOf(me);
      if (cap.frame !== frame - 1) { cap.still = false; bare(cap); }     // (it was gone from the screen: nothing of it is there any more)
      cap.frame = frame;
      if (!snows && !cap.lies) { cap.still = false; continue; }
      if (!keeps(me) || (cap.lies && apart(me))) { if (cap.lies) fall(cap); cap.still = false; continue; }
      if (!stays(me, cap)) { if (cap.lies) fall(cap); begins(me, cap); }
      // (What only gets other colors, or can't be seen any more, has the same squares: so now and then it is looked at in any case.)
      if ((cap.px !== me.rig.px && !same(cap, me)) || (cap.lies && Math.abs(wall - cap.looked) >= kind.looks)) { look(me, cap); cap.looked = wall; }
      cap.px = me.rig.px;
      if (snows) { cap.dry = 0; if (!inside(me)) { cap.got += went; settle(me, cap); } } else {
        cap.dry += went;
        if (until) cap.dry = Math.max(cap.dry, kind.lies + kind.melts * (1 - (until - wall) / clearing.heaps));
        thaw(cap);
      }
      if (cap.lies) { if (me.behind?.length) paintCut(me, cap, cast); else paint(me, cap, cast); }
    }
  }
  // (Apart from the rest: where nothing is cut, nothing is made for it in a frame.)
  const paintCut = (me, cap, cast) => cut(me.behind, () => paint(me, cap, cast), drawnIn(me));

  // ---------- its drawing, from above ----------
  // (Whatever changes about it, it gets new squares, also when they are the same ones again.)
  function same(cap, { rig: { px }, pose: { hold } }) {
    const old = cap.px;
    if (!old || old.length !== px.length || cap.hold !== hold) return false;
    for (let i = 0; i < px.length; i++) { const a = px[i], b = old[i]; if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) return false; }
    return true;
  }
  function look(me, cap) {
    const first = !cap.px, old = cap.seen, now = scratch;
    fromAbove(me, now);
    cap.hold = me.pose.hold;
    cap.seen = now; scratch = old;
    if (first) { for (let i = 0; i < WIDE; i++) cap.was[i] = now.top[i]; return; }
    // What lies on a column that isn't there any more, or went too far up or down, falls off.
    const l = Math.min(old.l, now.l), r = Math.max(old.r, now.r), loses = i => !now.holds[i] || Math.abs(now.top[i] - cap.was[i]) > kind.gives;
    let lying = 0, lost = 0;
    for (let i = l; i <= r; i++) if (cap.h[i]) { lying++; if (loses(i)) lost++; }
    if (lost > lying * kind.slips) { fall(cap, old); bare(cap); for (let i = 0; i < WIDE; i++) cap.was[i] = now.top[i]; return; }
    // So does a row more than it can hold now that those beside it are lower.
    for (let i = l; i <= r; i++) {
      const gone = loses(i), most = gone ? 0 : now.room[i];
      if (cap.h[i] > most) { crumble(cap, old, i); cap.lies -= cap.h[i] - most; cap.h[i] = most; cap.from[i] = cap.got; }
      if (gone) { cap.was[i] = now.top[i]; cap.from[i] = cap.got; }
    }
  }
  function fromAbove({ rig, pose, look, view, face, design }, seen) {
    const { top, holds, under, room } = seen;
    if (seen.r >= seen.l) for (const list of [holds, under, room]) list.fill(0, seen.l, seen.r + 1);
    top.fill(NONE);
    let l = WIDE, r = -1;
    const arm = rig.holder || pose.holdArm || 'R', held = pose.hold ? itemAt(pose.hold, rig.hand[arm], view === 'side' ? face : arm === 'L' ? -1 : 1) : null;
    // (rig.px is all of its layers, one after the other.)
    const highest = (px, from, to, firm) => {
      for (let k = from; k < to; k++) {
        const [c, row, tag] = px[k], i = c + FARTHEST;
        if (i < 0 || i >= WIDE || row > top[i]) continue;
        const shows = opaque(colorOf(tag, c, row, 0, look));
        if (shows < SEEN) continue;
        top[i] = row; holds[i] = firm && shows >= kind.clear ? 1 : 0;
        if (i < l) l = i; if (i > r) r = i;
      }
    };
    let n = 0;
    for (const layer of rig.layers) { const from = n; n += (layer.px ?? layer.limb.px).length; highest(rig.px, from, n, firm(layer)); }
    if (held) highest(held, 0, held.length, false);
    for (const [c, row] of rig.px) { const i = c + FARTHEST, below = row - top[i]; if (below > 0 && below < 8) under[i] |= 1 << (below - 1); }
    seen.l = l; seen.r = r;
    melts(seen, (look.design || design).body.aura);
    // Thin things hold none, lying or upright (a hair, an ear), nor does what is narrow. The first row lies wherever it holds; one more only where both neighbours are as high, so that it's rounded.
    const thick = (1 << (kind.thick - 1)) - 1;
    // (Two things beside each other that each stand on a stalk, a snail's eyes, aren't one broad one: of two columns of the same height only one goes on down there.)
    const stalk = (k, one) => top[k] === top[one] && ((under[k] ^ under[one]) & 3) !== 0;
    for (let i = l; i <= r; i++) if (holds[i] && ((under[i] & thick) !== thick || across(i, kind.broad, (_, k) => top[k] <= top[i] + 2, stalk) < kind.broad)) holds[i] = 0;
    for (let i = l; i <= r; i++) if (holds[i] && across(i, kind.wide, (one, k) => holds[k] && Math.abs(top[k] - top[one]) <= kind.steps) >= kind.wide) room[i] = 1;
    for (let rows = 1; rows <= kind.rows.length; rows++) {
      if (rows > 1) for (let i = l; i <= r; i++) if (room[i] === rows - 1 && beside(seen, i - 1, i, rows) && beside(seen, i + 1, i, rows)) room[i] = rows;
      for (let i = l; i <= r; i++) if (room[i] === rows && !(room[i - 1] >= rows) && !(room[i + 1] >= rows)) room[i] = rows - 1;      // (and no single square of any row)
    }
  }
  // Where embers or smoke rise from it ("aura" in its body), so fast that it must be hot, there is none, and none at all if that is half of it.
  function melts({ l, r, top, holds }, aura) {
    if (!aura) return;
    const highest = Math.min(...top.subarray(l, r + 1)), there = (at, from, to) => at >= from && at <= to;
    for (const { area, rise } of aura) if ((rise ?? 6) >= kind.hot) for (let i = l, [x0, y0, x1, y1] = area || [0, 0, 1, 1]; i <= r; i++) {      // (without these, as it is drawn: skins.js)
      if (x1 - x0 >= 0.5 || (there((i + 0.5 - l) / (r - l + 1), x0, x1) && there(1 - top[i] / highest, y0, y1))) holds[i] = 0;
    }
  }
  // From a column on to either side: how many there are in all with goes(one, the next), up to `most`. A gap of one column between two that are both broader than
  // that doesn't count (the whale's containers), unless they stand on stalks.
  function across(i, most, goes, stalk = () => false) {
    let n = 1;
    for (const way of [-1, 1]) for (let k = i; n < most; n++) {
      if (goes(k, k + way)) k += way;
      else if (goes(k, k + 2 * way) && goes(k, k - way) && goes(k + 2 * way, k + 3 * way) && !stalk(k, k - way) && !stalk(k + 2 * way, k + 3 * way)) k += 2 * way; else break;
    }
    return n;
  }
  const beside = ({ top, room }, k, i, rows) => k >= 0 && k < WIDE && room[k] >= rows - 1 && top[k] <= top[i];
  // Whether snow stays on it: on all of its body and what it wears, and on arms that hang down at its sides, but not on other limbs. (What stays level however it is
  // turned is the water in a bowl.)
  const firm = ({ px, of, level }) => !!px && !level && (!of || of.kind === 'head' || (of.kind === 'arm' && Math.abs(of.angle) < 0.01));

  // ---------- how it comes and goes ----------
  // From 0 to 1: when a column has its turn. Those side by side come one soon after the other.
  function pace({ seed }, i, row) {
    const at = i / 3, k = Math.floor(at), t = at - k;
    return 0.8 * (hash(seed, k, row) * (1 - t) + hash(seed, k + 1, row) * t) + 0.2 * hash(seed, i, 7 + row);
  }
  // Whether the next row of a column is due.
  function due(cap, i) {
    const since = cap.got - cap.from[i] - kind.rows[cap.h[i]];
    return since >= 0 && since >= kind.comes * pace(cap, i, cap.h[i]);
  }
  function settle(me, cap) {
    const { rows } = kind, { seen: { l, r, room }, h } = cap, most = me.sleeping ? rows.length : rows.length - 1;
    let asked = false;                                     // (one with something of its own there gets some as soon as that is gone)
    for (let i = l; i <= r; i++) while (h[i] < room[i] && h[i] < most && due(cap, i)) {
      if (!asked) { asked = true; if (apart(me)) { if (!cap.lies) cap.got = rows[0]; return; } }
      h[i]++; cap.lies++;
    }
  }
  function thaw(cap) {
    const { lies, melts, rows: { length: n } } = kind, { l, r } = cap.seen, { h, dry, from } = cap;
    if (dry < lies) return;                                // (or the moment of each column would be worked out in every frame until then)
    for (let i = l; i <= r; i++) while (h[i] && dry >= lies + melts * (n - h[i] + pace(cap, i, h[i])) / n) { h[i]--; cap.lies--; from[i] = cap.got; }
  }

  // ---------- its picture ----------
  function paint(me, cap, cast) {
    const { ctx } = env, { h, at, seen: { l, r, top } } = cap, { x, y, lift, s, rot, pivot } = me.hit;
    at.x = x; at.y = y + lift * s; at.pivot = pivot; at.rot = rot; at.s = s;
    beforeMe(me, cast);
    const more = rot ? 0.6 : 0;                             // (turned, every edge is soft: each square goes a little under the next, so that no gap shows)
    ctx.save();
    ctx.translate(at.x, pivot); if (rot) ctx.rotate(rot);
    for (let i = l; i <= r; i++) for (let row = 1; row <= h[i]; row++) {
      if (fronts && hidden(cap, i, row)) continue;
      ctx.fillStyle = shade(cap, i, row);
      ctx.fillRect((i - FARTHEST) * s, at.y - pivot + (top[i] - row) * s, s + more, s + more);
    }
    ctx.restore();
  }
  // White on top and bluish inside. Where it ends to the right one square is in the shade (the light comes from the left).
  function shade({ h, seen: { l, r, top } }, i, row) {
    const ends = i === r || !h[i + 1];
    if (row === h[i]) return ends && row === 1 ? colors.shade : colors.top;
    return ends || (row === h[i] - 1 && top[i + 1] - h[i + 1] > top[i] - h[i]) ? colors.shade : colors.body;
  }
  // Somebody in front of it is in front of its snow, too. (They are drawn in the order they came.)
  function beforeMe(me, cast) {
    fronts = 0;
    for (let k = cast.indexOf(me) + 1; k < cast.length; k++) {
      const { bbox, hit } = cast[k];
      if (bbox && hit && bbox.l <= me.bbox.r && bbox.r >= me.bbox.l && bbox.t <= me.bbox.b && bbox.b >= me.bbox.t) front[fronts++] = hit;
    }
  }
  function hidden(cap, i, row) {
    const { x, y } = pageOf(cap, i, row);
    for (let k = 0; k < fronts; k++) if (meetsRound(front[k], x, y, 0)) return true;
    return false;
  }
  // The middle of one square of it on the page, as it was last drawn.
  function pageOf({ at: { x, y, pivot, rot, s }, seen }, i, row, { top } = seen) {
    const dx = (i - FARTHEST + 0.5) * s, dy = y - pivot + (top[i] - row + 0.5) * s, cos = Math.cos(rot), sin = Math.sin(rot);
    spot.x = x + dx * cos - dy * sin; spot.y = pivot + dx * sin + dy * cos;
    return spot;
  }

  // ---------- falling off ----------
  // Where it was, whatever the one it lay on does now: a lump at either side, on a wide one also in the middle, and some specks of the rest.
  function fall(cap, seen = cap.seen) {
    const { h, at: { s, y: feet } } = cap, columns = [];
    for (let i = seen.l; i <= seen.r; i++) if (h[i]) columns.push(i);
    const n = columns.length, wide = Math.min(4, Math.ceil(n / 3)), lumps = [[columns.slice(0, wide), -1], [columns.slice(-wide), 1], ...(n > 12 ? [[columns.slice((n >> 1) - 1, (n >> 1) + 2), 0]] : [])];
    for (const [some, side] of lumps) {
      const vx = (side * rand(5, 9) + rand(-1, 1)) * s, vy = -rand(0, 5) * s;
      for (const i of some) for (let row = 1; row <= 2; row++) piece(cap, seen, i, row, { vx, vy, g: 75 * s, size: 1 }, feet);      // (two thick, or it's a line)
    }
    for (let k = 0; k < Math.min(6, n >> 1); k++) piece(cap, seen, columns[Math.floor(rand(0, n))], 1, { vx: rand(-9, 9) * s, vy: -rand(3, 12) * s, g: 70 * s, size: rand(0.4, 0.7) }, feet);
    cap.lies = 0; h.fill(0);
  }
  // Only what lay on one column.
  const crumble = (cap, seen, i) => piece(cap, seen, i, 1, { vx: rand(-3, 3) * cap.at.s, vy: -rand(0, 4) * cap.at.s, g: 70 * cap.at.s, size: rand(0.6, 0.9) }, cap.at.y);
  // (Until it comes down where that one stood.)
  function piece(cap, seen, i, row, { vy, g, size, ...more }, feet) {
    const { x, y } = pageOf(cap, i, row, seen), down = Math.max(0, feet - y);
    fx.emit({ kind: 'square', x, y, vy, g, size: size * cap.at.s / env.S, color: row >= cap.h[i] ? colors.top : colors.body, fade: 1, life: 1000 * (Math.sqrt(vy * vy + 2 * g * down) - vy) / g, ...more });
  }

  return {
    draw,
    has: me => all.get(me)?.lies,
    // Something hit it.
    knock(me) { const cap = all.get(me); if (cap?.lies) fall(cap); if (cap) cap.still = false; },
    clear() { all = new WeakMap(); before = null; },
    // What lies on it, as [column, row of its drawing] from its middle and its feet. (Only to look at.)
    on(me) { const cap = all.get(me), out = []; if (cap?.lies) for (let i = cap.seen.l; i <= cap.seen.r; i++) for (let row = 1; row <= cap.h[i]; row++) out.push([i - FARTHEST, cap.seen.top[i] - row]); return out; },
  };
}
