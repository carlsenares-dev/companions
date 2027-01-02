// How the live test (live/run.mjs) reads and judges the app's debug log, on made-up lines.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Log, absent, companionIn, declined, drawnAt, notAsDrawn, notAsMade, notInPlace, notOn, notOnScreen, notPlayed, notResting, notShown, notStill, offScreenSpells, parse, pressedIn, restarts, restedFor, savedAfter, settled, shareOf, showMeResult, silences, stuckSpells, toPage, topsOf, unanswered } from './live/log.mjs';
import { programOf, startApp } from './live/app.mjs';
import { CARD, cardHere, judgePainted, NO_CARD, NO_PAINTED } from './live/painted.mjs';
import { rowsUnder } from './live/picture.mjs';
import { seconds } from './live/processes.mjs';
import { allDesigns, castOf, CORNERS, madeIn, RIBBONS, writeSkin } from './live/cast.mjs';
import { ACTIONS, airborne, ownTravel, possible } from '../../engine/catalog.js';
import { readMade, writeMade } from '../../engine/made-file.js';
import { applyPlan } from '../../engine/plans.js';
import { openSkin } from '../../maker/skin/index.js';
import { createReporter, looksOf, outside, whereabouts } from '../app/whereabouts.js';

const WIN = 'win:1f', SCREEN = { width: 1200, height: 800 };
// A companion 40 pixels wide and 39 tall standing at (x, y), as app/whereabouts.js logs it.
const bit = ({ x = 500, y = 300, on = `${WIN}:top`, ...more } = {}) => {
  const body = { l: x - 20, t: y - 39, r: x + 20, b: y };
  return { id: 'bit', x, y, size: 3, body, outside: outside(body, SCREEN), on, owner: on?.startsWith('win:') ? on.replace(':top', '') : null,
    rest: 'stand', edge: on && { x1: 304, x2: 896, y }, moving: false, to: null, idle: true, held: false, asleep: false, shown: true, ...more };
};
const where = (t, c, more = {}) => ({ kind: 'where', overlay: 'overlay-0', t, ...SCREEN, paused: false, companions: [c], ...more });

test('a log is read as it grows, whole lines only, without what is not JSON', t => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'live-log-')), 'app.log');
  t.after(() => fs.rmSync(path.dirname(file), { recursive: true }));
  const log = new Log(file);
  assert.equal(log.read(), 0, 'not there yet');
  fs.writeFileSync(file, '{"kind":"start","t":1}\nnot a line of ours\n{"kind":"where","t":2,"comp');
  assert.equal(log.read(), 1);
  const from = log.read();
  fs.appendFileSync(file, 'anions":[]}\n{"kind":"quit","t":3}\n');
  log.read();
  assert.deepEqual(log.since(from).map(e => e.kind), ['where', 'quit']);
  assert.equal(log.last('where').t, 2);
  assert.equal(log.last('where', e => e.t > 2), null);
  // From a position on: what was there before doesn't count.
  assert.equal(log.last('where', () => true, 1).t, 2);
  assert.equal(log.last('where', () => true, 2), null);
  assert.deepEqual([log.find(e => e.t > 0, 1).at, log.find(e => e.kind === 'start', 1)], [1, null]);
  assert.deepEqual(parse('3\nnull\n{"a":1}'), [{ a: 1 }]);
});

test('standing on a window: on it, at rest, with the feet on its edge', () => {
  assert.equal(notOn(bit(), WIN), null);
  assert.match(notOn(null, WIN), /not on this screen/);
  assert.match(notOn(bit({ on: 'floor' }), WIN), /it is on floor, not on win:1f/);
  assert.match(notOn(bit({ moving: true, on: null, to: `${WIN}:top` }), WIN), /still on its way \(to win:1f:top\)/);
  assert.match(notOn(bit({ edge: null }), WIN), /gone from the world/);
  assert.match(notOn(bit({ edge: { x1: 304, x2: 896, y: 340 } }), WIN), /feet are at y 300, the edge at 340/, 'the window moved without it');
  assert.match(notOn(bit({ x: 950 }), WIN), /at x 950/);
  assert.equal(settled(bit()), true);
  for (const c of [null, bit({ held: true }), bit({ on: null }), bit({ shown: false })]) assert.equal(settled(c), false);
});

test('resting: on something that is there, with the feet on it and the whole body on the screen', () => {
  assert.equal(notResting(bit(), SCREEN), null);
  assert.match(notResting(null, SCREEN), /not on this screen/);
  assert.match(notResting(bit({ held: true }), SCREEN), /held/);
  assert.match(notResting(bit({ on: null, edge: null }), SCREEN), /still on its way/);
  assert.match(notResting(bit({ edge: null }), SCREEN), /win:1f:top, which is gone/);
  assert.match(notResting(bit({ edge: { x1: 304, x2: 896, y: 340 } }), SCREEN), /feet are at y 300/);
  assert.match(notResting(bit({ y: 20 }), SCREEN), /19 px of its body are off the screen/);
});

