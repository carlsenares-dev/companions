// A companion made from an app's icon, tested from outside: only against what maker/README.md and the heads of
// maker/app-icon/reader.js, maker/companions.js and engine/made-source.js promise. Whatever somebody does with it, no file of it
// gets out, and one that was colored by hand never loses its file by that; a name for it can always be kept; and what the reader
// answers can be used as it is. The icons and the names of the apps are made up here.
//   node --test tools/icon-outside.test.mjs        ICONS=2000 for more icons by chance, SEED=1000 for others, also of the steps by chance
import { keptApp } from './lib/kept-app.mjs';                 // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import { setImmediate as turn } from 'node:timers/promises';
import nodeTest from 'node:test';
import { Worker as Thread } from 'node:worker_threads';
import { cleanDesign } from '../engine/design-check.js';
import { cleanName, newMadeId, readMade, writeMade } from '../engine/made-file.js';
import { cleanSource } from '../engine/made-source.js';
import { readIcon } from '../maker/app-icon/reader.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import * as S from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { animated } from './lib/made-plays.mjs';
import { coloredFor } from './lib/made-skins.mjs';
import { file, menuOn, words } from './lib/menu-on.mjs';
import { tabs } from './lib/two-pages.mjs';

// What a page has and Node hasn't. (There is no Worker, so most icons here are read in the page, which says so each time.)
globalThis.requestAnimationFrame ??= does => setTimeout(() => does(performance.now()));
globalThis.cancelAnimationFrame ??= clearTimeout;
const { warn } = console;
console.warn = (...said) => { if (!String(said[0]).startsWith('The picture is worked out in the page')) warn(...said); };
// (One that hangs ends, and the others go on.)
const test = (name, ...more) => nodeTest(name, { timeout: Number(process.env.LIMIT) || 30_000, ...more.find(one => typeof one === 'object') }, more.find(one => typeof one === 'function'));
const ICONS = Number(process.env.ICONS) || 320, SEED = Number(process.env.SEED) || 0;
const idFor = n => `my-${String(n).padStart(12, '0')}`;
const byChance = seed => {
  const random = randomFrom(seedOf(`icon outside ${seed}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  return { whole, one: list => list[whole(0, list.length - 1)], chance: p => random() < p, color: () => `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}` };
};

// ---------- icons and apps nobody has ----------
function picture(width, height, colorAt) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const c = colorAt((x + 0.5) / width, (y + 0.5) / height); if (c) data.set([c[0], c[1], c[2], c[3] ?? 255], (y * width + x) * 4); }
  return { width, height, data };
}
const onTile = (color, sign) => (x, y) => (Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) > 0.44 ? null : sign(x, y) ?? color);
const kite = onTile([44, 92, 160], (x, y) => (Math.abs(x - 0.5) * 1.6 + Math.abs(y - 0.5) < 0.3 ? [250, 214, 90] : null));
const pond = onTile([236, 240, 232], (x, y) => { const far = Math.hypot(x - 0.5, y - 0.55); return far < 0.14 ? [30, 60, 70] : far < 0.3 ? [70, 160, 150] : null; });

// A tile or none, with up to five shapes on it, some of them holes; now and then no square, see-through all over, or noise.
function anyIcon(seed, side = 48) {
  const q = byChance(`picture ${seed}`), color = () => [q.whole(0, 255), q.whole(0, 255), q.whole(0, 255), q.chance(0.1) ? q.whole(0, 255) : 255];
  const [w, h] = q.chance(0.85) ? [side, side] : [q.whole(1, 2 * side), q.whole(1, 2 * side)], faint = q.chance(0.1) ? q.whole(1, 9) / 10 : 1, noise = q.chance(0.04);
  const tile = q.chance(0.75) ? color() : null, room = q.whole(0, 12) / 100, round = q.whole(0, 30) / 100;
  const inTile = (x, y) => { const u = Math.abs(x - 0.5), v = Math.abs(y - 0.5), half = 0.5 - room, inner = half - round; return u <= half && v <= half && (u <= inner || v <= inner || Math.hypot(u - inner, v - inner) <= round); };
  const shapes = Array.from({ length: q.whole(tile ? 0 : 1, 5) }, () => {
    const cx = q.whole(20, 80) / 100, cy = q.whole(20, 80) / 100, far = q.whole(1, 35) / 100, wide = q.whole(1, 12) / 100, turned = q.whole(0, 31) / 10, is = q.one(['disc', 'ring', 'bar', 'star', 'hole']);
    const its = is === 'hole' ? null : color();
    return (x, y) => {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), u = dx * Math.cos(turned) + dy * Math.sin(turned), v = dy * Math.cos(turned) - dx * Math.sin(turned);
      const isIn = is === 'ring' ? Math.abs(d - far) < wide / 2 : is === 'bar' ? Math.abs(u) < far && Math.abs(v) < wide : is === 'star' ? d < far * (0.4 + 0.6 * Math.abs(Math.cos(2.5 * Math.atan2(v, u)))) : d < far;
      return isIn ? { its } : null;
    };
  });
  return picture(w, h, (x, y) => {
    if (noise) return [q.whole(0, 255), q.whole(0, 255), q.whole(0, 255), q.whole(0, 255)];
    let now = tile && inTile(x, y) ? tile : null;
    for (const shape of shapes) { const got = shape(x, y); if (got && (got.its || !tile || inTile(x, y))) now = got.its; }
    return now && [now[0], now[1], now[2], (now[3] ?? 255) * faint];
  });
}
// How much of a picture is there, 0 to 1.
const solid = ({ width, height, data }) => { let n = 0; for (let i = 3; i < data.length; i += 4) n += data[i]; return n / 255 / (width * height); };
const SOUNDS = ['mo', 'ril', 'ta', 'quen', 'bra', 'zu', 'lim', 'os', 'fen', 'du', 'kri', 'wal'], CATEGORIES = [undefined, null, '', 'public.app-category.games', 'public.app-category.music', 'public.app-category.utilities', 'Education', 'constructor', '…'];
const SIGNS = ['a', 'B', 'z', '7', '2', ' ', ' ', '-', '.', '!', 'ß', 'e\u0301', 'Å', 'ж', 'ي', 'ل', 'ש', 'क्षि', 'กำ', 'に', '雲', '각', '\u1112\u1161\u11ab', '🪁', '👩🏽‍🚀', '🇧🇷', '1️⃣', '\u200b', '\u202e', '\n', '\u00a0'];
function appName(q) {
  const word = () => { const text = Array.from({ length: q.whole(1, 4) }, () => q.one(SOUNDS)).join(''); return text[0].toUpperCase() + text.slice(1); };
  if (q.chance(0.35)) return Array.from({ length: q.whole(0, 40) }, () => q.one(SIGNS)).join('');
  return `${Array.from({ length: q.whole(1, q.chance(0.3) ? 6 : 2) }, word).join(' ')}${q.one(['', '', ' 2', ' 365', ' 10', ' - Preview', '.app', ' (Beta)'])}`;
}

// ---------- what comes of them ----------
const reading = (picture, about = { name: 'Kitewell' }) => new Promise(done => { readIcon(picture, about, done); });
const fromIcon = (() => { const all = new Map(); return which => { if (!all.has(which)) all.set(which, reading(picture(64, 64, { kite, pond }[which]), { name: 'Kitewell' }).then(({ characters }) => characters)); return all.get(which); }; })();
const byHand = n => {
  const squares = [[3, 2], [4, 2], [2, 3], [3, 3], [4, 3], [5, 3], [2, 4], [3, 4], [4, 4], [5, 4], [3, 5], [4, 5]];
  return S.paint(S.paint(S.emptySource('noLegs', 9, 9), 'front', squares, `#${(0x2f7a90 + n * 311).toString(16).padStart(6, '0')}`), 'front', [[3, 3], [4, 3]], '#1a2438');
};
const built = (source, name = 'Kitewell') => { const { design, problem } = build(source, { name }); assert.ok(design, `it can't be built: ${JSON.stringify(problem)}`); return { design, source, name }; };
const textOf = (id, source, name) => writeMade({ design: { ...built(source, name).design, id }, source });
const renamed = (text, name) => { const all = JSON.parse(text); all.design.name = name; return JSON.stringify(all); };
const SKIN_FILE = readFileSync(new URL('./skin/saved-1.json', import.meta.url), 'utf8');

const isMarked = source => !!source && typeof source === 'object' && Object.hasOwn(source, 'icon');
const refused = (answer, code) => { assert.equal(answer?.refused?.code, code, JSON.stringify(answer)); assert.ok(answer.refused.text.trim()); };
const done = (answer, what = '') => { assert.ok(answer && !answer.refused && !answer.ask && !answer.unsure, `${what}: ${JSON.stringify(answer)}`); return answer; };

// ---------- an app with windows, and what it wrote as a file ----------
async function anApp(t, windows = 1) {
  const app = keptApp(), world = { app, out: [], windows: [], files: app.made.files, drafts: app.drafts.files };
  app.answers.save_as_file = ({ id }) => { world.out.push([id, app.made.files.get(id)]); return 'saved'; };
  world.open = async () => { const window = await app.open(); world.windows.push(window); return window; };
  world.restart = async (n = 1) => {
    for (const { drafts } of world.windows) await drafts.flush();
    app.restart(); world.windows = [];
    while (world.windows.length < n) await world.open();
    return world.windows[0];
  };
  while (world.windows.length < windows) await world.open();
  t.after(() => app.restart());
  return world;
}
// Nobody gets this one as a file, from no window, and hears why.
async function staysHere({ files, windows, out }, id, what = '') {
  const text = files.get(id);
  assert.equal(JSON.parse(text ?? '{}').source?.icon, true, `${what}: its file says where it's from`);
  for (const { made, asked } of windows) {
    const before = [[...files], out.length, asked.filter(([command]) => command === 'save_as_file').length];
    assert.equal(made.canSave(id), false, `${what}: "Save as a file" isn't offered`);
    const answer = await made.saveFile(id);
    refused(answer, 'icon');
    assert.deepEqual([answer.refused.text, answer.text, answer.file, answer.saved], [words('made.save.no.icon'), undefined, undefined, undefined], what);
    assert.deepEqual([[...files], out.length, asked.filter(([command]) => command === 'save_as_file').length], before, `${what}: nothing is written`);
    assert.ok(made.isFromIcon(id), what);
    assert.ok(!made.get(id).locked, `${what}: it can still be changed`);
  }
}
// Everybody gets this one as a file, from every window, to the letter.
async function goesOut({ files, windows, out }, id, what = '') {
  const text = files.get(id);
  assert.ok(text && !isMarked(JSON.parse(text).source), `${what}: nothing says that it's from an icon`);
  for (const { made } of windows) {
    assert.equal(made.canSave(id), true, `${what}: "Save as a file" is offered`);
    assert.deepEqual(await made.saveFile(id), { id, saved: true }, what);
    assert.deepEqual(out.at(-1), [id, text], what);
    assert.ok(!made.isFromIcon(id), what);
  }
}
async function settled(world) { for (const { drafts } of world.windows) await drafts.flush(); for (let i = 0; i < 6; i++) await turn(); }

// ---------- everything somebody can do with one ----------
const opened = async (window, id) => { const got = await window.drafts.open(id); assert.ok(!got.refused, JSON.stringify(got)); return got; };
const use = async (window, id, source, name = 'Kitewell') => done(await window.drafts.use(id, built(source, name)), 'use');
const keep = async (window, id, source, name = 'Kitewell') => { const kept = window.drafts.keep(id, source, name); await window.drafts.flush(); return kept; };
const dab = (source, color = '#c2417a') => S.paint(source, 'front', [firstSquare(source)], color);
const squaresOf = ({ front: { art } }) => art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]])));
const firstSquare = source => squaresOf(source)[0];

