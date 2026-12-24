// Which color a painted square has, against a model of the rules written without looking at the engine; what the check lets
// in. The parts have their own tests in ink.test.mjs, whole moves in ink-moves.test.mjs.
import './lib/pretend-stage.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { coat } from '../engine/abilities/paintover.js';
import { canTurn, lookIn } from '../engine/abilities/seasons.js';
import { useClock } from '../engine/clock.js';
import { cleanDesign } from '../engine/design-check.js';
import { blit, colorOf, mirror, shift } from '../engine/pixels.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { squareColor } from '../engine/drawings.js';
import { evilLook, lookFor } from '../engine/skins.js';

const key = 'my-000000000001', other = 'my-000000000002';
const views = [['front', 1], ['front', -1], ['side', 1], ['side', -1]];
const pose = (design, view, face) => ({
  armL: 'none', armR: 'none', legs: 'stand', eyes: 'center',
  outfit: { body: 'none', head: 'none' }, ...shapesOf(design)[view === 'side' ? 'side' : 'normal'], view, face,
});
const rgb = n => '#' + n.toString(16).padStart(6, '0');
const hex = color => color?.toLowerCase();
const cells = rows => rows.flatMap((line, r) => [...line].flatMap((letter, c) => letter === '.' ? [] : [[c, r, letter]]));

// 2.2: an overlay answers for its own tags. A temporary letter change loses
// the ink but the drawing still has a grid. Apply opacity to the answer once.
function expected(body, skin, letter, ink, replacement, overlay) {
  const tag = replacement ?? letter;
  const covers = Object.hasOwn(overlay?.colors ?? {}, tag);
  const color = covers ? overlay.colors[tag]
    : (replacement === undefined && skin.ink.colors[ink]) ||
      skin.colors[tag] || (ink === undefined && skin.ink.plain[tag]) || body.palette[tag];
  const opacity = (covers ? overlay.opacity : skin.opacity ?? body.opacity)?.[tag] ?? 1;
  return hex(color) + (opacity === 1 ? '' : Math.round(opacity * 255).toString(16).padStart(2, '0'));
}

let seed = 0x7e1a2026;
const roll = n => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;
const keys = letters => Object.fromEntries([...letters].map(letter => [letter, rgb(roll(0x1000000))]));
const randomRow = w => Array.from({ length: w }, () => 'W.KFSPBQ'[roll(251) % 8]).join('');
function drawing(w, h, first) {
  return [first + randomRow(w - first.length), ...Array.from({ length: h - 1 }, () => randomRow(w))];
}
function pictures(w, h) {
  return {
    art: drawing(w, h, 'W.KFSPBQ'),
    variants: { wave: { art: drawing(w, h, 'B.KFSPB.') }, shy: { art: drawing(w, h, 'WPKFSPBQ') } },
    sized: { [`${w + 2}x${h + 1}`]: { art: drawing(w + 2, h + 1, 'QWKFSPBW') } },
  };
}
function drawings(body) {
  return Object.fromEntries([['front', body], ['side', body.side], ['left', body.side?.left]]
    .filter(([, part]) => part).flatMap(([view, part]) => [
      [view, part.art],
      ...Object.entries(part.variants ?? {}).map(([name, v]) => [view + '.' + name, v.art]),
      ...Object.entries(part.sized ?? {}).map(([size, v]) => [view + '@' + size, v.art]),
    ]).filter(([, art]) => art));
}
function specimen(i) {
  const w = 8 + 2 * roll(3), h = 2 + roll(4);
  const side = () => ({ ...pictures(w, h), eyes: [[2, 0]] });
  const paper = () => ({ ...pictures(w, h), side: { ...side(), ...(i % 3 && { left: pictures(w, h) }) } });
  const body = { kind: 'art', ...paper(), palette: keys('WKFSPBQXY'), opacity: { W: 0.5, X: 0.6 },
    eyes: { style: 'none', at: [[2, 0]], closed: { K: 'X' } },
    arms: { style: 'none' }, legs: { style: 'none', length: 0 },
    cycle: { variants: ['', 'wave'], every: 100, under: ['shy'] },
    // One possible flicker frame makes the expected replacement independent of RNG.
    flicker: { every: 100, frames: [{ F: 'Y' }] },
  };
  const skinFor = (art, second) => ({
    label: second ? 'Second' : 'First', colors: keys('KXYS'), ...(second && { opacity: { K: 0.8, B: 0.4 } }),
    ink: { colors: keys('abc'), plain: keys('WPKS'),
      drawings: Object.fromEntries(Object.entries(drawings(art)).filter(([name]) => name !== 'side.shy')
        .map(([name, rows]) => [name, rows.map((line, r) => [...line].map((letter, c) =>
          letter === '.' ? '.' : r === 0 ? (c === 0 && name.endsWith('.shy') ? 'c' : 'abba..a.'[c] ?? 'b')
            : 'abc.'[roll(7) % 4]).join(''))])) },
  });
  const replacement = i % 2 ? paper() : body;
  const second = skinFor(replacement, true);
  if (replacement !== body) second.body = replacement;
  return { id: 'outside-' + i, name: 'Outside', body, evil: { colors: keys('KP') },
    skins: { [key]: skinFor(body, false), [other]: second } };
}