test('who is missing: in no overlay\'s last line', () => {
  const nobody = { companions: [] };
  assert.deepEqual(absent([where(0, bit())], ['bit', 'robot']), ['robot']);
  assert.deepEqual(absent([where(0, bit()), where(1000, bit(), nobody)], ['bit']), ['bit']);
  assert.deepEqual(absent([where(0, bit()), where(1000, bit(), { ...nobody, overlay: 'overlay-1' })], ['bit']), [], 'on the other screen');
});

test('a body partly above the screen is off it, also when its feet are on it', () => {
  assert.equal(notOnScreen(bit(), SCREEN), null);
  // On the top edge of a full-screen window below a camera notch (y 33).
  assert.match(notOnScreen(bit({ y: 33 }), SCREEN), /^6 px of its body are off the screen: it is on win:1f:top at y 33/);
  assert.match(notOnScreen(bit({ x: 1190 }), SCREEN), /10 px/);
  assert.equal(notOnScreen(bit({ y: 38 }), SCREEN), null, 'a pixel of rounding');
});

test('only longer stretches off the screen count, by whether it rests or flies', () => {
  const off = { y: 20 }, flying = { y: 20, moving: true, on: null };
  const run = (...lines) => offScreenSpells(lines.map(([t, c, more]) => where(t, bit(c), more)));
  assert.deepEqual(run([0, {}], [1000, off], [2000, off], [2400, {}]), []);
  const [spell, ...others] = run([0, {}], [1000, off], [2000, off], [3000, off], [4000, {}]);
  assert.deepEqual([spell.id, spell.from, spell.to, spell.outside, spell.on, spell.resting, others.length], ['bit', 1000, 4000, 19, `${WIN}:top`, true, 0]);
  assert.equal(spell.share, 19 / 39, 'of its height');
  assert.deepEqual(run([0, flying], [1000, flying], [2000, flying], [2200, {}]), [], 'a flight near the top');
  assert.equal(run([0, flying], [1000, flying], [2000, flying], [3000, flying]).length, 1, 'still off at the end of the log');
  assert.deepEqual(run([0, off], [1000, off, { paused: true }], [9000, off, { paused: true }]), [], 'a paused overlay shows nobody');
  // Two screens: what is on the other one says nothing about this one.
  assert.equal(offScreenSpells([where(0, bit(off)), where(1000, bit(), { overlay: 'overlay-1' }), where(2000, bit(off)), where(4000, bit())]).length, 1);
});

test('a Show me counts when the app says it played and it travelled', () => {
  const at = (x, y, more) => where(0, bit({ x, y, on: 'floor', ...more })), flying = { moving: true, on: null };
  const asked = more => ({ kind: 'show_me', t: 100, id: 'bit', key: 'jetpack', ticket: 4, overlay: 'overlay-0', ...more });
  const shown = more => ({ kind: 'shown', t: 900.4, ticket: 4, played: true, overlay: 'overlay-0', ...more });
  const judge = (entries, need) => notShown(showMeResult([asked(), ...entries], 'bit', 'jetpack'), need);
  const flight = [at(100, 700), at(150, 400, flying), at(300, 300, { on: `${WIN}:top` }), shown()];
  assert.deepEqual(showMeResult([asked(), ...flight], 'bit', 'jetpack'),
    { answered: true, answeredAt: 4, played: true, reason: null, what: null, ms: 800, setOff: true, far: 447, rise: 400 });
  assert.equal(judge(flight, { rise: 15 }), null);
  assert.equal(showMeResult([asked(), ...flight.slice(1)], 'bit', 'jetpack', bit({ x: 100, y: 700 })).far, 447, 'from where it was before');
  assert.match(judge([at(100, 700), at(100, 700), shown()]), /says it played, but the companion never set off/, 'what a Show me without a window to fly to did');
  assert.match(judge([at(100, 700), at(300, 700, flying), at(300, 700), shown()], { rise: 15 }), /never left the ground/);
  // A trip counts for nothing when the app says it didn't play.
  assert.match(judge([...flight.slice(0, 3), shown({ played: false, reason: 'room' })]), /says it did not play: room \(the companion travelled\)/);
  assert.match(judge([at(100, 700), shown({ played: false })]), /gives no reason/);
});