// Each gives the ids of what is there then and comes from the one it was done to.
const WAYS = {
  'nothing at all': async (world, id) => [id],
  'coloring it': async ({ windows: [a] }, id) => { const { source, name } = await opened(a, id); await keep(a, id, dab(source), name); await use(a, id, dab(source), name); return [id]; },
  'another name': async ({ windows: [a] }, id) => { done(await a.made.change(id, { name: 'Bramble' })); assert.equal(a.made.nameOf(id), 'Bramble'); return [id]; },
  'another name in the editor': async ({ windows: [a] }, id) => { const { source } = await opened(a, id); await use(a, id, source, 'Thistle'); return [id]; },
  'a skin of its own': async ({ windows: [a] }, id) => {
    const { source, name } = await opened(a, id), next = S.addSkin(source, coloredFor(source, 1));
    assert.equal(next.skins?.length, 1);
    await use(a, id, next, name);
    const again = await opened(a, id);
    await use(a, id, S.renameSkin(again.source, next.skins[0].id, 'Dusk'), name);
    return [id];
  },
  'an animation of its own': async ({ windows: [a] }, id) => {
    const { source, name } = await opened(a, id), { source: next, picked } = S.keepPlay(source, animated(source, 'idle', 1), { pick: true });
    assert.ok(picked);
    await use(a, id, next, name);
    return [id];
  },
  'its skin and its animation taken away again': async ({ windows: [a] }, id) => {
    const { source, name } = await opened(a, id), skin = coloredFor(source, 2), out = animated(source, 'sleep', 2), more = S.keepPlay(S.addSkin(source, skin), out, { pick: true }).source;
    await use(a, id, more, name);
    const { source: now } = await opened(a, id);
    await use(a, id, S.removePlay(S.removeSkin(now, skin.id), out.play.id), name);
    return [id];
  },
  'its file taken in beside it': async ({ windows: [a], files }, id) => {
    const text = renamed(files.get(id), 'Thistle'), question = await a.made.takeIn(text);
    assert.equal(question.ask, 'replace', JSON.stringify(question));
    const { id: second } = done(await a.made.takeIn(text, { how: 'both' }));
    assert.notEqual(second, id);
    return [id, second];
  },
  'its file taken in with "Replace"': async ({ windows: [a], files, t }, id) => {
    const menu = menuOn(t, a), text = renamed(files.get(id), 'Thistle');
    await menu.take(file('incoming.json', text));
    const was = new Set(files.keys());
    await menu.press(menu.rows().at(-1), 'Replace Kitewell');
    const now = [...files.keys()].filter(one => !was.has(one));
    assert.deepEqual([now.length, files.has(id)], [1, false], 'the new one is there and the old one is gone');
    return now;
  },
  'its file taken in after it was deleted': async ({ windows: [a], files }, id) => {
    const text = files.get(id);
    done(await a.made.remove(id));
    const { id: second } = done(await a.made.takeIn(text));
    assert.notEqual(second, id);
    return [second];
  },
  'deleting it, and Undo': async ({ windows: [a] }, id) => {
    const { rev } = done(await a.made.remove(id));
    assert.equal(a.made.canSave(id), false);
    refused(await a.made.saveFile(id), 'gone');
    done(await a.made.restore(id, rev));
    return [id];
  },
  'deleting it, and back from the list after the app was closed': async (world, id) => {
    done(await world.windows[0].made.remove(id));
    const window = await world.restart(2), { rows } = await window.made.deleted(), row = rows.find(one => one.id === id);
    done(await window.made.restoreDeleted(row));
    return [id];
  },
  'going on with it after the app was closed': async (world, id) => {
    const { source, name } = await opened(world.windows[0], id);
    await keep(world.windows[0], id, dab(source), name);
    const window = await world.restart(2), again = await opened(window, id);
    assert.equal(again.from, 'draft');
    await use(window, id, again.source, again.name);
    return [id];
  },
  'discarding what was colored, Undo, and "Use it"': async ({ windows: [a] }, id) => {
    const { source, name } = await opened(a, id);
    await keep(a, id, dab(source), name);
    done(await a.drafts.discard(id));
    done(await a.drafts.undoDiscard(id));
    const again = await opened(a, id);
    assert.equal(again.from, 'draft');
    await use(a, id, again.source, again.name);
    return [id];
  },
  'deleting it elsewhere while it is being colored': async ({ windows: [a, b] }, id) => {
    const { source, name } = await opened(a, id);
    done(await b.made.remove(id));
    const { id: second } = await use(a, id, dab(source), name);
    assert.notEqual(second, id);
    return [second];
  },
  'deleting it with an unfinished drawing, and both back': async ({ windows: [a] }, id) => {
    const { source, name } = await opened(a, id);
    await keep(a, id, dab(source), name);
    const { rev } = done(await a.made.remove(id));
    done(await a.made.restore(id, rev));
    const again = await opened(a, id);
    assert.equal(again.from, 'draft');
    await use(a, id, again.source, again.name);
    return [id];
  },
  'coloring it in two windows at once': async ({ windows: [a, b] }, id) => {
    const one = await opened(a, id), two = await opened(b, id);
    await use(a, id, dab(one.source), one.name);
    const { id: second } = await use(b, id, dab(two.source, '#3f8f6b'), two.name);
    assert.notEqual(second, id, 'nobody\'s work is written over');
    return [id, second];
  },
  'a new one that begins with it': async ({ windows: [a] }, id) => {
    const { source } = await opened(a, id), second = newMadeId();
    await keep(a, second, dab(source), 'Thistle');
    await use(a, second, (await opened(a, second)).source, 'Thistle');
    return [id, second];
  },
  'off the screen and back': async ({ windows: [a] }, id) => { await a.made.setOnScreen(id, false); await a.made.setOnScreen(id, true); return [id]; },
};
for (const [what, does] of Object.entries(WAYS)) {
  test(`${what}: one from an app's icon still can't be saved as a file, one colored by hand still can`, async t => {
    const sources = { icon: (await fromIcon('kite'))[0].source, hand: byHand(1) };
    for (const [from, source] of Object.entries(sources)) {
      const world = Object.assign(await anApp(t, 2), { t }), check = from === 'icon' ? staysHere : goesOut, [{ made }] = world.windows;
      done(await made.addDrawn(idFor(1), built(source)), 'add');
      await check(world, idFor(1), 'at the beginning');
      const ids = await does(world, idFor(1));
      await settled(world);
      for (const id of ids) await check(world, id, what);
      assert.deepEqual([...world.files.keys()].sort(), [...ids].sort(), 'and there is nothing else');
      await world.restart(2);
      for (const id of ids) await check(world, id, `${what}, and the app opened anew`);
    }
  });
}

