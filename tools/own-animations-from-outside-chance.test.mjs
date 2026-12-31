// A person's animations for companions that are there already (maker/own-animations.js), by chance: two windows make, use, pick, switch,
// rename, replace, discard, delete and bring back the same few animations of two companions, for all five moments, and put on skins
// besides, while requests are refused or answered late and in another order, and changes are told late and twice. Any window can be
// closed at any moment.
//   node --test tools/own-animations-from-outside-chance.test.mjs                               some sequences
//   ANIMATION_RUNS=300 node --test tools/own-animations-from-outside-chance.test.mjs            so many (ANIMATION_START: the first one's number, ANIMATION_OF: of which companion)
//   OWN_ANIMATIONS=<a file>: the module from there
//
// In two of three sequences nobody chooses anything for a companion while the other window's choice for the same one is under way: then what
// plays has to be exactly what was chosen last, at each moment by itself. In the third they do, and the last save may win.
import { BIT, JELLY, MOMENTS, PICKED, animationWindows, designOf, drawn, fileOf, idFor, inDraft, inEditor, inFile, isSwitched, later, listOf, moduleTest, numberOf, restsOf, settle } from './lib/animation-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { readDraft, writeDraft } from '../engine/made-file.js';
import { writeSkin } from '../engine/own-file.js';
import { openColoring } from '../maker/coloring.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// (Or behind the file's name: node tools/own-animations-from-outside-chance.test.mjs 300 1000, so many, from that number on.)
const [, , MANY, FIRST] = process.argv, RUNS = Number(process.env.ANIMATION_RUNS ?? MANY) || 12, START = Number(process.env.ANIMATION_START ?? FIRST) || 0, STEPS = 170;
const refusal = () => Object.assign(new Error('write-failed'), { code: 'write-failed' });
const BY = { [BIT]: ['walk', 'sleep', 'attack', 'idle', 'hop', 'pointer', 'win', 'lose', 'travel'], [JELLY]: ['fly', 'sleep', 'attack', 'idle', 'pointer', 'win'] }, SKINS = [idFor(501), idFor(502)];
const numberIn = { made: text => inFile(text)?.number ?? null, drafts: text => inDraft(text)?.number ?? null };
const skinFile = (id, color) => { const coloring = openColoring(designOf(BIT), { id, name: 'Sunset' }); coloring.choose(['B'], color); return writeSkin({ for: BIT, skin: coloring.result() }); };

