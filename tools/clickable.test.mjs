// Where a companion takes clicks (engine/clickable.js): where it can be seen, and nowhere else. The tests hold that
// against what was painted on the screen (tools/lib/painted.mjs), whatever the drawing says and however it's turned,
// so they don't repeat how the engine works it out.
//   node --test tools/clickable.test.mjs                a part of our companions and a few drawings made by chance
//   CLICKS=all node --test tools/clickable.test.mjs     every one of ours, in all its own skins (minutes)
//   CLICKS=600 CLICKS_START=7001 node --test ...        the same, and so many drawings made by chance, from that one on
//   CLICKS=bee,ghost node --test ...                    these of ours
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { nearest, middles, painted } from './lib/painted.mjs';
import { startLive, design as ours, PaintedCanvas } from './live-runtime.mjs';
import { CAREFUL, FAR_OUT, FULL, art, plain, tallest } from './lib/hostile-designs.mjs';
import { randomDesign } from './lib/random-designs.mjs';
import { randomFrom } from '../preview/gallery/random.js';
import { cleanDesign } from '../engine/design-check.js';

const { env } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { makeCompanion, drawCompanion, resetPose, setShape, snapShape } = await import('../engine/companion.js');
const { clickBoxes, takesClick } = await import('../engine/clickable.js');
const { lookFor } = await import('../engine/skins.js');

const CLICKS = process.env.CLICKS || '', ALL = CLICKS === 'all' || CLICKS > 0, CHANCE = Number(CLICKS) || 25, START = Number(process.env.CLICKS_START) || 0;
const everyone = readdirSync(new URL('../companions', import.meta.url)).filter(id => existsSync(new URL(`../companions/${id}/design.json`, import.meta.url))).sort();
const some = [...everyone.filter((_, i) => i % 12 === 0), 'ghost', 'bee', 'cupid', 'camelia', 'medusa', 'spark'];
const asked = everyone.filter(id => CLICKS.split(',').includes(id)), cast = ALL ? everyone : asked.length ? asked : [...new Set(some)];

const SEEN = 0.25, ROOM = 4;                    // (what can be seen, and how many pixels beside it take clicks too)
const clean = design => cleanDesign(design, { made: true }).design;

// ---------- drawings that must not block clicks ----------
const rows = (w, h, dots) => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => dots[`${c},${r}`] ?? 'z').join(''));
const NOTHING = { K: '#3E8E5A', z: '#00000000', f: '#3E8E5A28' };
const drawn = (art, more = {}, palette = NOTHING) => ({ name: 'Made', body: { kind: 'art', art, palette, ...more } });
const hollow = letter => ({ art: Array(12).fill(letter.repeat(12)), behind: [[-16, 0, [letter]], [27, 0, [letter]], [0, -16, [letter]], [0, 27, [letter]]] });
const BAD = [
  ['a see-through body with a square in each corner', drawn(rows(48, 48, { '0,0': 'K', '47,0': 'K', '0,47': 'K', '47,47': 'K' }))],
  ['the same in a look of it, and the corners can hardly be seen', drawn(art(48, 48), { variants: { a: { art: rows(48, 48, { '0,0': 'f', '47,0': 'f', '0,47': 'f', '47,47': 'f' }) } }, cycle: { variants: ['a'], every: 5000 } })],
  ['a see-through look with squares far out', drawn(art(48, 48), { variants: { a: hollow('z') }, cycle: { variants: ['a'], every: 5000 } })],
  ['a look of one square, with things behind the body', plain({ more: { art: art(48, 48), variants: { a: { art: ['K'] } }, cycle: { variants: ['a'], every: 5000 }, behind: [[-16, -16, ['K']], [63, 63, ['K']]] } })],
];

