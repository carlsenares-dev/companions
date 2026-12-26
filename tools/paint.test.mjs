// What a person chose to take a picked color, and what not (the setting `paint`): engine/paint.js, engine/skins.js,
// engine/settings.js.
//   node --test tools/paint.test.mjs
// SKINS=2000: with that many skins made up by chance, not a few (on GitHub).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { design, startLive } from './live-runtime.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { testDesign } from './skin/test-design.mjs';
import { randomSkin } from './skin/random-skins.mjs';
import { build } from '../maker/plans/player.js';
import { normalize, readSkin } from '../maker/skin/index.js';
import { applyPlan } from '../engine/plans.js';
import { apart } from '../engine/color.js';
import { choose, namesOf } from '../engine/paint.js';
import { checkPaint } from '../engine/settings.js';
import { colorGroups } from '../ui/colorgroups.js';
import { SKINS, choicesOf, evilLook, lookFor, skinsFor, usualIn } from '../engine/skins.js';
import { createStore } from '../desktop/app/store.js';
import { eyeSquares } from './lib/eye-squares.mjs';

const MANY = Number(process.env.SKINS ?? 40), COLORS = Object.keys(SKINS).filter(key => SKINS[key].color);
const ours = JSON.parse(fs.readFileSync(new URL('../companions/index.json', import.meta.url), 'utf8')).map(design);
const skin = (picture, choices) => applyPlan({ id: 'skin', name: 'Skin', group: 'Yours', ...build(readSkin(normalize(picture), choices)).design });
const gardener = choices => skin(TEST_SKINS.gardener.draw(), choices);
// Two arms that differ, or one: in one color each, thin, or drawn in letters of the palette. Their body is green, the left
// arm red with a white hand, the right one blue with a yellow hand, shorter and further down.
const LEFT = { row: 1, width: 2, length: 4, sleeve: 3, color: '#C03A2E', hand: '#F4F1E8' }, RIGHT = { row: 2, length: 3, sleeve: 2, color: '#2E5AC0', hand: '#F0C030' }, SIDE = { art: Array(6).fill('BBBBBB'), eyes: [], armRow: 1, armCol: 2 };
const armed = (arms, more = {}, rest = {}) => ({ id: 'armed', name: 'Armed', body: { kind: 'art', art: Array(6).fill('BBBBBBBB'), palette: { B: '#3E8E5A' }, eyes: { style: 'none', at: [] }, arms: { style: 'block', ...LEFT, ...arms }, legs: { cols: [], art: [] }, side: SIDE, ...more }, ...rest });
const THIN = { style: undefined, width: undefined, length: undefined, sleeve: undefined, hand: undefined }, DRAWN = { color: undefined, hand: undefined, art: ['rr', 'rr', 'rr', 'ww'], artR: ['ss', 'ss', 'yy'] }, INK = { palette: { B: '#3E8E5A', r: LEFT.color, w: LEFT.hand, s: RIGHT.color, y: RIGHT.hand } };
const ARMED = { two: armed({ right: RIGHT }), thin: armed({ ...THIN, right: { row: 3, color: RIGHT.color } }), drawn: armed({ ...DRAWN, right: { row: 2, length: 3 } }, INK), alike: armed({ right: { row: 3, length: 2, sleeve: 1 } }), left: armed({ only: 'left', right: RIGHT }), right: armed({ only: 'right' }) };
const ROLES = ['', '^', '_', '~', '+'], MOMENTS = [0, 900, 2300];
// Everything a letter can look like: each role, on two squares, at some moments.
const seen = (look, letter) => ROLES.flatMap(role => MOMENTS.flatMap(now => [[1, 2], [6, 9]].map(([c, r]) => look.color(`@${role}${letter}`, c, r, now)))).join();
const namesIn = d => new Map(choicesOf(d).names);
// The choice after one click: these names on or off, from what is chosen now.
function click(d, paint, names, on) { return choose(choicesOf(d).names, paint, usualIn(d), new Set(names), on); }
const headOf = (d, hex) => [...namesIn(d).values()].filter(name => name === `head#${hex}`);
const HAIR = ['head#B4441F', 'head#96340F'];