function compare(actual, wanted, where) {
  assert.equal(actual.length, wanted.length, where + ' square count');
  for (const [i, square] of actual.entries()) {
    if (square.some((value, j) => value !== wanted[i][j])) assert.deepEqual(square, wanted[i], where + ' square ' + i);
  }
}
const specimens = Array.from({ length: 24 }, (_, i) => specimen(i));
for (const mode of ['standing', 'under', 'sized', 'shut', 'swap', 'evil', 'coat below', 'coat above', 'copies', 'direct', 'direct evil']) {
  test('seeded squares: ' + mode, () => {
    useClock({ now: () => 0, later() {} });
    try {
      const direct = mode.startsWith('direct'), evil = mode.endsWith('evil');
      // Exercise sized drawings without requiring precedence between a size and a cycle frame.
      const designs = mode === 'sized' ? specimens.map(d => ({ ...d, body: { ...d.body, cycle: undefined } })) : specimens;
      for (const design of designs) for (const skinKey of [key, other]) {
        const skin = design.skins[skinKey], body = skin.body ? { ...design.body, ...skin.body } : design.body;
        const art = drawings(body), own = lookFor(design, skinKey), draw = own.design ?? design;
        const me = { design, look: own, evil, shape: shapesOf(draw).normal };
        const top = evil ? design.evil : mode === 'coat above' ? { colors: { B: '#654321' } } : undefined;
        if (mode === 'evil') me.look = evilLook(design, own);
        if (mode === 'coat below') {
          me.look = lookFor(design, 'original');
          coat(me, skinKey, 1000, own).progress = 1;
        }
        if (mode === 'coat above') coat(me, 'partial', 1000, {
          has: tag => tag === '@B', color: () => top.colors.B,
        }).progress = 1;
        for (const [view, face] of views) for (const variant of mode === 'sized' ? [''] : ['', 'wave', 'shy']) {
          const p = { ...pose(draw, view, face), variant };
          const profile = view === 'side' && face < 0 && art.left ? 'left' : view;
          if (mode === 'sized') { p.bw += 2; p.bh++; }
          if (mode === 'shut') p.eyes = 'sleep';
          if (mode === 'swap') p.swap = { S: 'X' };
          for (const now of [1, 101]) {
            const step = profile + (now < 100 ? '' : '.wave');
            const picture = mode === 'sized' ? `${profile}@${p.bw}x${p.bh}` : variant ? profile + '.' + variant : step;
            const where = `${design.id} ${skinKey} ${view}/${face} ${picture} at ${now}`;
            const changing = variant === 'shy' && !direct;
            const wanted = art[picture].flatMap((line, r) => [...line].flatMap((_, c) => {
              const from = changing && art[profile][r][c] !== art[profile + '.wave'][r][c] ? step : picture;
              const letter = art[from][r][c], ink = skin.ink.drawings[from]?.[r][c];
              if (letter === '.') return [];
              const swap = direct ? undefined : ({ F: 'Y', ...(mode === 'shut' && { K: 'X' }), ...p.swap })[letter];
              const col = c - p.bw / 2, row = r - p.bh;
              const x = view === 'side' && face < 0 ? -1 - col : col;
              const color = expected(body, skin, letter, ink, swap, top);
              if (direct) assert.equal(hex(squareColor(me, picture, c, r, now)), color, where + ` source ${c},${r} @${letter} ink=${ink}`);
              return [[x, row, '@' + (swap ?? letter), color]];
            }));
            if (direct || (mode === 'under' && !changing) || (mode === 'standing' && changing)) continue;
            const px = buildCompanion(draw, p, now).px;
            const colored = squares => squares.map(([x, y, tag, ink]) => [x, y, tag, hex(colorOf(tag, x, y, now, me.look, ink))]);
            const order = (a, b) => a[1] - b[1] || a[0] - b[0];
            compare(colored(px).sort(order), wanted.sort(order), where);
            if (mode === 'copies') {
              const copied = shift(mirror(px), 3, -2), drawn = [];
              const ctx = { fillRect(x, y) { drawn.push([x, y, hex(this.fillStyle)]); } };
              blit(copied, 0, 0, 1, now, me.look, null, ctx);
              compare(drawn.sort(order), wanted.map(([x, y, , color]) => [2 - x, y - 2, color]).sort(order), where + ' copy');
            }
          }
        }
      }
    } finally { useClock(null); }
  });
}
test('winter changes the palette under paint and chosen letter colors', () => {
  const body = { kind: 'art', art: ['WW', 'PQ'], eyes: { style: 'none' }, palette: { W: '#111111', P: '#222222', Q: '#333333' } };
  const skin = { label: 'Paint', colors: { P: '#abcdef' },
    ink: { colors: { a: '#fedcba' }, drawings: { front: ['a.', '..'] }, plain: {} } };
  const design = { body, winter: { colors: { W: '#444444', P: '#555555', Q: '#666666' } }, skins: { [key]: skin } };
  const me = { design, look: lookFor(design, key), evil: false };
  assert.equal(canTurn(me), true);
  me.look = lookIn(me, 'winter');
  assert.deepEqual(cells(body.art).map(([c, r]) => hex(squareColor(me, 'front', c, r, 1))),
    ['#fedcba', '#444444', '#abcdef', '#666666']);
  const fixed = { ...design, skins: { [key]: { ...skin, season: 'spring' } } };
  assert.equal(canTurn({ design: fixed, look: lookFor(fixed, key) }), false);
});
const read = path => JSON.parse(readFileSync(new URL('../companions/' + path, import.meta.url), 'utf8'));
for (const id of read('index.json')) test(id + ': standing colors survive empty and same-color ink', () => {
  const design = read(id + '/design.json'), original = lookFor(design, 'original'), body = design.body;
  const ink = { colors: {}, plain: {}, drawings: {} };
  for (const [name, rows] of Object.entries(drawings(body))) ink.drawings[name] = rows.map(row => '.'.repeat(row.length));
  design.skins = { ...design.skins, [key]: { label: 'Empty', ink: structuredClone(ink) }, [other]: { label: 'Same color', ink } };
  // Clawd has no square drawing to paint.
  if (body.art) {
    const me = { design, look: original, evil: false };
    const first = 'front.' + body.cycle?.variants[0], picture = ink.drawings[first] ? first : 'front';
    const candidates = cells(drawings(body)[picture]).map(([c, r, tag]) => [c, r, tag, squareColor(me, picture, c, r, 1)])
      .filter(([, , tag]) => !body.flicker?.frames.some(frame => frame[tag]));
    const same = candidates.find(([, , , color]) => /^#[0-9a-f]{6}$/i.test(color))
      ?? candidates.find(([, , tag, color]) => /^#[0-9a-f]{8}$/i.test(color) && body.opacity?.[tag] < 1);
    assert.ok(same, id + ' needs one square with a paintable color');
    const [c, r, , color] = same;
    ink.colors.a = color.slice(0, 7); // Dusk's own letter opacity makes the paint translucent again.
    const grid = ink.drawings[picture];
    grid[r] = grid[r].slice(0, c) + 'a' + grid[r].slice(c + 1);
  }
  const looks = [key, other].map(name => lookFor(design, name));
  const frames = animation => (animation?.variants ?? animation?.frames ?? []).map((_, i) => i * animation.every + 1);
  const times = [...new Set([1, ...frames(body.cycle), ...frames(body.flicker)])];
  let sawPaint = false;
  for (const [view, face] of views) {
    const profile = view === 'side' ? body.side : body;
    const variants = new Set(['', ...Object.keys(body.variants ?? {}), ...Object.keys(profile?.variants ?? {}),
      ...(view === 'side' && face < 0 ? Object.keys(profile?.left?.variants ?? {}) : [])]);
    for (const variant of variants) for (const now of times) {
      const art = (view === 'side' && face < 0 && profile?.left ? profile.left : profile)?.variants?.[variant]?.art;
      const p = { ...pose(design, view, face), variant, ...(art && { bw: art[0].length, bh: art.length }) };
      const poses = now === 1 && (body.overHat || body.neck || profile?.neck)
        ? [p, { ...p, nod: 0.5, outfit: { ...p.outfit, head: 'tophat' } }] : [p];
      for (const frame of poses) {
        const colors = look => buildCompanion(look.design ?? design, frame, now).px.map(([x, y, tag, letter]) => {
          sawPaint ||= look === looks[1] && letter === 'a';
          return [x, y, hex(colorOf(tag, x, y, now, look, letter))];
        });
        const wanted = colors(original);
        for (const look of looks) compare(colors(look), wanted, `${id} ${view}/${face} ${variant} at ${now}, ${look.key}, hat ${frame.outfit.head}`);
      }
    }
  }
  if (body.art) assert.ok(sawPaint, id + ' shows the square that was painted');
});

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÀÁ';
const valid = (letters = 'ABÁ') => ({ name: 'Ink check', body: { kind: 'art', art: ['WW.', 'WWW'], palette: { W: '#123456' } },
  skins: { [key]: { label: 'Paint', ink: { colors: Object.fromEntries([...letters].map((letter, i) => [letter, rgb(i)])),
  drawings: { front: ['A..', '.Á.'] }, plain: { W: '#fedcba' } } } } });
test('cleanDesign keeps sound ink and leaves its input alone', () => {
  const input = valid(alphabet), before = structuredClone(input);
  assert.deepEqual(cleanDesign(input).design.skins[key].ink, before.skins[key].ink);
  assert.deepEqual(input, before);
});
const ownKey = (object, name, value) => Object.defineProperty(object, name, { value, enumerable: true });
const replaceKey = (object, from, to) => { ownKey(object, to, object[from]); delete object[from]; };
const invalid = {
  'short row': ink => { ink.drawings.front[0] = 'A.'; },
  'extra row': ink => { ink.drawings.front.push('...'); },
  'unknown drawing': ink => replaceKey(ink.drawings, 'front', 'front.missing'),
  'paint on empty square': ink => { ink.drawings.front[0] = 'A.A'; },
  'unknown ink letter': ink => { ink.drawings.front[0] = 'Â..'; },
  '65 colors': ink => { ink.colors.Â = '#778899'; },
  'non-solid ink': ink => { ink.colors.A = '#77889980'; },
  'non-solid plain color': ink => { ink.plain.W = '#77889980'; },
  'skin key without my-': (_, skins) => replaceKey(skins, key, 'ordinary'),
};
for (const name of ['__proto__', 'constructor']) {
  invalid[name + ' drawing key'] = ink => replaceKey(ink.drawings, 'front', name);
  invalid[name + ' ink letter'] = ink => replaceKey(ink.colors, 'B', name);
  invalid[name + ' plain letter'] = ink => replaceKey(ink.plain, 'W', name);
  invalid[name + ' skin key'] = (_, skins) => replaceKey(skins, key, name);
}
for (const [name, change] of Object.entries(invalid)) test('cleanDesign keeps no paint with ' + name + ', and says so', () => {
  const input = valid(name === '65 colors' ? alphabet : undefined);
  change(input.skins[key].ink, input.skins);
  const before = structuredClone(input), { design, notes } = cleanDesign(input);
  assert.deepEqual(input, before);
  assert.deepEqual(Object.values(design.skins ?? {}).filter(skin => skin.ink), []);
  assert.ok(notes.length);
});