// ---------- one companion on a canvas that remembers ----------
const canvas = new PaintedCanvas(), ctx = canvas.getContext('2d');
let now = 5000;
function alone() {
  Object.assign(env, { ctx, S: 5, W: 1200, H: 800, MIN_S: 1, MAX_S: 8, unit: 1 });
  useClock({ now: () => now, frame: () => {}, later: () => 0 });
}
function one(design, s = 5) {
  alone();
  return Object.assign(makeCompanion(design, s), { x: 600, y: 700 });
}
function draw(me) {
  ctx.clearRect(0, 0, 1200, 800);
  drawCompanion(me, now);
  return painted(ctx, SEEN);
}
const takes = (me, { x, y }) => takesClick(me.hit, x, y);
// How far a click may be from what is seen: ROOM beside it, or in the middle of a gap of 8 squares between two parts
// (of 12 pixels, for small ones) and just as much beside that.
const within = me => Math.max(4 * me.s, 6) + ROOM + 0.01;
// Points in and around it: anywhere in a box well over all of it, and at the edges of what it says it takes.
function* points(me, seen, random, n) {
  const box = me.bbox, w = box.r - box.l + 80, h = box.b - box.t + 80;
  for (let i = 0; i < n; i++) yield { x: box.l - 40 + random() * w, y: box.t - 40 + random() * h };
  for (const q of clickBoxes(me.hit)) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5], [0.5, 0.5]]) yield { x: q.x + x * q.width, y: q.y + y * q.height };
  for (let i = 0, on = middles(seen); i < n && on.length; i++) { const at = on[Math.floor(random() * on.length)]; yield { x: at.x + (random() - 0.5) * 60, y: at.y + (random() - 0.5) * 60 }; }
}
// The rule from before: anywhere in the box around all of its body and 4 pixels beside it.
const inBox = ({ bbox: b }, { x, y }) => x >= b.l - ROOM && x <= b.r + ROOM && y >= b.t - ROOM && y <= b.b + ROOM;
// The clicks taken where nothing is seen, of all those points: { taken, wrong: [how far off, ...] }.
function blocked(me, seen, random, { rule = takes, n = 40, limit = within(me) } = {}) {
  let taken = 0;
  const wrong = [];
  for (const at of points(me, seen, random, n)) {
    if (!rule(me, at)) continue;
    taken++;
    const far = nearest(seen, at, limit);
    if (far > limit) wrong.push(Math.round(far));
  }
  return { taken, wrong };
}

const POSES = [
  {}, { sit: true }, { legs: 'spread', armL: 'up', armR: 'up', shape: 'stretch' }, { legs: 'kick', armL: 1.1, armR: 0.7, nod: 1, tail: 0.6, shape: 'squash' }, { eyes: 'sleep', shape: 'lie' },
];
const WAYS = [['front', 1], ['side', 1], ['side', -1]];
// How else it can be put: turned a little, a lot, on its head, around its middle, in the ground, small and large.
const PLACES = [{}, { rot: 0.4 }, { rot: -1.9, rotAround: 'center' }, { rot: Math.PI, rotAround: 'top' }, { rot: Math.PI }, { sink: 0.5 }, { s: 1 }, { s: 2 }, { s: 3, rot: 0.8 }, { s: 8 }];
function pose(me, { shape = 'normal', ...change }, [view, face], place = {}) {
  resetPose(me);
  Object.assign(me, { rot: 0, rotAround: 'feet', sink: 0, s: 5, hit: null }, place);
  Object.assign(me.pose, change);
  setShape(me, shape, view, face); snapShape(me);
}
function* every(design, { skins = ['original'] } = {}) {
  const me = one(design);
  for (const skin of skins) {
    me.look = lookFor(design, skin);
    for (const [i, change] of POSES.entries()) for (const [j, way] of WAYS.entries()) { pose(me, change, way, PLACES[(i * WAYS.length + j) % PLACES.length]); now += 137; yield me; }
  }
}

afterEach(() => useClock(null));

test('drawings that show almost nothing block no clicks', () => {
  for (const [what, design] of BAD) {
    const { design: made, notes } = cleanDesign(design, { made: true }), random = randomFrom(7);
    assert.deepEqual(notes, [], what);
    let before = 0;
    for (const me of every(made)) {
      now += 5000;
      const seen = draw(me), { wrong } = blocked(me, seen, random);
      assert.deepEqual(wrong, [], `${what}: turned ${me.rot}, size ${me.s}`);
      before += blocked(me, seen, random, { rule: inBox }).wrong.length;
      if (!seen.length) assert.deepEqual(clickBoxes(me.hit), [], what);
    }
    assert.ok(before > 100, `${what}: the box from before blocks clicks (${before})`);
  }
});