test('each of the companions the reader offers for an icon is one that can\'t be saved', async t => {
  const world = await anApp(t);
  let n = 1;
  for (const which of ['kite', 'pond']) for (const { design, source } of await fromIcon(which)) {
    done(await world.windows[0].made.addDrawn(idFor(n), { design, source, name: world.windows[0].made.freeName('Kitewell') }));
    await staysHere(world, idFor(n++), `${which} ${n}`);
  }
});

test('"Save as a file" that is pressed in the same moment as "Use it" writes no file either', async t => {
  const { windows: [{ made, drafts }], out } = await anApp(t), [{ design, source }] = await fromIcon('kite');
  const adding = made.addDrawn(idFor(1), { design, source, name: 'Kitewell' }), first = made.saveFile(idFor(1));
  done(await adding);
  assert.ok((await first).refused);
  const using = drafts.use(idFor(1), built(dab(source))), second = made.saveFile(idFor(1));
  refused(await second, 'icon');
  done(await using);
  const naming = made.change(idFor(1), { name: 'Bramble' }), third = made.saveFile(idFor(1));
  refused(await third, 'icon');
  done(await naming);
  assert.deepEqual(out, []);
});

test('in a browser tab nothing of it comes for a download, and the one next to it does', async () => {
  const world = tabs(), page = await world.open(), other = await world.open(), [{ design, source }] = await fromIcon('pond');
  done(await page.made.addDrawn(idFor(1), { design, source, name: 'Kitewell' }));
  done(await page.made.addDrawn(idFor(2), built(byHand(2), 'Bramble')));
  await world.heard();
  for (const { made } of [page, other]) {
    const answer = await made.saveFile(idFor(1));
    refused(answer, 'icon');
    assert.deepEqual([made.canSave(idFor(1)), Object.keys(answer)], [false, ['refused']]);
    assert.deepEqual(await made.saveFile(idFor(2)), { id: idFor(2), text: world.text(idFor(2)), file: 'Bramble.companion.json' });
  }
});

test('one takes the other\'s place with "Replace": what was colored by hand can be saved, what is from an icon can\'t', async t => {
  const sources = { icon: (await fromIcon('pond'))[0].source, hand: byHand(4) };
  for (const [from, to] of [['icon', 'hand'], ['hand', 'icon']]) {
    const world = await anApp(t, 2), [window] = world.windows, menu = menuOn(t, window);
    done(await window.made.addDrawn(idFor(1), built(sources[from])));
    await menu.take(file('incoming.json', textOf(idFor(1), sources[to], 'Thistle')));
    await menu.press(menu.rows().at(-1), 'Replace Kitewell');
    const now = [...world.files.keys()];
    assert.deepEqual([now.length, now[0] === idFor(1)], [1, false]);
    await (to === 'icon' ? staysHere : goesOut)(world, now[0], `${to} in the place of ${from}`);
    done(await window.made.restore(idFor(1)));
    await (from === 'icon' ? staysHere : goesOut)(world, idFor(1), `${from}, back beside ${to}`);
  }
});

test('a companion of a player\'s skin can be saved whatever is done to it', async t => {
  const world = await anApp(t), { id } = done(await world.windows[0].made.takeIn(SKIN_FILE));
  await goesOut(world, id, 'from its file');
  done(await world.windows[0].made.change(id, { name: 'Bramble' }));
  const { id: second } = done(await world.windows[0].made.takeIn(world.files.get(id), { how: 'both' }));
  const { rev } = done(await world.windows[0].made.remove(id));
  done(await world.windows[0].made.restore(id, rev));
  for (const one of [id, second]) await goesOut(world, one, 'after all of that');
});

test('its card says why in the place of the button, and the other\'s has the button', async t => {
  const world = await anApp(t), menu = menuOn(t, world.windows[0]), { made } = world.windows[0], [{ design, source }] = await fromIcon('kite');
  done(await made.addDrawn(idFor(1), { design, source, name: 'Kitewell' }));
  done(await made.addDrawn(idFor(2), built(byHand(1))));
  const says = id => { const { textContent: text } = menu.card(id); return [text.includes(words('made.saveFile')), text.includes(words('made.saveIcon'))]; };
  assert.deepEqual([says(idFor(1)), says(idFor(2))], [[false, true], [true, false]]);
});

// ---------- in the editor ----------
// Everything the screen of the editor can ask for, by chance.
function anyAct(work, q) {
  const { source } = work.now(), view = work.state().view, [w, h] = work.size(), square = () => [q.whole(0, w - 1), q.whole(0, h - 1)], at = ([c, r]) => [c + 0.5, r + 0.5], part = q.one(['eyes', 'arms', 'legs', 'hanging', 'mouth']);
  const ACTS = {
    stroke() { work.tool(q.one(['pencil', 'pencil', 'eraser'])); work.choose(q.color()); work.down(at(square())); work.move([at(square()), at(square())]); work.up(); },
    fill() { work.tool('fill'); work.choose(q.color()); work.down(at(square())); work.up(); },
    shift: () => work.shift([q.whole(-2, 2), q.whole(-2, 2)]), edge() { work.edge(q.one(['left', 'top', 'right', 'bottom']), q.one([-1, 1])); work.yes(); },
    kind: () => work.kind(q.one(['legs', 'noLegs', 'floats'])), firm: () => work.firm(q.chance(0.5)), faces() { work.faces(q.chance(0.5)); work.yes(); },
    side() { work.side(q.one(['front', 'plain', 'drawn', 'drawn']), q.chance(0.3)); work.yes(); }, look: () => work.look(q.one(['front', 'side'])),
    none: () => { work.known(part); work.none(part); }, find: () => { work.known(part); work.find(); }, frame() { work.aim('frame', part); work.down(at(square())); work.move([at(square())]); work.up(); },
    select() { work.tool('select'); work.down(at(square())); work.move([at(square())]); work.up(); if (q.chance(0.5)) work.flip(q.one(['across', 'down'])); else { work.copy(q.chance(0.5)); work.paste(); work.nudge([1, 0]); work.confirm([0, 0]); } work.unselect(); },
    skin: () => { const skin = view === 'front' && build(source, { name: 'Any' }).design && coloredFor(source, q.whole(1, 999)); if (skin) work.visited({ source: S.addSkin(source, skin), id: skin.id }); },
    animation: () => { const out = build(source, { name: 'Any' }).design && animated(source, 'idle', q.whole(1, 99)); if (out) work.visited({ source: S.keepPlay(source, out, { pick: true }).source, id: out.play.id, used: true }); },
    gone: () => { if (source.plays) work.removeOwn(q.one(source.plays).id); }, undo: () => work.undo(), redo: () => work.redo(), mirror: () => work.mirror(),
  };
  const what = q.one(Object.keys(ACTS));
  ACTS[what]();
  return what;
}
test('nothing that is done in the editor takes the mark away or gives it to another drawing, not even with what was copied', async () => {
  const clipboard = { piece: null }, did = new Set();
  const starts = [...await fromIcon('kite'), ...await fromIcon('pond')].map(({ source }) => source), hands = [byHand(1), byHand(2), byHand(3)];
  for (let seed = 0; seed < 24; seed++) {
    const q = byChance(`editor ${SEED + seed}`), steps = [], isIcon = seed % 2 === 0, start = isIcon ? q.one(starts) : q.one(hands), said = [];
    const work = createWork({ source: start, name: 'Kitewell' }, { clipboard, kept: about => steps.push(about) });
    for (let i = 0; i < 40; i++) { said.push(anyAct(work, q)); }
    work.close();
    for (const { source } of [...steps, work.now()]) {
      assert.deepEqual([isMarked(source), source.icon], isIcon ? [true, true] : [false, undefined], `${seed}: ${said.join(', ')}`);
      assert.deepEqual(cleanSource(structuredClone(source)), source, `${seed}: its file isn't locked by it: ${said.join(', ')}`);
    }
    if (steps.length > 5) said.forEach(one => did.add(one));
  }
  assert.ok(did.size >= 14, `not much was done: ${[...did]}`);
});

