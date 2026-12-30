// An app from before there were dances, beside today's: a dance it finds stays as it is, to the letter, whatever that app does with the companion; and
// what isn't a dance is today what it was then, for whatever somebody hands in. Written from what is promised, without looking at how it works.
//   BEFORE_DANCES=<a commit from before> node --test tools/dances-from-outside-before.test.mjs       (without it all of this is left out, and says so)
//   BEFORE_DANCES=… node tools/dances-from-outside-before.test.mjs 3000                              so many tries by chance (else 400)
import { BIT, accepted, drawn, fileOf, inEditor, inFile, later, listOf, numberOf, scenario } from './lib/animation-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import test, { after } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { answerOf, byChance, COMPANION, idFor, made, opened, people, saved, WAYS } from './lib/dances-outside.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import { pretendHost } from './lib/kept-window.mjs';
import { madeOf, momentsOf } from './lib/our-plays.mjs';
import { pretendRuntime } from './lib/pretend-runtime.mjs';

const { BEFORE_DANCES } = process.env, MANY = Number(process.env.DANCE_TRIES ?? process.argv[2]) || 400;
const PATHS = ['engine/own-file.js', 'engine/design-check.js', 'engine/made-source.js', 'engine/made-file.js', 'engine/plays.js', 'engine/catalog.js', 'engine/beginnings.js', 'engine/standing.js', 'engine/settings.js', 'engine/companion.js',
  'maker/source.js', 'maker/plans/free.js', 'maker/companions.js', 'maker/drafts.js', 'maker/own-animations.js', 'runtime/own.js'];
const app = BEFORE_DANCES ? await earlierApp(BEFORE_DANCES, PATHS) : null, then = {}, now = {};
after(() => app?.close());
if (app) for (const path of PATHS) { Object.assign(then, await app.load(path)); Object.assign(now, await import(`../${path}`)); }
const NONE = 'name an earlier version with BEFORE_DANCES', beside = (name, run) => test(name, t => (app ? run(t) : t.skip(NONE)));

const catalogue = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url))), read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)));
const copy = value => structuredClone(value), AS = ['walk', 'fly', 'sleep', 'attack', 'idle'], one = idFor(1);
// What a call answers, or that it throws.
const answer = (its, ...given) => { try { return { is: its(...copy(given)) }; } catch (error) { return { throws: error.name }; } };
// The first place where two values are different.
function where(a, b, path = '') {
  if (isDeepStrictEqual(a, b)) return '';
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return `${path || 'all of it'} is ${JSON.stringify(a)?.slice(0, 120)}, and was ${JSON.stringify(b)?.slice(0, 120)}`;
  const name = [...new Set([...Object.keys(a), ...Object.keys(b)])].find(it => Object.hasOwn(a, it) !== Object.hasOwn(b, it) || !isDeepStrictEqual(a[it], b[it]));
  return name === undefined ? `${path || 'all of it'} has other parts or another prototype` : where(a[name], b[name], `${path}.${name}`);
}
const bad = list => assert.equal(list.length, 0, `${list.length}: ${list.slice(0, 5).join(' | ')}`);

// ---------- a dance in an app from before ----------
beside('An app from before refuses the file of a dance, and locks a companion and what is unfinished with one: none of it is read as something else.', () => {
  const text = fileOf(3, { id: one, as: 'dance' }), kept = then.readKept(text);
  assert.ok(kept.problem, `the file of a dance is ${JSON.stringify(kept).slice(0, 200)}`);
  assert.equal(now.readKept(text).problem, undefined);
  for (const [who, start] of people) {
    const source = [idFor(20), idFor(21)].reduce((its, id) => now.keepPlay(its, made(its, 'dance', { id })).source, start), without = now.pickMove(source, 'dance', null), file = saved(source), draft = now.writeDraft({ name: 'Pebble', was: null, source });
    for (const its of [file, saved(without)]) { const old = then.readMade(its, { id: COMPANION, source: true }); assert.ok(old.locked || old.problem, `${who}: it knows that it doesn't understand all of it`); }
    const old = then.readDraft(draft);
    assert.ok(old.locked || old.problem, `${who}: the draft too`);
    assert.deepEqual(now.readDraft(draft).source, source);
  }
});

