// The small pictures of the moves (tools/stills.mjs): which moment and which part of the scene is taken, the files, and what
// --check notices. The filming itself needs a browser and isn't here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stillsOf } from '../ui/menu/stills.js';
import { HIGH, WIDE, cutOut, fadeSides, frameAt, inFight, isEvil, litBy, momentOf, worthOf } from './stills/moment.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { beside, packed, sizeOf, unpacked } from './stills/png.mjs';
import { codeIn, designs, drawingOf, filesOf, ids, lostPicks, movesFor, pickOf, picks, stampOf, wrongIn } from './stills/rows.mjs';

test('a failed index retries on a later visit and keeps the first successful result', async t => {
  let requests = 0, drawn = 0, now = 1000;
  const caches = [];
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    caches.push(options?.cache);
    if (++requests === 1) return { ok: false };
    if (requests === 2) throw new Error('Offline');
    return { ok: true, json: async () => ({ nap: { at: 2 } }) };
  });
  const ask = () => stillsOf('bit', () => drawn++);
  for (let i = 1; i <= 3; i++) {
    assert.equal(ask(), null);
    await new Promise(resolve => setImmediate(resolve));
    ask();
    assert.equal(requests, i);
    now += 2000;
  }
  assert.equal(ask().at('nap'), 2);
  assert.deepEqual(caches, [undefined, 'reload', 'reload']);
  assert.deepEqual([requests, drawn], [3, 1]);
});

