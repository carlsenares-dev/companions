// The long random run for the website (tools/soak/scroll.mjs): how it tells a line of text again, when it says that one
// was there all along, that it refuses to look where there is nothing to see, and (in Chrome) that it does see a page world
// that loses its lines for a moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { changed, roundOf, soak, verdict } from './soak/scroll.mjs';
import { isLine, kindOf, sameLine, sameStretch, unchanged, hiddenBy, sameAround, sort } from './soak/lines.js';

const line = (id, x1, x2, y) => ({ id, x1, x2, y });
const CLIP = { l: 0, t: 0, r: 1000, b: 700 }, LOOK = { text: 'a line', w: 600, h: 24 };

test('a line under another id is the same one when it is of the same kind in nearly the same place', () => {
  const was = line('w12:t0', 300, 490, 400);
  assert.equal(sameLine(was, line('w80:t0', 300, 490, 400)), true);
  assert.equal(sameLine(was, line('w80:t1', 303, 470, 405)), true, 'a little off, and the second line of its element');
  assert.equal(sameLine(was, line('w80:h', 300, 490, 400)), false, 'the top of a heading');
  assert.equal(sameLine(was, line('w80:t0', 300, 490, 424)), false, 'the next line');
  assert.equal(sameLine(was, line('w80:t0', 480, 670, 400)), false, 'beside it');
  assert.deepEqual(['w3:t12', 'w3:h', 'w3:top', 'w3:top:inR'].map(kindOf), ['t', 'h', 'top', 'top:inR']);
  assert.deepEqual(['w3:t0', 'floor', 'air:1', undefined].map(isLine), [true, false, false, false]);
});

test('a place is one only in view, with room above it, inside its box and clear of the bars', () => {
  const at = { id: 'w3:top', x1: 100, y: 300, s: 4 };
  assert.equal(hiddenBy(at, CLIP), null);
  for (const [why, moved] of [['above the screen', { y: 60 }], ['below the floor', { y: 705 }], ['left of it', { x1: -5 }], ['cut off on the right', { x1: 950 }]])
    assert.equal(hiddenBy({ ...at, ...moved }, CLIP), 'scrolled out', why);
  assert.equal(hiddenBy(at, CLIP, [{ l: 0, r: 1000, t: 0, b: 250 }]), 'under a bar', 'its head reaches under it');
  assert.equal(hiddenBy(at, CLIP, [{ l: 0, r: 1000, t: 0, b: 230 }]), null);
  assert.equal(hiddenBy(at, CLIP, [{ l: 500, r: 600, t: 0, b: 700 }]), null, 'beside it');
  const bottom = [{ l: 0, r: 1000, t: 305, b: 340 }];
  assert.equal(hiddenBy(at, CLIP, bottom), null, 'just above it');
  assert.equal(hiddenBy({ ...at, id: 'w3:t0' }, CLIP, bottom), 'under a bar', 'the legs over a line\'s end hang down to it');
});

test('a line that comes back was there all along only if the page looked the same when the move ended', () => {
  const same = { was: LOOK, then: LOOK, now: LOOK, hidden: null, around: true, sameId: true };
  assert.deepEqual(sort(same), { wrong: 'missing for a moment' });
  assert.deepEqual(sort({ ...same, sameId: false }), { wrong: 'another id' });
  assert.deepEqual(sort({ ...same, was: { ...LOOK, text: 'another line' }, sameId: false }), { right: 'something else in its place' });
  assert.deepEqual(sort({ ...same, was: { ...LOOK, text: 'a line that was longer' } }), { wrong: 'missing for a moment after its text changed' });
  assert.deepEqual(sort({ ...same, then: undefined, sameId: false }), { right: 'taken out by the page' });
  assert.deepEqual(sort({ ...same, now: { ...LOOK, text: 'a longer line' } }), { right: 'changed by the page' });
  assert.deepEqual(sort({ ...same, hidden: 'scrolled out' }), { right: 'scrolled out' });
  assert.deepEqual(sort({ ...same, around: false }), { right: 'something moved into its room' });
  assert.equal(unchanged(LOOK, { ...LOOK, w: 590 }), false);
  const picture = {}, text = {};
  assert.equal(sameAround([[picture, 0, -80, 300, 60], [text, 0, -20, 300, 20]], [[text, 0, -20.3, 300, 20], [picture, 0, -80, 300, 60]]), true);
  assert.equal(sameAround([[picture, 0, -80, 300, 60]], [[picture, 0, -30, 300, 60]]), false, 'it came closer');
  assert.equal(sameAround([[picture, 0, -80, 300, 60]], []), false, 'it went away');
});