test('nothing chosen changes no look of any companion, in any color', () => {
  let looks = 0;
  for (const d of [...ours, ...Object.keys(TEST_SKINS).map(testDesign), ...Object.values(ARMED)]) for (const key of skinsFor(d)) {
    looks++;
    for (const nothing of [null, {}]) assert.equal(lookFor(d, key, nothing), lookFor(d, key), `${d.id} ${key}`);
    // Every color by its name, chosen just as its design has it: all of it is as without.
    if (!SKINS[key]?.color) continue;
    const { names, keep, colors } = choicesOf(d), same = lookFor(d, key, Object.fromEntries([...names].map(([ch, name], i) => [name, keep.has(ch) || i % 2 ? null : true])));
    for (const ch of Object.keys(colors)) assert.equal(seen(same, ch), seen(lookFor(d, key), ch), `${d.id} ${key} ${ch}`);
    for (const part of ['eye', 'closed', 'main', 'eyes']) assert.deepEqual(same[part], lookFor(d, key)[part], `${d.id} ${key} ${part}`);
  }
  assert.ok(looks > 1500, `${looks} looks`);
});

test('a click changes only what was clicked, and what stays is as in its original look, in every color', () => {
  for (const d of [...ours, ...Object.keys(TEST_SKINS).map(testDesign), ...Object.values(ARMED)]) for (const key of ['white', 'gold', 'aurora'].filter(key => skinsFor(d).includes(key))) {
    const { names, main } = choicesOf(d), all = [...new Set(names.values())];
    let look = lookFor(d, key), paint = {};
    for (const name of all.filter((_, i) => i % Math.ceil(all.length / 4) === 0)) {
      if (name === names.get(main)) continue;
      const on = [...names].some(([ch, its]) => its === name && look.keep.has(ch)), next = lookFor(d, key, paint = click(d, paint, [name], on));
      for (const [ch, its] of names) {
        if (its !== name) assert.equal(seen(next, ch), seen(look, ch), `${d.id} ${key}: ${its} after a click on ${name}`);
        else if (!on && !lookFor(d, key).keep.has(ch)) assert.equal(seen(next, ch), seen(lookFor(d), ch), `${d.id} ${key}: ${name} stays`);
        assert.equal(next.keep.has(ch), its === name ? !on : look.keep.has(ch));
      }
      look = next;
    }
  }
});

test('a click on its main color moves the others\' shades once, and then none of them moves another again', () => {
  const d = gardener(), names = namesIn(d), { main } = choicesOf(d), jacket = names.get(main), at = name => [...names].find(([, its]) => its === name)[0];
  const only = click(d, {}, [jacket], false), off = lookFor(d, 'red', only);
  assert.equal(off.color(`@${main}`, 0, 0, 0), '#4E9B47');
  // Each part around a color of its own then: hair in the picked color itself, not a shade beside the jacket's.
  const hair = lookFor(d, 'red', click(d, only, HAIR, true));
  assert.equal(hair.color(`@${at(HAIR[0])}`, 0, 0, 0), lookFor(d, 'red').skinColor);
  for (const [ch, name] of names) if (!HAIR.includes(name)) assert.equal(seen(hair, ch), seen(off, ch), name);
  // Its parachute still matches the color that was picked.
  assert.equal(off.whole, lookFor(d, 'red'));
  assert.equal(hair.whole, lookFor(d, 'red'));
  assert.equal(lookFor(d, 'red', click(d, {}, HAIR, true)).whole, null);
});

// Santa's gold is gold all over, though his coat and his face stay as they are in every other color.
test('what its design has another color for in one of the skins can stay as it is there, too', () => {
  let tried = 0;
  for (const d of ours) for (const key of skinsFor(d).filter(key => SKINS[key]?.color && d.skins?.[key]?.colors)) {
    const { names, keep, colors } = choicesOf(d), own = d.skins[key].colors, usual = lookFor(d, key);
    for (const [ch, name] of names) if (keep.has(ch) && own[ch]) {
      tried++;
      assert.ok(!usual.keep.has(ch), `${d.id} ${key} ${ch}: it takes the color there`);
      const off = click(d, {}, [name], false), look = lookFor(d, key, off);
      // (As see-through as it is: Marigold's bowl.)
      const its = lookFor(d, 'original').color(`@${ch}`, 1, 2, 0);
      assert.equal(its.slice(0, 7), colors[ch].slice(0, 7), `${d.id} ${ch}`);
      assert.equal(look.color(`@${ch}`, 1, 2, 0), its, `${d.id} ${key} ${ch}`);
      assert.ok(look.keep.has(ch));
      // In another skin it stays, too, as it did.
      if (!d.skins.blue) assert.equal(lookFor(d, 'blue', off).color(`@${ch}`, 1, 2, 0), its, `${d.id} ${key} ${ch}, in blue`);
    }
  }
  assert.ok(tried > 100, `${tried} tried`);
});

