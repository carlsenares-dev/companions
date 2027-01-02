// The cover of blocks round a bed, as a thing with rules: which places it has and what each is made of, in which order it is built, which block is
// next from a side, how long that takes, what dynamite and a fire ball do to it, what burns, and what can be filled again. It draws nothing
// (playerbaseparts.js does), moves nobody, and knows no clock: whoever has it says what time it is (`now`, ms) and is told of every change.
// Not an ability itself.
//
// A place is one block: across `at` (the bed lies on 0 and 1), up `up`, and `near` toward you (0 is the bed's own row, below 0 behind it). So there is
// always something behind what is taken away: the inner layer, the bed, the back. Seen from here a cover is a flight of steps, six blocks wide and
// three high, and with little room four wide and two high.

import { hash } from '../core.js';

export const BLOCK = 9;                 // so many of its maker's pixels is a block wide and high
export const BED = { long: 2 * BLOCK, high: 6 };
export const inFrontOfBed = b => b.up === 0 && b.near > 0 && (b.at === 0 || b.at === 1);

// What each kind is like:
//   tool    what it's worked on with, and fine: only the better one gets through
//   digs    ms until it is out
//   blast   so near to dynamite it goes, in blocks from middle to middle (0: it stands wherever that is, and what is behind it is safe)
//   burns   a fire ball takes it out
export const MATERIALS = {
  wool: { tool: 'shears', digs: 300, blast: 1.5, burns: true },
  planks: { tool: 'axe', digs: 440, blast: 1.5, burns: true },
  stone: { tool: 'pickaxe', digs: 440, blast: 0 },
  glass: { tool: 'pickaxe', digs: 440, blast: 0 },
  obsidian: { tool: 'pickaxe', digs: 1900, blast: 0, fine: true },
};
const NEAR = 1.6, SPARKS = 2.6;         // so many blocks from where a fire ball bursts something goes, and something catches fire
const BURNS = [2000, 4000];             // ms that a block burns

// The kinds of cover: [the layer round the bed, the one round that].
const LAYERS = { wool: ['wool', 'wool'], hotdog: ['planks', 'wool'], stone: ['stone', 'wool'], glass: ['stone', 'glass'], obsidian: ['obsidian', 'wool'] };
export const COVERS = Object.keys(LAYERS);

// Its places in the order they are built in: the inner layer before the outer one, of each the back, the sides, the top, and at last the front, so
// that one sees what is inside for as long as there is something to see. Each from the ground up, and the end that is further from where the other
// one comes from first. dir: 1, that one comes from the right, -1 from the left. room: 2, or 1 where there is little: then its ends have no inner layer. n
// says which one of the drawings of its kind a block has (0: the middle of the front).
const STAGE = ({ up, near }) => (near < 0 ? 0 : near > 0 ? 3 : up ? 2 : 1);
export function coverOf(kind, room = 2, dir = 1) {
  const list = [], [inner, outer] = LAYERS[kind];
  for (let near = -2; near <= 2; near++) for (let up = 0; up <= room; up++) for (let at = -room; at <= 1 + room; at++) {
    const end = at < 0 || at > 1, far = Math.max(0, -at, at - 1) + up + Math.abs(near);
    if (!far || far > 2 || room === 1 && end && up) continue;
    const layer = far === 1 && (room > 1 || near || up) ? 1 : 2;
    // (The hot dog's ends are of boards all through.)
    const of = kind === 'hotdog' && end ? 'planks' : layer === 1 ? inner : outer;
    list.push({ at, up, near, layer, of, n: at === 1 && !up && near === 1 ? 0 : 1 + Math.floor(hash(at + 7, up, near + 5) * 18) });
  }
  return list.sort((a, b) => a.layer - b.layer || STAGE(a) - STAGE(b) || Math.abs(a.near) - Math.abs(b.near) || a.up - b.up || dir * (a.at - b.at));
}