test('a move done on the spot counts when its page says it was that one, and it took its time', () => {
  const id = 'my-1', asked = { kind: 'show_me', t: 100, id, key: 'tailchase', ticket: 4, overlay: 'overlay-0' }, app = more => ({ kind: 'shown', t: 5500, ticket: 4, played: true, ...more });
  const page = more => ({ kind: 'shown', t: 5499, id, key: 'tailchase', played: true, ...more }), judge = (...entries) => notPlayed(showMeResult([asked, ...entries], id, 'tailchase'), 'tailchase', 5000);
  assert.equal(judge(page(), app()), null);
  assert.equal(judge(app(), page()), null, 'the two lines come in any order');
  assert.match(judge(page({ key: 'topple' }), app()), /it was topple that played, not tailchase/);
  assert.match(judge(page({ id: 'bit' }), app()), /its page does not say/, "another companion's");
  assert.match(judge(page({ t: 1100 }), app({ t: 1100 })), /over after 1000 ms/);
  assert.match(judge(page({ played: false }), app({ played: false, reason: 'unknown' })), /tailchase did not play: unknown/);
  assert.match(judge(page()), /never answered/);
});

test('only the answer to this Show me counts, and only on the overlay it played on', () => {
  const asked = { kind: 'show_me', id: 'bit', key: 'jetpack', ticket: 4, overlay: 'overlay-0' }, result = entries => showMeResult(entries, 'bit', 'jetpack');
  assert.equal(result([asked, { kind: 'shown', ticket: 3, played: true }]).answered, false, 'an earlier one ends');
  assert.equal(result([asked, { kind: 'shown', id: 'bit', key: 'jetpack', played: true }]).answered, false, 'the page\'s own line has no number');
  assert.equal(result([{ kind: 'shown', ticket: 4, played: true }, asked]).answered, false, 'before it was asked');
  assert.equal(result([{ kind: 'shown', ticket: undefined, played: true }]).answered, false, 'never asked at all');
  assert.equal(result([asked, where(0, bit({ moving: true }), { overlay: 'overlay-1' }), { kind: 'shown', ticket: 4, played: true }]).setOff, false);
  assert.match(notShown(result([asked])), /never answered/);
});

test('declined: no room, and it stayed where it was', () => {
  const r = { answered: true, played: false, reason: 'room', setOff: false };
  assert.equal(declined(r), true);
  for (const other of [{ played: true, reason: null }, { reason: null }, { reason: 'paused' }, { setOff: true }, { answered: false, played: null }]) assert.equal(declined({ ...r, ...other }), false);
});

// ---------- clicks ----------
test('how long one has rested: since it last was anywhere else, on its way, busy or paused', () => {
  const rested = (...lines) => restedFor(lines.map(([t, c, more]) => where(t, c && bit(c), more)), 'bit');
  assert.equal(rested([0, {}], [1000, {}], [14000, {}]), 14000);
  for (const other of [{ x: 501 }, { y: 299 }, { moving: true, on: null }, { held: true }, { idle: false }]) assert.equal(rested([0, {}], [1000, other], [2000, {}], [5000, {}]), 3000, JSON.stringify(other));
  assert.equal(rested([0, {}], [1000, {}, { paused: true }], [2000, {}], [5000, {}]), 3000);
  assert.equal(rested([0, {}], [5000, { idle: false }]), 0);
  assert.equal(restedFor([], 'bit'), 0);
  assert.equal(restedFor([where(0, bit()), where(9000, bit(), { companions: [] })], 'bit'), 0);
});

test('what is at a point by the log: in one of the parts, not only in the box around them', () => {
  const part = (left, top, right, bottom) => ({ left, top, right, bottom });
  const regions = { kind: 'regions', overlay: 'overlay-0', by_id: { bit: [part(100, 100, 120, 120), part(180, 100, 200, 120)], byte: [part(110, 110, 130, 130)] } };
  assert.deepEqual(drawnAt(regions, { x: 185, y: 119 }), { ids: ['bit'], text: 'by the log a part of bit is there' });
  assert.equal(drawnAt(regions, { x: 115, y: 115 }).text, 'by the log a part of bit and one of byte is there');
  assert.deepEqual(drawnAt(regions, { x: 150, y: 110 }), { ids: [], text: 'by the log nothing of anyone is there (bit has 2 parts, 30 away, byte has 1 part, 21 away)' });
  assert.deepEqual([drawnAt(regions, { x: 199, y: 100 }).ids, drawnAt(regions, { x: 200, y: 100 }).ids], [['bit'], []], 'its last pixel, and the one after it');
  assert.match(drawnAt(null, { x: 1, y: 1 }).text, /nobody takes clicks anywhere/);
});

test('who got a press: whoever was taken hold of or clicked, or nobody of those on the page it came to', () => {
  const down = hit => ({ kind: 'pointer', type: 'down', hit }), hold = { kind: 'capture', active: true, companion: 'bit' }, go = { kind: 'capture', active: false, companion: null };
  assert.deepEqual(pressedIn([down(true), hold, { kind: 'pointer', type: 'up' }, { kind: 'click', id: 'bit' }, go]), { ids: ['bit'], clicked: ['bit'], lost: false });
  assert.deepEqual(pressedIn([down(true), hold, go]), { ids: ['bit'], clicked: [], lost: false }, 'picked up');
  assert.deepEqual(pressedIn([down(true), { ...hold, companion: null }, go]), { ids: ['snowball'], clicked: [], lost: false }, 'a thing, not a companion');
  assert.deepEqual(pressedIn([down(false)]), { ids: [], clicked: [], lost: true });
  assert.deepEqual(pressedIn([{ kind: 'pointer', type: 'move' }, { kind: 'accept', accepting: true }]), { ids: [], clicked: [], lost: false });
});