// ---------- files somebody changed ----------
// text(id) is the file of one from an icon. Each gives another file of it.
const FALSE = { false: false, 'the number 1': 1, 'the number 0': 0, yes: 'yes', 'the word true': 'true', nothing: '', null: null, 'a list': [true], 'an object': {} };
const withSource = (text, change) => { const all = JSON.parse(text); all.source = change(all.source); return JSON.stringify(all); };
test('a file in which somebody wrote another word for the mark still doesn\'t get out, and nothing writes over it', async () => {
  const [{ source }] = await fromIcon('kite');
  for (const [what, value] of Object.entries(FALSE)) {
    const world = tabs(), page = await world.open(), text = withSource(textOf(idFor(1), source), was => ({ ...was, icon: value }));
    world.write(idFor(1), text);
    await world.heard();
    const late = await world.open();
    for (const { made, runtime } of [page, late]) {
      assert.ok(runtime.inspect.all[idFor(1)], `${what}: it's still here`);
      assert.deepEqual([made.canSave(idFor(1)), !!made.isFromIcon(idFor(1)), made.get(idFor(1)).locked], [false, true, true], what);
      refused(await made.saveFile(idFor(1)), 'icon');
      refused(await made.change(idFor(1), { name: 'Bramble' }), 'newer');
    }
    assert.equal(world.text(idFor(1)), text, what);
  }
});
test('however the mark is spelled in the file, and beside whatever a newer version wrote, it counts', async () => {
  const [{ source }] = await fromIcon('kite'), text = textOf(idFor(1), source);
  assert.ok(text.includes('"icon":true'));
  const ways = {
    'an escaped letter': text.replace('"icon"', '"\\u0069con"'), 'spaces and lines': JSON.stringify(JSON.parse(text), null, 2).replaceAll('\n', '\r\n'),
    'said twice': text.replace('"icon":true', '"icon":true,"icon":false'), 'a source of a newer version': withSource(text, was => ({ ...was, by: 2 })),
    'something unknown in it': withSource(text, was => ({ ...was, later: { on: true } })), 'something unknown beside it': JSON.stringify({ ...JSON.parse(text), later: 1 }),
    'a drawing that is none': withSource(text, was => ({ ...was, front: null })), 'a plan nobody knows': withSource(text, was => ({ ...was, plan: 'later' })), 'only the mark is left': withSource(text, () => ({ icon: true })),
  };
  for (const [what, changed] of Object.entries(ways)) {
    const world = tabs();
    world.write(idFor(1), changed);
    const { made } = await world.open();
    assert.equal(made.canSave(idFor(1)), false, what);
    refused(await made.saveFile(idFor(1)), 'icon');
    assert.equal(world.text(idFor(1)), changed, what);
  }
  // The whole file from a newer version, damaged or too long: nobody gets that either.
  for (const changed of [text.replace('"version":1', '"version":2'), text.slice(0, -9), text + ' '.repeat(300 * 1024)]) {
    const world = tabs(), page = await world.open();
    done(await page.made.addDrawn(idFor(1), built(source)));
    world.write(idFor(1), changed);
    await world.heard();
    for (const { made } of [page, await world.open()]) { assert.equal(made.canSave(idFor(1)), false); assert.ok((await made.saveFile(idFor(1))).refused); }
  }
});
test('the same words in the files of others don\'t keep those from getting out', async () => {
  const text = textOf(idFor(1), byHand(1), 'icon'), ways = {
    'its name is "icon"': text, 'something unknown in it': withSource(text, was => ({ ...was, later: { icon: true } })), 'a source of a newer version': withSource(text, was => ({ ...was, by: 2 })),
    'one from an icon where somebody took the mark out': withSource(textOf(idFor(1), (await fromIcon('kite'))[0].source, 'icon'), ({ icon, ...was }) => was),
  };
  for (const [what, changed] of Object.entries(ways)) {
    const world = tabs();
    world.write(idFor(1), changed);
    const { made } = await world.open();
    assert.deepEqual([made.canSave(idFor(1)), !!made.isFromIcon(idFor(1))], [true, false], what);
    assert.deepEqual(await made.saveFile(idFor(1)), { id: idFor(1), text: changed, file: 'icon.companion.json' }, what);
  }
});
test('a file that changes while the menu is open counts as it is now, in both directions', async () => {
  const world = tabs(), { made } = await world.open(), [{ source }] = await fromIcon('kite'), marked = textOf(idFor(1), source), plain = textOf(idFor(1), byHand(1));
  for (const [text, can] of [[plain, true], [marked, false], [plain, true], [marked, false]]) {
    world.write(idFor(1), text);
    await world.heard();
    assert.equal(made.canSave(idFor(1)), can);
    const answer = await made.saveFile(idFor(1));
    if (can) assert.equal(answer.text, plain); else refused(answer, 'icon');
  }
});
test('an unfinished drawing with the mark opens with it, and one with another word for it isn\'t touched', async t => {
  const world = await anApp(t), [a] = world.windows, [{ source }] = await fromIcon('pond');
  await keep(a, idFor(1), source, 'Kitewell');
  const text = world.drafts.get(idFor(1));
  assert.equal(JSON.parse(text).source.icon, true);
  const b = await world.restart();
  assert.equal((await opened(b, idFor(1))).source.icon, true);
  world.app.restart();
  const strange = text.replace('"icon":true', '"icon":"yes"');
  world.drafts.set(idFor(1), strange);
  world.windows = [];
  const c = await world.open();
  assert.ok((await c.drafts.open(idFor(1))).refused);
  await world.restart();
  assert.equal(world.drafts.get(idFor(1)), strange);
});

