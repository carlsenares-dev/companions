import './lib/pretend-runtime.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { cleanDesign } from '../engine/design-check.js';
import { readKept, readMade, writeDraft, writeMade } from '../engine/made-file.js';
import { writeAnimation } from '../engine/own-file.js';
import { keepPlay } from '../maker/source.js';
import { idFor, made, opens, people, saved } from './lib/dances-outside.mjs';
import { pretendHost, windowOn } from './lib/kept-window.mjs';
import { read } from './lib/marked-plays.mjs';
import { leaningOf } from './lib/our-plays.mjs';

const companion = idFor(1), draftId = idFor(2), first = idFor(11), last = idFor(12), missing = idFor(99);
const [, walker] = people[0];
const bit = read('bit');

function fight(times, hit, { id = first, back = false } = {}) {
  const file = leaningOf(bit, 'attack');
  return {
    ...file, for: 'bit', play: {
      id, name: 'Élan', as: 'fight', view: file.play.view, hit, ...(back && { back }),
      pictures: times.map((ms, i) => ({ ...file.play.pictures[i % 2], ms })),
    },
  };
}

function withFights(ids = [first, last], picks = [last, missing, first]) {
  const source = structuredClone(walker);
  const old = made(walker, 'attack', { id: first, squares: 0 });
  for (const [i, id] of ids.entries()) {
    const file = { ...old, play: {
      ...old.play, as: 'fight', name: `Élan ${i + 1}`, id, hit: i % 2,
      pictures: Array.from({ length: i % 2 ? 2 : 1 }, () => ({ ...old.play.pictures[0], ms: 160 })),
    } };
    const kept = keepPlay(source, file, { pick: false });
    assert.equal(kept.problem, null, id);
    Object.assign(source, kept.source);
  }
  return { ...source, picks: { ...source.picks, fight: picks } };
}

for (const [name, times, hit] of [
  ['a single picture', [160], 0],
  ['the first of twelve pictures', Array(12).fill(100), 0],
  ['the last of twelve pictures', Array(12).fill(100), 11],
]) test(`Saving and giving away an attack keeps ${name} and the picture that strikes`, async t => {
  const given = JSON.stringify({ format: 'companion-animation', version: 1, ...fight(times, hit) }, null, 2) + '\n';
  const file = readKept(given);
  assert.deepEqual(file.play, JSON.parse(given).play);
  assert.equal(!!file.locked, false);
  assert.deepEqual(JSON.parse(writeAnimation(file)).play, file.play);

  const sender = await pretendHost({}), receiver = await pretendHost({});
  const { made: from } = await windowOn(t, sender.host), { made: to } = await windowOn(t, receiver.host);
  assert.equal((await from.takeIn(given)).id, first);
  const row = from.otherFiles().find(item => item.id === first);
  assert.ok(row, 'the saved animation can be selected to give away');
  const sent = await from.saveFile(first, row);
  assert.equal(sent.text, given);
  assert.equal((await to.takeIn(sent.text)).id, first);
  assert.equal(receiver.texts.made.get(first), given);
  const { made: reopened } = await windowOn(t, receiver.host);
  const reopenedRow = reopened.otherFiles().find(item => item.id === first);
  assert.ok(reopenedRow, 'the received animation is listed after reopening');
  assert.equal((await reopened.saveFile(first, reopenedRow)).text, given);
});

test('Bringing in the same attack twice preserves the original and a copy keeps every picture', async t => {
  const given = writeAnimation(fight([160, 280], 1));
  const disk = await pretendHost({}), { made: store } = await windowOn(t, disk.host);
  assert.equal((await store.takeIn(given)).id, first);
  assert.equal((await store.takeIn(given)).same, true);
  assert.deepEqual([...disk.texts.made], [[first, given]]);

  const copy = await store.takeIn(given, { how: 'both' });
  assert.ok(copy.id && copy.id !== first);
  const copied = readKept(disk.texts.made.get(copy.id));
  assert.deepEqual(copied.play, { ...JSON.parse(given).play, id: copy.id });
  assert.deepEqual(JSON.parse(disk.texts.made.get(copy.id)), {
    ...JSON.parse(given), play: copied.play,
  });
  assert.equal(disk.texts.made.get(first), given);
  assert.deepEqual(disk.writes, []);
});

test('Reopening, copying and giving away a companion keeps its attacks and their selection order', async t => {
  const unselected = idFor(13);
  const source = withFights([first, last, unselected]), text = saved(source, 'Étoile');
  const opened = opens(source);
  assert.deepEqual(opened.design.plays.map(({ id, hit }) => [id, hit]), [[last, 1], [first, 0]]);
  assert.ok(opened.source.plays.some(({ id }) => id === unselected));

  const sender = await pretendHost({ made: { [companion]: text } });
  const receiver = await pretendHost({});
  const { made: from } = await windowOn(t, sender.host), { made: to } = await windowOn(t, receiver.host);
  const outgoing = await from.saveFile(companion);
  assert.equal(outgoing.text, text);
  assert.equal((await to.takeIn(outgoing.text)).id, companion);
  assert.deepEqual(readMade(receiver.texts.made.get(companion), { id: companion, source: true }).source, source);
  const copy = await to.takeIn(outgoing.text, { how: 'both', like: companion });
  assert.ok(copy.id && copy.id !== companion);
  assert.deepEqual(readMade(receiver.texts.made.get(copy.id), { id: copy.id, source: true }).source, source);
  assert.equal(receiver.texts.made.get(companion), text);
  assert.deepEqual([...sender.texts.made], [[companion, text]]);
});