// ---------- a companion somebody made ----------
test('one somebody made: its name and its looks', () => {
  const nova = { name: 'Nova', looks: 'a1' };
  assert.equal(notAsMade({ id: 'my-1', ...nova, on: 'floor' }, nova), null);
  const position = { id: 'my-1', looks: 'a1' };
  assert.match(notAsMade(position, nova), /its name is undefined/);
  assert.equal(notAsDrawn(position, nova), null);
  assert.match(notAsDrawn({ ...position, name: 'Nova' }, nova), /name was logged/);
  assert.match(notAsMade(null, nova), /not there/);
  assert.match(notAsMade({ id: 'my-1', name: 'Ada', looks: 'a1' }, nova), /its name is Ada, not Nova/);
  assert.match(notAsMade({ id: 'my-1', name: 'Nova', looks: 'b2' }, nova), /looks different \(b2, not a1\)/);
  assert.match(notAsMade({ id: 'my-1', problem: 'damaged' }, nova), /can't be read \(damaged\)/);
});

test('while everyone is paused nobody moves, not even one on its way', () => {
  const line = (t, x, more) => where(t, bit({ x, moving: true, on: null }), { paused: true, ...more });
  assert.equal(notStill([line(0, 500), line(1000, 500), line(2000, 500)], ['bit']), null);
  assert.match(notStill([line(0, 500), line(1000, 500), line(2000, 520)], ['bit']), /bit went from 500,300 to 520,300/);
  assert.match(notStill([line(0, 500), line(1000, 500, { paused: false })], ['bit']), /not paused all the time/);
  assert.match(notStill([line(0, 500), line(1000, 500, { companions: [] })], ['bit']), /bit went missing/);
});

test('one at Still keeps its place: a step, a way somewhere and being gone are found, rounding is not', () => {
  const line = (t, more, all) => where(t, bit(more), all);
  assert.equal(notInPlace([line(0), line(1000, { x: 500.4 }), line(2000)], 'bit'), null);
  assert.match(notInPlace([line(0), line(1000), line(2000, { x: 503 })], 'bit'), /^bit went from 500,300 to 503,300$/);
  assert.match(notInPlace([line(0), line(1000, { moving: true, on: null, to: 'floor' }), line(2000)], 'bit'), /^bit left its place on win:1f:top for floor$/);
  assert.match(notInPlace([line(0), line(1000, {}, { companions: [] })], 'bit'), /^bit went missing$/);
});

test('how long after a command the file of a companion was saved', () => {
  const did = (t, what, error = null) => ({ kind: 'command', t, line: JSON.stringify({ do: what }), error }), saved = (t, id = 'my-1') => ({ kind: 'made', event: 'saved', t, id });
  assert.equal(savedAfter([saved(5), did(100, 'type'), did(100, 'closeSettings'), saved(160.4)], 'type', 'my-1'), 60);
  assert.equal(savedAfter([saved(5), did(100, 'type')], 'type', 'my-1'), null, 'saved before, not since');
  assert.equal(savedAfter([did(100, 'type'), saved(160, 'my-2')], 'type', 'my-1'), null, 'another one');
  assert.equal(savedAfter([did(100, 'type', 'no page'), saved(160)], 'type', 'my-1'), null, 'the command was refused');
});

test("a skin's file, and the companion's file that comes of it, have the same looks under any name", async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'live-skin-'));
  t.after(() => fs.rmSync(folder, { recursive: true }));
  assert.deepEqual(madeIn(path.join(folder, 'made')), [], 'no folder yet');
  const skin = await writeSkin(folder), { design, source } = await openSkin(fs.readFileSync(skin.file)), id = 'my-abcdefghijkl';
  assert.equal(skin.name, 'Nova');
  const text = writeMade({ design: { ...design, id, name: 'Ada' }, source });
  fs.writeFileSync(path.join(folder, `${id}.json`), text);
  fs.writeFileSync(path.join(folder, 'my-zzzzzzzzzzzz.json'), '{');
  fs.mkdirSync(path.join(folder, 'deleted'));
  assert.deepEqual(madeIn(folder), [{ id, name: 'Ada', looks: skin.looks, moves: design.moves ?? null, picks: null }, { id: 'my-zzzzzzzzzzzz', problem: 'damaged' }]);
  // Another color somewhere is another look.
  const other = applyPlan(readMade(text, { id }).design), [letter] = Object.keys(other.body.palette);
  other.body.palette[letter] = '#123456';
  assert.notEqual(looksOf(other, writeMade), skin.looks);
});