// ---------- by chance: where each one comes from ----------
// Every drawing has a square in a color that says where it's from, and no step here touches it. So whatever became of a drawing,
// under whatever id and name, in a file or a draft, the color says whether it has to have the mark.
const TAGS = { icon: '#1c0a', hand: '#4a9d' };
const tagged = (source, from, n) => S.paint(source, 'front', [firstSquare(source)], `${TAGS[from]}${n.toString(16).padStart(2, '0')}`);
const isTag = color => Object.values(TAGS).some(tag => color.toLowerCase().startsWith(tag));
const fromOf = source => { const all = Object.keys(TAGS).filter(from => Object.values(source.colors ?? {}).some(color => color.startsWith(TAGS[from]))); assert.equal(all.length, 1, `it has a square of ${all.join(' and ') || 'nobody'}`); return all[0]; };
function lineage({ files, drafts, windows, out }, what) {
  for (const [kind, all] of Object.entries({ files, drafts })) for (const [id, text] of all) {
    const { source } = JSON.parse(text), from = fromOf(source);
    assert.deepEqual([from, source.icon], [from, from === 'icon' ? true : undefined], `${what}: ${kind} ${id}`);
    if (kind === 'files') for (const { made } of windows) assert.deepEqual([from, made.canSave(id)], [from, from !== 'icon'], `${what}: ${id}`);
  }
  for (const [id, text] of out) assert.equal(fromOf(JSON.parse(text).source), 'hand', `${what}: ${id} got out`);
}
const letters = source => Object.entries(source.colors).filter(([, color]) => !isTag(color)).map(([ch]) => ch);
const free = source => squaresOf(source).filter(([c, r]) => !isTag(source.colors[source.front.art[r][c]]));
const STEPS = {
  squares: (source, q) => S.paint(source, 'front', free(source).filter(() => q.chance(0.2)), q.color()), 'a color': (source, q) => (letters(source).length ? S.changeColor(source, q.one(letters(source)), q.color()) : source),
  edges: (source, q) => S.resize(source, 'front', { [q.one(['left', 'top', 'right', 'bottom'])]: 1 }), shift: (source, q) => S.shift(S.resize(source, 'front', { left: 1, top: 1 }), 'front', -1, -1),
  over: (source, q) => S.flip(source, 'front', [0, 0, source.front.art[0].length - 1, source.front.art.length - 1], q.one(['across', 'down'])),
  body: (source, q) => S.setKind(source, q.one(['legs', 'noLegs', 'floats'])), firm: source => S.setFirm(source, !source.firm), looks: (source, q) => S.setFacing(source, q.chance(0.5)), side: (source, q) => S.setSide(source, { from: q.one(['front', 'plain', 'drawn']) }),
  eyes: source => S.setPart(source, 'front', 'eyes', { how: 'none' }), 'a move': (source, q) => S.pickMove(source, 'idle', [q.one(['peekaboo', 'topple', 'popup'])]), skin: (source, q) => { const skin = coloredFor(source, q.whole(1, 500)); return skin ? S.addSkin(source, skin) : source; },
  'no skin': source => (source.skins ? S.removeSkin(source, source.skins[0].id) : source), animation: (source, q) => { const its = animated(source, q.one(['idle', 'sleep']), q.whole(1, 90)); return its ? S.keepPlay(source, its, { pick: true }).source : source; },
  'no animation': source => (source.plays ? S.removePlay(source, source.plays[0].id) : source),
};
function changed(source, q) {
  for (let i = q.whole(1, 3); i > 0; i--) { const next = STEPS[q.one(Object.keys(STEPS))](source, q); if (build(next, { name: 'Any' }).design) source = next; }
  return source;
}
test('hundreds of steps by chance in two windows, with the app closed in between: every drawing keeps where it is from', async t => {
  const did = new Map(), icons = [...await fromIcon('kite'), ...await fromIcon('pond')], endings = { icon: 0, hand: 0 };
  for (let seed = 0; seed < 50; seed++) {
    const world = await anApp(t, 2), q = byChance(`steps ${SEED + seed}`), said = [];
    let n = 0, away = null;                                    // (the drawing that was discarded last)
    const isAnswer = answer => { said.push(answer?.refused ? `no: ${answer.refused.code}` : 'yes'); return answer; };
    async function another(from) {
      const id = idFor(1000 + ++n), source = tagged(from === 'icon' ? q.one(icons).source : byHand(n), from, n % 256);
      isAnswer(await q.one(world.windows).made.addDrawn(id, built(source, q.one(world.windows).made.freeName('Kitewell'))));
    }
    // Its own file under another name, or that of another drawing which has the same id.
    function fileWith(id) {
      if (q.chance(0.5)) return renamed(world.files.get(id), `Thistle ${++n}`);
      const from = q.one(['icon', 'hand']);
      return textOf(id, tagged(from === 'icon' ? q.one(icons).source : byHand(++n), from, n % 256), 'Thistle');
    }
    for (const from of ['icon', 'hand', 'icon', 'hand']) await another(from);
    for (let step = 0; step < 45; step++) {
      const window = q.one(world.windows), { made, drafts } = window, ids = [...world.files.keys()], id = ids.length ? q.one(ids) : null, draft = world.drafts.size ? q.one([...world.drafts.keys()]) : id;
      const ACTS = {
        new: () => another(q.one(['icon', 'hand'])), name: () => made.change(id, { name: made.freeName(q.one(['Kitewell', 'Bramble', 'A name that is longer than any can be'])) }),
        async color() { const one = q.one([id, draft]), got = await drafts.open(one); if (!got.refused) { const kept = drafts.keep(one, changed(got.source, q), got.name); if (q.chance(0.8)) { await drafts.flush(); return kept; } } return got; },
        async use() { const one = q.one([id, draft]), got = await drafts.open(one); return got.refused ? got : drafts.use(one, built(changed(got.source, q), got.name || 'Kitewell')); },
        async begin() { const got = await drafts.open(q.one([id, draft])); return got.refused ? got : drafts.use(newMadeId(), built(changed(got.source, q), 'Thistle')); },
        both: () => made.takeIn(fileWith(id), { how: 'both', like: id }), async replace() { const got = await made.takeIn(fileWith(id), { how: 'both', like: id }); return got.refused || got.id === id ? got : made.remove(id); },
        async same() { const got = await made.takeIn(world.files.get(id)); assert.deepEqual([got.id, got.same], [id, true], 'it is there already'); return got; },
        delete: () => made.remove(id), async undo() { const { rows } = await made.deleted(); return rows.length ? made.restoreDeleted(q.one(rows)) : null; }, back: () => made.restore(id), async discard() { const got = await drafts.discard(draft); if (!got?.refused) away = { drafts, id: draft }; return got; }, undiscard: () => (away ? away.drafts.undoDiscard(away.id) : null),
        save: () => made.saveFile(id), async close() { await world.restart(q.whole(1, 2)); away = null; }, async screen() { await made.setOnScreen(id, q.chance(0.5)); },
      };
      const what = !ids.length ? 'new' : q.one(Object.keys(ACTS).filter(one => ids.length < 14 || !['new', 'both', 'begin'].includes(one)));
      said.push(what);
      const answer = await ACTS[what]();
      if (answer !== undefined && what !== 'new') isAnswer(answer);
      if (answer !== null && !answer?.refused) did.set(what, (did.get(what) ?? 0) + 1);
      await turn();
      lineage(world, `${seed}: ${said.join(', ')}`);
    }
    await settled(world);
    for (const [id, text] of world.files) { const from = fromOf(JSON.parse(text).source); endings[from]++; await (from === 'icon' ? staysHere : goesOut)(world, id, `${seed}: ${said.join(', ')}`); }
    world.app.restart();
  }
  assert.deepEqual([did.size, Math.min(...did.values()) >= 10, endings.icon > 100, endings.hand > 100], [16, true, true, true], `what was done: ${JSON.stringify([...did])}, in the end: ${JSON.stringify(endings)}`);
}, { timeout: 180_000 });

// ---------- names ----------
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' }), signsOf = text => Array.from(segmenter.segment(text), one => one.segment);
// A name that was given for an app: nobody has it, it's kept as it is, and it is the app's, whole or cut between two characters,
// with a number behind it where it has to have one.
function goodName(name, asked, taken) {
  const what = `${JSON.stringify(asked)} became ${JSON.stringify(name)}`, its = cleanName(asked), signs = signsOf(its), usual = words('made.myDrawing');
  assert.ok(typeof name === 'string' && name.trim() && cleanName(name) === name, `${what}: it's kept as it is`);
  assert.ok(!taken.has(name), `${what}: nobody has it`);
  if (its && !taken.has(its)) { assert.equal(name, its, what); return; }
  const [, stem = null] = name.match(/^(.*) \d+$/su) ?? [];
  if (!its || (stem === usual && signs[0].length > 300)) { assert.ok(name === usual || stem === usual, what); return; }
  assert.ok(stem && signs.some((_, i) => signs.slice(0, i + 1).join('').trimEnd() === stem), `${what}: its beginning is whole`);
  // (No shorter than it has to be: with one more character of it there would be no room.)
  const more = signs.slice(0, signsOf(stem).length + 1).join('');
  if (more !== stem && more.trimEnd() !== stem) assert.notEqual(cleanName(`${more}${name.slice(stem.length)}`), `${more}${name.slice(stem.length)}`, `${what}: no more is cut than has to be`);
}
const APPS = {
  'a short one': 'Kitewell', 'as long as one can be': 'Brambleworks Studio Pro.', 'a longer one': 'Brambleworks Studio Professional - Insiders', 'the same until it is cut': 'Brambleworks Studio Pro. - Preview', 'one word without an end': 'Q'.repeat(400), 'a number at the end': 'Mossfold 2', 'a year at the end': 'Fenwaldu 2026',
  'only a number': '365', 'a number that fills it': '1'.repeat(24), 'a space where it is cut': `${'N'.repeat(21)} Studio for Two`, Japanese: '雲と凧の手帳', 'long Japanese': '雲と凧の手帳'.repeat(6), Korean: '구름 수첩', 'Korean in parts': '\u1112\u1161\u11ab\u1100\u1173\u11af'.repeat(9), Arabic: 'دفتر الغيوم والطائرات الورقية الملونة', Hebrew: 'פנקס העננים והעפיפונים הגדול', Hindi: 'बादलों की क्षितिज डायरी संग्रह और पतंगें',
  Thai: 'สมุดบันทึกก้อนเมฆน้ำค้างที่ยิ้ม', Vietnamese: 'So\u0302\u0309 tay ma\u0302y va\u0300 die\u0302\u0300u xanh nho\u0309', Greek: 'Σημειωματάριο σύννεφων', emoji: '🪁 Kitewell', 'emoji of many parts': '👩🏽‍🚀👨‍👩‍👧‍👦🏴󠁧󠁢󠁳󠁣󠁴󠁿'.repeat(10), flags: '🇧🇷🇯🇵🇰🇪🇳🇴'.repeat(8), 'numbers in boxes': '1️⃣2️⃣3️⃣'.repeat(9),
  'only signs': '!?…', 'one dot': '.', 'letters with a tower of accents': `Z${'\u0301'.repeat(12)}`.repeat(30), 'one character that fills it': `Z${'\u0301'.repeat(900)}`, 'nothing at all': '', 'only spaces': ' \t\n\u00a0\u3000', 'only what is not seen': '\u200b\u202e\u2066\ufeff', 'spaces around it': '   Kite\n well  ', 'written backwards': '\u202eKitewell\u202c', 'half a character': 'Kite\ud83e', 'a tag': '<b>Kite</b> & "Well"', 'what objects have': '__proto__', 'a path': '../Kitewell.app',
};
async function named(made, n, name) {
  const { design, source } = named.one ??= built(byHand(7));
  done(await made.addDrawn(idFor(n), { design, source, name }), name);
}
const namesIn = made => new Set(Array.from({ length: 60 }, (_, n) => made.isMade(idFor(n)) && made.nameOf(idFor(n))).filter(Boolean));