// Every step at an animation gets a number, and is made on the one its window had. After each move whatever was confirmed as kept has to be on
// the disk, itself or what was made on it, unless a person threw it away; and at the end each of those can still be brought back. Nothing is
// written over that it isn't made on.
async function byChance(seed, clocks, setIds) {
  setIds(randomFrom(seedOf(`ids ${seed}`)));
  const random = randomFrom(seedOf(`animations ${seed}`)), chance = p => random() < p, one = list => list[Math.floor(random() * list.length)], isStrict = seed % 3 !== 2;
  // (Of those for now and then some are dances, by chance of its own: each number stays the sequence it was.)
  const dances = randomFrom(seedOf(`dances ${seed}`)), momentOf = as => (as === 'idle' && dances() < 0.4 ? 'dance' : as);
  const trail = [], waiting = [];                              // waiting: { key, go }, what can happen next; those with the same key in order
  let calm = false, clock = 0;
  const sometime = (key = null) => (calm && !waiting.length ? Promise.resolve() : new Promise(go => waiting.push({ key, go })));
  const next = () => {
    const it = one(waiting.filter(({ key }, i) => key === null || waiting.findIndex(other => other.key === key) === i));
    waiting.splice(waiting.indexOf(it), 1);
    it.go();
  };
  const thrownIds = new Map(), sending = new Map();            // "drafts my-…": a person has asked to delete it. "0 bit": choices that window has under way
  const count = (map, at, n) => map.set(at, (map.get(at) ?? 0) + n);
  const world = animationWindows({
    async hook(go, what, [id], window) {
      const [kind, name] = what.split('.');
      // (The app takes choices in the order they are made. Only its answer is late.)
      if (kind === 'settings') {
        if (window.closed) return new Promise(() => {});
        const at = `${window.n} ${id}`;
        count(sending, at, 1);
        try {
          if (!calm && chance(0.15)) { await sometime(); throw refusal(); }
          await go();
          await sometime();
        } finally { count(sending, at, -1); }
        return undefined;
      }
      await sometime(`${window.n} ${kind} ${id}`);
      if (window.closed) return new Promise(() => {});
      if (!calm && ['save', 'remove', 'restore'].includes(name) && chance(0.12)) { await sometime(); throw refusal(); }
      if (name === 'remove' && window.asking) thrownIds.set(`${kind} ${id}`, true);
      let error = null;
      const answer = await go().catch(e => { error = e; });
      await sometime();
      if (error) throw error;
      return answer;
    },
    tells(give, window, what) { if (what === 'settings') { give(); return; } for (let times = chance(0.15) ? 2 : 1; times; times--) sometime().then(give); },
  });
  const { files, changes, disk, windows } = world;

  const parent = new Map(), confirmed = new Set(), thrown = new Set(), using = new Map(), wrong = [], choices = [], replaced = [];
  let numbers = 0;
  const step = on => { parent.set(++numbers, on); return numbers; };
  const isOn = (n, of) => { for (; n != null; n = parent.get(n)) if (n === of) return true; return false; };
  // One for each moment is there from the start, and two skins.
  let n = 0;
  for (const [companion, as] of [[BIT, 'walk'], [BIT, 'sleep'], [BIT, 'idle'], [JELLY, 'fly'], [JELLY, 'attack']]) {
    const number = step(null), id = idFor(900 + ++n);
    confirmed.add(number);
    await disk.save(id, fileOf(number, { id, companion, as, name: `First ${n}` }), 0);
  }
  for (const [i, id] of SKINS.entries()) await disk.save(id, skinFile(id, ['#b56132', '#3264b5'][i]), 0);
  for (const kind of ['made', 'drafts']) (kind === 'made' ? disk : disk.drafts).subscribe(({ id }) => {
    if (SKINS.includes(id)) return;
    const { before, text } = changes.at(-1), [was, now] = [before, text].map(numberIn[kind]);
    if (now === null) { if (thrownIds.has(`${kind} ${id}`)) thrown.add(was); } else if (was !== null && !isOn(now, was)) wrong.push(`${kind} ${id}: ${now} was written over ${was}, which it isn't made on`);
    if (kind === 'made' && now !== null && was !== null && now !== was && !using.get(now)) wrong.push(`the animation ${id} changed to ${now}, which nobody uses`);
  });
  const there = () => [...[...files.drafts.values()].map(numberIn.drafts), ...[...files.made.values()].map(numberIn.made)];
  function check() {
    assert.deepEqual(wrong, []);
    const all = [...there(), ...thrown];
    for (const number of confirmed) assert.ok(all.some(it => isOn(it, number)), `${number} was kept, and is gone`);
  }
  // Whether somebody in another window is just choosing something for that companion.
  const isTaken = (window, companion) => choices.some(it => it.window !== window.n && it.companion === companion && it.state === 'asked') || windows.some(other => other !== window && !other.closed && sending.get(`${other.n} ${companion}`) > 0);

  // A person at a window: what the editor has open, and what they do next.
  function sit(window) {
    const { animations, skins } = window;
    let has = null;                                            // { companion, id, out, name }
    const say = (...what) => trail.push(`${window.n} ${what.map(it => (typeof it === 'string' && it.startsWith('my-') ? it.slice(-4) : it)).join(' ')}`);
    const follow = (mine, answer) => { if (answer?.became === 'as-new') { mine.id = answer.id; mine.out = { ...mine.out, play: { ...mine.out.play, id: answer.id } }; } };
    // (`asking` lasts as long as it's asked for: what is taken away meanwhile was thrown away by somebody.)
    const asking = promise => { window.asking = (window.asking ?? 0) + 1; return promise.finally(() => { window.asking--; }); };
    const isFree = companion => !isStrict || !isTaken(window, companion);
    // A choice: when it was pressed, for what, and what came of it. slot: a moment, an animation with a switch, or 'skin'; to: its new value.
    const chooses = (companion, slot, to, promise, used = null) => {
      const it = { window: window.n, companion, pressed: ++clock, slot, to, used, state: 'asked', on: null, answered: Infinity };
      choices.push(it);
      return promise.then(answer => {
        Object.assign(it, { state: answer.refused ? 'refused' : 'done', answered: clock });
        if (used !== null && !answer.refused) { it.on = !!answer.on; if (it.slot === it.to) it.slot = answer.id; it.to = answer.id; }
        return answer;
      });
    };
    const keep = () => {
      const mine = has, number = step(numberOf(mine.out));
      mine.out = later(mine.out, number);
      say('keeps', mine.id, `as ${number}`);
      animations.keep(mine.companion, mine.id, mine.out, mine.name).then(answer => { follow(mine, answer); if (['kept', 'as-new'].includes(answer.became)) confirmed.add(number); });
    };
    const who = () => one([BIT, BIT, JELLY]), kept = companion => listOf(window, companion).animations, any = companion => one([...kept(companion), {}]);
    return {
      fresh() {
        const companion = who(), as = momentOf(one(BY[companion])), name = one(['', 'Dusk', 'Moss']);
        say('begins one for', companion, as);
        animations.open(companion, { as }).then(({ id }) => {
          if (!id || window.closed) return;
          const number = step(null), mine = has = { companion, id, name, out: drawn(number, { companion, as, id }) };
          animations.keep(companion, id, mine.out, name).then(answer => { follow(mine, answer); if (['kept', 'as-new'].includes(answer.became)) confirmed.add(number); });
        });
      },
      color() { if (has) keep(); },
      moment() {
        if (!has) return;
        const mine = has, as = momentOf(one(BY[mine.companion])), number = numberOf(mine.out);
        say(mine.id, 'is for', as);
        mine.out = later(drawn(1, { companion: mine.companion, as, id: mine.id }), number);
        keep();
      },
      open() {
        const companion = who(), { animations: ours, drafts } = listOf(window, companion), { id } = one([...ours, ...drafts, {}]);
        if (!id) return;
        say('opens', id);
        has = null;
        animations.open(companion, { animation: id }).then(opened => { if (opened.editor) has = { companion, id: opened.id, out: inEditor(opened), name: opened.editor.name }; });
      },
      use() {
        if (!has || !isFree(has.companion)) return;
        const mine = has, { companion, id, out } = mine, used = numberOf(out), { as } = out.play;
        say('uses', id, `${as} ${used}`);
        count(using, used, 1);
        chooses(companion, isSwitched(as) ? id : as, id, animations.use(companion, id, { ...out, name: mine.name }), used).then(answer => {
          follow(mine, answer);
          if (['kept', 'as-new'].includes(answer.became)) confirmed.add(used);
          count(using, used, -1);
        });
      },
      pick() {
        const companion = who(), as = one(BY[companion].filter(it => it !== 'idle'));
        if (!isFree(companion)) return;
        const id = one([...kept(companion).filter(row => row.as === as).map(row => row.id), null]);
        say('picks', as, id ?? 'none');
        chooses(companion, as, id, animations.pick(companion, as, id));
      },
      turn() {
        const companion = who();
        if (!isFree(companion)) return;
        const row = one([...kept(companion).filter(({ as }) => isSwitched(as)), null]);
        if (!row) return;
        const on = chance(0.5);
        say('switches', row.id, on ? 'on' : 'off');
        chooses(companion, row.id, on ? row.id : null, animations.turn(companion, row.id, on));
      },
      wear() { if (!isFree(BIT)) return; const id = one([...SKINS, null]); say('puts on', id ?? 'none'); chooses(BIT, 'skin', id ?? 'original', skins.wear(BIT, id)); },
      rename() { const companion = who(), { id } = any(companion), name = one(['Dusk', 'Moss', 'Dawn']); if (id) { say('calls', id, name); animations.rename(companion, id, name); } },
      remove() { const companion = who(), { id } = any(companion); if (id) { say('deletes', id); asking(animations.remove(companion, id)).then(({ rev }) => { if (rev) gone.push([companion, id, rev]); }); } },
      restore() { const it = one([...gone, null]); if (it) { say('brings back', it[1]); animations.restore(...it); } },
      replace() {
        const companion = who(), old = any(companion);
        if (!old.id || !isFree(companion)) return;
        const number = step(null);
        window.made.takeIn(fileOf(number, { id: old.id, companion, as: old.as, name: 'From somebody' }), { how: 'both' }).then(({ id }) => {
          if (!id || window.closed) return;
          confirmed.add(number);
          if (!isFree(companion)) return;
          say('puts', id, 'in the place of', old.id);
          replaced.push([old.id, id]);
          asking(chooses(companion, 'replace', id, animations.replace(companion, old.id, id))).then(({ rev }) => { if (rev) gone.push([companion, old.id, rev]); });
        });
      },
      discard() {
        const companion = who(), { animations: ours, drafts } = listOf(window, companion), { id } = one([...ours.filter(({ draft }) => draft), ...drafts, {}]);
        if (!id) return;
        if (has?.id === id) has = null;
        say('discards', id);
        discarded.push([companion, id]);
        asking(animations.discard(companion, id));
      },
      undoDiscard() { const it = one([...discarded, null]); if (it) { say('takes up again', it[1]); animations.undoDiscard(...it); } },
      flush() { animations.flush(); },
    };
  }
  const gone = [], discarded = [], people = new Map(), start = () => { const window = world.open(); people.set(window, sit(window)); };
  const still = () => windows.filter(window => !window.closed);
  // (Whoever closes a window doesn't hear any more what came of a choice.)
  const close = window => { window.close(); for (const it of choices) if (it.window === window.n && it.state === 'asked') it.state = 'unheard'; };
  const { error } = console;
  console.error = () => {};                                    // (what fails is said there)
  try {
    start();
    await settle(6);
    for (let at = 0; at < STEPS; at++) {
      const here = still(), luck = random();
      if (waiting.length && luck < 0.58) { trail.push('·'); next(); } else if (luck < 0.66) { const ms = one([100, 800, 5000]); trail.push(`${ms} ms`); clocks.tick(ms); }
      else if (luck < 0.668 && here.length) { const window = one(here); trail.push(`${window.n} is closed`); close(window); }
      else if (here.length < 2 && (luck < 0.7 || !here.length)) { trail.push('a start'); start(); } else {
        const window = one(here), does = one(['fresh', 'fresh', 'open', 'open', 'color', 'color', 'color', 'moment', 'use', 'use', 'use', 'pick', 'pick', 'pick', 'turn', 'turn', 'wear', 'rename', 'remove', 'restore', 'replace', 'discard', 'undoDiscard', 'flush']);
        people.get(window)[does]();
      }
      await settle(4);
      check();
    }
    // Nothing fails any more: everything a window still has gets to the disk.
    calm = true;
    const calmDown = async () => { for (let i = 0; i < 25; i++) { while (waiting.length) { next(); await settle(3); } clocks.tick(5000); await settle(4); } };
    await calmDown();
    check();
    for (const { animations } of still()) assert.deepEqual(animations.unsent(), []);
    assert.deepEqual(choices.filter(it => it.state === 'asked').map(({ window, slot }) => `${window} ${slot}`), [], 'a call has never answered');

    // Whatever was kept is there, or among what can be brought back.
    const back = [...(await disk.deleted()).all.map(({ text }) => numberIn.made(text)), ...(await disk.drafts.deleted()).all.map(({ text }) => numberIn.drafts(text))], all = [...there(), ...back];
    for (const number of confirmed) assert.ok(all.some(it => isOn(it, number)), `${number} is gone, and nobody can bring it back`);

    // What plays: every window has what the app has.
    for (const window of still()) for (const companion of [BIT, JELLY]) if (!window.crossed.has(companion)) assert.deepEqual(window.valueOf(companion), { ...window.valueOf(companion), ...world.settings.get(companion) }, `window ${window.n} has something else for ${companion} than the app`);
    // And in the app each moment has the last one that was chosen for it, whatever was chosen for the others, refused or late.
    const idsOf = ({ to, used, state }) => (state === 'unheard' && used !== null ? [to, ...changes.filter(({ kind, text }) => kind === 'made' && text && numberIn.made(text) === used).map(({ id }) => id)] : [to]);
    const isReplaced = id => replaced.some(pair => pair.includes(id));
    if (isStrict) for (const companion of [BIT, JELLY]) {
      const its = choices.filter(it => it.companion === companion).sort((a, b) => a.pressed - b.pressed);
      for (const slot of [...PICKED, 'skin']) {
        let can = new Set([slot === 'skin' ? 'original' : null]);
        for (const it of its) if (it.slot === slot && it.state !== 'refused') can = new Set([...(it.state === 'unheard' ? can : []), ...idsOf(it)]);
        for (let size = 0; size !== can.size;) { size = can.size; for (const pair of replaced) if (pair.some(id => can.has(id))) for (const id of pair) can.add(id); }
        // (One that is for another moment now has let go of this one.)
        for (const id of [...can]) if (slot !== 'skin' && changes.some(change => change.kind === 'made' && change.id === id && inFile(change.text) && inFile(change.text).as !== slot)) can.add(null);
        assert.ok(can.has(world.chosen(companion, slot)), `${companion}, ${slot}: it has ${world.chosen(companion, slot)}, and ${[...can]} was chosen last`);
      }
      for (const id of new Set([...files.made.keys()].filter(it => !SKINS.includes(it) && !isReplaced(it) && inFile(files.made.get(it)).for === companion))) {
        let can = new Set([true]);
        for (const it of its) if (![...PICKED, 'skin', 'replace'].includes(it.slot) && it.state !== 'refused' && (it.slot === id || idsOf(it).includes(id))) can = new Set([...(it.state === 'unheard' ? can : []), it.to !== null]);
        assert.ok(can.has(world.chosen(companion, id)), `${companion}: the switch of ${id} is ${world.chosen(companion, id)}, and that isn't what was chosen last`);
      }
      // One that says it isn't on because something else was chosen meanwhile has to have one of those.
      // (Or it was used for another moment since, or deleted. What was chosen before it had its answer counts also when it was refused
      // after that: the answer was right when it came, and then it's on again.)
      const isGone = id => changes.some(({ kind, id: one, text }) => kind === 'made' && one === id && text === null);
      for (const it of its) if (it.on === false && !isReplaced(it.to) && !isGone(it.to)) assert.ok(its.some(other => other.pressed > it.pressed && (other.slot === it.slot || other.to === it.to) && (other.state !== 'refused' || other.pressed <= it.answered)), `nothing was chosen for ${it.slot} after ${it.pressed}, and ${it.to} isn't on`);
    }

    // After another start each draft that says something else than its animation is in the list, once, and each animation is there.
    for (const window of still()) close(window);
    start();
    await calmDown();
    check();
    const window = windows.at(-1), lists = Object.fromEntries([BIT, JELLY].map(companion => [companion, listOf(window, companion)])), rows = Object.values(lists).flatMap(({ animations, drafts }) => [...animations, ...drafts]);
    assert.equal(rows.filter(({ draft }) => draft).length + Object.values(lists).flatMap(({ drafts }) => drafts).filter(({ draft }) => !draft).length, files.drafts.size, 'a draft is hidden');
    assert.equal(new Set(rows.map(({ id }) => id)).size, rows.length);
    for (const text of files.drafts.values()) assert.equal(writeDraft(readDraft(text)), text);
    for (const [companion, { animations }] of Object.entries(lists)) {
      assert.deepEqual(animations.map(({ id }) => id).sort(), [...files.made].filter(([, text]) => inFile(text)?.for === companion).map(([id]) => id).sort());
      for (const row of animations) {
        assert.equal(row.on, isSwitched(row.as) ? window.chosen(companion, row.id) : window.chosen(companion, row.as) === row.id, `${row.id}: whether it's on`);
        assert.equal(window.playing(companion, row.as).includes(row.id), row.on && !restsOf(row), `${row.id}: whether it plays`);
      }
    }
    // And whatever happened before, somebody chooses once more, for each moment by itself: that is what plays, and the others stay.
    for (const companion of [BIT, JELLY]) for (const as of [...BY[companion], 'dance']) {
      const row = one([...lists[companion].animations.filter(it => it.as === as), null]), before = window.valueOf(companion);
      if (!row) continue;
      const pending = isSwitched(as) ? window.animations.turn(companion, row.id, !row.on) : window.animations.pick(companion, as, row.id);
      await calmDown();
      assert.equal((await pending).refused, undefined);
      const wanted = structuredClone(before), its = `${companion}.${row.id}`;
      if (as === 'pointer') wanted.does.pointer = true;          // (choosing one switches the play with the pointer on)
      if (!isSwitched(as)) wanted.plays[as] = row.id; else if (row.on) wanted.does[its] = false; else delete wanted.does[its];
      assert.deepEqual([window.valueOf(companion), world.settings.get(companion) ?? wanted], [wanted, wanted], `${companion}: ${as} was chosen`);
    }
  } catch (e) {
    const short = id => (typeof id === 'string' && id.startsWith('my-') ? id.slice(-4) : id);
    throw new Error(`sequence ${seed} (ANIMATION_START=${seed} ANIMATION_RUNS=1): ${e.message}
steps: ${trail.join(', ')}
files: ${changes.map(({ kind, id, before, text }) => `${kind} ${short(id)} ${[before, text].map(numberIn[kind]).join('>')}`).join(', ')}
made on: ${[...parent].map(([number, on]) => `${number}<${on}`).join(' ')}; thrown away: ${[...thrown]}
choices: ${choices.map(it => `${it.window}:${it.pressed} ${it.companion} ${short(it.slot)}=${short(it.to)} ${it.state}${it.on === false ? ', not on' : ''}`).join('; ')}; replaced: ${replaced.map(pair => pair.map(short).join('>'))}`, { cause: e });
  } finally {
    console.error = error;
    for (const window of still()) window.close();
  }
  const done = choices.filter(({ state }) => state === 'done');
  return { kept: confirmed.size, files: changes.filter(({ kind, text }) => kind === 'made' && text).length, chosen: done.length, thrown: thrown.size, ...Object.fromEntries([...MOMENTS, 'skin'].map(as => [as, done.filter(({ slot }) => (isSwitched(as) ? slot.startsWith('my-') : slot === as)).length])) };
}

moduleTest(import.meta.url, `${RUNS} sequences by chance, from number ${START}: nothing somebody made is gone without an Undo, and at each moment plays what was chosen last for it.`, { timeout: 540000 }, async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  // (The ids are by chance too, and in the order of the lists: the same ones each time a sequence is played.)
  let byId = Math.random;
  t.mock.method(globalThis.crypto, 'getRandomValues', bytes => bytes.map(() => Math.floor(byId() * 256)));
  const seen = {};
  for (let seed = START; seed < START + RUNS; seed++) for (const [what, n] of Object.entries(await byChance(seed, t.mock.timers, ids => { byId = ids; }))) seen[what] = (seen[what] ?? 0) + n;
  t.diagnostic(JSON.stringify(seen));
  // (It does what it says.)
  if (RUNS >= 12) { const { kept, files, chosen, thrown, ...slots } = seen; assert.ok(kept > RUNS * 3 && files > RUNS && chosen > RUNS * 2 && thrown > RUNS / 2, JSON.stringify(seen)); for (const [slot, n] of Object.entries(slots)) assert.ok(n > 0, `nothing was chosen for ${slot}`); }
});