test('A missing selection stays in place and the twelve visible attacks do not crowd out saved pixels', () => {
  const ids = Array.from({ length: 13 }, (_, i) => idFor(i + 11));
  const picks = [ids[11], missing, ...ids.slice(0, 10)];
  const source = withFights(ids, picks);
  const { design } = opens(source);
  assert.deepEqual(design.plays.map(({ id }) => id), picks.filter(id => id !== missing));
  const restored = opens({ ...source, plays: [...source.plays, { ...source.plays[0], id: missing }] });
  assert.deepEqual(restored.design.plays.map(({ id }) => id), picks);

  const full = [...picks, ids[10]];
  const sent = saved({ ...source, picks: { fight: full } });
  const checked = readMade(sent, { id: companion, source: true });
  assert.ok(checked.problem || checked.locked || checked.source.picks.fight.length <= 12, 'a thirteenth selection never opens enabled');
  if (checked.source) assert.deepEqual(checked.source.plays, source.plays);
  if (!checked.problem && checked.locked) assert.equal(writeMade(checked), sent);
});

for (const [name, mutate] of [
  ['a strike before its first picture', play => { play.hit = -1; }],
  ['a strike one picture beyond the end', play => { play.hit = play.pictures.length; }],
  ['half a picture as its strike', play => { play.hit = 0.5; }],
  ['text as its strike', play => { play.hit = '1'; }],
  ['no strike picture', play => { delete play.hit; }],
  ['an unfamiliar moment', play => { play.as = 'feint'; }],
  ['a 4,001 ms round including the return', play => { play.pictures[0].ms++; }],
]) test(`An attack with ${name} cannot replace anyone’s saved work`, async t => {
  const file = fight([1200, 800, 1200], 1, { back: true }), valid = writeAnimation(file);
  const body = saved(walker, 'Étoile'), draft = writeDraft({ name: 'Unfinished', was: companion, source: walker });
  const disk = await pretendHost({ made: { [companion]: body, [first]: valid }, drafts: { [draftId]: draft } });
  const { made: store } = await windowOn(t, disk.host);
  assert.deepEqual(readKept(valid).play, file.play);
  const bad = JSON.parse(valid);
  mutate(bad.play);
  const text = JSON.stringify(bad);
  const { problem } = readKept(text);
  const answer = await store.takeIn(text, { how: 'both' });
  assert.deepEqual({
    problem, refusal: answer.refused?.code, saved: [...disk.texts.made], drafts: [...disk.texts.drafts], writes: disk.writes,
  }, {
    problem: 'refused', refusal: 'refused', saved: [[companion, body], [first, valid]], drafts: [[draftId, draft]], writes: [],
  });
});

test('An invalid strike in a companion file cannot become a move', () => {
  const { design } = opens(withFights());
  const play = design.plays[0], invalid = [-1, play.steps.length, 0.5, '1', undefined];
  assert.deepEqual(cleanDesign(design, { made: true }).design.plays, design.plays);
  for (const hit of invalid) {
    const input = { ...design, plays: [{ ...play, hit }] };
    assert.deepEqual(cleanDesign(input, { made: true }).design.plays ?? [], [], String(hit));
  }
});

test('An earlier app refuses a fight animation and leaves the file, companion and draft byte for byte', {
  skip: process.env.EARLIER ? false : 'Set EARLIER to the commit of an app without the fight moment.',
}, async t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const folder = await mkdtemp(join(tmpdir(), 'earlier-animations-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const files = ['engine', 'maker', 'runtime', 'preview', 'ui', 'i18n', 'tools/live-runtime.mjs'];
  const archive = execFileSync('git', ['archive', process.env.EARLIER, '--', ...files], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
  execFileSync('tar', ['-xf', '-', '-C', folder], { input: archive });
  const load = path => import(pathToFileURL(join(folder, path)));
  await load('tools/live-runtime.mjs');
  const { readKept: before, readMade: beforeMade } = await load('engine/made-file.js');
  const { createMade } = await load('maker/companions.js');
  const { createDrafts } = await load('maker/drafts.js');
  const { bindMade } = await load('runtime/made.js');
  const { pretendRuntime } = await import('./lib/pretend-runtime.mjs');

  const source = withFights(), text = saved(source, 'Étoile');
  const draft = writeDraft({ name: 'Unfinished', was: companion, source });
  const given = writeAnimation(fight([160], 0));
  const disk = await pretendHost({ made: { [companion]: text, [first]: given }, drafts: { [draftId]: draft } });
  const runtime = pretendRuntime(), store = createMade({ runtime, host: disk.host });
  const drafts = createDrafts({ host: disk.host, made: store });
  t.after(() => { drafts.stop(); bindMade(runtime, disk.host).stop(); });
  await store.ready;
  await drafts.ready;
  assert.equal(before(given).problem, 'refused');
  assert.equal((await store.takeIn(given)).refused?.code, 'refused');
  assert.equal(beforeMade(text, { id: companion, source: true }).locked, true);
  assert.ok((await store.change(companion, { name: 'Changed' })).refused);
  assert.equal((await store.saveFile(companion)).text, text);
  assert.deepEqual([...disk.texts.made], [[companion, text], [first, given]]);
  assert.deepEqual([...disk.texts.drafts], [[draftId, draft]]);
  assert.deepEqual(disk.writes, []);
});