// Santa's face takes gold in part, as designed. Clicked in gold so that all of it does, all of it is red in red.
test('what was clicked in one color holds in all the others, and what was not is as before', () => {
  let tried = 0;
  for (const d of ours) {
    const { names, colors, main } = choicesOf(d), shared = skinsFor(d).filter(key => SKINS[key]?.color), { groups } = colorGroups(d);
    for (const key of shared.filter(key => key === 'red' || d.skins?.[key]?.colors)) for (const g of groups) {
      // (As on its page: a part that takes the color, all of it, is switched off, and any other on.)
      const its = [...g.letters, ...g.hidden], on = g.letters.some(ch => lookFor(d, key).keep.has(ch)), paint = click(d, {}, its.map(ch => names.get(ch)), on);
      for (const other of shared) {
        const look = lookFor(d, other, paint), usual = lookFor(d, other);
        tried++;
        for (const [ch] of names) {
          if (its.includes(ch)) assert.equal(look.keep.has(ch), !on, `${d.id}: ${ch}, switched ${on ? 'on' : 'off'} in ${key}, in ${other}`);
          else assert.equal(look.keep.has(ch), usual.keep.has(ch), `${d.id}: ${ch}, not clicked in ${key}, in ${other}`);
          if (its.includes(ch) && !on) assert.equal(look.color(`@${ch}`, 1, 2, 0).slice(0, 7), colors[ch].slice(0, 7), `${d.id}: ${ch}, in ${other}`);
          // (Only the main color moves the shades of others.)
          if (!its.includes(ch) && !its.includes(main)) assert.equal(look.color(`@${ch}`, 1, 2, 0), usual.color(`@${ch}`, 1, 2, 0), `${d.id}: ${ch}, not clicked in ${key}, in ${other}`);
        }
      }
    }
  }
  assert.ok(tried > 3000, `${tried} tried`);
});

test('going back on every click is nothing chosen, and there is one choice for every color it has', () => {
  for (const d of [gardener(), ...ours.filter(({ id }) => ['tux', 'unicorn', 'elf'].includes(id)), ...Object.values(ARMED)]) {
    const { names, keep } = choicesOf(d), all = new Set(names.values()), usual = usualIn(d);
    for (const name of all) {
      const letters = [...names].filter(([, its]) => its === name).map(([ch]) => ch), on = keep.has(letters[0]);
      const once = click(d, {}, [name], on);
      assert.deepEqual(new Set(Object.keys(once)), all);
      // Where its design isn't the same in every color, as with the elf's gold, going back says it for all of them.
      const agree = letters.every(ch => usual.every(stays => stays.has(ch) === keep.has(ch)));
      assert.deepEqual(click(d, once, [name], !on), agree ? {} : { ...Object.fromEntries([...all].map(its => [its, null])), [name]: !on });
    }
  }
});

test('its choice survives other eyes, other arms, and its file changed a little', () => {
  const d = gardener(), paint = click(d, {}, HAIR, true), painted = (d2, paint) => { const look = lookFor(d2, 'red', paint); return [...namesIn(d2)].filter(([ch, name]) => /^head/.test(name) && !look.keep.has(ch)).map(([, name]) => name).sort(); };
  assert.deepEqual(painted(d, paint), [...HAIR].sort());
  for (const choices of [{ eyes: 'none' }, { eyes: { c: 1, r: 3, w: 2, h: 2 } }, { arms: 'slim' }, { arms: 'wide' }]) assert.deepEqual(painted(gardener(choices), paint), [...HAIR].sort(), JSON.stringify(choices));
  // Each pixel a touch lighter: every color is a new one, and does what the nearest one did.
  const picture = TEST_SKINS.gardener.draw(), lighter = skin({ ...picture, data: picture.data.map((v, i) => (i % 4 === 3 ? v : Math.min(255, v + 3))) });
  assert.equal(painted(lighter, paint).length, 2);
  assert.deepEqual(headOf(lighter, 'B4441F'), []);
  // Another skin altogether: what it has nothing to do with stays as its design says.
  const other = testDesign('keeper');
  assert.deepEqual(painted(other, paint), []);
});