// The way in to the bed, block by block, for somebody who comes along the ground from the right (from the left it's the same one, turned round), and
// from above over column c. Clear each column from its face through to the bed's depth before reaching farther in.
const IN = { 2: [[3, 0, 0], [2, 0, 1], [2, 0, 0], [1, 0, 2], [1, 0, 1]], 1: [[2, 0, 1], [2, 0, 0], [1, 0, 2], [1, 0, 1]] };
// From the roof the last two faces still hide the blanket from view.
const down = (room, c) => [[c, 2, 0], [c, 1, 1], [c, 1, 0], [c, 0, 2], [c, 0, 1]].slice(2 - room);

// Whether something of `solid` is between a place and a block, on each of the ways there: the middle of a block can be seen past an edge, or not.
const WAYS = [-1, 1].flatMap(a => [-1, 1].flatMap(u => [-1, 1].map(n => [0.31 * a, 0.2 * u, 0.13 * n])));
const behind = (from, b, solid) => solid.length > 0 && WAYS.every(([a, u, n]) => {
  const to = { at: b.at + a, up: b.up + u, near: b.near + n };
  for (let i = 1; i < 24; i++) {
    const k = i / 24, at = Math.round(from.at + (to.at - from.at) * k), up = Math.round(from.up + (to.up - from.up) * k), near = Math.round(from.near + (to.near - from.near) * k);
    if (solid.some(o => o !== b && o.at === at && o.up === up && o.near === near)) return true;
  }
  return false;
});
const apart = (a, b) => Math.hypot(a.at - b.at, a.up - b.up, a.near - b.near);

// The sticks are against the face. The radius covers the whole visible
// stack at each square, down to bed depth. The back stays in shadow.
export function inBlast(from, b) {
  const reach = MATERIALS[b.of].blast;
  return !!reach && b.near >= 0 && Math.hypot(b.at - from.at, b.up - from.up, Math.max(0, from.near - 2, -from.near)) <= reach + 0.01;
}