test('the app starts with the companions somebody made that it is given', async t => {
  // (Node in place of the app: it has nothing to do and ends at once.)
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'live-made-')), app = startApp({ program: process.execPath, folder, made: [CORNERS, RIBBONS] });
  t.after(async () => { await app.end(); fs.rmSync(folder, { recursive: true, maxRetries: 5, retryDelay: 200 }); });
  assert.deepEqual(app.made().map(c => [c.id, c.name, c.problem]), [[CORNERS.id, 'Corners', undefined], [RIBBONS.id, 'Ribbons', undefined]]);
});

test('a window in desktop units is found in the page\'s pixels', () => {
  // A second monitor at 150 % drawn in logical pixels.
  const page = { bounds: { left: 1920, top: 100, right: 3840, bottom: 1180 }, unit: 1.5 };
  assert.deepEqual(toPage({ x: 2220, y: 400, width: 900, height: 600 }, page), { l: 200, t: 200, r: 800, b: 600 });
  const surfaces = [{ id: `${WIN}:top`, ownerId: WIN, kind: 'edge' }, { id: `${WIN}:1:top`, ownerId: WIN, kind: 'edge' },
    { id: `${WIN}:field:t`, ownerId: WIN, kind: 'text' }, { id: 'win:2:top', ownerId: 'win:2', kind: 'edge' }];
  assert.deepEqual(topsOf({ surfaces }, WIN).map(s => s.id), [`${WIN}:top`, `${WIN}:1:top`]);
  assert.deepEqual(topsOf(null, WIN), []);
});

test('colors in a picture and ps times', () => {
  const picture = { width: 4, height: 2, data: new Uint8Array(32).fill(255) };
  picture.data.set([46, 158, 91], 0); picture.data.set([60, 150, 100], 4);
  assert.equal(shareOf(picture, { l: 0, t: 0, r: 4, b: 1 }, [[46, 158, 91]]), 0.5);
  assert.equal(shareOf(picture, { l: 9, t: 9, r: 20, b: 20 }, [[46, 158, 91]]), 0, 'outside the picture');
  assert.deepEqual(['0:01.50', '12:03.25', '1:00:00', '2-01:00:00'].map(seconds), [1.5, 723.25, 3600, 176400]);
});