beside('A companion with dances that an app from before had in its hands is here again as it was, to the letter.', async () => {
  const [, start] = people[0], source = [idFor(20), idFor(21)].reduce((its, id) => now.keepPlay(its, made(its, 'dance', { id })).source, start);
  for (const its of [source, now.pickMove(source, 'dance', null)]) {
    const text = saved(its), draft = now.writeDraft({ name: 'Pebble', was: null, source: its }), draftId = idFor(9), { host, texts } = await pretendHost({ made: { [COMPANION]: text }, drafts: { [draftId]: draft } }), runtime = pretendRuntime(), shown = { ...host, setOnScreen: async (id, on) => runtime.setOnScreen(id, on) };
    const companions = then.createMade({ runtime, host: shown }), drafts = then.createDrafts({ host: shown, made: companions });
    try {
      await companions.ready; await drafts.ready;
      assert.ok((await companions.change(COMPANION, { name: 'Changed' })).refused);
      assert.ok((await drafts.open(draftId)).refused);
      const plain = answerOf(start);
      await drafts.keep(draftId, start, 'Pebble');
      await drafts.use(draftId, { name: 'Pebble', source: start, design: plain.design });
      await drafts.flush();
    } finally { drafts.stop(); }
    assert.equal(texts.made.get(COMPANION), text);
    assert.equal(texts.drafts.get(draftId), draft);
    assert.deepEqual(now.readMade(texts.made.get(COMPANION), { id: COMPANION, source: true }).source, its);
  }
});

scenario(import.meta.url, 'In an app from before somebody goes on with Bit, who has dances: their files, what is unfinished and their switches stay as they are.', async ({ finish, tick, world, skip }) => {
  if (!app) return skip(NONE);
  const here = world(), window = await here.start(), [a, b, hop] = [1, 2, 3].map(idFor), { id: fresh } = accepted(await finish(window.animations.open(BIT, { as: 'dance' }))), given = { host: window.host, made: window.made }, take = async (id, n, as) => accepted(await finish(window.made.takeIn(fileOf(n, { id, as }))), id);
  await take(a, 5, 'dance'); await take(b, 6, 'dance'); await take(hop, 7, 'idle');
  accepted(await finish(window.animations.turn(BIT, b, false)), b);
  accepted(await finish(window.animations.keep(BIT, a, later(inEditor(accepted(await finish(window.animations.open(BIT, { animation: a })), a)), 9), 'Sway')), a);
  accepted(await finish(window.animations.keep(BIT, fresh, drawn(8, { as: 'dance', id: fresh }), 'New')), fresh);
  await finish(window.animations.flush());
  const files = new Map(here.files.made), unfinished = new Map(here.files.drafts), isDance = text => inFile(text).as === 'dance';
  assert.deepEqual([files.size, unfinished.size], [3, 2]);
  const drafts = then.createDrafts(given), old = then.createAnimations({ runtime: window.runtime, made: { ...window.made, deleted: drafts.deleted }, drafts, host: window.host });
  try {
    await finish(old.ready);
    for (const id of [a, b, fresh]) {
      const as = drawn(20, { as: 'idle', id });
      for (const does of [() => old.open(BIT, { animation: id }), () => old.rename(BIT, id, 'Mine'), () => old.turn(BIT, id, true), () => old.pick(BIT, 'sleep', id), () => old.remove(BIT, id), () => old.keep(BIT, id, as, 'Mine'), () => old.use(BIT, id, { ...as, name: 'Mine' })]) await finish(Promise.resolve().then(does).catch(() => null));
    }
    // And with something of its own it goes on as ever.
    accepted(await finish(old.rename(BIT, hop, 'Hop hop')), hop);
    accepted(await finish(old.turn(BIT, hop, false)), hop);
    await finish(old.flush());
    await tick(6000);
  } finally { drafts.stop(); }
  for (const [id, text] of files) if (isDance(text)) assert.equal(here.files.made.get(id), text, `the file ${id}`);
  for (const [id, text] of unfinished) assert.equal(here.files.drafts.get(id), text, `unfinished: ${id}`);
  window.close();
  const next = await here.start();
  assert.deepEqual(listOf(next, BIT).animations.map(row => [row.id, row.name, row.as, row.on, row.draft]), [[a, 'Hop', 'dance', true, true], [b, 'Hop', 'dance', false, false], [hop, 'Hop hop', 'idle', false, false]]);
  const again = accepted(await finish(next.animations.open(BIT, { animation: a })), a);
  assert.deepEqual([again.editor.name, numberOf(inEditor(again)), again.editor.play.as], ['Sway', 9, 'dance']);
  assert.deepEqual(listOf(next, BIT).drafts.map(row => [row.id, row.as]), [[fresh, 'dance']]);
});