test('nor do those with something far out, and those made by chance', () => {
  const random = randomFrom(11), far = [...FAR_OUT.map(([what, more, skins]) => [what, clean(plain({ more: { art: art(48, 48), ...more }, ...(skins && { skins }) }))]), ['resized with care', clean(CAREFUL)], ['the tallest', clean(tallest())], ['with every field', clean(FULL)]];
  let tried = 0, taken = 0;
  const check = (what, design) => {
    for (const me of every(design, { skins: Object.keys(design.skins || {}).slice(0, 2).concat('original') })) {
      const seen = draw(me), got = blocked(me, seen, random, { n: 25 });
      assert.deepEqual(got.wrong, [], `${what}: turned ${me.rot}, size ${me.s}, ${me.view} ${me.face}`);
      tried++; taken += got.taken;
    }
  };
  for (const [what, design] of far) check(what, design);
  for (let seed = START; seed < START + CHANCE; seed++) {
    let design;
    try { design = clean(randomDesign(seed)); } catch { continue; }                  // (nothing left of it: no design)
    check(`made by chance ${seed}`, design);
  }
  assert.ok(taken > tried, `${taken} clicks taken in ${tried} frames`);
});

test('each of our companions takes a click on all that can be seen of it, turned or not', t => {
  const random = randomFrom(3);
  let squares = 0, missed = 0, parts = 0, frames = 0;
  for (const id of cast) {
    const design = ours(id);
    for (const me of every(design, { skins: ['original', ...Object.keys(design.skins || {}).slice(0, ALL ? Infinity : 1)] })) {
      const seen = draw(me), { wrong } = blocked(me, seen, random, { n: 10 });
      assert.deepEqual(wrong, [], `${id}: turned ${me.rot}, size ${me.s}`);
      const lost = middles(seen).filter(at => !takes(me, at)).length;
      squares += seen.length; missed += lost; frames++; parts = Math.max(parts, clickBoxes(me.hit).length);
      assert.ok(lost <= seen.length * 0.005, `${id}, ${me.look.key}, turned ${me.rot}, size ${me.s}: ${lost} of ${seen.length} squares take no click`);
    }
  }
  t.diagnostic(`${squares - missed} of ${squares} squares take a click, in ${frames} frames, at most ${parts} parts`);
  assert.ok(parts <= 24);
});

test('a click aimed at one of ours, up to 8 pixels off, gets it as often as in the box around it', t => {
  const random = randomFrom(5);
  let all = 0, hits = 0, before = 0;
  for (const id of cast) {
    let n = 0, got = 0, was = 0;
    for (const me of every(ours(id))) {
      const on = middles(draw(me));
      for (let i = 0; i < 60 && on.length; i++) {                                   // (none: all of it is in the ground)
        const at = on[Math.floor(random() * on.length)], turn = random() * 2 * Math.PI, off = 8 * Math.sqrt(random()), aim = { x: at.x + off * Math.cos(turn), y: at.y + off * Math.sin(turn) };
        n++; got += takes(me, aim); was += inBox(me, aim);
      }
    }
    assert.ok(got >= was - n * 0.02, `${id}: ${got} of ${n}, in the box ${was}`);
    all += n; hits += got; before += was;
  }
  t.diagnostic(`${(hits / all * 100).toFixed(2)} % of ${all}, in the box ${(before / all * 100).toFixed(2)} %`);
  assert.ok(hits >= before - all * 0.005);
});

test('gaps: up to 7 squares between two parts always take clicks, 10 never do', () => {
  for (const [gap, taken] of [[1, true], [7, true], [10, false], [20, false]]) for (const across of [true, false]) for (const from of [4, 5]) {
    const end = from + gap + 1, dots = Object.fromEntries([0, 1, 2].flatMap(i => [from, end].map(k => [across ? `${k},${i + 3}` : `${i + 3},${k}`, 'K'])));
    const me = one(clean(drawn(rows(40, 40, dots)))), seen = middles(draw(me)), mid = list => list.reduce((sum, v) => sum + v, 0) / list.length;
    const at = { x: mid(seen.map(p => p.x)), y: mid(seen.map(p => p.y)) };
    assert.equal(takes(me, at), taken, `${gap} squares ${across ? 'across' : 'down'}`);
    assert.ok(seen.every(p => takes(me, p)));
  }
});