test('a picture of an ordinary web view says whether the machine shows painted content: the canvas decides, beside an element that is always shown', () => {
  // The page lies at 40, 230 of a screen 500 wide. Each square is 40 wide, the text 240: every fourth column of it is a letter.
  const at = { left: 40, top: 230, screen: 500 }, ORANGE = [255, 128, 0, 255], parts = { element: [20, 60, 1], canvas: [80, 120, 1], text: [140, 380, 4] };
  const shows = (names, scale = 1) => {
    const width = 500 * scale, height = 400 * scale, data = new Uint8Array(width * height * 4).fill(255);
    for (const name of names) for (let [l, r, every] = parts[name], y = 250 * scale; y < 290 * scale; y++) for (let x = (40 + l) * scale; x < (40 + r) * scale; x++) if (Math.floor(x / scale) % every === 0) data.set(ORANGE, (y * width + x) * 4);
    return judgePainted({ width, height, data }, at);
  };
  for (const scale of [1, 2]) assert.deepEqual(shows(['element', 'canvas', 'text'], scale), { shown: true, why: 'in an ordinary web view: element 100 %, canvas 100 %, text 25 %' });
  // (Companions are canvases: a text that is missing beside a good one is told, and excuses nobody.)
  assert.deepEqual(shows(['element', 'canvas']), { shown: true, why: 'in an ordinary web view: element 100 %, canvas 100 %, text 0 %' });
  for (const some of [[], ['text']]) {
    const { shown, why } = shows(['element', ...some]);
    assert.equal(shown, false, some.join());
    assert.ok(why.startsWith(`${NO_PAINTED} (`), why);
  }
  for (const some of [[], ['canvas', 'text']]) {
    const { shown, why } = shows(some);
    assert.equal(shown, null, 'without the element it says nothing: the window is not in the picture');
    assert.match(why, /^the test's own web view is not in the picture/);
  }
});

test('the app is asked to draw without the graphics card only where a web view shows nothing with it and something without', async () => {
  const NOTHING = { shown: false, why: 'nothing' }, SOMETHING = { shown: true, why: 'all' }, UNKNOWN = { shown: null, why: 'no picture' }, as = { env: {}, off: [], note: null };
  for (const [its, answers, looks] of [
    [[SOMETHING], { ...as, ...SOMETHING }, [[]]],
    [[UNKNOWN], { ...as, ...UNKNOWN }, [[]]],
    [[NOTHING, NOTHING], { ...as, ...NOTHING }, [[], CARD]],
    [[NOTHING, UNKNOWN], { ...as, ...NOTHING }, [[], CARD]],
    [[NOTHING, SOMETHING], { env: { COMPANIONS_DEBUG_NO_CARD: '1' }, off: CARD, note: NO_CARD, ...SOMETHING }, [[], CARD]],
  ]) {
    const asked = [], left = [...its];
    assert.deepEqual(await cardHere('a folder', async (folder, off = []) => { asked.push(off); return left.shift(); }), answers);
    assert.deepEqual(asked, looks);
  }
});

test("the rows between a companion's feet and its edge are counted in a picture, and one that can't tell says why", () => {
  // Something blue from x 40 to 50, down to the row before `feet`, over a white window whose top row is 60.
  const drawn = (feet, behind = [90, 90, 90]) => {
    const data = new Uint8Array(100 * 80 * 4).fill(255);
    for (let y = 0; y < 60; y++) for (let x = 0; x < 100; x++) data.set(x >= 40 && x < 50 && y >= 40 && y < feet ? [31, 120, 194] : behind, (y * 100 + x) * 4);
    for (let y = 60; y < feet; y++) for (let x = 40; x < 50; x++) data.set([31, 120, 194], (y * 100 + x) * 4);
    return { width: 100, height: 80, data };
  };
  const under = picture => rowsUnder(picture, { body: { l: 40, t: 40, r: 50, b: 60 }, edge: 60, colors: [[234, 249, 255], [31, 120, 194]] });
  assert.deepEqual([60, 59, 57, 62].map(feet => under(drawn(feet)).rows), [0, 1, 3, -2]);
  assert.match(under(drawn(45)).why, /nothing in its colors/);
  assert.match(under(drawn(59, [35, 115, 190])).why, /beside it are the same colors/);
});

test('only a copy built for tests is started, never Companions itself', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'live-app-')), app = path.join(folder, 'Companions.app');
  t.after(() => fs.rmSync(folder, { recursive: true }));
  fs.mkdirSync(path.join(app, 'Contents'), { recursive: true });
  const built = id => fs.writeFileSync(path.join(app, 'Contents/Info.plist'),
    `<dict><key>CFBundleExecutable</key>\n\t<string>companions</string><key>CFBundleIdentifier</key><string>${id}</string></dict>`);
  const program = path.join(app, 'Contents/MacOS/companions');
  built(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'live/build.json'), 'utf8')).identifier);
  assert.equal(programOf(app), program);
  assert.equal(programOf(program), program);
  built('io.github.ares-empire.companions');
  for (const file of [app, app + path.sep, program]) assert.throws(() => programOf(file), /built as Companions itself/);
  // Windows: the installer puts uninstall.exe beside the installed copy.
  const exe = path.join(folder, 'companions.exe');
  assert.equal(programOf(exe), exe);
  fs.writeFileSync(path.join(folder, 'uninstall.exe'), '');
  assert.throws(() => programOf(exe), /installed copy/);
});

// ---------- the lines the app writes ----------
const me = (more = {}) => ({ design: { id: 'bit' }, x: 500.04, y: 300, s: 3, alpha: 1, moving: false, idle: true, held: false, sleeping: false, dest: null,
  bbox: { l: 480, t: 261, r: 520, b: 300 }, anchor: { ledge: { id: `${WIN}:top`, ownerId: WIN, geom: () => ({ x1: 304, x2: 896, y: 300 }) }, rest: 'sit' }, ...more });

test('the app writes where a companion is as the live test reads it', () => {
  const c = whereabouts(me(), SCREEN);
  assert.equal(notOn(c, WIN), null);
  assert.equal(notOnScreen(c, SCREEN), null);
  assert.deepEqual([c.x, c.rest, c.edge], [500, 'sit', { x1: 304, x2: 896, y: 300 }]);
  // Leaning on a wall, it stands on what the wall stands on; what it stood on can be gone.
  const floor = { id: 'floor', ownerId: null, geom: () => null };
  assert.deepEqual((({ on, owner, edge }) => ({ on, owner, edge }))(whereabouts(me({ anchor: { ledge: { id: 'floor:edgeL', base: floor }, rest: 'lean' } }), SCREEN)),
    { on: 'floor', owner: null, edge: null });
  const flying = whereabouts(me({ anchor: null, moving: true, dest: { ledge: floor }, bbox: { l: 480, t: -9, r: 520, b: 30 } }), SCREEN);
  assert.deepEqual([flying.on, flying.to, flying.outside], [null, 'floor', 9]);
  assert.equal(whereabouts(me({ bbox: null, alpha: 0 }), SCREEN).shown, false);
  // Whether it falls because it was thrown off a window (`me.fall`: engine/travel.js).
  assert.deepEqual([null, { thrown: null }, { thrown: { away: 90, up: 80, turns: 1 } }].map(fall => whereabouts(me({ fall }), SCREEN).thrown), [undefined, undefined, true]);
});

