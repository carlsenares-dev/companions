// An app's icon as up to three characters (maker/app-icon): whatever the picture is, each character is a drawing the
// editor opens and `build` makes a design of that passes the check, or there is a clear "nothing". The icons here are
// made up and drawn in the test: no real one is in the repository.
//   node --test tools/app-icon.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { hexToRgb } from '../engine/color.js';
import { cleanDesign } from '../engine/design-check.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { cleanSource } from '../engine/made-source.js';
import { charactersFrom } from '../maker/app-icon/characters.js';
import { HINTS } from '../maker/app-icon/hints.js';
import { appIconCharacters } from '../maker/app-icon/index.js';
import { lookAt } from '../maker/app-icon/look.js';
import { movesFor, MOVES } from '../maker/app-icon/moves.js';
import { build } from '../maker/plans/free.js';

// ---------- drawing the icons ----------
// A picture of `side` pixels, painted by a function that says each point's color ([red, green, blue] or with a fourth,
// its opacity; null is nothing), four samples a pixel so that edges are soft as a real icon's are. x and y run from 0 to 1.
function painted(side, colorAt) {
  const data = new Uint8ClampedArray(side * side * 4), steps = side >= 512 ? [0.5] : [0.25, 0.75];
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (const dy of steps) for (const dx of steps) { const c = colorAt((x + dx) / side, (y + dy) / side); if (!c) continue; const q = (c[3] ?? 255) / 255; r += c[0] * q; g += c[1] * q; b += c[2] * q; a += q; }
    const k = (y * side + x) * 4, n = steps.length ** 2;
    if (a > 0) { data[k] = r / a; data[k + 1] = g / a; data[k + 2] = b / a; data[k + 3] = (a / n) * 255; }
  }
  return { width: side, height: side, data };
}
// A tile as systems draw them: a square with round corners and a little room around it.
const inTile = (x, y, room = 0.08, round = 0.2) => { const u = Math.abs(x - 0.5), v = Math.abs(y - 0.5), half = 0.5 - room, in0 = half - round; return u <= half && v <= half && (u <= in0 || v <= in0 || Math.hypot(u - in0, v - in0) <= round); };
const onTile = (tile, sign) => (x, y) => (inTile(x, y) ? sign(x, y) ?? tile : null);
// How far a point is from a line between two others.
const fromLine = (x, y, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
const strokes = (lines, wide, color) => (x, y) => (lines.some(([p, q]) => fromLine(x, y, p, q) <= wide / 2) ? color : null);
// Numbers that look like chance and are the same each time.
function chance(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; }; }

