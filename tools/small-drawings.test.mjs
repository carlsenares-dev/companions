// What has to stay right about a small drawing, where one square too many or too few is the whole face: squashed for a moment it
// keeps its edges and its eyes, a face stands free of what is above and below it, what somebody carries doesn't lie across the
// legs, and a bowl that rolls is one bowl from every side.
//   node --test tools/small-drawings.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, ability, loadAbilities } from './lib/pretend-stage.mjs';

const { buildCompanion, shapesOf } = await import('../engine/rig.js');
const read = file => JSON.parse(readFileSync(new URL(`../companions/${file}`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(read('index.json').map(id => [id, read(`${id}/design.json`)]));
await loadAbilities(designs);
const SHAPES = ['normal', 'squash', 'stretch', 'tall', 'lie'], SIDES = ['side', 'sideSquash', 'sideLie'];
const drawn = (design, shape, pose = {}) => buildCompanion(design, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', face: 1, view: SIDES.includes(shape) ? 'side' : 'front', ...shapesOf(design)[shape], ...pose }, 0);

// Its squares as they show: 'column,row' -> what is there.
const asSeen = (design, shape, pose) => new Map(drawn(design, shape, pose).px.map(([c, r, tag]) => [`${c},${r}`, tag]));

// ---------- squashed ----------
// The columns of `rows` that can have been doubled (by = 1) or left out (by = -1) to make `sized` of it, whichever rows went with
// them; none for one that was drawn anew.
function changed(rows, sized, by) {
  const as = (row, c) => (by > 0 ? row.slice(0, c + 1) + row.slice(c) : row.slice(0, c) + row.slice(c + 1));
  return [...rows[0]].flatMap((_, c) => { const made = new Set(rows.map(row => as(row, c))); return sized.every(row => made.has(row)) ? [c] : []; });
}

test('a drawing for a squash or a stretch gets wider or narrower inside, never at its edge', () => {
  let seen = 0;
  for (const { id, body, skins = {} } of Object.values(designs)) {
    const all = [['', body], ...Object.entries(skins).filter(([, skin]) => skin.body).map(([name, skin]) => [name, skin.body])];
    for (const [name, look] of all) for (const [view, { art, sized = {} }] of [['front', look], ['side', look.side || {}]]) for (const [size, { art: to }] of Object.entries(sized)) {
      const by = to[0].length - art?.[0].length, last = art?.[0].length - 1;
      if (Math.abs(by) !== 1) continue;
      // (An edge with nothing in it may be doubled: that only moves it.)
      const where = changed(art, to, by).filter(c => art.some(row => row[c] !== '.'));
      if (where.length) { seen++; assert.ok(where.some(c => c > 0 && c < last), `${id} ${name} ${view} ${size}: column ${where}`); }
    }
  }
  assert.ok(seen > 60, `${seen} of them`);
});

test('the eyes of the Mona Lisa and of the Lisp alien stay whole in every shape', () => {
  for (const shape of [...SHAPES, ...SIDES]) {
    const eyes = shape => [...asSeen(designs['mona-lisa'], shape).values()].filter(tag => /^@[pqrsPQRO]$/.test(tag)).sort().join(' ');
    assert.equal(eyes(shape), eyes(SIDES.includes(shape) ? 'side' : 'normal'), `mona-lisa ${shape}`);
    // (Every white square of the alien's drawing is under one of its eyes.)
    assert.equal([...asSeen(designs['lisp-alien'], shape).values()].filter(tag => tag === '@g').length, 0, `lisp-alien ${shape}`);
  }
});

test("the Mona Lisa's pupils don't run into her hair", () => {
  const { art, palette } = designs['mona-lisa'].body, light = ch => Number.parseInt(palette[ch].slice(1), 16) >> 16;
  for (const [r, row] of art.entries()) for (const [c, ch] of [...row].entries()) {
    if (!'rsRO'.includes(ch)) continue;
    for (const next of [row[c - 1], row[c + 1]]) if (!'rsRO'.includes(next)) assert.ok(light(next) - light('s') > 60, `row ${r}: ${ch} beside ${next}`);
  }
});

// ---------- a face on a cup ----------
test("Mocha's face stands free of the coffee above it and the base below it, whatever it does with its eyes", () => {
  const { coffee } = designs, dark = new Set(['@K', '@k', '@c', '@G', '@g', '@q']);
  for (const shape of ['normal', 'side']) for (const variant of [null, 'cold', 'still']) for (const eyes of ['center', 'left', 'right', 'up', 'wide', 'closed']) {
    const at = asSeen(coffee, shape, { variant, eyes });
    for (const [where, tag] of at) {
      if (tag !== 'E' && tag !== '@M') continue;          // (an eye, a mouth, angry brows)
      const [c, r] = where.split(',').map(Number);
      for (const next of [[c, r - 1], [c, r + 1], [c - 1, r], [c + 1, r]]) assert.ok(!dark.has(at.get(next.join())), `${shape} ${variant} ${eyes}: ${tag} at ${where} beside ${at.get(next.join())}`);
    }
  }
});

// ---------- what they carry ----------
test('a staff or a bolt is held up from the side, not flat across the legs', () => {
  let seen = 0;
  for (const design of Object.values(designs)) {
    const held = drawn(design, 'side').layers.find(l => l.limb?.kind === 'item')?.limb;
    if (!held || held.n < 8) continue;
    const { angle, pivot, ox, oy, px } = held, low = px.filter(([c, r]) => Math.round(pivot[1] + (ox + c + 0.5) * Math.sin(angle) + (oy + r + 0.5) * Math.cos(angle)) >= -1 - design.body.legs.length).length;
    seen++;
    assert.ok(Math.abs(angle) < 65 * Math.PI / 180, `${design.id}: ${Math.round(angle * 180 / Math.PI)} degrees from upright`);
    assert.ok(low <= px.length / 3, `${design.id}: ${low} of ${px.length} squares as low as the legs`);
  }
  assert.ok(seen >= 6, `${seen} of them`);
});

// ---------- the goldfish's bowl ----------
test('the bowl is one closed ring at every angle, and its opening goes round in it', () => {
  const stage = makeStage({ s: 4, w: 400, h: 200, seed: 'bowl' }), me = stage.add(designs.goldfish, 'floor', 200), glass = /[OoUu]/, floor = drawn(designs.goldfish, 'normal').bottom;
  try {
    for (const view of ['front', 'side']) for (const face of view === 'side' ? [1, -1] : [1]) for (const degrees of [-170, -90, -33, -8, -1, 1, 8, 33, 90, 135, 179]) {
      Object.assign(me, { view, face, rot: degrees * Math.PI / 180, shape: { ...me.shapes[view === 'side' ? 'side' : 'normal'] } });
      const { px } = buildCompanion(me.design, { ...me.pose, view, face, ...me.shape }, 0), what = `${view} ${face} ${degrees}`;
      const ring = px.filter(q => q[2].length === 2 && glass.test(q[2])), rim = ring.filter(q => /[Uu]/.test(q[2]));
      assert.ok(!px.some(q => /^@[nN]$/.test(q[2])) || Math.abs(degrees) < 2.5, `${what}: nothing that turns by itself is left`);
      // Every square of the glass has one of it on both sides, corner to corner: once round.
      const at = new Set(ring.map(([c, r]) => `${c},${r}`)), [first] = at, round = new Set([first]), next = [first];
      while (next.length) { const [c, r] = next.pop().split(',').map(Number); for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) { const k = `${c + dc},${r + dr}`; if (at.has(k) && !round.has(k)) { round.add(k); next.push(k); } } }
      assert.equal(round.size, at.size, `${what}: in one piece`);
      const cs = ring.map(q => q[0]), rs = ring.map(q => q[1]);
      assert.deepEqual([Math.max(...cs) - Math.min(...cs) + 1, Math.max(...rs) - Math.min(...rs) + 1, Math.max(...rs)], [14, 13, floor], `${what}: as wide and as high as ever, on the ground`);
      // The opening is on the side it has turned to.
      assert.equal(rim.length, 8, what);
      const mid = [0, 1].map(i => rim.reduce((sum, q) => sum + q[i], 0) / rim.length - [cs, rs].map(a => (Math.max(...a) + Math.min(...a)) / 2)[i]);
      const off = Math.atan2(mid[0], -mid[1]) - me.rot;
      assert.ok(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.25, `${what}: the opening is ${Math.round(off * 180 / Math.PI)} degrees off`);
    }
    me.rot = 0;
    assert.equal(ability('bowlroll').patch(me), null, 'upright it is as it was drawn');
  } finally { stage.done(); }
});