test('whoever asks while the index is on its way hears of it, once for each', async t => {
  let release, first = 0, second = 0, requests = 0;
  const waiting = new Promise(resolve => { release = resolve; }), one = () => first++, other = () => second++;
  t.mock.method(globalThis, 'fetch', () => { requests++; return waiting; });
  assert.deepEqual([stillsOf('spark', one), stillsOf('spark', other), stillsOf('spark', one)], [null, null, null]);
  release({ ok: true, json: async () => ({ nap: { at: 1 } }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual([requests, first, second, stillsOf('spark', one).at('nap'), first], [1, 1, 1, 1, 1]);
});

// ---------- the moment ----------
const every = worths => worths.map((_, i) => i * 0.1);
const chosen = (worths, pick) => momentOf(worths, every(worths), pick);
test('of a move the moment is taken in which it differs most from standing, in the middle of such a time and not the one odd one', () => {
  assert.equal(chosen([0, 5, 90, 100, 95, 85, 10, 0]), 3);
  assert.equal(chosen([0, 100, 0, 0, 85, 88, 90, 88, 85, 0]), 6, 'one flash is less than what lasts');
  assert.equal(chosen([0, 0, -3]), null, 'nothing was seen of it');
});
test('a moment somebody chose is the nearest one to that second, or the best one in a part of the move', () => {
  const worths = [0, 50, 100, 100, 100, 10, 30, 40, 30, 0, 0];
  assert.equal(chosen(worths, 0.62), 6);
  assert.equal(chosen(worths, 99), worths.length - 1);
  assert.equal(chosen(worths, '50%-90%'), 7);
  assert.equal(chosen([0, 0, 0, 0, 0], '40%-80%'), 2, 'where nothing is worth anything it is the middle of that part');
});

// ---------- the part of the scene ----------
const SCALE = 4, FLOOR = 180;
function shotOf(...boxes) {
  const width = 600, height = 204, data = new Uint8ClampedArray(width * height * 4);
  for (const { l, r, t, b, color = [200, 80, 40, 255] } of boxes) for (let y = Math.max(0, t); y < Math.min(height, b); y++) for (let x = Math.max(0, l); x < Math.min(width, r); x++) data.set(color, (y * width + x) * 4);
  return { width, height, data };
}
const body = { l: 280, r: 330, t: 120, b: FLOOR }, inside = ({ left, top }, box) => box.l >= left && box.r <= left + WIDE && box.t >= top && box.b <= top + HIGH;
test('all of the companion is in the picture, near its lower edge, and in the middle while there is only the companion', () => {
  const at = frameAt(shotOf(body), body, FLOOR, SCALE);
  assert.ok(inside(at, body));
  assert.equal(at.left + WIDE / 2, (body.l + body.r) / 2);
  assert.ok(at.top + HIGH - FLOOR > 0 && at.top + HIGH - FLOOR <= 3 * SCALE, 'a little of the floor');
});
test('what it throws is in the picture too, when it fits', () => {
  for (const ball of [{ l: 430, r: 450, t: 100, b: 120 }, { l: 160, r: 180, t: 90, b: 110 }]) {
    const at = frameAt(shotOf(body, ball), body, FLOOR, SCALE);
    assert.ok(inside(at, body) && inside(at, ball), JSON.stringify(at));
  }
  assert.ok(inside(frameAt(shotOf(body, { l: 560, r: 590, t: 100, b: 120 }), body, FLOOR, SCALE), body), "and when it doesn't, the companion is");
  assert.equal(frameAt(shotOf(body, { l: 430, r: 450, t: 100, b: 120 }), body, FLOOR, SCALE, true).left + WIDE / 2, (body.l + body.r) / 2, 'on the wide tile the companion is in the middle, whatever there is besides');
});
test('a companion high up is shown where it is, and one that is out of sight is where something of it is seen', () => {
  const up = { l: 280, r: 330, t: 20, b: 70 }, smoke = { l: 480, r: 520, t: 140, b: 170 };
  assert.ok(inside(frameAt(shotOf(up), up, FLOOR, SCALE), up));
  assert.ok(inside(frameAt(shotOf(smoke), null, FLOOR, SCALE), smoke));
  assert.ok(frameAt(shotOf(), null, FLOOR, SCALE), 'also when there is nothing at all');
});
test('a picture beyond the edge of the scene is empty there', () => {
  const out = cutOut(shotOf({ l: 0, r: 600, t: 0, b: 204 }), { left: -10, top: -5 }), alpha = (x, y) => out[(y * WIDE + x) * 4 + 3];
  assert.deepEqual([alpha(9, 20), alpha(20, 4), alpha(10, 5), alpha(WIDE - 1, HIGH - 1)], [0, 0, 255, 255]);
});

const picture = (boxes, corner, more = {}) => ({ pixels: cutOut(shotOf(...boxes), corner), x: 300 - corner.left, y: FLOOR - corner.top, ...more });
test("only moving along isn't worth anything, another look is, and one that is cut off or already gone is worth less", () => {
  const corner = { left: 180, top: 76 }, standing = picture([body], corner), moved = { l: 300, r: 350, t: 120, b: FLOOR };
  assert.equal(worthOf(standing, standing), 0);
  assert.equal(worthOf({ ...picture([moved], corner), x: standing.x + 20 }, standing), 0);
  const ball = { l: 345, r: 365, t: 100, b: 120 }, thrown = worthOf(picture([body, ball], corner), standing);
  assert.equal(thrown, 400);
  assert.equal(worthOf(picture([body, { ...ball, color: [255, 255, 255, 90] }], corner), standing), 0, 'a light over it is no thing');
  assert.ok(worthOf(picture([body, { l: 180 + WIDE - 20, r: 180 + WIDE + 20, t: 100, b: 120 }], corner), standing) < thrown, 'cut off');
  assert.equal(worthOf(picture([{ l: 300, r: 310, t: 150, b: 160 }], corner), standing), 0, 'it has just gone');
  const friend = { l: 170, r: 190, t: 20, b: 60 }, alone = { l: 400, r: 420, t: 20, b: 60 };
  assert.equal(worthOf(picture([body, ball], corner, { others: [friend] }), standing), thrown);
  assert.equal(worthOf(picture([body, ball], corner, { others: [alone] }), standing), thrown / 2, "whoever it is done with isn't there");
});

// ---------- the files ----------
test('a picture is the same after it was written and read, and several stand beside each other', () => {
  const { data } = shotOf(body, { l: 0, r: 40, t: 0, b: 40, color: [10, 20, 30, 77] }), one = { width: 600, height: 204, data }, file = packed(one);
  assert.deepEqual(sizeOf(file), { width: 600, height: 204 });
  const again = unpacked(file);
  assert.deepEqual([again.width, again.height], [600, 204]);
  assert.ok(Buffer.from(again.data).equals(Buffer.from(data)));
  const both = unpacked(packed(beside([one, one])));
  assert.equal(both.width, 1200);
  assert.deepEqual([...both.data.subarray((130 * 1200 + 600 + 300) * 4, (130 * 1200 + 600 + 300) * 4 + 4)], [200, 80, 40, 255]);
});
test('a picture with more colors than its list has room for keeps the frequent ones and is hardly another', () => {
  const width = 64, height = 64, data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(i % 2 ? [255, 0, 0, 255] : [i % 251, (i * 7) % 253, 128, 255], i * 4);
  const { data: again } = unpacked(packed({ width, height, data }));
  let most = 0;
  for (let i = 0; i < data.length; i++) { most = Math.max(most, Math.abs(again[i] - data[i])); if (i % 8 === 4) assert.equal(again[i], 255); }
  assert.ok(most <= 40, `${most}`);
});
test('... and a frequent color stays itself, however near it is to one there is more of', () => {
  const width = 64, height = 64, data = new Uint8ClampedArray(width * height * 4), fur = [178, 122, 69, 255], wing = [196, 96, 44, 255];
  const random = randomFrom(seedOf('rare colors')), rare = () => Array.from({ length: 4 }, () => 1 + Math.floor(random() * 255));
  for (let i = 0; i < width * height; i++) data.set(i % 2 ? fur : i % 8 === 4 ? wing : rare(), i * 4);
  const { data: again } = unpacked(packed({ width, height, data }));
  for (const [i, color] of [[1, fur], [4, wing]]) assert.deepEqual([...again.subarray(i * 4, i * 4 + 4)], color);
});

// ---------- which ones, and what each was made of ----------
test("a move's name, a comment and what a companion says about itself change no picture; its drawing and the move's own code do", () => {
  const code = "// How it goes.\nexport const x = {\n  label: 'Spins round',   // its name\n  async play(g) { await later(300); },\n};\n";
  assert.equal(codeIn(code.replace('Spins round', "Turns \\'round").replace('How it goes.', 'It goes.').replace('its name', 'a name')), codeIn(code));
  assert.notEqual(codeIn(code.replace('300', '400')), codeIn(code));
  const { duck } = designs;
  assert.equal(drawingOf({ ...duck, name: 'Somebody', about: 'Else', does: {}, skins: {} }), drawingOf(duck));
  assert.notEqual(drawingOf({ ...duck, body: { ...duck.body, more: 1 } }), drawingOf(duck));
});
test("a move is out of date with the file it has for itself: one of its own, its way to walk or to sleep, or its attack", () => {
  const design = { moves: { walk: 'waddle', sleep: 'pondnap', attack: 'snowvolley', pointer: 'chase', weather: ['puddle'] }, fight: { ultra: 'warrior' } };
  for (const [key, files] of Object.entries({ juggle: ['juggle'], near: ['waddle'], nap: ['pondnap'], 'pests:bug': ['snowvolley'], 'attack.snowvolley.throw': ['snowvolley', 'throw'], pointer: ['chase'], weather: ['puddle'], 'fight.ultra': ['warrior'] })) assert.deepEqual(filesOf(design, key), files, key);
});
test('of a duel the moment is taken in which its own blow lands, and never the one in which it is struck itself', () => {
  // (Half way between a color and gold, as a struck one shines in the engine.)
  const lit = (color, much) => `#${[0, 1, 2].map(i => Math.round(Number.parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16) * (1 - much) + [255, 210, 80][i] * much).toString(16).padStart(2, '0')).join('')}`;
  for (const much of [0, 0.2, 0.7]) assert.ok(Math.abs(litBy(color => lit(color, much)) - much) < 0.01, `${much}`);
  assert.deepEqual([litBy(null), litBy(undefined), litBy(() => 'hsl(40 90% 60%)')], [0, 0, 0]);
  const moments = [[100, 0, 0], [90, 0, 0.7], [90, 0, 0.3], [120, 0.3, 0.3], [140, 0.7, 0]], worths = moments.map(one => inFight(...one));
  assert.equal(momentOf(worths, [0, 1, 2, 3, 4]), 2);
  assert.ok(worths[1] > worths[0] && worths[3] < worths[0] && worths[4] < worths[0]);
});
test('somebody who turns evil is shown with open eyes: they are what glows', () => {
  const worths = [30, 100, 100, 100, 40, 40, 40].map((worth, i) => isEvil(worth, i > 0 && i < 4));
  assert.deepEqual([momentOf(worths, [0, 1, 2, 3, 4, 5, 6]), isEvil(50, false)], [5, 50]);
});

test('on the wide tile a picture fades out to its sides, and its middle stays as it is', () => {
  const pixels = fadeSides(new Uint8ClampedArray(WIDE * HIGH * 4).fill(200)), row = 50 * WIDE, alpha = x => pixels[(row + x) * 4 + 3];
  assert.ok(alpha(0) < 10 && alpha(32) > alpha(0) && alpha(63) > alpha(32) && alpha(63) < 200, [alpha(0), alpha(32), alpha(63)].join());
  assert.deepEqual([alpha(WIDE - 1), alpha(WIDE - 33), alpha(64), alpha(WIDE / 2), pixels[row * 4]], [alpha(0), alpha(32), 200, 200, 200]);
});

test('everybody has moves with a picture, each once, and the letters of each are its own', () => {
  for (const id of ids) {
    const keys = movesFor(id).map(({ key }) => key);
    assert.ok(keys.length > 8, id);
    assert.equal(new Set(keys).size, keys.length, id);
    for (const key of keys) assert.match(stampOf(id, key), /^[0-9a-f]{8}$/);
  }
  assert.notEqual(stampOf('ares', 'nap'), stampOf('zeus', 'nap'));
});
test('--check says what is missing, out of date, without a picture for no reason, gone, or in another file', () => {
  const id = 'duck', list = {};
  let n = 0;
  for (const { key } of movesFor(id)) list[key] = { at: pickOf(id, key) === null ? null : n++, of: stampOf(id, key) };
  const size = { width: n * WIDE, height: HIGH }, wrong = (change, its = size) => { const all = structuredClone(list); change(all); return wrongIn(id, all, its); };
  assert.deepEqual(wrong(() => {}), []);
  assert.deepEqual(wrongIn(id, null, size), ['has none']);
  const last = Object.keys(list).findLast(key => list[key].at === n - 1), less = { ...size, width: size.width - WIDE };
  assert.deepEqual(wrong(all => { delete all[last]; }, less), [`${last} is missing`]);
  assert.deepEqual(wrong(all => { all.nap.of = '00000000'; }), ['nap is out of date']);
  assert.deepEqual(wrong(all => { all[last].at = null; }, less), [`${last} has no picture`]);
  assert.deepEqual(wrong(all => { all.gone = { at: null, of: '00000000' }; }), ["gone isn't one of its moves any more"]);
  const other = ["stills.png isn't the one stills.json was written with"];
  assert.deepEqual(wrong(() => {}, less), other);
  assert.deepEqual(wrong(() => {}, { ...size, height: HIGH / 2 }), other);
  assert.deepEqual(wrong(all => { [all.nap.at, all[last].at] = [all[last].at, all.nap.at]; }), other, 'two that changed places');
});
test('a choice for somebody or a move that is nowhere is said', () => {
  assert.deepEqual(lostPicks({ scale: { nobody: 3 }, everybody: { nap: 1, nothing: 2 }, each: { duck: { nap: 1, lost: null }, nobody: { nap: 1 } } }), ['no companion is called nobody', 'duck has no lost', 'nobody has nothing']);
});
test("what stands in tools/stills-picks.json is a scale, a second, a part of the move, or null", () => {
  assert.deepEqual(lostPicks(), []);
  for (const scale of Object.values(picks.scale)) assert.ok([1, 2, 3, 4].includes(scale), `${scale}`);
  for (const its of [picks.everybody, ...Object.values(picks.each)]) for (const [key, pick] of Object.entries(its)) {
    const [from, to] = typeof pick === 'string' ? pick.match(/^(\d+)%-(\d+)%$/)?.slice(1).map(Number) ?? [1, 0] : [0, 1];
    assert.ok(pick === null || typeof pick === 'number' && pick >= 0 || from < to && to <= 100, `${key}: ${pick}`);
  }
});