// (Where its design has a color of its own for a skin, that's the one it gets: in red the snowman's scarf.)
test('what is clicked to take the color can be seen to, also a white belly', () => {
  let tried = 0;
  for (const d of [...ours, ...Object.keys(TEST_SKINS).map(testDesign)]) for (const key of ['red', 'blue', 'green'].filter(key => skinsFor(d).includes(key) && !d.skins?.[key]?.colors)) {
    const { names, keep, colors } = choicesOf(d), light = [...names].filter(([ch]) => keep.has(ch) && apart(colors[ch], '#FFFFFF') < 0.08), look = lookFor(d, key, click(d, {}, light.map(([, name]) => name), true));
    for (const [ch] of light) { tried++; assert.ok(apart(look.color(`@${ch}`, 0, 0, 0), colors[ch]) > 0.05, `${d.id} ${key} ${ch}: ${colors[ch]} is ${look.color(`@${ch}`, 0, 0, 0)}`); }
  }
  assert.ok(tried > 60, `${tried} tried`);
});

test('the same color on the jacket, the trousers and the hands is three things', () => {
  const blue = [31, 58, 107, 255], picture = { width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4) };
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) picture.data.set(y < 16 ? [240, 192, 154, 255] : blue, (y * 64 + x) * 4);
  const d = skin(picture), look = lookFor(d, 'red', click(d, {}, ['legs#1F3A6B'], false)), { main } = choicesOf(d), trousers = d.body.legs.art[0][0][0];
  assert.deepEqual([look.color(`@${main}`, 0, 0, 0), look.color(`@${trousers}`, 0, 0, 0)], [look.skinColor, '#1F3A6B']);
  // A shirt in the color of its hands: each has a name of its own, or a click on one would change the other.
  const letters = Object.keys(testDesign('gardener').body.palette), { body } = testDesign('gardener'), hand = body.arms.art.at(-1)[0];
  assert.ok(letters.includes(hand) && !body.paint.includes(hand));
  const twin = { ...testDesign('gardener'), body: { ...body, palette: { ...body.palette, [body.main]: body.palette[hand] } } }, names = namesIn(twin);
  assert.notEqual(names.get(hand), names.get(body.main));
});