// One cover, with nothing of it built yet. Each of its `blocks` is a place of coverOf, and there: whether it is there now; since: from when on;
// burns: until when (0: it doesn't), and lit: since when; of can change (it was filled again).
//   changed(how, blocks, now, from)   what has just changed, at once: 'put' and 'filled' have come; 'mined', 'blown' and 'burnt' (from where) are gone; 'bed'
//   taken(b)                    whether somebody is in that place: then nothing is put there
//   random                      where chance has a say
export function makeCover(kind, { room = 2, dir = 1, changed = () => {}, taken = () => false, random = Math.random } = {}) {
  const blocks = coverOf(kind, room, dir).map(b => ({ ...b, there: false, since: -Infinity, burns: 0, lit: 0 })), places = new Map(blocks.map(b => [`${b.at},${b.up},${b.near}`, b]));
  const block = (at, up, near) => places.get(`${at},${up},${near}`), there = () => blocks.filter(b => b.there), some = is => blocks.some(b => b.there && is(b));
  let work = null;                      // { by, b, done, was, on }: who works on which, how far that is (0 to 1), and whether it went on in this frame

  // Whether one gets at that place from outside: from the front, from above, or from its end.
  const open = b => (b.near >= 0 && !some(o => o.at === b.at && o.up === b.up && o.near > b.near)) || !some(o => o.at === b.at && o.near === b.near && o.up > b.up)
    || !some(o => o.up === b.up && o.near === b.near && (b.at < 1 ? o.at < b.at : o.at > b.at));
  const inFront = b => b.near >= 0 && !some(o => o.at === b.at && o.up === b.up && o.near > b.near);
  function comes(how, b, now) {
    if (!b || b.there || b.near >= 0 && taken(b)) return false;
    Object.assign(b, { there: true, since: now, burns: 0 }, how === 'filled' && { of: 'wool' });
    changed(how, [b], now);
    return true;
  }
  function go(how, list, now, from) {
    if (!list.length) return list;
    for (const b of list) Object.assign(b, { there: false, since: now, burns: 0 });
    if (work && !work.b.there) work = null;
    changed(how, list, now, from);
    return list;
  }

  const it = {
    kind, room, dir, blocks, bed: true, block, open, inFront,
    // What comes at one beat of building it: a block, and of what nobody will see from here (behind the bed) two.
    beats: blocks.reduce((beats, b) => { const last = beats.at(-1); if (b.layer > 1 && b.near < 0 && last?.length === 1 && last[0].layer > 1) last.push(b); else beats.push([b]); return beats; }, []),
    put: (b, now) => comes('put', b, now),
    whole: () => blocks.every(b => b.there),

    // ----- the way in -----
    // way: 1 along the ground from the right, -1 from the left; or from above, over column c (0 or 1).
    route: (way, c = null) => (c === null ? IN[room].map(([at, up, near]) => block(way > 0 ? at : 1 - at, up, near)) : down(room, c).map(place => block(...place))),
    // The block that is next there, null: the bed lies open that way.
    next: (way, c = null) => it.route(way, c).find(b => b.there) ?? null,
    // The place there that is filled first: the innermost that is open.
    gap: (way, c = null) => it.route(way, c).reverse().find(b => !b.there && open(b)) ?? null,
    fill: (b, now) => !!b && open(b) && comes('filled', b, now),

    // ----- worked on -----
    // Somebody works on a block, called in every frame of that; pace: how much quicker than usual. Gives how far it is, 1: it's out. One at a time, one
    // block at a time, and as soon as it isn't gone on with, or it is another block, it starts at nothing again. null: nobody gets at that one.
    works(by, b, now, pace = 1) {
      if (!b?.there || !open(b) || work && work.by !== by) return null;
      if (work?.b !== b) work = { by, b, done: 0, was: now, on: true };
      work.done += Math.max(0, now - work.was) * pace / MATERIALS[b.of].digs;
      Object.assign(work, { was: now, on: true });
      if (work.done < 1) return work.done;
      go('mined', [b], now);
      return 1;
    },
    stops(by) { if (work?.by === by) work = null; },
    worn: b => (work?.b === b ? work.done : 0),
    // In every frame, once everybody has done what they do and before it is drawn.
    frame(now) {
      if (work && !work.on) work = null;
      if (work) work.on = false;
      for (const b of blocks) if (b.burns && now >= b.burns) b.burns = 0;
    },

    // ----- dynamite and fire -----
    // Dynamite goes off at `from`, a place like that of a block. All of it is decided by what stood there before. screens: what else stands there.
    blast(from, now, screens = []) {
      const goes = b => inBlast(from, b), solid = [...there().filter(b => !goes(b)), ...screens];
      return go('blown', there().filter(b => goes(b) && !behind(from, b, solid)), now, from);
    },
    // A fire ball bursts at `from`. Two or three of what burns easily go, where it can be seen, nearest first; of planks that wool was in front of one at the
    // most. And of the others one to three burn for a while, with nothing the worse for it. Gives { gone, burning }.
    fire(from, now) {
      const near = most => there().filter(b => inFront(b) && apart(from, b) <= most).sort((a, b) => apart(from, a) - apart(from, b)), many = random() < 0.5 ? 2 : 3;
      const first = near(NEAR).filter(b => MATERIALS[b.of].burns), under = first.slice(0, many - 1).map(b => (b.of === 'wool' ? block(b.at, b.up, b.near - 1) ?? block(b.at, b.up - 1, b.near) : null)).find(b => b?.there && b.of === 'planks');
      const gone = go('burnt', under && random() < 0.5 ? [...first.slice(0, many - 1), under] : first.slice(0, many), now, from);
      const left = near(SPARKS), burning = [...left.filter(b => MATERIALS[b.of].burns), ...left.filter(b => !MATERIALS[b.of].burns)].slice(0, 1 + Math.floor(3 * random()));
      for (const b of burning) Object.assign(b, { lit: b.burns ? b.lit : now, burns: now + BURNS[0] + (BURNS[1] - BURNS[0]) * random() });
      return { gone, burning };
    },

    // ----- the bed in it -----
    // (Whether it can be reached is for whoever is there: next() is null then.)
    breaks(now) { if (!it.bed) return false; it.bed = false; changed('bed', [], now); return true; },

    // ----- as something to stand on, and in the way -----
    // Whether something of it is there at a place as it is seen from here: what stands behind the bed is in nobody's way.
    solid: (at, up) => some(b => b.near >= 0 && b.at === at && b.up === up),
    // Its columns, from left to right.
    columns: Array.from({ length: 2 + 2 * room }, (_, i) => i - room),
  };
  return it;
}