for (const [what, asked] of Object.entries(APPS)) {
  test(`an app's name, ${what}: fourteen companions of it have a name of their own each, and it stays as it is`, async t => {
    const world = await anApp(t), { made } = world.windows[0];
    for (let n = 1; n <= 14; n++) {
      const name = made.freeName(asked);
      goodName(name, asked, namesIn(made));
      await named(made, n, name);
      assert.deepEqual([made.nameOf(idFor(n)), JSON.parse(world.files.get(idFor(n))).design.name, !!made.get(idFor(n)).locked], [name, name, false], what);
    }
    assert.equal(namesIn(made).size, 14);
    const again = await world.restart();
    assert.deepEqual([namesIn(again.made).size, namesIn(again.made).has(again.made.freeName(asked))], [14, false], 'also after the app was opened anew');
  });
}
test('the first has the app\'s own name, the next ones count up from 2', async t => {
  const { windows: [{ made }] } = await anApp(t), got = [];
  for (let n = 1; n <= 11; n++) { got.push(made.freeName('Kitewell')); await named(made, n, got.at(-1)); }
  assert.deepEqual(got, ['Kitewell', ...Array.from({ length: 10 }, (_, i) => `Kitewell ${i + 2}`)]);
});
test('two apps whose names are the same once they\'re cut don\'t share one', async t => {
  const { windows: [{ made }] } = await anApp(t), one = 'Brambleworks Studio Professional', two = 'Brambleworks Studio Prof. - Insiders';
  assert.equal(cleanName(one).slice(0, 23), cleanName(two).slice(0, 23));
  for (let n = 1; n <= 12; n++) { const asked = [one, two, 'Brambleworks Studio Prof'][n % 3], name = made.freeName(asked); goodName(name, asked, namesIn(made)); await named(made, n, name); }
  assert.equal(namesIn(made).size, 12);
});
test('a name is free again once its companion is deleted, and a renamed one\'s too; one that is off the screen still has its own', async t => {
  const world = await anApp(t, 2), [{ made }, { made: other }] = world.windows;
  for (const [n, name] of [[1, 'Kitewell'], [2, 'Kitewell 2'], [3, 'Kitewell 3']]) await named(made, n, name);
  done(await made.remove(idFor(1)));
  for (const one of [made, other]) assert.equal(one.freeName('Kitewell'), 'Kitewell');
  done(await other.change(idFor(2), { name: 'Bramble' }));
  await named(made, 4, made.freeName('Kitewell'));
  for (const one of [made, other]) goodName(one.freeName('Kitewell'), 'Kitewell', namesIn(made));
  await made.setOnScreen(idFor(3), false);
  await named(made, 5, made.freeName('Kitewell'));
  assert.ok(!['Kitewell', 'Kitewell 3'].includes(made.nameOf(idFor(5))));
});
test('with as many companions as there can be, all of one app, each still gets a name', async t => {
  const { windows: [{ made }] } = await anApp(t), asked = 'Brambleworks Studio Professional';
  for (let n = 1; n <= 50; n++) { const name = made.freeName(asked); goodName(name, asked, namesIn(made)); await named(made, n, name); }
  goodName(made.freeName(asked), asked, namesIn(made));
  refused(await made.addDrawn(idFor(51), { ...named.one, name: made.freeName(asked) }), 'too-many');
});
test('names by chance, some taken and some given back: what comes can always be used', async t => {
  const { windows: [{ made }] } = await anApp(t), q = byChance('names');
  let last = 'Kitewell', next = 0, there = [];
  for (let i = 0; i < 700; i++) {
    const asked = q.chance(0.5) ? last : last = appName(q), name = made.freeName(asked);
    goodName(name, asked, new Set(there.map(n => made.nameOf(idFor(n)))));
    let n = there.length < 40 ? null : q.one(there);
    if (n) done(await made.change(idFor(n), { name })); else { there.push(n = ++next); await named(made, n, name); }
    assert.equal(made.nameOf(idFor(n)), name);
    if (q.chance(0.05)) { const gone = q.one(there); done(await made.remove(idFor(gone))); there = there.filter(one => one !== gone); }
  }
});

// ---------- the reader ----------
const PROBLEMS = ['empty', 'broken', 'failed', 'slow'];
// What came can be used as it is: a companion that people's own have to be like, with the mark.
function usable({ design, source, ...more }, what) {
  assert.deepEqual([Object.keys(more), source.icon], [[], true], `${what}: the mark is on it`);
  assert.deepEqual(cleanSource(structuredClone(source)), source, `${what}: its drawing is one the editor keeps as it is`);
  const { design: again, notes } = cleanDesign(structuredClone(design), { made: true });
  assert.deepEqual([again, notes], [design, []], `${what}: the check of people's companions has nothing to say`);
  const text = writeMade({ design: { ...design, id: idFor(1) }, source }), read = readMade(text, { id: idFor(1), source: true });
  assert.deepEqual([read.problem, !!read.locked, read.source], [undefined, false, source], `${what}: its file isn't locked`);
  assert.ok(!('icon' in design) && design.name, what);
}
function good(answer, what) {
  if (Object.hasOwn(answer ?? {}, 'problem')) { assert.deepEqual([Object.keys(answer), PROBLEMS.includes(answer.problem)], [['problem'], true], `${what}: ${JSON.stringify(answer)}`); return; }
  assert.deepEqual(Object.keys(answer ?? {}), ['characters'], `${what}: ${JSON.stringify(answer)?.slice(0, 200)}`);
  assert.ok(answer.characters.length >= 1 && answer.characters.length <= 3, `${what}: ${answer.characters.length} of them`);
  answer.characters.forEach((one, i) => usable(one, `${what}, ${i + 1}`));
}
// One reading, with everything that was answered. early: before the call was over.
function ask(picture, about = { name: 'Kitewell' }, { read = readIcon, then } = {}) {
  const got = { answers: [], early: false, first: Promise.withResolvers() };
  let isBack = false;
  got.reading = read(picture, about, (...answer) => { got.answers.push(answer); if (!isBack) got.early = true; got.first.resolve(answer[0]); then?.(got); });
  isBack = true;
  return got;
}
const rest = ms => new Promise(go => setTimeout(go, ms));
async function onceOnly(got, what) {
  const answer = await got.first.promise;
  await rest(30);
  assert.deepEqual([got.early, got.answers.length, got.answers[0].length], [false, 1, 1], `${what}: one answer, after the call`);
  good(answer, what);
  return answer;
}