// ---------- two arms that differ ----------
const LIMBS = ['arms', 'hands', 'armsR', 'handsR'], limbs = (d, key, paint) => { const look = lookFor(d, key, paint); return LIMBS.map(k => look.color(`@${k}`, 1, 2, 0)); };
test('two arms in two colors are chosen each by itself, and so are their hands', () => {
  for (const [d, left, right] of [[ARMED.two, ['arms', 'hands'], ['armsR', 'handsR']], [ARMED.thin, ['arms'], ['armsR']], [ARMED.drawn, ['r', 'w'], ['s', 'y']]]) {
    const { names, colors } = choicesOf(d), { groups } = colorGroups(d);
    assert.deepEqual([...names.keys()].sort(), ['B', ...left, ...right].sort());
    assert.equal(new Set(names.values()).size, names.size, 'each has a name of its own');
    assert.deepEqual(groups.map(g => g.letters.join()).sort(), ['B', ...left, ...right].sort());
    // The left one is left of the body, the right one right of it.
    for (const [its, out] of [[left, -1], [right, 1]]) for (const ch of its) { const { front } = groups.find(g => g.letters[0] === ch).squares; assert.ok(front.length && front.every(([c]) => (c + 0.5) * out > 0), ch); }
    for (const key of COLORS) for (const its of [left, right]) {
      const paint = click(d, {}, its.map(ch => names.get(ch)), false), look = lookFor(d, key, paint), usual = lookFor(d, key);
      for (const ch of names.keys()) assert.equal(seen(look, ch), seen(its.includes(ch) ? lookFor(d) : usual, ch), `${key}: ${ch} after a click on ${its}`);
      assert.ok(its.every(ch => look.color(`@${ch}`, 1, 2, 0) === colors[ch]));
    }
  }
});
test('two arms that look alike are one thing, whatever their sizes, and so is one arm alone', () => {
  assert.deepEqual(colorGroups(ARMED.alike).groups.map(g => [...g.letters].sort().join()).sort(), ['B', 'arms,armsR', 'hands,handsR']);
  for (const d of [ARMED.left, ARMED.right]) {
    const { groups } = colorGroups(d), its = groups.find(g => g.letters.includes('arms'));
    assert.deepEqual([groups.map(g => g.letters.join()).sort(), groups.flatMap(g => g.hidden)], [['B', 'arms', 'hands'], []], 'the other one, that is kept in the file, is nothing to choose');
    assert.ok(its.squares.front.every(([c]) => (d === ARMED.left ? c < 0 : c > 0)));
  }
});
test('"arms" means both arms until the right one is named', () => {
  const before = armed({}), off = click(before, {}, ['arms'], false), on = lookFor(ARMED.two, 'red'), { colors } = choicesOf(ARMED.two);
  assert.deepEqual(off, { B: null, arms: false, hands: null });
  // The right one got a color of its own since: it does what both did. Its hand as the hands do, as before.
  assert.deepEqual(limbs(ARMED.two, 'red', off), [colors.arms, on.color('@hands', 1, 2, 0), colors.armsR, on.color('@handsR', 1, 2, 0)]);
  const then = click(ARMED.two, off, ['armsR'], true);
  assert.deepEqual([then.arms, then.armsR], [false, null], 'named, and as its design says');
  assert.deepEqual(limbs(ARMED.two, 'red', then).slice(0, 3), [colors.arms, on.color('@hands', 1, 2, 0), on.color('@armsR', 1, 2, 0)]);
  // Alike again, the left one's holds for both.
  assert.deepEqual(limbs(before, 'red', then), limbs(before, 'red', off));
  // In a design, too: what it keeps or paints of its arms, and how much of them shows through.
  for (const more of [{ keep: ['arms'] }, { paint: ['B', 'hands'] }]) {
    const d = armed({ right: RIGHT }, more), all = click(d, {}, ['arms', 'armsR'], true);
    assert.deepEqual([...lookFor(d, 'blue').keep].sort(), ['arms', 'armsR']);
    assert.deepEqual([...lookFor(d, 'blue', all).keep], []);
    assert.deepEqual([...lookFor(d, 'blue', click(d, {}, ['armsR'], true)).keep], ['arms']);
  }
  const clear = armed({ right: RIGHT }, { opacity: { arms: 0.5 } }, { skins: { gold: { opacity: {} } } });
  assert.deepEqual(limbs(clear, 'gold', click(clear, {}, ['armsR'], false)).map(hex => hex.length), [7, 7, 9, 7], 'what stays is as clear as it was drawn');
  // (faintest: for what a click finds, engine/clickable.js.)
  assert.deepEqual(['arms', 'armsR'].map(name => lookFor(clear, 'gold', click(clear, {}, ['armsR'], false)).faintest(`@${name}`)), [255, 128]);
});
test('a right arm that only one of its skins has stays along with the left one', () => {
  const d = armed({}, {}, { skins: { gold: { colors: { arms: '#FFD700' }, body: { arms: { right: { row: 3, length: 2 } } } } } });
  assert.deepEqual(limbs(d, 'gold'), ['#FFD700', lookFor(d, 'gold').color('@hands', 1, 2, 0), '#FFD700', lookFor(d, 'gold').color('@hands', 1, 2, 0)]);
  const [arm, , armR] = limbs(d, 'gold', click(d, {}, ['arms'], false));
  assert.deepEqual([arm, armR], [LEFT.color, LEFT.color]);
});
// (What the rest is placed around once the main color stays. An arm that isn't there decides nothing.)
test('a drawing of a right arm that isn\'t there counts for nothing', () => {
  const art = ['rr', 'rr', 'rr', 'ww'], long = Array(16).fill('ss'), of = more => armed({ color: undefined, hand: undefined, art, artR: long, ...more }, INK), red = d => lookFor(d, 'red', click(d, {}, ['B'], false));
  assert.equal(red(of({ right: { length: 16 } })).color('@s', 0, 0, 0), SKINS.red.color, 'of two arms the longer one is in the picked color itself');
  assert.equal(red(of({ only: 'left', right: { length: 16 } })).color('@r', 0, 0, 0), SKINS.red.color);
});