beside('The settings of an app from before keep the switch of a dance it can\'t read.', () => {
  const me = then.makeCompanion(read('bit'), 4), does = { [`bit.${one}`]: false, chair: false };
  then.applySettings(me, { does });
  const saved = JSON.parse(JSON.stringify(then.settingsOf(me)));
  assert.equal(saved.does[`bit.${one}`], false);
  const next = now.makeCompanion(read('bit'), 4);
  now.applySettings(next, saved);
  assert.equal(now.settingsOf(next).does[`bit.${one}`], false);
});

// ---------- what isn't a dance ----------
const ODD = [null, '', 'x', '__proto__', -1, 0, 1, 2, 24, 0.5, 1e9, '200', true, [], {}, ['?'], [one], one, 'walk', 'fly', 'sleep', 'attack', 'idle', 'Dance', 'dance ', 'party', 'side', 'front', JSON.parse('{"__proto__":{"a":1}}'), 'a'.repeat(200), 79, 80, 5000, 5001, 'my-00000000000A'];
const placesIn = (value, path = []) => [path, ...(value && typeof value === 'object' ? Object.keys(value).flatMap(name => placesIn(value[name], [...path, name])) : [])];
// The value with one to three things in it that are others, are gone or are new. (A dance is what this isn't about.)
function spoiled(value, by) {
  const its = copy(value);
  for (let n = by.whole(1, 3); n > 0; n--) {
    const places = placesIn(its).filter(path => path.length);
    if (!places.length) break;
    // (Most places are in the pictures: half of the time it's one further out.)
    const near = places.filter(path => path.length <= 3), path = by.one(by.chance(0.6) && near.length ? near : places), last = path.at(-1), holder = path.slice(0, -1).reduce((at, name) => at[name], its), how = by.whole(0, 9);
    if (how < 2) { if (Array.isArray(holder)) holder.splice(Number(last), 1); else delete holder[last]; } else if (how === 2 && Array.isArray(holder)) holder.push(copy(holder[last])); else if (how === 3 && !Array.isArray(holder)) holder[by.one(['times', 'stride', 'hit', 'back', 'beats', 'as', 'name', 'constructor'])] = copy(by.one(ODD)); else holder[last] = copy(by.one(ODD));
  }
  return its;
}
const plays = people.flatMap(([, source]) => AS.flatMap(as => WAYS.flatMap(way => { const out = made(source, as, { id: one, way }); return out ? [out] : []; })));

beside('One animation, whatever is wrong with it: today it is read as it was then.', t => {
  const wrong = [], seen = { read: 0, left: 0, none: 0 };
  for (let n = 0; n < MANY * 3; n++) {
    const by = byChance(`play ${n}`), { play, colors } = by.one(plays), its = by.chance(0.1) ? play : spoiled(play, by), [old, today] = [then, now].map(({ cleanPlay }) => answer(cleanPlay, its, colors));
    seen[old.is?.left ? 'left' : old.is ? 'read' : 'none']++;
    if (!isDeepStrictEqual(today, old)) wrong.push(`${n}: ${where(today, old)}`);
  }
  t.diagnostic(JSON.stringify(seen));
  bad(wrong);
  assert.ok(Math.min(...Object.values(seen)) > MANY / 10, JSON.stringify(seen));
});