test('a line comes at once on a change, a few a second on the way, one a second at rest', () => {
  const sent = [], one = me();
  const reporter = createReporter({ cast: () => [one], view: () => ({ ...SCREEN, paused: false }), send: line => sent.push(line) });
  for (let now = 0; now < 2000; now += 100) reporter.frame(now);
  assert.equal(sent.length, 2, 'at rest');
  Object.assign(one, { moving: true, anchor: null });
  reporter.frame(2010);
  assert.equal(sent.length, 3, 'it sets off');
  for (let now = 2100; now < 3010; now += 100) { one.x += 10; reporter.frame(now); }
  assert.ok(sent.length >= 6 && sent.length <= 8, `on its way: ${sent.length}`);
  const before = sent.length;
  one.bbox = { ...one.bbox, t: -20 };
  reporter.frame(3011);
  assert.equal(sent.length, before + 1, 'its body reaches off the screen');
  reporter.beat(3100);
  assert.equal(sent.length, before + 1);
  reporter.beat(4050);
  assert.equal(sent.length, before + 2, 'no frames, still one a second');
  assert.equal(companionIn(sent.at(-1), 'bit').outside, 20);
});
test('often: ten lines a second of somebody who stays there, with frames and without any', () => {
  const sent = [], reporter = createReporter({ cast: () => [me()], view: () => ({ ...SCREEN, paused: false }), send: line => sent.push(line), often: true });
  for (let now = 0; now < 1000; now += 20) reporter.frame(now);
  assert.equal(sent.length, 10, 'with frames');
  for (let now = 1000; now < 2000; now += reporter.beatEvery) reporter.beat(now);
  assert.equal(sent.length, 20, 'without any');
});
test('of one a person made it says when the drawing fingerprint changes', () => {
  const sent = [], about = { looks: 'a1' };
  const reporter = createReporter({ cast: () => [me()], view: () => ({ ...SCREEN, paused: false }), send: line => sent.push(line), about: () => ({ ...about }) });
  reporter.frame(0);
  about.looks = 'b2';
  reporter.frame(10);
  reporter.frame(20);
  assert.deepEqual(sent.map(line => notAsDrawn(line.companions[0], { looks: 'b2' })), ['it looks different (a1, not b2)', null]);
});

// ---------- who takes part ----------
test('the cast shows every general way to travel anyone has, with as few as it takes', () => {
  const designs = allDesigns(), { players, ways, four } = castOf(designs);
  const anyone = new Set(ACTIONS.filter(a => a.general && designs.some(d => !airborne(d) && possible(d, a.id))).map(a => a.id));
  const own = new Set(designs.flatMap(ownTravel)), { travel } = designs.find(d => d.id === 'bit').moves;
  assert.deepEqual(new Set(ways.map(w => w.key).filter(key => !own.has(key))), anyone);
  for (const key of travel) assert.ok(ways.some(w => w.id === 'bit' && w.key === key), key);
  assert.ok(new Set(ways.map(w => w.id)).size >= 2, 'more than one of them travels');
  assert.equal(players[0], 'bit');
  assert.ok(players.length >= 2 && four.length === 4 && players.every(id => four.includes(id)));
  // Without a whole group of companions (here the largest one without Bit) the test goes on with who is there.
  const sizes = Map.groupBy(designs, d => d.group), bits = designs.find(d => d.id === 'bit').group;
  const [largest] = [...sizes].filter(([group]) => group !== bits).sort((a, b) => b[1].length - a[1].length)[0];
  const fewer = castOf(designs.filter(d => d.group !== largest));
  assert.ok(fewer.players.length >= 2 && fewer.ways.every(w => fewer.players.includes(w.id)));
  assert.equal(new Set(fewer.four).size, 4);
});

// ---------- hours ----------
// A line every `every` ms from `from` to `to`, with what `of(t)` says about the companion (null: it isn't there).
const lines = (from, to, of, { every = 1000, ...more } = {}) => Array.from({ length: Math.floor((to - from) / every) + 1 }, (_, i) => from + i * every)
  .map(t => { const c = of(t); return where(t, c && bit(c), { ...more, ...(c ? {} : { companions: [] }) }); });
const MIN = 60000, always = [{ t: 0, ids: ['bit'] }];
// Goes a little further every 15 s.
const lively = t => ({ x: 500 + 5 * (Math.floor(t / 15000) % 7) });

test('over hours: whoever keeps moving is fine, also with a pause, a switch off and on, and a window that moves', () => {
  assert.deepEqual(stuckSpells(lines(0, 60 * MIN, lively), always), []);
  // On the same spot for nine minutes, then paused for twenty, then nine more.
  const paused = [...lines(0, 9 * MIN, () => ({})), ...lines(9 * MIN + 1000, 29 * MIN, () => ({}), { paused: true }), ...lines(29 * MIN + 1000, 38 * MIN, () => ({}))];
  assert.deepEqual(stuckSpells(paused, always), []);
  // Switched off for half an hour, and back on the same spot.
  const off = [...lines(0, 5 * MIN, () => ({})), ...lines(5 * MIN + 1000, 35 * MIN, () => null), ...lines(35 * MIN + 1000, 40 * MIN, () => ({}))];
  assert.deepEqual(stuckSpells(off, [{ t: 0, ids: ['bit'] }, { t: 5 * MIN, ids: [] }, { t: 35 * MIN + 1000, ids: ['bit'] }]), []);
});