test('eyes in the color of an arm go along with that arm, which is still one to choose', () => {
  const pupil = iris => ({ eyes: { style: 'pupil', w: 1, h: 2, at: [[2, 1], [5, 1]], white: '#FFFFFF', iris } });
  for (const [iris, name, d] of [['@arms', 'arms', armed({}, pupil('@arms'))], ['@armsR', 'armsR', armed({ right: RIGHT }, pupil('@armsR'))], ['@hands', 'hands', armed({ only: 'left' }, pupil('@hands'))], ['@s', 's', armed({ color: undefined, hand: undefined, art: ['ss', 'ss', 'ss', 'ww'] }, { ...INK, ...pupil('@s') })]]) {
    const { names, colors } = choicesOf(d);
    assert.ok([...names.values()].includes(name), `${iris}: ${[...names.values()]}`);
    assert.equal(lookFor(d, 'red', click(d, {}, [name], false)).color(iris, 0, 0, 0), colors[name], iris);
    assert.notEqual(lookFor(d, 'red', click(d, {}, [name], true)).color(iris, 0, 0, 0), colors[name], iris);
  }
  assert.ok(![...choicesOf(armed({}, { ...INK, ...pupil('@w') })).names.values()].includes('w'), 'a color only its eyes have is none to choose');
});