const WHITE = [255, 255, 255], PLUM = [150, 60, 170], BLUE = [30, 110, 240], GREEN = [40, 170, 90];
// A burst of seven rays.
const burst = (x, y) => { const u = x - 0.5, v = y - 0.5, far = Math.hypot(u, v), ray = Math.abs(Math.cos(Math.atan2(v, u) * 3.5)); return far < 0.12 + 0.24 * ray ** 3 ? PLUM : null; };
const ring = (x, y) => { const far = Math.hypot(x - 0.5, y - 0.5); return far < 0.3 && far > 0.17 ? WHITE : null; };
const thinRing = (far, wide) => (x, y) => (Math.abs(Math.hypot(x - 0.5, y - 0.5) - far) < wide / 2 ? WHITE : null);
const bar = (x, y) => (Math.abs(x - 0.5) < 0.11 && Math.abs(y - 0.5) < 0.25 ? WHITE : null);
const bottle = (x, y) => (Math.abs(y - 0.5) < 0.25 && Math.abs(x - 0.5) < (y < 0.4 ? 0.045 : 0.09) ? [210, 60, 60] : null);
const sun = (x, y) => (Math.hypot(x - 0.5, y - 0.75) < 0.34 ? WHITE : null);        // (the tile's edge cuts it)
const dial = (x, y) => { const far = Math.hypot(x - 0.5, y - 0.5); return Math.hypot(x - 0.7, y - 0.3) < 0.035 ? [220, 50, 40] : far < 0.12 ? [112, 112, 116] : far < 0.23 ? [214, 214, 218] : null; };
const lollipop = (x, y) => (Math.hypot(x - 0.5, y - 0.33) < 0.14 || (Math.abs(x - 0.5) < 0.045 && y > 0.4 && y < 0.72) ? WHITE : null), line = (x, y) => (Math.abs(y - 0.72) < 0.025 && Math.abs(x - 0.5) < 0.28 ? WHITE : null);
const letterT = strokes([[[0.3, 0.3], [0.7, 0.3]], [[0.5, 0.3], [0.5, 0.72]]], 0.13, WHITE);
// A rune of this test's own: a staff with a diamond on it and a bar across its foot, in lines a twentieth of the tile wide.
const rune = strokes([[[0.5, 0.2], [0.5, 0.8]], [[0.5, 0.22], [0.66, 0.38]], [[0.66, 0.38], [0.5, 0.54]], [[0.5, 0.54], [0.34, 0.38]], [[0.34, 0.38], [0.5, 0.22]], [[0.36, 0.7], [0.64, 0.7]]], 0.05, WHITE);
const photo = (() => {
  const next = chance(7), blobs = Array.from({ length: 9 }, () => ({ x: next(), y: next(), far: 0.1 + next() * 0.25, color: [next() * 255, next() * 255, next() * 255] }));
  return (x, y) => { const c = [120 + 100 * y, 150 + 60 * x, 200 - 120 * y]; for (const b of blobs) { const w = Math.max(0, 1 - Math.hypot(x - b.x, y - b.y) / b.far) ** 2; for (let k = 0; k < 3; k++) c[k] += (b.color[k] - c[k]) * w; } return inTile(x, y, 0) ? c : null; };
})();
const seeThrough = (picture, much) => ({ ...picture, data: picture.data.map((v, i) => (i % 4 === 3 ? v * much : v)) });
const strip = (width, height) => { const data = new Uint8ClampedArray(width * height * 4); for (let i = 0; i < width * height; i++) data.set([...(Math.floor(((i % width) / width) * 12) % 4 === 1 ? WHITE : BLUE), 255], i * 4); return { width, height, data }; };
const noise = side => { const next = chance(11), data = new Uint8ClampedArray(side * side * 4); for (let i = 0; i < data.length; i++) data[i] = next() * 256; return { width: side, height: side, data }; };

const RING = painted(256, onTile(BLUE, ring));
const ICONS = {
  burst: painted(256, (x, y) => burst(x, y)),                                     // a shape with nothing behind it
  'burst on a tile': painted(256, onTile([224, 236, 250], burst)),
  ring: RING,
  'half see-through': seeThrough(RING, 0.5),
  'a fine ring': painted(256, onTile(BLUE, thinRing(0.2, 0.01))),                 // (nothing of it is left in squares ...)
  'a finer ring': painted(256, onTile(BLUE, thinRing(0.32, 0.004))),              // (... and nothing in the picture it's looked at in)
  bar: painted(256, onTile(BLUE, bar)),                                           // (both so narrow that eyes have little room)
  bottle: painted(256, onTile([250, 250, 250], bottle)),
  'a sun at the edge': painted(256, onTile(BLUE, sun)),
  'a gray dial with a red lamp': painted(256, onTile([44, 44, 47], dial)),
  'a lollipop on a line': painted(256, onTile(GREEN, (x, y) => lollipop(x, y) ?? line(x, y))),
  letter: painted(256, onTile(GREEN, letterT)),
  rune: painted(256, onTile(BLUE, rune)),
  photo: painted(256, photo),
  'gray on gray': painted(256, onTile([226, 226, 228], strokes([[[0.3, 0.5], [0.7, 0.5]], [[0.5, 0.3], [0.5, 0.7]]], 0.16, [170, 170, 174]))),
  'white on white': painted(256, onTile([252, 252, 252], (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.22 ? [240, 240, 240] : null))),
  'one color': painted(64, () => [200, 40, 60]),
  noise: noise(96),
  small: painted(16, onTile(GREEN, ring)),
  'one pixel': { width: 1, height: 1, data: new Uint8ClampedArray([200, 40, 60, 255]) },
  large: painted(1024, onTile(PLUM, ring)),
  wide: (() => { const p = painted(128, onTile(BLUE, ring)); return { width: 128, height: 64, data: p.data.slice(0, 128 * 64 * 4) }; })(),
  'very wide': strip(2048, 32),
  'a wide line': strip(2048, 4),
  'very high': strip(32, 2048),
};
const NOTHING = {
  transparent: { width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4) },
  'a clear pixel': { width: 1, height: 1, data: new Uint8ClampedArray(4) },
  faint: painted(64, () => [0, 0, 0, 40]),
};