test('an element that goes on under another one\'s id has to be in the same stretch between those that stayed', () => {
  // Elements as the page links them: put(parent, ...children) is what the parent has from now on, and writes down who went.
  const went = new Map(), fresh = new Set(), el = name => ({ name, nodeType: 1, parentNode: null, kids: [] }), isFresh = n => fresh.has(n);
  const put = (parent, ...kids) => {
    parent.kids.forEach((n, i) => { if (!kids.includes(n)) { went.set(n, { parent, prev: parent.kids[i - 1] ?? null, next: parent.kids[i + 1] ?? null }); n.parentNode = null; } });
    kids.forEach((n, i) => Object.assign(n, { parentNode: parent, previousSibling: kids[i - 1] ?? null, nextSibling: kids[i + 1] ?? null, previousElementSibling: kids[i - 1] ?? null }));
    parent.kids = kids;
    return parent;
  };
  const made = name => { const n = el(name); fresh.add(n); return n; };
  const [a, x, b, c] = ['a', 'x', 'b', 'c'].map(el), list = put(el('list'), a, x, b, c);
  const copy = made('x');
  put(list, a, copy, b, c);
  assert.equal(sameStretch(x, copy, went, isFresh), true, 'in its place');
  assert.equal(sameStretch(x, a, went, isFresh), false, 'one that was there all along');
  const beyond = made('x');
  put(list, a, b, beyond, c);
  assert.equal(sameStretch(x, beyond, went, isFresh), false, 'on the other side of one that stayed');
  assert.equal(sameStretch(copy, beyond, went, isFresh), false);
  const other = made('x'), more = made('y');
  put(list, a, more, other, b, c);
  assert.equal(sameStretch(x, other, went, isFresh), true, 'with another new one beside it, between the same two');
  assert.equal(sameStretch(beyond, other, went, isFresh), false);
  const elsewhere = made('x');
  put(el('another list'), elsewhere);
  assert.equal(sameStretch(x, elsewhere, went, isFresh), false, 'under another parent');
  // A part of what went and the part in the same place of what came.
  const [h, p] = [el('h'), el('p')], card = put(el('card'), h, p), page = put(el('page'), card), [h2, p2] = [made('h'), made('p')], card2 = put(made('card'), h2, p2);
  put(page, card2);
  assert.equal(sameStretch(p, p2, went, isFresh), true);
  assert.equal(sameStretch(p, h2, went, isFresh), false, 'another part of it');
  assert.equal(sameStretch(h, h2, went, n => false), false, 'the new card was there before');
});