test('its eyes never take the color, have no name to choose, and always show', () => {
  const designs = [...ours, ...Array.from({ length: MANY }, (_, n) => { const { picture, eyes, arms } = randomSkin(n); return skin(picture, { eyes, arms }); })];
  let tried = 0;
  for (const d of designs) {
    const { names, colors, keep } = choicesOf(d), { eyes, art, side } = d.body, closed = Object.entries(eyes?.closed || {}), drawn = closed.map(([eye]) => eye);
    for (const eye of drawn) assert.ok(!names.has(eye), `${d.id} ${eye}`);
    if (eyes?.style !== 'none' || !closed.length) continue;
    // Its whole head in the color; all of it; nothing.
    const all = [...names.values()], ways = [all.filter(name => /^head|^[^#]*$/.test(name)), all].map(on => Object.fromEntries(all.map(name => [name, on.includes(name)]))).concat(Object.fromEntries(all.map(name => [name, false])));
    for (const key of COLORS.filter(key => skinsFor(d).includes(key))) for (const paint of ways) {
      const look = lookFor(d, key, paint), usual = lookFor(d, key);
      tried++;
      for (const view of [art, side?.art, side?.left?.art]) {
        const its = closed.filter(([eye, lid]) => colors[eye] && colors[lid] && view?.some(row => row.includes(eye)));
        if (!its.length) continue;
        const at = (of, now) => Math.max(...its.map(([eye, lid]) => apart(of.color(`@${eye}`, 0, 0, now).slice(0, 7), of.color(`@${lid}`, 0, 0, now).slice(0, 7))));
        // The clearest of them: at its worst moment in the skins whose color goes round, in the others while no shine
        // or star passes. (Where the choice left the face alone they are as clear as without one.)
        const moves = ['rainbow', 'aurora'].includes(look.fx), clear = of => { const all = (look.fx ? [0, 700, 1900, 3100, 4600, 6000] : [0]).map(now => at(of, now)); return moves ? Math.min(...all) : Math.max(...all); };
        assert.ok(clear(look) >= Math.min(moves ? 0.12 : 0.149, clear(usual)), `${d.id} ${key}: ${clear(look)}`);
      }
      // On a face that stays they are as drawn, also in a skin their design has other eyes for.
      if (keep.has(drawn[0]) && clearlyDrawn(d)) for (const [eye, lid] of closed) {
        if (look.color(`@${lid}`, 0, 0, 0) === colors[lid] && usual.color(`@${lid}`, 0, 0, 0) !== colors[lid]) assert.equal(look.color(`@${eye}`, 0, 0, 0), colors[eye], `${d.id} ${key} ${eye}`);
      }
    }
  }
  assert.ok(tried > 500, `${tried} tried`);
});
function clearlyDrawn(d) { const { closed } = d.body.eyes, { palette } = d.body; return Object.entries(closed).every(([eye, lid]) => palette[eye] && palette[lid] && apart(palette[eye], palette[lid]) >= 0.15); }

// What a body's colors are and where a skin places them is worked out once and remembered (skins.js: paletteOf). No choice may
// get into that: here one is asked in between, and compared with a copy that never had one.
test('a choice never shows on another one with the same body, nor once it\'s taken back', () => {
  const fresh = d => structuredClone(d), all = (d, look) => Object.keys(choicesOf(d).colors).map(ch => seen(look, ch)).join('|');
  let tried = 0;
  for (const id of ['tux', 'ares', 'bit', 'neko', 'duo', 'santa']) {
    const d = fresh(ours.find(its => its.id === id)), { names, main } = choicesOf(d), twin = { ...d, id: 'twin' };   // (the same body: two of a kind)
    const others = [...names.values()].filter(name => name !== names.get(main)), on = Object.fromEntries([...names.values()].map(name => [name, true]));
    const choices = [{ [names.get(main)]: false }, on, Object.fromEntries(others.slice(0, 2).map(name => [name, true])), { ...on, [names.get(main)]: false }];
    for (const key of ['red', 'white', 'gold', 'rainbow', 'galaxy'].filter(key => skinsFor(d).includes(key))) {
      const usual = all(d, lookFor(fresh(d), key)), keep = [...lookFor(fresh(d), key).keep].join();
      choices.forEach((paint, i) => {
        const next = choices[(i + 1) % choices.length];
        const its = [all(d, lookFor(d, key, paint)), all(d, lookFor(twin, key, next)), all(d, lookFor(d, key, next)), all(d, lookFor(twin, key, {}))];
        assert.deepEqual(its, [all(d, lookFor(fresh(d), key, paint)), all(d, lookFor(fresh(d), key, next)), all(d, lookFor(fresh(d), key, next)), usual], `${id} ${key}, choice ${i}`);
        // Another body made from the same one later, and the choice taken back.
        assert.equal(all(d, lookFor({ ...d, id: 'later' }, key)), usual, `${id} ${key} after choice ${i}`);
        assert.equal([...lookFor({ ...d, id: 'later' }, key).keep].join(), keep);
        tried++;
      });
    }
  }
  assert.ok(tried > 80, `${tried} tried`);
});

// However they are drawn: with letters of the drawing, by the engine, by the engine in a letter of the palette (the
// whites of Notion's) or in one of its body (Neko's highlight). Every square of them, from each side, looking about.
// (Shut, they are the face around them.)
test('with everything switched on every square of the eyes is as without a choice', () => {
  const squares = new Set(), who = new Set();
  for (const d of [...ours, ...Object.keys(TEST_SKINS).map(testDesign)]) {
    const { names } = choicesOf(d), { side } = d.body, all = Object.fromEntries([...names.values()].map(name => [name, true]));
    // What its eyes are drawn with: "tag" -> a square that has it. (Some skins have other eyes.)
    const seenWith = eyeColors => {
      const at = new Map();
      for (const [view, face] of [['front', 1], ...(side?.art ? [['side', 1], ['side', -1]] : [])]) for (const eyes of ['center', 'left', 'right', 'up', 'down', 'wide']) {
        for (const [square, tag] of eyeSquares(d, { view, face, eyes, eyeColors })) if (tag[0] === '@') { at.set(tag, square); squares.add(`${d.id} ${view} ${face} ${square}`); who.add(d.id); }
      }
      return at;
    };
    const usually = seenWith(undefined);
    for (const key of COLORS.filter(key => skinsFor(d).includes(key))) {
      const look = lookFor(d, key, all), usual = lookFor(d, key);
      for (const [tag, square] of usual.eyes ? seenWith(usual.eyes) : usually) {
        const [c, r] = square.split(',').map(Number), now = look.color(tag, c, r, 0);
        if (!['#F3F0EA', '#1E1A17'].includes(now)) assert.equal(now, usual.color(tag, c, r, 0), `${d.id} ${key}: ${tag} at ${square}`);   // (those two: it would hardly show)
      }
    }
  }
  assert.ok(squares.size > 100, `${squares.size} squares`);
  for (const id of ['notion', 'neko', 'tardigrade']) assert.ok(who.has(id), id);
});

test('a companion that turned evil has its red eyes in a chosen look too', () => {
  const d = design('cat') ?? ours[0], look = lookFor(d, 'red', click(d, {}, [[...namesIn(d).values()][0]], false));
  assert.deepEqual(evilLook(d, look).eyes?.white, evilLook(d, lookFor(d, 'red')).eyes?.white);
});

test('looks don\'t pile up with every click, and pictures can tell them apart', () => {
  const d = gardener(), all = [...new Set(namesIn(d).values())], looks = all.map(name => lookFor(d, 'red', { [name]: false }));
  assert.equal(new Set([...looks, lookFor(d, 'red')].map(look => look.id)).size, all.length + 1);
  assert.ok(looks.every(look => look.key === 'red'));
  assert.equal(lookFor(d, 'red', { [all.at(-1)]: false }), looks.at(-1));
  assert.notEqual(lookFor(d, 'red', { [all[0]]: false }), looks[0]);
});

test('only what is a choice is taken', () => {
  const right = { 'head#F0C09A': false, 'top-skin#F0C09A': true, G: true, arms: false, feet: null };
  assert.deepEqual(checkPaint(right), right);
  for (const wrong of [null, undefined, 1, 'red', true, [], [['G', true]], () => {}]) assert.deepEqual(checkPaint(wrong), {});
  const bad = JSON.parse('{"__proto__":{"G":true},"constructor":true,"head#f0c09a":true,"belly#F0C09A":true,"head#F0C09A ":true,"":true,"G":"yes","A":1,"B":0,"C":[true]}');
  assert.deepEqual(checkPaint(bad), {});
  assert.equal(Object.getPrototypeOf(checkPaint(bad)), Object.prototype);
  assert.deepEqual(checkPaint(Object.fromEntries(Array.from({ length: 10000 }, (_, i) => [`top#${i.toString(16).padStart(6, '0').toUpperCase()}`, true]))), {});
  // No drawing has more names than that.
  for (const d of ours) assert.ok(new Set(namesOf(d, choicesOf(d).colors).values()).size <= 400);
});

// ---------- the setting ----------
const ID = 'skin-gardener', KEY = `companion.${ID}`, options = { alive: false, gatherings: 'never', companions: [ID, 'bit'] };
async function page(run, saved = {}) {
  const live = await startLive({ designs: { [ID]: testDesign('gardener'), bit: design('bit') }, options, saved });
  try { await live.step(3); return await run(live, live.all[ID]); } finally { await live.stop(); }
}
const ON = Object.fromEntries(HAIR.map(name => [name, true])), hairOf = me => [...namesIn(me.design)].filter(([, name]) => HAIR.includes(name)).every(([ch]) => !me.look.keep.has(ch));

test('the choice is kept, whatever else is changed, and does nothing where there is no shared color', () => page(async ({ runtime, saved, step }, me) => {
  assert.deepEqual([runtime.getCompanion(ID).paint, hairOf(me)], [{}, false]);
  runtime.setCompanion(ID, { skin: 'red', paint: ON });
  assert.deepEqual([runtime.getCompanion(ID).paint, JSON.parse(saved.get(KEY)).paint, hairOf(me)], [ON, ON, true]);
  runtime.setCompanion(ID, { skin: 'gold', outfit: { head: 'crown' } });
  runtime.setCompanion(ID, { size: 1 });
  await step(2);
  assert.deepEqual([runtime.getCompanion(ID).paint, me.look.key, hairOf(me)], [ON, 'gold', true]);
  runtime.setCompanion(ID, { skin: 'original' });
  assert.equal(me.look, lookFor(me.design));
  runtime.setCompanion(ID, { skin: 'blue' });
  assert.ok(hairOf(me));
  // It is replaced as a whole.
  runtime.setCompanion(ID, { paint: { [HAIR[0]]: true } });
  assert.deepEqual(runtime.getCompanion(ID).paint, { [HAIR[0]]: true });
}));

test('what was saved is there again, and anything else is no choice', async () => {
  const from = paint => page(async ({ errors }, me) => [me.paint, errors], { [KEY]: `{"skin":"red","paint":${typeof paint === 'string' ? paint : JSON.stringify(paint)}}` });
  assert.deepEqual(await from(ON), [ON, []]);
  for (const wrong of ['null', '7', '"red"', '[true]', '{"__proto__":true}', '{"head#B4441F":"yes"}', JSON.stringify(Object.fromEntries(Array.from({ length: 10000 }, (_, i) => [`x${i}`, true])))]) assert.deepEqual(await from(wrong), [{}, []], wrong.slice(0, 40));
});

test('a choice in one page reaches the companion in another, and so does going back', async () => {
  const texts = await page(({ runtime, saved }) => [{ skin: 'red', paint: ON }, { paint: {} }].map(change => { runtime.setCompanion(ID, change); return saved.get(KEY); }));
  await page(async ({ runtime, errors }, me) => {
    const store = createStore({ send: async () => {} }), saw = [];
    store.bind(runtime);
    for (const text of texts) { store.apply(KEY, text); saw.push([me.look.key, me.paint, hairOf(me)]); }
    assert.deepEqual([saw, errors], [[['red', ON, true], ['red', {}, false]], []]);
  });
});