test('the parts a host gets cover the same as a click on the page, turned ones a little more', () => {
  const random = randomFrom(9), inside = (q, { x, y }) => x >= q.x && x <= q.x + q.width && y >= q.y && y <= q.y + q.height;
  for (const design of [...cast.slice(0, 6).map(ours), clean(FULL)]) for (const me of every(design)) {
    const seen = draw(me), parts = clickBoxes(me.hit);
    for (const at of points(me, seen, random, 40)) {
      const sent = parts.some(q => inside({ x: q.x - 1e-6, y: q.y - 1e-6, width: q.width + 2e-6, height: q.height + 2e-6 }, at)), taken = takes(me, at);
      assert.ok(sent || !taken, `taken, but not sent: turned ${me.rot}`);
      if (!me.rot && taken !== sent) assert.ok(parts.some(q => Math.min(Math.abs(at.x - q.x), Math.abs(at.x - q.x - q.width), Math.abs(at.y - q.y), Math.abs(at.y - q.y - q.height)) < 1e-3), 'sent, but not taken');
    }
  }
});

test('one resting in its place doesn\'t switch on and off under a pointer at its edge', t => {
  // 20 seconds, each point around it: as often as it changes between taking a click and not.
  // (Drawn as the desktop does at rest, desktop/app/pacing.js: three times a second, thirty for a moment after
  // anything changed and while it bobs or has a quick animation.)
  let changes = 0;
  const wrong = [];
  for (const id of cast) for (const rest of ['stand', 'sit', 'asleep']) {
    const me = one(ours(id));
    pose(me, { sit: rest !== 'stand', ...(rest === 'asleep' && { eyes: 'sleep' }) }, ['front', 1]);
    me.sleeping = rest === 'asleep';
    draw(me);
    const { l, r, t: top, b } = me.bbox, spots = [], last = [], count = [];
    for (let y = top - 20; y <= b + 20; y += 5) for (let x = l - 20; x <= r + 20; x += 5) spots.push({ x: x + 0.5, y: y + 0.5 });
    const { bob, cycle } = me.design.body, quick = (bob && rest === 'stand') || cycle?.every < 300;
    let parts = '', shown = 0, changed = 0;
    for (let ms = 0, step = 33; ms < 20000; ms += step) {
      now += step;
      me.pose.blink = ms % 3500 < 130;
      if (me.sleeping) me.pose.breath = Math.floor(ms / 1800) % 2 === 1;
      drawCompanion(me, now);
      const shows = me.rig.px.reduce((sum, [c, r, tag]) => (sum * 31 + c * 7 + r * 13 + tag.charCodeAt(tag.length - 1)) | 0, me.hit.lift);
      if (shows !== shown) changed = ms;
      shown = shows; step = quick || ms - changed < 120 ? 33 : 333;
      const sent = JSON.stringify(clickBoxes(me.hit));
      if (sent === parts) continue;
      if (parts) changes++;
      parts = sent;
      for (const [i, at] of spots.entries()) { const on = takes(me, at); if (last[i] !== undefined && last[i] !== on) count[i] = (count[i] ?? 0) + 1; last[i] = on; }
    }
    const worst = Math.max(0, ...count.filter(Boolean));
    if (worst > 1) wrong.push(`${id}, ${rest}: ${worst} times`);
  }
  assert.deepEqual(wrong, []);
  t.diagnostic(`${changes} changes of the parts in 20 s, of ${cast.length} companions standing, sitting and asleep`);
});

test('what it showed a moment ago takes clicks a little longer, near what it shows now, until it moves', () => {
  const K = '#3E8E5A', look = more => drawn(rows(30, 30, { '14,15': 'K', '15,15': 'K', '14,16': 'K', '15,16': 'K' }), { variants: { a: { art: rows(30, 30, more) } }, cycle: { variants: ['a', ''], every: 1000 } }, { K, z: '#00000000' });
  const near = one(clean(look({ '14,15': 'K', '15,15': 'K', '14,16': 'K', '15,16': 'K', '20,15': 'K' }))), far = one(clean(look({ '14,15': 'K', '15,15': 'K', '14,16': 'K', '15,16': 'K', '29,15': 'K' })));
  for (const [me, kept] of [[near, true], [far, false]]) {
    now = 100000;
    const at = middles(draw(me)).sort((p, q) => q.x - p.x)[0];
    assert.ok(takes(me, at));
    now += 1000; draw(me);
    assert.equal(takes(me, at), kept);
    me.x += 200; draw(me); me.x -= 200; draw(me);
    assert.equal(takes(me, at), false, 'it has moved');
  }
});