beside('The files of animations, of companions and of what is unfinished: the same answers as then, and the same texts.', t => {
  const wrong = [], ours = ['bit', 'jellyfish', 'clawd', 'cat'].flatMap(id => { const design = read(id), { dance, ...files } = momentsOf(design); return Object.values(files).map(file => ({ for: id, ...file })); });
  const whole = people.map(([, start]) => AS.reduce((source, as, i) => { const out = made(source, as, { id: idFor(20 + i), name: as }); return out ? now.keepPlay(source, out).source : source; }, start)), seen = { same: 0, good: 0 };
  const same = (about, old, today) => { seen.same++; if (!isDeepStrictEqual(today, old)) wrong.push(`${about}: ${where(today, old)}`); };
  for (const source of whole) {
    same('the text of a companion', then.writeMade({ source, design: { ...then.build(source, { name: 'Pebble' }).design, id: COMPANION, name: 'Pebble' } }), saved(source));
    same('the text of a draft', then.writeDraft({ name: 'Pebble', was: null, source }), now.writeDraft({ name: 'Pebble', was: null, source }));
  }
  for (const file of ours) { const text = now.writeAnimation(file); same('the text of an animation', then.writeAnimation(file), text); same('one read', answer(then.readKept, text), answer(now.readKept, text)); }
  for (let n = 0; n < MANY; n++) {
    const by = byChance(`files ${n}`), file = spoiled(by.one(ours), by), source = spoiled(by.one(whole), by);
    same(`${n}, an animation`, answer(then.cleanAnimation, file), answer(now.cleanAnimation, file));
    const old = answer(then.cleanSource, source);
    if (old.is) seen.good++;
    same(`${n}, a drawing`, old, answer(now.cleanSource, source));
    const [text, draft] = [JSON.parse(saved(by.one(whole))), JSON.parse(now.writeDraft({ name: 'Pebble', was: null, source: by.one(whole) }))].map(its => JSON.stringify(spoiled(its, by)));
    same(`${n}, a companion's file`, answer(then.readMade, text, { id: COMPANION, source: true }), answer(now.readMade, text, { id: COMPANION, source: true }));
    same(`${n}, a draft`, answer(then.readDraft, draft), answer(now.readDraft, draft));
  }
  t.diagnostic(JSON.stringify(seen));
  bad(wrong);
  assert.ok(seen.good > MANY / 20, JSON.stringify(seen));
});

beside('A design with animations of the five moments, whatever is wrong with it, is checked as it was then, with the same notes.', () => {
  const wrong = [], designs = people.map(([, start]) => { const source = AS.reduce((its, as, i) => { const out = made(its, as, { id: idFor(20 + i), name: as }); return out ? now.keepPlay(its, out).source : its; }, start); return { ...answerOf(source).design, id: COMPANION, name: 'Pebble' }; });
  for (let n = 0; n < MANY; n++) {
    const by = byChance(`designs ${n}`), design = copy(by.one(designs));
    if (by.chance(0.4)) design.plays = Array.from({ length: by.whole(8, 20) }, (_, i) => ({ ...copy(by.one(design.plays)), id: idFor(by.whole(1, 25) + i) }));
    if (by.chance(0.7)) design.plays = spoiled(design.plays, by);
    const [old, today] = [then, now].map(({ cleanDesign }) => answer(cleanDesign, design, { made: true }));
    if (!isDeepStrictEqual(today, old)) wrong.push(`${n}: ${JSON.stringify(today.is?.notes ?? today).slice(0, 200)}, before ${JSON.stringify(old.is?.notes ?? old).slice(0, 200)}`);
  }
  bad(wrong);
});

// (A color that is new gets a name by chance: which one it is means nothing.)
function named(source, before) {
  const had = new Set(Object.values(before.names ?? {}));
  return source?.names ? { ...source, names: Object.fromEntries(Object.entries(source.names).map(([ch, name]) => [ch, had.has(name) ? name : 'a new one'])) } : source;
}
beside('Somebody makes, changes, picks, renames and deletes animations of the five moments: the same drawing, picks and companion as then, step by step.', t => {
  const wrong = [], did = {};
  for (let n = 0; n < Math.max(10, Math.floor(MANY / 10)); n++) {
    const by = byChance(`steps ${n}`), [who, start] = people[n % people.length], trail = [who];
    let source = start, ids = 20;
    for (let step = 0; step < 25; step++) {
      const its = source.plays ?? [], play = its.length ? by.one(its) : null, way = by.one(['make', 'make', 'change', 'pick', 'none', 'list', 'on', 'off', 'rename', 'remove']);
      let does;
      if (way === 'make') { const out = made(source, by.one(AS), { id: idFor(ids++), way: by.one(WAYS), by }); if (!out) continue; does = api => api.keepPlay(source, out, { pick: ids % 4 !== 0 }); } else if (!play) continue;
      else if (way === 'change') {
        const { times, stride, hit, ...rest } = opened(source, play.id).play, as = by.one(AS), out = { ...opened(source, play.id), play: { ...rest, as, ...(as === 'idle' && { times: 1 }), ...(as === 'walk' && { stride: 6 }), ...(as === 'attack' && { hit: 0 }) } };
        does = api => api.keepPlay(source, out);
      } else if (way === 'pick') { const as = by.chance(0.8) ? play.as : by.one(AS); does = api => ({ source: api.pickMove(source, as, play.id) }); } else if (way === 'none') { const as = by.one(AS); does = api => ({ source: api.pickMove(source, as, null) }); }
      else if (way === 'list') { const list = its.filter(({ as }) => as === 'idle').map(({ id }) => id).filter(() => by.chance(0.6)); does = api => ({ source: api.pickMove(source, 'idle', list) }); } else if (way === 'on' || way === 'off') does = api => ({ source: api.pickPlay(source, play.id, way === 'on') });
      else if (way === 'rename') does = api => ({ source: api.renamePlay(source, play.id, 'Other') }); else does = api => ({ source: api.removePlay(source, play.id) });
      trail.push(way);
      did[way] = (did[way] ?? 0) + 1;
      const [old, today] = [then, now].map(does);
      const [is, was] = [today, old].map(answer => ({ ...answer, source: named(answer.source, source) }));
      if (!isDeepStrictEqual(is, was)) { wrong.push(`${n}: ${trail}: ${where(is, was)}`); break; }
      source = today.source;
      const [before, built] = [then, now].map(({ build }) => build(source, { name: 'Pebble' }));
      if (!isDeepStrictEqual(built, before)) wrong.push(`${n}: ${trail}: another companion comes of it: ${where(built, before)}`); else continue;
      break;
    }
  }
  t.diagnostic(JSON.stringify(did));
  bad(wrong);
});