test('over hours: gone, not drawn, on the same spot and never arriving are found, with since when', () => {
  const found = (of, expected = always) => stuckSpells(lines(0, 30 * MIN, of), expected).map(({ id, what, from, to }) => [id, what, from / MIN, to / MIN]);
  assert.deepEqual(found(t => (t < 10 * MIN ? lively(t) : null)), [['bit', 'gone', 10, 30]]);
  assert.deepEqual(found(t => (t < 10 * MIN || t > 10.2 * MIN ? lively(t) : null)), [], 'for a moment');
  assert.deepEqual(found(t => ({ ...lively(t), shown: t < 10 * MIN || t > 12 * MIN })), [['bit', 'hidden', 10, 12]]);
  assert.deepEqual(found(t => (t < 10 * MIN ? lively(t) : { x: 700 })), [['bit', 'still', 10, 30]]);
  assert.deepEqual(found(t => (t < 10 * MIN ? lively(t) : { ...lively(t), on: null, moving: true, to: 'floor' })), [['bit', 'moving', 10, 30]]);
  // The window it stands on moves on and on, and it stands still on it.
  assert.deepEqual(found(t => { const dx = Math.round(t / 10000); return { x: 700 + dx, edge: { x1: 304 + dx, x2: 896 + dx, y: 300 } }; }), [['bit', 'still', 0, 30]]);
});

test('an overlay whose page says nothing any more, and one that started again', () => {
  const all = [...lines(0, 5 * MIN, lively), ...lines(8 * MIN, 9 * MIN, lively), { kind: 'frames', t: 12 * MIN }];
  assert.deepEqual(silences(all), [{ overlay: 'overlay-0', from: 5 * MIN, to: 8 * MIN }, { overlay: 'overlay-0', from: 9 * MIN, to: 12 * MIN }]);
  assert.deepEqual(silences([...lines(0, MIN, lively), ...lines(2 * MIN, 9 * MIN, lively, { every: 2 * MIN, paused: true })]), [], 'paused');
  const of = (kind, t, overlay = 'overlay-0') => ({ kind, t, overlay });
  assert.deepEqual(restarts([of('overlay', 1), of('started', 2), of('overlay', 3, 'overlay-1'), of('started', 4, 'overlay-1')]), []);
  assert.deepEqual(restarts([of('overlay', 1), of('started', 2), of('started', 900)]), [{ overlay: 'overlay-0', t: 900 }]);
  assert.deepEqual(restarts([of('overlay', 1), of('started', 2), of('overlay', 800), of('started', 900)]), [], 'made anew');
});

test('the settings window has a new page each time it opens; one that starts again while it is open is found', () => {
  // (Lines of a run on GitHub's Mac: the window open from the first minute to the second and again
  // after ten.)
  const page = (t, overlay) => ({ companions: 2, kind: 'started', overlay, t }), closed = t => ({ closed: true, kind: 'panel', t });
  const opened = (t, window) => [{ kind: 'panel', t, window }, { accessibility: true, cast: 2, kind: 'panel', reveal: null, settings: 3, t: t + 846 }, page(t + 2029, 'settings')];
  const run = [{ kind: 'overlay', monitor: 'display:1', overlay: 'overlay-0', t: 2793 }, page(6088, 'overlay-0'), ...opened(31381, 'win:20'), closed(66018), ...opened(600173, 'win:25'), closed(634640)];
  assert.deepEqual(restarts(run), []);
  assert.deepEqual(restarts(run.filter(e => !e.closed)), [{ overlay: 'settings', t: 602202 }], 'never closed');
  assert.deepEqual(restarts([...run, page(700000, 'overlay-0')]), [{ overlay: 'overlay-0', t: 700000 }], 'closing it says nothing about an overlay');
});

test('a Show me without an answer', () => {
  const asked = { kind: 'show_me', ticket: 3, id: 'bit', key: 'hook', t: MIN }, end = t => ({ kind: 'frames', t });
  assert.deepEqual(unanswered([asked, { kind: 'shown', ticket: 3, played: true, t: 2 * MIN }, end(60 * MIN)]), []);
  assert.deepEqual(unanswered([asked, { kind: 'shown', ticket: 4, played: true, t: 2 * MIN }, end(60 * MIN)]), [{ id: 'bit', key: 'hook', t: MIN }]);
  assert.deepEqual(unanswered([asked, end(3 * MIN)]), [], 'it may still come');
});