test('a drawing in a thousand pieces has 24 parts, its largest', t => {
  const dots = {};
  for (let r = 0; r < 48; r += 10) for (let c = 0; c < 48; c += 10) dots[`${c},${r}`] = 'K';
  for (let r = 20; r < 26; r++) for (let c = 20; c < 26; c++) dots[`${c},${r}`] = 'K';
  const patches = Array.from({ length: 16 }, (_, i) => [((i % 4) - 1.5) * 9 | 0, (Math.floor(i / 4) - 1.5) * 9 | 0, rows(48, 48, dots)]);
  const me = one(clean(drawn(rows(48, 48, dots), { behind: patches }))), seen = draw(me);
  assert.equal(clickBoxes(me.hit).length, 24);
  assert.deepEqual(blocked(me, seen, randomFrom(2)).wrong, []);
  const start = performance.now();
  for (let i = 0; i < 50; i++) { now += 33; drawCompanion(me, now); }
  t.diagnostic(`${((performance.now() - start) / 50).toFixed(2)} ms to draw it once`);
});

// ---------- through the runtime ----------
test('real presses: nothing seen, nothing taken, and no region; ours is taken where it is seen', async () => {
  const live = await startLive({ designs: { bit: ours('bit') }, options: { companions: ['bit'], alive: false, gatherings: 'never' }, surfaces: [] });
  let regions = [];
  live.runtime.on('hitRegions', list => { regions = list; });
  const press = at => { const id = live.input({ type: 'down', pointerId: 9, ...at }); if (id) live.input({ type: 'cancel', pointerId: 9, ...at }); return id; };
  const screen = Array.from({ length: 96 }, (_, i) => ({ x: 50 + (i % 12) * 100, y: 50 + Math.floor(i / 12) * 100 }));
  try {
    await live.step(30);
    const seen = [];
    live.runtime.on('frame', () => { if (!seen.length) seen.push(...middles(painted(live.canvas.getContext('2d'), SEEN))); });
    await live.step(1);
    assert.equal(press(seen[Math.floor(seen.length / 2)]), 'bit');
    await live.runtime.setOnScreen('bit', false);
    await live.step(60);
    for (const [what, design] of BAD.slice(0, 3)) {
      await live.runtime.addDesign({ ...clean(design), id: 'made' });
      await live.runtime.setOnScreen('made', true);
      await live.step(180);
      assert.ok(live.all.made?.bbox && live.all.made.alpha === 1, `${what}: it is there`);
      const taken = screen.filter(press).length;
      assert.ok(taken <= 1, `${what}: takes ${taken} of 96 places`);
      if (what !== BAD[0][0]) { assert.equal(taken, 0, what); await live.step(1); assert.deepEqual(regions, [], `${what}: no region`); }
      else assert.ok(regions[0].parts.length >= 1 && regions[0].parts.length <= 4 && regions[0].parts.every(q => q.width < 40 && q.height < 40), JSON.stringify(regions));
      await live.runtime.removeDesign('made');
      await live.step(60);
    }
    assert.deepEqual([live.failed(), live.errors], [[], []]);
  } finally { await live.stop(); }
});

test('of two at the same place the one in front is taken, and one nobody can see isn\'t', async () => {
  for (const top of ['bit', 'robot']) {
    const live = await startLive({ designs: { bit: ours('bit'), robot: ours('robot') }, options: { companions: ['bit', 'robot'], topCompanion: top, alive: false, gatherings: 'never' }, surfaces: [] });
    const { bit, robot } = live.all, other = top === 'bit' ? 'robot' : 'bit', press = at => { const id = live.input({ type: 'down', pointerId: 9, ...at }); if (id) live.input({ type: 'cancel', pointerId: 9, ...at }); return id; };
    let got = [];
    // (Asked right after a frame is drawn, before anybody moves on.)
    live.runtime.on('frame', () => {
      if (!bit.hit || !robot.hit || got.length) return;
      Object.assign(robot, { hit: { ...robot.hit, x: bit.hit.x, y: bit.hit.y, pivot: bit.hit.pivot } });
      const at = { x: bit.hit.x, y: bit.hit.y - 4 * bit.s };
      assert.ok(takesClick(bit.hit, at.x, at.y) && takesClick(robot.hit, at.x, at.y));
      got.push(press(at));
      live.all[top].alpha = 0.4; got.push(press(at));
      live.all[other].alpha = 0.4; got.push(press(at));
    });
    try {
      await live.step(30);
      assert.deepEqual(got, [top, other, false]);
    } finally { await live.stop(); }
  }
});