// Workers a test plays itself. says: what one does when it hears something, begins: when it's made.
// (Node has none, so that is how it is again after the test.)
const quiet = new WeakSet();
function pretendWorkers(t, { hears = () => {}, begins = () => {} } = {}) {
  const all = [];
  globalThis.Worker = class {
    #listeners = [];
    heard = []; isOver = false; onmessage = null; onerror = null; onmessageerror = null;
    constructor(url) { this.url = String(url); all.push(this); begins(this); }
    addEventListener(type, does) { this.#listeners.push([type, does]); }
    removeEventListener(type, does) { this.#listeners = this.#listeners.filter(([a, b]) => a !== type || b !== does); }
    postMessage(message) { this.heard.push(structuredClone(message)); hears(this, message); }
    terminate() { this.isOver = true; }
    tell(type, event = {}) { const all = { type, preventDefault() {}, ...event }; this[`on${type}`]?.(all); for (const [on, does] of this.#listeners) if (on === type) does.call(this, all); }
    says(data) { this.tell('message', { data }); }
    dies() { this.tell('error', { message: 'It broke' }); }
  };
  if (!quiet.has(t)) { quiet.add(t); t.after(() => { delete globalThis.Worker; }); for (const how of ['warn', 'error']) t.mock.method(console, how, () => {}); }
  return all;
}
const icon = (which = kite, side = 48) => picture(side, side, which);
const characters = async (which = 'kite') => ({ characters: structuredClone(await fromIcon(which)) });

test('the companions come from a worker: one answer after the call, the worker is let go, and what it says then is not heard', async t => {
  const workers = pretendWorkers(t), got = ask(icon()), answer = await characters();
  await rest(5);
  assert.deepEqual([workers.length, got.answers.length], [1, 0]);
  assert.match(workers[0].url, /app-icon\/worker\.js$/);
  workers[0].says(answer);
  assert.deepEqual(await got.first.promise, answer);
  assert.equal(workers[0].isOver, true);
  workers[0].says({ problem: 'empty' }); workers[0].dies(); workers[0].says(answer);
  await onceOnly(got, 'from a worker');
  assert.equal(workers.length, 1);
});
test('closed right after the call, while it is made, or after the answer: nothing comes any more, and the worker is let go', async t => {
  const answer = await characters();
  for (const wait of [null, 0, 5]) {
    const workers = pretendWorkers(t), got = ask(icon());
    if (wait !== null) await rest(wait);
    got.reading.close(); got.reading.close();
    for (const worker of workers) { worker.says(answer); worker.dies(); }
    await rest(60);
    assert.deepEqual([got.answers.length, workers.every(one => one.isOver)], [0, true], `after ${wait} ms`);
  }
  // Without a worker the page makes them, and is called off as well.
  for (const wait of [null, 0]) {
    delete globalThis.Worker;
    const got = ask(icon());
    if (wait !== null) await turn();
    got.reading.close();
    await rest(700);
    assert.equal(got.answers.length, 0, 'in the page');
  }
  const got = ask(icon());
  await got.first.promise;
  got.reading.close(); got.reading.close();
  await onceOnly(got, 'closed afterwards');
});
test('a worker that breaks just as it is closed starts no work in the page', async t => {
  const workers = pretendWorkers(t), got = ask(icon());
  workers[0].dies();
  got.reading.close();
  await rest(700);
  assert.equal(got.answers.length, 0);
});
test('closing it in the answer, or asking for the next icon there, is no trouble', async t => {
  const workers = pretendWorkers(t, { hears: async worker => { const answer = await characters(); if (!worker.isOver && !worker.said) { worker.said = true; setTimeout(() => worker.says(answer), 2); } } });
  let next = null;
  const got = ask(icon(), undefined, { then: ({ reading }) => { reading.close(); next = ask(icon(pond)); } });
  await onceOnly(got, 'the first');
  await onceOnly(next, 'the one asked for in its answer');
  assert.deepEqual(workers.map(one => one.isOver), [true, true]);
});
test('two icons at once, the second one ready first: each gets its own', async t => {
  const workers = pretendWorkers(t), one = ask(icon(kite), { name: 'Kitewell' }), two = ask(icon(pond), { name: 'Pondquill' }), [kites, ponds] = [await characters('kite'), await characters('pond')];
  await rest(5);
  assert.equal(workers.length, 2);
  workers[1].says(ponds); workers[0].says(kites);
  assert.deepEqual([await onceOnly(one, 'the first'), await onceOnly(two, 'the second')], [kites, ponds]);
  // Closing one leaves the other alone.
  const three = ask(icon(kite)), four = ask(icon(pond));
  await rest(5);
  three.reading.close(); workers[3].says(ponds); workers[2].says(kites);
  assert.deepEqual([await onceOnly(four, 'the fourth'), three.answers.length], [ponds, 0]);
  // And in the page.
  delete globalThis.Worker;
  const five = ask(icon(kite, 64)), six = ask(icon(pond, 64));
  assert.deepEqual([await onceOnly(five, 'the fifth'), await onceOnly(six, 'the sixth')], [kites, ponds]);
});
test('a worker that never answers: after ten seconds it takes too long, and not before', async t => {
  const answer = await characters();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const workers = pretendWorkers(t), got = ask(icon());
  t.mock.timers.tick(9500); await turn();
  assert.equal(got.answers.length, 0);
  t.mock.timers.tick(1000); await turn();
  assert.deepEqual([got.answers, workers[0].isOver, workers.length], [[[{ problem: 'slow' }]], true, 1]);
  workers[0].says(answer); workers[0].dies();
  t.mock.timers.tick(60_000); await turn();
  assert.equal(got.answers.length, 1);
  // The next one begins anew, with its own ten seconds.
  const next = ask(icon());
  t.mock.timers.tick(9500); await turn();
  workers[1].says(answer);
  t.mock.timers.tick(60_000); await turn();
  assert.deepEqual([next.answers, got.answers.length], [[[answer]], 1]);
});
test('no worker, one that can\'t be loaded, breaks, or takes nothing: the page gives the very same companions', async t => {
  const about = { name: 'Kitewell' }, same = await reading(icon(), about), ways = {
    'there are none here': [{}, () => { delete globalThis.Worker; }], 'it can\'t be made': [{ begins() { throw new Error('Not allowed here'); } }],
    'it can\'t be loaded': [{ begins: worker => { setTimeout(() => worker.dies(), 3); } }], 'it breaks at the picture': [{ hears: worker => { if (worker.heard.length === 1) setTimeout(() => worker.dies(), 3); } }],
    'it breaks twice': [{ begins: worker => { setTimeout(() => { worker.dies(); worker.dies(); setTimeout(() => worker.dies(), 1); }, 3); } }], 'the picture can\'t be sent': [{ hears() { throw new DOMException('It can\'t be cloned', 'DataCloneError'); } }],
  };
  for (const [what, [how, after]] of Object.entries(ways)) {
    const workers = pretendWorkers(t, how);
    after?.();
    const got = ask(icon(), about), answer = await onceOnly(got, what);
    assert.deepEqual(answer, same, what);
    for (const worker of workers) worker.says({ problem: 'empty' });
    await rest(20);
    assert.equal(got.answers.length, 1, what);
  }
});
test('the app\'s own worker gives the same as the page, for icons and for pictures that are none', async t => {
  // A worker of a browser, in a thread of Node.
  const inside = 'const { parentPort, workerData } = require("node:worker_threads"); globalThis.self = globalThis; globalThis.onmessage = null; const early = [], on = []; let ready = false;'
    + 'globalThis.addEventListener = (type, does) => { if (type === "message") on.push(does); }; globalThis.postMessage = data => parentPort.postMessage(data);'
    + 'const hear = data => { for (const does of [globalThis.onmessage, ...on]) does?.({ data }); }; parentPort.on("message", data => { if (ready) hear(data); else early.push(data); });'
    + 'import(workerData).then(() => { ready = true; early.forEach(hear); });';
  const pictures = { kite: icon(kite, 128), pond: icon(pond, 96), clear: picture(32, 32, () => null), broken: { width: 9, height: 9, data: new Uint8ClampedArray(7) }, 'not square': picture(90, 40, pond) }, inPage = {};
  for (const [what, one] of Object.entries(pictures)) inPage[what] = await reading(one, { name: 'Kitewell', category: 'public.app-category.games' });
  const threads = [];
  pretendWorkers(t);
  globalThis.Worker = class {
    constructor(url) { this.thread = new Thread(inside, { eval: true, workerData: String(url) }); threads.push(this); this.thread.on('message', data => this.onmessage?.({ data })); this.thread.on('error', error => { this.broke = error; this.onerror?.({ message: String(error), preventDefault() {} }); }); }
    postMessage(message) { this.thread.postMessage(message); }
    terminate() { this.isOver = true; this.thread.terminate(); }
  };
  t.after(() => threads.forEach(({ thread }) => thread.terminate()));
  const asked = Object.entries(pictures).map(([what, one]) => [what, ask(one, { name: 'Kitewell', category: 'public.app-category.games' })]);
  for (const [what, got] of asked) assert.deepEqual(await onceOnly(got, what), inPage[what], what);
  // (And it takes one that the page doesn't.)
  assert.equal((await onceOnly(ask(huge(2048, 2048)), 'huge')).problem ?? 'some', 'some');
  assert.deepEqual(threads.map(({ broke, isOver }) => [broke, isOver]), [...Object.keys(pictures), 'huge'].map(() => [undefined, true]));
});
const NONSENSE = one => [undefined, null, 'companion', 7, [], {}, { characters: [] }, { characters: null }, { characters: 'three' }, { characters: [null] }, { characters: [{}] }, { characters: [{ design: one.design }] }, { problem: null }, { problem: { is: 'odd' } }, { problem: 'odd' }];
test('a worker that answers with nonsense: there is one answer all the same, and the worker is let go', async t => {
  for (const data of NONSENSE((await fromIcon('kite'))[0])) {
    const workers = pretendWorkers(t), got = ask(icon());
    await rest(1);
    workers[0].says(data); workers[0].says(data);
    await got.first.promise; await rest(5);
    assert.deepEqual([got.answers.length, workers.length, workers[0].isOver], [1, 1, true], JSON.stringify(data)?.slice(0, 60));
  }
});
test('a worker that answers with nonsense: what the page hears can be used, or says that nothing came', async t => {
  for (const data of NONSENSE((await fromIcon('kite'))[0])) {
    const workers = pretendWorkers(t), got = ask(icon());
    await rest(1);
    workers[0].says(data);
    good(await got.first.promise, `the worker says ${JSON.stringify(data)?.slice(0, 60)}`);
  }
});
test('one whose answer isn\'t taken well isn\'t told a second time', async t => {
  const workers = pretendWorkers(t), answer = await characters(), got = ask(icon(), undefined, { then() { throw new Error('The page fell over'); } });
  await rest(1);
  assert.throws(() => workers[0].says(answer), /fell over/);
  await rest(300);
  assert.deepEqual([got.answers.length, workers.length, workers[0].isOver], [1, 1, true]);
});

test('no worker, and a window that nobody sees for a while: the companions are there once it is painted again, once', async t => {
  const { requestAnimationFrame: frame, cancelAnimationFrame: cancel } = globalThis, waits = new Map();
  Object.assign(globalThis, { requestAnimationFrame: does => { waits.set(waits.size + 1, does); return waits.size; }, cancelAnimationFrame: n => waits.delete(n) });
  t.after(() => Object.assign(globalThis, { requestAnimationFrame: frame, cancelAnimationFrame: cancel }));
  const got = ask(icon()), closed = ask(icon(pond));
  await rest(60);
  assert.deepEqual([got.answers.length, closed.answers.length], [0, 0]);
  closed.reading.close();
  for (const does of [...waits.values()]) does(performance.now());
  const answer = await onceOnly(got, 'painted again');
  assert.deepEqual([answer.characters?.length, closed.answers.length], [3, 0]);
});

const huge = (w, h) => picture(w, h, kite);
const PICTURES = {
  'one pixel': [picture(1, 1, () => [200, 80, 40]), 'some'], 'two by one': [picture(2, 1, x => [255 * x, 80, 40]), null], '8 pixels a side': [icon(kite, 8), 'some'], '16 pixels a side': [icon(kite, 16), 'some'], 'as large as the page takes without a worker': [() => huge(512, 512), 'some'], 'larger than that': [() => huge(513, 512), 'slow'], 'huge': [() => huge(2048, 2048), 'slow'], 'wide': [picture(300, 20, () => [200, 80, 40]), 'some'], 'one row': [picture(500, 1, () => [200, 80, 40]), null], 'high': [picture(7, 400, pond), 'some'],
  'half see-through': [picture(64, 64, (x, y) => { const c = kite(x, y); return c && [...c, 128]; }), 'some'], 'nearly gone': [picture(64, 64, (x, y) => { const c = kite(x, y); return c && [...c, 3]; }), null], 'a dot in the corner': [picture(64, 64, (x, y) => (x < 0.03 && y < 0.03 ? [9, 9, 9] : null)), null],
  'all in one color': [picture(64, 64, () => [40, 90, 200]), 'some'], 'all white': [picture(64, 64, () => [255, 255, 255]), 'some'], 'all black': [picture(64, 64, () => [0, 0, 0]), 'some'],
  'clear all over': [picture(64, 64, () => null), 'empty'], 'clear, with colors under it': [picture(64, 64, () => [200, 80, 40, 0]), 'empty'],
  'no picture': [null, 'broken'], 'nothing in it': [{}, 'broken'], 'no size': [{ width: 0, height: 0, data: new Uint8ClampedArray(0) }, 'broken'], 'no pixels': [{ width: 8, height: 8 }, 'broken'], 'half of its pixels': [{ width: 8, height: 8, data: new Uint8ClampedArray(128) }, 'broken'],
  'a size that is none': [{ width: NaN, height: 8, data: new Uint8ClampedArray(256) }, 'broken'], 'a size below nothing': [{ width: -8, height: -8, data: new Uint8ClampedArray(256).fill(200) }, 'broken'], 'half a pixel': [{ width: 7.5, height: 8, data: new Uint8ClampedArray(240).fill(200) }, 'broken'],
};
for (const [what, [given, expected]] of Object.entries(PICTURES)) {
  test(`a picture, ${what}: ${expected === 'some' ? 'one to three companions come' : expected ? `it's said that it's ${expected}` : 'companions come, or it\'s said that there are none'}`, async () => {
    const one = typeof given === 'function' ? given() : given, before = one?.data && Uint8ClampedArray.from(one.data.subarray(0, 65536)), got = ask(one), answer = await onceOnly(got, what);
    if (expected) assert.equal(answer.problem ?? 'some', expected, what);
    if (before) assert.deepEqual(one.data.subarray(0, 65536), before, 'and the picture is as it was');
  });
}

// ---------- by chance, from the icon to the companion ----------
test(`${ICONS} icons by chance, each from its picture to a companion on the screen that has a name of its own and no file for others`, async t => {
  let world = null, made = null, n = 0;
  const came = {}, SOME = ['nothing at all', 'coloring it', 'another name', 'its file taken in beside it', 'deleting it, and Undo', 'a new one that begins with it', 'discarding what was colored, Undo, and "Use it"'];
  for (let i = 0; i < ICONS; i++) {
    const seed = SEED + i, q = byChance(`app ${seed}`), pic = anyIcon(seed), about = { name: appName(q), category: q.one(CATEGORIES) }, what = `icon ${seed}, ${JSON.stringify(about)}`, got = ask(pic, about), answer = await got.first.promise;
    assert.deepEqual([got.early, got.answers.length], [false, 1], what);
    good(answer, what);
    came[answer.problem ?? answer.characters.length] = (came[answer.problem ?? answer.characters.length] ?? 0) + 1;
    if (answer.problem) { assert.ok(answer.problem === 'empty' && solid(pic) < 0.1, `${what}: ${answer.problem}, and ${Math.round(100 * solid(pic))} % of it is there`); continue; }
    if (n % 15 === 0) { world?.app.restart(); world = Object.assign(await anApp(t), { t }); [{ made }] = world.windows; }
    const id = idFor(++n), taken = new Set([...world.files.keys()].map(one => made.nameOf(one))), name = made.freeName(about.name), { design, source } = q.one(answer.characters);
    goodName(name, about.name, taken);
    const { onScreen } = done(await made.addDrawn(id, { design, source, name }), what);
    assert.deepEqual([onScreen, made.nameOf(id)], [true, name], what);
    for (const one of await WAYS[q.one(SOME)](world, id)) await staysHere(world, one, what);
    assert.deepEqual(world.out, [], what);
  }
  assert.ok((came[3] ?? 0) > ICONS / 2, `what came: ${JSON.stringify(came)}`);
}, { timeout: 60_000 + ICONS * 1000 });

// ---------- these checks can fail ----------
test('the checks of this file notice a mark that gets lost, a button that is offered, and a file that gets out', async t => {
  const world = await anApp(t), [window] = world.windows, [{ source }] = await fromIcon('kite'), { icon, ...plain } = source;
  done(await window.made.addDrawn(idFor(1), built(source)));
  const instead = more => ({ ...world, windows: [{ ...window, made: { ...window.made, ...more } }] });
  await staysHere(world, idFor(1));
  await assert.rejects(staysHere(instead({ canSave: () => true }), idFor(1)), /isn't offered/);
  await assert.rejects(staysHere(instead({ saveFile: async id => ({ id, text: world.files.get(id), file: 'Kitewell.companion.json' }) }), idFor(1)));
  await assert.rejects(staysHere(instead({ saveFile: id => window.host.saveFile(id).then(() => ({ refused: { code: 'icon', text: words('made.save.no.icon') } })) }), idFor(1)), /nothing is written/);
  // An editor that forgets where a drawing is from.
  await use(window, idFor(1), plain);
  await assert.rejects(staysHere(world, idFor(1)), /says where it's from/);
  const other = await anApp(t), [{ made }] = other.windows, mine = tagged(source, 'icon', 1), { icon: gone, ...without } = mine;
  done(await made.addDrawn(idFor(1), built(mine)));
  lineage(other, 'as it is');
  done(await made.addDrawn(idFor(2), built(without)));
  assert.throws(() => lineage(other, 'forgotten'), /forgotten/);
  // And one that gives it to what was colored by hand.
  const third = await anApp(t);
  done(await third.windows[0].made.addDrawn(idFor(1), built({ ...byHand(1), icon: true })));
  await assert.rejects(goesOut(third, idFor(1)), /nothing says/);
});
test('the checks of this file notice names that are taken, cut in a character or not kept, and answers that come twice or too early', async () => {
  const taken = new Set(['Kitewell', cleanName(APPS['a longer one']), cleanName(APPS['emoji of many parts'])]);
  goodName('Kitewell 2', 'Kitewell', taken);
  for (const [name, asked] of [['Kitewell', 'Kitewell'], [cleanName(`${cleanName(APPS['a longer one'])} 2`), APPS['a longer one']], [`${cleanName(APPS['a longer one'])} 2`, APPS['a longer one']], ['', ''], ['Kite 2', 'Kitewell'], ['👩🏽 2', APPS['emoji of many parts']], ['Bramble', 'Pondquill']]) assert.throws(() => goodName(name, asked, taken), `${name} for ${asked}`);
  const answer = await characters(), soon = does => { setTimeout(does, 1); return { close() {} }; }, marked = ({ characters: [one] }) => one;
  const no = { 'too early': (_, __, say) => { say(answer); return { close() {} }; }, twice: (_, __, say) => soon(() => { say(answer); setTimeout(() => say(answer), 3); }), 'none of them': (_, __, say) => soon(() => say({ characters: [] })),
    'without the mark': (_, __, say) => soon(() => { const { source: { icon, ...source }, design } = marked(answer); say({ characters: [{ design, source }] }); }), 'without a design': (_, __, say) => soon(() => say({ characters: [{ source: marked(answer).source }] })),
    'another design': (_, __, say) => soon(() => say({ characters: [{ ...marked(answer), design: { ...marked(answer).design, extra: 1 } }] })), 'a word nobody knows': (_, __, say) => soon(() => say({ problem: 'odd' })) };
  await onceOnly(ask(icon(), undefined, { read: (_, __, say) => soon(() => say(answer)) }), 'as it should be');
  for (const [what, read] of Object.entries(no)) await assert.rejects(onceOnly(ask(icon(), undefined, { read }), what), what);
});