beside('What is laid in for each companion of ours, what plays, what rests and what its list says: as then.', () => {
  const wrong = [], row = ({ id, label, group, own, on }) => [id, label, group, own, on];
  for (const [n, id] of catalogue.entries()) {
    const by = byChance(`laid ${id}`), design = read(id), { dance, ...files } = momentsOf(design), its = Object.values(files), more = [11, 12, 13].flatMap(k => { const file = madeOf(design, by.one(WAYS), by.one(['idle', 'sleep']), { n: k }); return file ? [file] : []; });
    const animations = [...its, ...more].filter(() => by.chance(0.85)), picks = Object.fromEntries([...its, ...more].filter(({ play }) => play.as !== 'idle' && by.chance(0.8)).map(({ play }) => [play.as, play.id])), does = Object.fromEntries(animations.filter(({ play }) => play.as === 'idle' && by.chance(0.3)).map(({ play }) => [`${id}.${play.id}`, false]));
    const many = n % 5 ? animations : [...animations, ...Array.from({ length: 14 }, (_, k) => madeOf(design, 'still', 'idle', { n: 30 + k })).filter(Boolean)], set = { animations: many, plays: picks, does };
    const [old, today] = [then, now].map(api => {
      const base = copy(design), its = answer(api.effective, base, set);
      if (!its.is) return its;
      const { design: got, rests, again, gone } = its.is, next = more[0];
      return { got: JSON.parse(JSON.stringify(got)), rests, again, gone, list: api.actionsFor(got).map(row), said: next && answer(api.pushedOut, base, { ...set, animations: many.filter(file => file !== next) }, next) };
    });
    if (!isDeepStrictEqual(today, old)) wrong.push(`${id}: ${Object.keys(old).filter(name => !isDeepStrictEqual(today[name], old[name]))}`);
  }
  bad(wrong);
});

beside('Each beginning for the five moments is what it was then, and so is one made shorter or longer for another of them.', () => {
  const wrong = [];
  for (const id of catalogue) for (const view of ['front', 'side']) {
    const design = read(id), figures = [then, now].map(({ standingFigure }) => standingFigure(design, view));
    if (!isDeepStrictEqual(figures[1], figures[0])) wrong.push(`${id}, ${view}: another figure`);
    if (!figures[0]) continue;
    for (const as of AS) for (const way of ['still', 'step', 'breathe', 'hop', 'wave']) {
      const [old, today] = [then, now].map(({ begin, airborne }, i) => answer(begin, way, figures[i], { design, view, floats: airborne(design), as }));
      if (!isDeepStrictEqual(today, old)) wrong.push(`${id}, ${way}, ${as}, ${view}`);
      const play = old.is && { id: one, name: 'Mine', ...old.is };
      if (play && then.retimed) for (const to of AS) if (to !== as) { const [was, is] = [then, now].map(({ retimed }) => answer(retimed, play, { design, view, floats: false, as: to })); if (!isDeepStrictEqual(is, was)) wrong.push(`${id}, ${way}, ${view}: from ${as} to ${to}`); }
    }
  }
  bad(wrong);
});