test('it looks inside where the code still says what it looks for, and stops otherwise', async () => {
  const files = await changed([['/engine/travel.js', 'let ok = true;', 'let ok = true; seen();']]);
  assert.match(files.get('/engine/travel.js'), /let ok = true; seen\(\);/);
  await assert.rejects(changed([['/engine/travel.js', 'let nothing = like(this);', '']]), /travel\.js doesn't have this place once/);
  await assert.rejects(changed([['/engine/travel.js', 'await', '']]), /doesn't have this place once/, 'more than once');
});

test('a seed plays the same rounds again: every page, screen and way to scroll, with eight that get about differently', () => {
  const read = file => JSON.parse(readFileSync(new URL(`../companions/${file}`, import.meta.url), 'utf8'));
  const designs = Object.fromEntries(read('index.json').map(id => [id, read(`${id}/design.json`)]));
  const rounds = Array.from({ length: 24 }, (_, i) => roundOf(5, i + 1, designs));
  assert.deepEqual(rounds, rounds.map((_, i) => roundOf(5, i + 1, designs)));
  assert.equal(new Set(rounds.map(r => `${r.page} ${r.screen} ${r.scroll}`)).size, 24);
  for (const { who } of rounds) {
    const ways = who.flatMap(id => [...new Set([designs[id].moves?.walk || 'walk', ...(designs[id].moves?.travel || [])])]);
    assert.equal(who.length, 8);
    assert.equal(new Set(ways).size, ways.length, who.join());
  }
});

test('nothing found is only all right when moves did end on lost ground', () => {
  const none = { rounds: 1, trips: 9, right: {}, wrong: {}, midway: { lost: 0, back: 0, late: 0, open: 0, longest: 0 }, found: {} };
  assert.equal(verdict({ ...none, right: { 'scrolled out': 3 } }).ok, true);
  assert.equal(verdict(none).ok, false);
  assert.match(verdict(none).lines.join('\n'), /nothing was tested/);
  assert.equal(verdict({ ...none, right: { 'scrolled out': 3 }, wrong: { 'another id': 1 }, found: { 'another id': 1 } }).ok, false);
});

test('it refuses options it doesn\'t understand', () => {
  const run = args => spawnSync(process.execPath, [fileURLToPath(new URL('soak/scroll.mjs', import.meta.url)), ...args], { encoding: 'utf8', timeout: 60000 }).status;
  for (const args of [['--for', '54o'], ['--seed', 'x'], ['--round', '0'], ['--sede', '3']]) assert.equal(run(args), 2, args.join(' '));
});

// One round in Chrome each, with something broken on purpose on the way to the browser.
const played = (more, round = 2, seed = 1) => soak({ seed, round, more }, () => {});
test('with every line gone for a frame now and then it says so', async () => {
  const { wrong, trips } = await played([['/web/page-world.js', 'cache = compose();', 'cache = compose(); if (t % 900 < 34) cache = { ...cache, surfaces: [] };']]);
  assert.ok(trips > 10, `${trips} trips`);
  assert.ok(wrong['missing for a moment'] > 5, JSON.stringify(wrong));
});
test('without the rule that ends such a move it counts none', async () => {
  const { right, wrong, midway, trips } = await played([['/runtime/index.js', 'const groundGone = me =>', 'const groundGone = me => false &&']]);
  assert.ok(trips > 10, `${trips} trips`);
  assert.deepEqual([right, wrong, midway.lost], [{}, {}, 0]);
});
// (Which page a round gets, and who is where on it, changes with every new companion. So it looks for a round in which the
// page replaces an element by its copy under somebody: one of the first twelve has to have it.)
test('with a line that goes on in the element beside the right one it says that somebody jumped', async () => {
  const more = [['/web/redraw.js', 'pairs.set(old, now); taken.add(now);', 'now = now.previousElementSibling ?? now.nextElementSibling ?? now; pairs.set(old, now); taken.add(now);'],
    ['/web/page-world.js', 'if (ids.has(el)) { news.delete(old); continue; }', '']];
  const said = [];
  let jumped = 0;
  for (let round = 1; round <= 12 && !jumped; round++) jumped = (await soak({ seed: 1, round, more }, line => said.push(line))).found.jumped ?? 0;
  assert.ok(jumped > 0, said.join(' | '));
});
// (Here only what the run sees of two of them is changed, not where they are: the page goes on as ever.)
test('one that is off the page and one that nobody sees are found', async () => {
  const { found } = await played([['/tools/soak/scroll-page.js', 'whereabouts(me);', `whereabouts(me === cast[0] ? (T.off ??= Object.create(me, { x: { value: -900 }, moving: { value: false } }))
    : me === cast[1] ? (T.unseen ??= Object.create(me, { alpha: { value: 0 } })) : me);`]], 7);   // (a page on a desktop: there is room)
  assert.ok(found.nowhere > 0 && found['out of sight'] > 0, JSON.stringify(found));
});