// A character holds: its source is one the editor keeps as it is, and its design comes out of `build` and of the check
// every made design goes through, both without a word.
function holds(character, label) {
  assert.deepEqual(Object.keys(character).sort(), ['build', 'clear', 'source', 'way'], label);
  assert.deepEqual(cleanSource(structuredClone(character.source)), character.source, `${label}: the source is clean`);
  const made = build(character.source, { name: 'Made up' });
  assert.ok(made.design && !made.problem, `${label}: ${JSON.stringify(made.problem ?? null)}`);
  assert.deepEqual(made.notes, [], label);
  const again = cleanDesign(made.design, { made: true });
  assert.deepEqual([again.design, again.notes], [made.design, []], label);
  const { front } = character.source;
  for (const part of ['eyes', 'legs', 'arms', 'hanging']) assert.ok(['none', 'added'].includes(front[part].how), `${label}: its ${part} are ready ones`);
  assert.equal(front.eyes.how, 'added', `${label}: it has eyes`);
  return made.design;
}
const lightness = hex => { const [r, g, b] = [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

test('every made-up icon gives characters whose designs pass the check', () => {
  for (const [label, picture] of Object.entries(ICONS)) {
    const got = appIconCharacters(picture, { name: label, category: 'public.app-category.utilities' });
    if (got.problem) { assert.deepEqual(got, { problem: 'empty', characters: [] }, label); continue; }
    assert.ok(got.characters.length >= 1 && got.characters.length <= 3, label);
    got.characters.forEach((one, k) => holds(one, `${label} ${k + 1}`));
    assert.deepEqual(got.characters.map(c => c.clear), got.characters.map(c => c.clear).sort((a, b) => b - a), `${label}: the best is first`);
  }
});

test('an icon with something on it gives three, each with another build', () => {
  for (const label of ['burst', 'burst on a tile', 'ring', 'a fine ring', 'a finer ring', 'bar', 'bottle', 'a sun at the edge', 'a gray dial with a red lamp', 'a lollipop on a line', 'letter', 'rune', 'photo', 'gray on gray', 'white on white', 'one color', 'large']) {
    const builds = appIconCharacters(ICONS[label], { name: label }).characters.map(c => c.build);
    assert.equal(builds.length, 3, `${label}: ${builds}`);
    assert.equal(new Set(builds).size, 3, `${label}: ${builds}`);
  }
});

test('an icon that is see-through all over gives what the opaque one gives', () => {
  const whole = appIconCharacters(ICONS.ring, { name: 'ring' });
  for (const much of [0.78, 0.5, 0.25]) assert.deepEqual(appIconCharacters(seeThrough(ICONS.ring, much), { name: 'ring' }), whole, `${much}`);
});

test('a very wide or high picture gives a long or a tall creature first', () => {
  for (const [label, build] of [['very wide', 'long'], ['a wide line', 'long'], ['very high', 'tall']]) {
    const builds = appIconCharacters(ICONS[label], { name: label }).characters.map(c => c.build);
    assert.deepEqual([builds.length, builds[0]], [3, build], label);
  }
});

test('nothing to see is said clearly', () => {
  for (const [label, picture] of Object.entries(NOTHING)) assert.deepEqual(appIconCharacters(picture, { name: label }), { problem: 'empty', characters: [] }, label);
});

test('no step fails on any of them', () => {
  for (const [label, picture] of Object.entries(ICONS)) {
    const seen = lookAt(picture), faults = []; if (!seen) continue;
    charactersFrom(seen, { name: label, failed: error => faults.push(error.stack) });
    assert.deepEqual(faults, [], label);
  }
});

test('a way that fails takes nothing from the others, and a fault is not called "empty"', () => {
  const seen = lookAt(ICONS.ring), ways = list => list.map(c => c.way), whole = ways(charactersFrom(seen, { hint: { first: 'tile' } }));
  assert.equal(whole[0], 'tile');
  // (the bands of the ground are only looked at for the tile, the sign for all but the creatures of the icon's colors)
  for (const [part, left] of [['under', whole.slice(1)], ['sign', ['build', 'build', 'build']]]) {
    const faults = [], broken = Object.defineProperty({ ...seen }, part, { get() { throw new Error(part); } });
    assert.deepEqual(ways(charactersFrom(broken, { hint: { first: 'tile' }, failed: error => faults.push(error.message) })), left);
    assert.deepEqual([...new Set(faults)], [part]);
  }
  // A picture that goes away after it was checked.
  const { width, height, data } = ICONS.ring, goes = () => { let reads = 0; return { width, height, get data() { return ++reads > 2 ? null : data; } }; }, told = [];
  assert.deepEqual(appIconCharacters(goes()), { problem: 'failed', characters: [] });
  assert.deepEqual(appIconCharacters(goes(), { failed: error => told.push(error) }), { problem: 'failed', characters: [] });
  assert.equal(told.length, 1); assert.ok(told[0] instanceof Error);
  // Nothing to tell of where nothing went wrong.
  assert.equal(appIconCharacters(ICONS.ring, { failed: error => told.push(error) }).characters.length, 3);
  assert.equal(told.length, 1);
});

test('the same icon gives the same three, and the name is part of it', () => {
  for (const label of ['burst', 'rune', 'photo', 'noise']) {
    const once = JSON.stringify(appIconCharacters(ICONS[label], { name: label, category: 'games' })), again = JSON.stringify(appIconCharacters(ICONS[label], { name: label, category: 'games' }));
    assert.equal(once, again, label);
  }
  const copy = { ...ICONS.ring, data: new Uint8Array(ICONS.ring.data) };
  assert.deepEqual(appIconCharacters(copy, { name: 'ring' }), appIconCharacters(ICONS.ring, { name: 'ring' }));
  // Two apps with much the same icon needn't look alike: the name picks the build of the small creature with the sign.
  const ofNames = ['Notes', 'Mail', 'Paper', 'Lamp', 'Kite'].map(name => appIconCharacters(ICONS.ring, { name }).characters.map(c => c.build).join());
  assert.ok(new Set(ofNames).size > 1, ofNames.join(' / '));
});

test('a hint shows its way first, by the app\'s name with and without "Microsoft"', () => {
  const first = name => appIconCharacters(ICONS.ring, { name }).characters[0];
  assert.deepEqual(['Ring', 'Terminal'].map(name => first(name).way), ['sign', 'tile']);
  for (const name of ['Excel', 'Word', 'PowerPoint']) {
    assert.equal(first(name).way, 'letter', name);
    assert.deepEqual(first(`Microsoft ${name}`), first(name), name);
  }
});

test('a sign that runs into the edge is no body: the tile comes first', () => {
  const [first] = appIconCharacters(ICONS['a sun at the edge'], { name: 'sun' }).characters;
  assert.equal(first.way, 'tile');
});

test('the one strong color of a gray icon is on its creature', () => {
  const creature = appIconCharacters(ICONS['a gray dial with a red lamp'], { name: 'dial' }).characters.find(c => c.way === 'build'), { colors } = creature.source;
  const red = Object.values(colors).filter(color => { const [r, g, b] = hexToRgb(color); return r > 150 && Math.max(g, b) < 100; });
  assert.ok(red.length, JSON.stringify(colors));
});

test('the line a sign stands on is not part of it', () => {
  const wide = row => row.replaceAll('.', '').length, { art } = appIconCharacters(ICONS['a lollipop on a line'], { name: 'lollipop' }).characters.find(c => c.way === 'sign').source.front;
  assert.ok(wide(art.at(-1)) < Math.max(...art.map(wide)) / 2, art.join('\n'));
});

test('the sign is the body where it can be: a shape, a thin rune drawn anew in lines two squares wide', () => {
  const [shape] = appIconCharacters(ICONS.burst, { name: 'burst' }).characters, [lines] = appIconCharacters(ICONS.rune, { name: 'rune' }).characters;
  assert.equal(shape.way, 'sign');
  assert.deepEqual([lines.way, lines.build.slice(0, 5)], ['sign', 'lines']);
  // (the rune's loop is still open in the middle, and no line is one square thin)
  const art = lines.source.front.art, on = (c, r) => (art[r]?.[c] ?? '.') !== '.';
  assert.ok(art.some((row, r) => [...row].some((ch, c) => ch === '.' && on(c - 1, r) && on(c + 1, r) && on(c, r - 1) && on(c, r + 1)) || /[^.]\.{1,4}[^.]/.test(row)), art.join('\n'));
  for (let r = 0; r < art.length; r++) for (let c = 0; c < art[0].length; c++) if (on(c, r)) assert.ok([[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dy]) => on(c + dx, r + dy) && on(c + dx + 1, r + dy) && on(c + dx, r + dy + 1) && on(c + dx + 1, r + dy + 1)), `${c}, ${r}\n${art.join('\n')}`);
});

test('a sign four squares wide is a body, too, and has its eyes', () => {
  for (const label of ['bar', 'bottle']) {
    const body = appIconCharacters(ICONS[label], { name: label }).characters.find(c => c.build.startsWith('sign-'));
    assert.ok(body?.source.front.art[0].length <= 5, label);
    holds(body, label);
  }
});

test('never a white blob on a white page: a pale icon gives bodies that hold their outline', () => {
  for (const label of ['gray on gray', 'white on white']) for (const [k, one] of appIconCharacters(ICONS[label], { name: label }).characters.entries()) {
    const { art } = one.source.front, colors = one.source.colors; let all = 0, light = 0;
    for (const row of art) for (const ch of row) if (ch !== '.') { all++; if (lightness(colors[ch]) > 0.72) light++; }
    assert.ok(light <= all * 0.7, `${label} ${k + 1}: ${light} of ${all} squares are pale`);
  }
});

test('every body has two tones', () => {
  for (const label of ['burst', 'ring', 'letter', 'one color']) for (const [k, one] of appIconCharacters(ICONS[label], { name: label }).characters.entries()) {
    assert.ok(new Set(one.source.front.art.join('').replaceAll('.', '')).size >= 2, `${label} ${k + 1}\n${one.source.front.art.join('\n')}`);
  }
});

test('its moves come from the category, and are all moves a made companion can have', () => {
  for (const category of [...Object.keys(MOVES), 'public.app-category.action-games', 'no such thing', null, undefined]) {
    for (const [as, picked] of Object.entries(movesFor(category))) for (const move of [picked].flat()) assert.ok(MADE_MOVES[move]?.as.includes(as), `${category}: ${as} ${move}`);
  }
  const play = appIconCharacters(ICONS.burst, { name: 'burst', category: 'public.app-category.puzzle-games' }).characters[0].source.picks, plain = appIconCharacters(ICONS.burst, { name: 'burst' }).characters[0].source.picks;
  assert.equal(play.hop, 'bounce');
  assert.notDeepEqual(play, plain);
  assert.ok(plain.idle.includes('redbadge'));
  for (const one of appIconCharacters(ICONS.burst, { name: 'burst', category: 'games' }).characters) holds(one, 'a game');
});

test('builds to avoid: a creature takes another one, the sign and the tile come behind one that is about as clear', () => {
  const builds = (label, avoid) => appIconCharacters(ICONS[label], { name: label, avoid }).characters.map(c => c.build);
  // (a creature of the icon's colors, and one with the sign on its front)
  for (const label of ['white on white', 'bottle']) {
    const [first] = builds(label), next = builds(label, [first]);
    assert.ok(!next.includes(first) && next.length === 3, `${label}: ${first}, then ${next}`);
  }
  // (the sign and the tile, with another about as clear)
  for (const [label, is] of [['bar', /^sign-/], ['one color', /^tile$/]]) {
    const [first, second] = builds(label), next = builds(label, [first]);
    assert.match(first, is, label);
    assert.ok(next[0] === second && next.includes(first), `${label}: ${first}, then ${next}`);
  }
  // (and where they are much clearer than any other)
  for (const label of ['large', 'photo']) assert.equal(builds(label, [builds(label)[0]])[0], builds(label)[0], label);
  // (and with nothing left to choose from, the three are still three)
  for (const label of ['one color', 'white on white', 'gray on gray', 'ring']) {
    const builds = appIconCharacters(ICONS[label], { name: label, avoid: ['eared', 'spiky', 'tall', 'long', 'tile', 'head', 'four'] }).characters.map(c => c.build);
    assert.equal(new Set(builds).size, 3, `${label}: ${builds}`);
  }
});

test('an icon takes at most 400 ms, on a shared computer a second', () => {
  // (the time the processor worked on it, the least of up to five runs: waiting on a busy machine isn't the function's time. A shared computer is slower by itself, too.)
  const most = process.env.CI ? 1000 : 400;
  for (const [label, picture] of Object.entries(ICONS)) {
    let least = Infinity;
    for (let k = 0; k < 5 && (k < 2 || least > most); k++) { const from = process.cpuUsage(); appIconCharacters(picture, { name: label }); least = Math.min(least, process.cpuUsage(from).user / 1000); }
    assert.ok(least <= most, `${label}: ${Math.round(least)} ms`);
  }
});

test('broken input throws nothing', () => {
  const good = ICONS.ring, broken = { problem: 'broken', characters: [] };
  const pictures = [undefined, null, 0, 'icon', [], {}, { width: 8, height: 8 }, { width: 8, height: 8, data: null }, { width: 8, height: 8, data: Array(256).fill(255) }, { width: 8, height: 8, data: new Uint8ClampedArray(12) },
    { width: 0, height: 0, data: new Uint8ClampedArray(0) }, { width: -4, height: 4, data: new Uint8ClampedArray(64) }, { width: 2.5, height: 2, data: new Uint8ClampedArray(64) }, { width: NaN, height: 2, data: new Uint8ClampedArray(64) },
    { width: '8', height: 8, data: new Uint8ClampedArray(256) }, { width: 100000, height: 100000, data: new Uint8ClampedArray(4) }, { width: 5000, height: 1, data: new Uint8ClampedArray(20000) }, { width: 8, height: 8, data: new Float32Array(256) }];
  for (const picture of pictures) assert.deepEqual(appIconCharacters(picture, { name: 'x' }), broken, JSON.stringify(picture)?.slice(0, 60));
  const options = [undefined, null, 5, 'name', [], { name: null }, { name: 7 }, { name: {} }, { name: '' }, { name: 'x'.repeat(100000) }, { name: '__proto__' }, { name: 'constructor' }, { name: 'toString' }, { name: { toString() { throw new Error('no'); } } },
    { category: 7 }, { category: {} }, { category: '__proto__' }, { category: 'constructor' }, { avoid: 'eared' }, { avoid: [null, 3, {}, 'eared', 'spiky', 'tall', 'long', 'tile', 'head', 'four'] }, { avoid: { length: 3 } }, { name: 'ring', extra: true }];
  for (const option of options) {
    const got = appIconCharacters(good, option);
    assert.ok(got.characters.length >= 1, JSON.stringify(option)?.slice(0, 60));
    got.characters.forEach((one, k) => holds(one, `${JSON.stringify(option)?.slice(0, 60)} ${k + 1}`));
  }
  assert.deepEqual(appIconCharacters(), broken);
  // (more bytes than the picture needs, as a canvas of another size would give: the first ones count)
  assert.ok(appIconCharacters({ width: 32, height: 32, data: ICONS.ring.data }, { name: 'ring' }).characters.length <= 3);
});

test('the picture is not changed', () => {
  const before = ICONS.letter.data.slice();
  appIconCharacters(ICONS.letter, { name: 'letter' });
  assert.deepEqual(ICONS.letter.data, before);
});

test('the hints stay few: at most ten, words and numbers only', () => {
  assert.ok(Object.keys(HINTS).length <= 10);
  for (const hint of Object.values(HINTS)) for (const value of Object.values(hint)) assert.ok(['string', 'number', 'boolean'].includes(typeof value) && String(value).length <= 8);
});
