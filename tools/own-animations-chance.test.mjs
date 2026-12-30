// Animations somebody makes for a companion (maker/own-animations.js), by chance: one or two windows make, change, use, pick, switch,
// rename, replace, discard, delete and bring back the same few, for all six moments, and choose a skin in between, while requests are refused
// or answered late and in another order, and changes are told late and twice. Any window can be closed at any moment.
//   node --test tools/own-animations-chance.test.mjs                    some sequences: seconds
//   PLAY_RUNS=500 node --test tools/own-animations-chance.test.mjs      so many (PLAY_START: the first one's number)
//   node tools/own-animations-chance.test.mjs 500 1000                  the same with arguments: so many, from that number on
//   PLAY_WINDOWS=1 …                                                    never more than one window at a time. (Without it: an even number has one, an odd one two)
// Numbers worth keeping: in 100026 one is used, and before that is saved another one takes its place (red when the old one stays chosen). 102660 and
// 110370 meet the known limit in kept-things.js: chosen again while another one takes its place, and that one goes, too.
// Of 12,000 (from 100000, 110000, 200000 and 400000) five are red: 111450, 111875, 112381, 200297 and 201384. In each of them several clicks on the same
// ones overlap while files are being saved, and something else is chosen in the end than what was clicked last: a known limit (kept-things.js). A red
// one in which each click comes after the answer to the one before would be a mistake.
import { colored, settle, skinWindows } from './lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { lastChosen } from './lib/last-chosen.mjs';
import { inPlay, inPlayDraft, moved, whichPlay } from './lib/play-windows.mjs';
import { readDraft, writeDraft } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const [runs, from] = process.argv.slice(2), RUNS = Number(process.env.PLAY_RUNS ?? runs) || 100, START = Number(process.env.PLAY_START ?? from) || 0, WINDOWS = Number(process.env.PLAY_WINDOWS) || null;
mock.timers.enable({ apis: ['setTimeout'] });
// (The ids are by chance too, and in the order of the lists: the same ones each time a sequence is played.)
let byId = Math.random;
mock.method(globalThis.crypto, 'getRandomValues', bytes => bytes.map(() => Math.floor(byId() * 256)));
const BIT = 'bit', IDLE = 'idle', MOMENTS = ['walk', 'fly', 'sleep', 'attack'], ALL = [...MOMENTS, IDLE], isSwitched = as => as === IDLE || as === 'dance', SKINS = ['my-0000000000s1', 'my-0000000000s2'], refusal = () => Object.assign(new Error('write-failed'), { code: 'write-failed' });
const switchOf = id => `does:${BIT}.${id}`, slotOf = (as, id) => (isSwitched(as) ? switchOf(id) : as);
const valueIn = ({ skin = 'original', plays = {}, does = {} } = {}, slot) => (slot === 'skin' ? skin : slot.startsWith('does:') ? does[slot.slice(5)] !== false : plays[slot] ?? null);

// Every number is painted on the one its window had. At each step whatever was confirmed as kept has to be on the disk, itself or
// what was painted on it, unless a person threw it away; and at the end each of those can still be brought back. No file gets a
// number that isn't painted on the one it had. And in every slot (choices.js) there is at the end what was chosen last for it.
async function byChance(seed) {
  byId = randomFrom(seedOf(`ids ${seed}`));
  const random = randomFrom(seedOf(`animations ${seed}`)), chance = p => random() < p, one = list => list[Math.floor(random() * list.length)], most = WINDOWS ?? 1 + (seed % 2);
  // (Of those for now and then some are dances, by chance of its own: each number stays the sequence it was.)
  const dances = randomFrom(seedOf(`dances ${seed}`)), moment = () => { const as = one(ALL); return as === IDLE && dances() < 0.4 ? 'dance' : as; };
  const trail = [], waiting = [];                              // waiting: { key, go }, what can happen next; those with the same key in order
  let calm = false, clock = 0, isCrossed = false;
  const sometime = (key = null) => (calm && !waiting.length ? Promise.resolve() : new Promise(go => waiting.push({ key, go })));
  const next = () => {
    const it = one(waiting.filter(({ key }, i) => key === null || waiting.findIndex(other => other.key === key) === i));
    waiting.splice(waiting.indexOf(it), 1);
    it.go();
  };
  const thrownIds = new Set();                                 // "drafts my-…": a person has asked for its deletion
  const world = skinWindows({
    async hook(go, what, [id], window) {
      const [kind, name] = what.split('.');
      // (The app takes choices in the order they are made. Only its answer is late.)
      if (kind === 'settings') {
        if (window.closed) return new Promise(() => {});
        if (!calm && chance(0.15)) { await sometime(); throw refusal(); }
        const before = structuredClone(world.settings.get(BIT));
        await go();
        saved.push({ window: window.n, at: ++clock, before, after: structuredClone(world.settings.get(BIT)) });
        return sometime();
      }
      await sometime(`${window.n} ${kind} ${id}`);
      if (window.closed) return new Promise(() => {});
      if (!calm && ['save', 'remove', 'restore'].includes(name) && chance(0.12)) { await sometime(); throw refusal(); }
      if (name === 'remove' && window.asking) thrownIds.add(`${kind} ${id}`);
      let error = null;
      const answer = await go().catch(e => { error = e; });
      await sometime();
      if (error) throw error;
      return answer;
    },
    tells(give, window, what) { if (what === 'settings') { give(); return; } for (let times = chance(0.15) ? 2 : 1; times; times--) sometime().then(give); },
  });
  const { files, changes, disk, windows } = world, inFile = { made: inPlay, drafts: inPlayDraft };
  for (const [i, id] of SKINS.entries()) await disk.save(id, writeSkin({ for: BIT, skin: colored(i + 1, id, `Skin ${i + 1}`) }), 0);

  const parent = new Map(), confirmed = new Set(), thrown = new Set(), using = new Map(), wrong = [], choices = [], replaced = [];
  const placed = [], restored = [], removed = [], saved = [], sat = [];   // (for lastChosen: what else was asked for, what the app has taken, and when each window was opened and closed)
  let last = 0;
  const paint = on => { parent.set(++last, on); return last; };
  const isOn = (n, of) => { for (; n != null; n = parent.get(n)) if (n === of) return true; return false; };
  for (const kind of ['made', 'drafts']) (kind === 'made' ? disk : disk.drafts).subscribe(({ id }) => {
    const { before, text } = changes.at(-1), [was, now] = [before, text].map(inFile[kind]);
    if (now === null) { if (thrownIds.has(`${kind} ${id}`)) thrown.add(was); } else if (was !== null && !isOn(now, was)) wrong.push(`${kind} ${id}: ${now} was written over ${was}, which it isn't painted on`);
    if (kind === 'made' && now !== null && was !== null && now !== was && !using.get(now)) wrong.push(`the animation ${id} changed to ${now}, which nobody uses`);
  });
  const there = () => ['drafts', 'made'].flatMap(kind => [...files[kind].values()].map(inFile[kind]).filter(n => n !== null));
  function check() {
    assert.deepEqual(wrong, []);
    const all = [...there(), ...thrown];
    for (const n of confirmed) assert.ok(all.some(other => isOn(other, n)), `${n} was kept, and is gone`);
  }

  // A person at a window: what the editor has open, and what they do next.
  function sit(window) {
    const { animations, skins } = window;
    let has = null;                                            // { id, n, as, name }
    const follow = (mine, answer) => { if (answer?.became === 'as-new') mine.id = answer.id; };
    // (`asking` lasts as long as it's asked for: what is taken away meanwhile was thrown away by somebody.)
    const asking = promise => { window.asking = (window.asking ?? 0) + 1; return promise.finally(() => { window.asking--; }); };
    // A choice: when it was pressed, in which slot, what for, and what came of it. isIt: its answer says that it counts.
    const chooses = (slot, value, promise, its = {}) => {
      const it = { window: window.n, slot, value, pressed: ++clock, answered: Infinity, isRefused: false, isIt: null, ...its };
      choices.push(it);
      return promise.then(answer => {
        Object.assign(it, { answered: ++clock, isRefused: !!answer.refused, isIt: !answer.refused && (it.slot.startsWith('does:') ? answer.on === it.value : answer.on ?? answer.worn ?? false) });
        // (It went on as one of its own.)
        if (it.used && answer.id) { it.id = answer.id; it.slot = slotOf(it.as, answer.id); if (!isSwitched(it.as)) it.value = answer.id; }
        return answer;
      });
    };
    const asks = (list, promise, its) => {
      const it = { window: window.n, pressed: ++clock, answered: Infinity, answer: null, ...its };
      list.push(it);
      return promise.then(answer => { Object.assign(it, { answered: ++clock, answer }); return answer; });
    };
    const color = () => {
      const mine = has, painted = mine.n = paint(mine.n);
      animations.keep(BIT, mine.id, moved(painted, mine.id, mine.as), mine.name).then(answer => { follow(mine, answer); if (['kept', 'as-new'].includes(answer.became)) confirmed.add(painted); });
    };
    const rows = () => animations.list(BIT), kept = () => one([...rows().animations, null]);
    return {
      fresh() { const as = moment(); animations.open(BIT, { as }).then(({ id }) => { if (id && !window.closed) { has = { id, n: null, as, name: one(['', 'Hop', 'Nap']) }; color(); } }); },
      color() { if (has) color(); },
      moment() { if (has) { has.as = moment(); color(); } },
      open() {
        const { animations: ours, drafts } = rows(), id = one([...ours, ...drafts, { id: null }]).id;
        if (id) { has = null; animations.open(BIT, { animation: id }).then(({ id: its, editor }) => { if (editor) has = { id: its, n: whichPlay(editor), as: editor.play.as, name: editor.name }; }); }
      },
      use() {
        if (!has) return;
        const mine = has;
        if (chance(0.3)) mine.as = moment();
        const { n, as } = mine;
        using.set(n, (using.get(n) ?? 0) + 1);
        chooses(slotOf(as, mine.id), isSwitched(as) ? true : mine.id, animations.use(BIT, mine.id, { ...moved(n, mine.id, as), name: mine.name }), { used: n, id: mine.id, from: mine.id, as }).then(answer => {
          follow(mine, answer);
          if (['kept', 'as-new'].includes(answer.became)) confirmed.add(n);
          using.set(n, using.get(n) - 1);
        });
      },
      pick() { const it = kept(); if (!isSwitched(it?.as)) { const as = it?.as ?? one(MOMENTS); chooses(as, it?.id ?? null, animations.pick(BIT, as, it?.id ?? null)); } },
      turn() { const it = one([...rows().animations.filter(({ as }) => isSwitched(as)), null]), on = chance(0.5); if (it) chooses(switchOf(it.id), on, animations.turn(BIT, it.id, on)); },
      wear() { const id = one([...SKINS, null]); chooses('skin', id ?? 'original', skins.wear(BIT, id)); },
      rename() { const it = kept(); if (it) animations.rename(BIT, it.id, one(['Hop', 'Nap', 'Kick'])); },
      remove() { const it = kept(); if (it) asks(removed, asking(animations.remove(BIT, it.id)), { id: it.id }).then(({ rev }) => { if (rev) gone.push([it.id, rev]); }); },
      restore() { const it = one([...gone, null]); if (it) asks(restored, animations.restore(BIT, ...it), { id: it[0], rev: it[1] }); },
      replace() {
        const old = kept();
        if (!old) return;
        const n = paint(null);
        window.made.takeIn(writeAnimation({ for: BIT, ...moved(n, old.id, old.as, 'From somebody') }), { how: 'both' }).then(({ id }) => {
          if (!id || window.closed) return;
          confirmed.add(n);
          replaced.push([old.id, id]);
          asks(placed, asking(animations.replace(BIT, old.id, id)), { old: old.id, by: id, as: old.as }).then(({ rev }) => { if (rev) gone.push([old.id, rev]); });
        });
      },
      discard() { const { animations: ours, drafts } = rows(), id = one([...ours.filter(({ draft }) => draft), ...drafts, { id: null }]).id; if (!id) return; if (has?.id === id) has = null; discarded.push(id); asking(animations.discard(BIT, id)); },
      undoDiscard() { const id = one([...discarded, null]); if (id) animations.undoDiscard(BIT, id); },
      flush() { animations.flush(); },
    };
  }
  const DOES = ['fresh', 'open', 'open', 'color', 'color', 'color', 'moment', 'use', 'use', 'use', 'pick', 'pick', 'pick', 'turn', 'wear', 'rename', 'remove', 'restore', 'replace', 'discard', 'undoDiscard', 'flush'];
  const gone = [], discarded = [], people = new Map(), start = () => {
    const window = world.open(), { crossed } = window, { add } = crossed;
    crossed.add = id => { isCrossed = true; return add.call(crossed, id); };
    people.set(window, sit(window));
    sat[window.n] = { opened: ++clock, closed: Infinity, left: null };
  };
  const still = () => windows.filter(window => !window.closed);
  const { error } = console;
  console.error = () => {};                                    // (what fails is said there)
  const seen = { sure: 0, alone: 0, moments: 0, carried: 0, limit: 0 };   // (carried: nobody clicked it, and it's as that of the one whose place it took. limit: lastChosen has two)
  try {
    start();
    for (let step = 0; step < 160; step++) {
      const here = still(), luck = random();
      if (waiting.length && luck < 0.58) { trail.push('next'); next(); } else if (luck < 0.66) { trail.push('time'); mock.timers.tick(one([100, 800, 5000])); }
      else if (luck < 0.668 && here.length) { const window = one(here); trail.push(`close ${window.n}`); window.close(); Object.assign(sat[window.n], { closed: ++clock, left: structuredClone(world.settings.get(BIT)) }); }
      else if (here.length < most && (luck < 0.7 || !here.length)) { trail.push('start'); start(); } else {
        const window = one(here), does = one(DOES);
        trail.push(`${window.n} ${does}`);
        people.get(window)[does]();
      }
      await settle(4);
      check();
    }
    // Nothing fails any more: everything a window still has gets to the disk.
    calm = true;
    const calmDown = async () => { for (let i = 0; i < 25; i++) { while (waiting.length) { next(); await settle(3); } mock.timers.tick(5000); await settle(4); } };
    await calmDown();
    check();
    for (const { animations } of still()) assert.deepEqual(animations.unsent(), []);

    // Whatever was kept is there, or among what can be brought back.
    const back = [...(await disk.deleted()).all.map(({ text }) => inPlay(text)), ...(await disk.drafts.deleted()).all.map(({ text }) => inPlayDraft(text))], all = [...there(), ...back];
    for (const n of confirmed) assert.ok(all.some(other => isOn(other, n)), `${n} is gone, and nobody can bring it back`);

    // What is chosen: every window has what the app has.
    // (Also the switch of one that took another one's place, which nobody may have clicked: it's as that one's was.)
    const its = world.settings.get(BIT), slots = new Set([...MOMENTS, 'skin', ...choices.map(({ slot }) => slot), ...placed.flatMap(({ old, by }) => [old, by].map(switchOf))]);
    for (const window of still()) if (!window.crossed.has(BIT)) for (const slot of slots) assert.equal(valueIn(window.runtime.getCompanion(BIT), slot), valueIn(its, slot), `window ${window.n} has something else than the app for ${slot}`);
    // Each slot by itself has what was chosen last for it, whatever was refused or chosen for the others. Where one window alone chose for it there is
    // one right answer, and that is worked out from the clicks (lastChosen). What is accepted besides, further down, is only for two windows at once.
    const idsOf = it => [it.id, ...(it.answered === Infinity ? changes.filter(({ kind, text }) => kind === 'made' && text && inPlay(text) === it.used).map(({ id }) => id) : [])];
    const expected = lastChosen({ windows: sat, choices, placed, restored, removed, saved, idsOf, switchOf, valueIn });
    // (All of it is one text, so where two windows were choosing at the same moment, one slot can have what it had before: isCrossed.)
    for (const slot of slots) {
      const usual = slot === 'skin' ? 'original' : slot.startsWith('does:') ? true : null, mine = choices.filter(it => it.slot === slot && !it.isRefused), done = mine.filter(({ isIt }) => isIt), final = done.at(-1) ?? { value: usual, pressed: 0 };
      // (Used for another moment since, it isn't picked for this one any more.)
      const others = choices.filter(other => other.used && other.slot !== slot && other.id === final.value && !other.isRefused), moves = others.filter(({ pressed }) => pressed > final.pressed), isMoved = moves.length > 0;
      const right = isCrossed ? null : expected(slot);
      if (right) {
        assert.ok(right.has(valueIn(its, slot)), `${slot} has ${valueIn(its, slot)}, and ${[...right].join(' or ')} was chosen last (one window alone chose for it)`);
        if (right.size > 1) seen.limit++; else if (done.length) { seen.sure++; seen.alone++; if (isMoved) seen.moments++; } else if (!right.has(usual)) seen.carried++;
        continue;
      }
      assert.notEqual(most, 1, `${slot}: there was only one window at a time`);
      const can = new Set([isMoved ? null : final.value]);
      if (isMoved && !moves.some(({ isIt, window }) => isIt && window === final.window)) can.add(final.value);
      if (others.some(({ window, answered }) => window !== final.window && answered > final.pressed)) can.add(null);
      // (Another window that was choosing at the same time. It isn't heard of when what it chose was so already.)
      for (const it of done) if (it.window !== final.window && it.answered > final.pressed) {
        can.add(it.value);
        if (choices.some(other => other.used && other.slot !== slot && other.id === it.value && !other.isRefused && other.answered > it.pressed)) can.add(null);   // (and was used for another moment then)
      }
      // (One that was saved, and wasn't on any more when that was said, since something else had been clicked: when that couldn't be saved it's on again.)
      const isBack = it => choices.some(other => other.slot === slot && other.isRefused && other.pressed > it.pressed && other.pressed < it.answered);
      // (One that was deleted before the answer isn't on, and is chosen all the same. So is one that was just being used for another moment,
      // and one in whose place another one came.)
      const isAway = it => replaced.some(([old]) => old === it.value) || changes.some(({ kind, id, text }) => kind === 'made' && text === null && (id === it.value || switchOf(id) === slot)) || choices.some(other => other.used && other.slot !== slot && other.id === it.value && !other.isRefused && other.answered > it.pressed);
      for (const it of mine) if (!it.isIt && it.pressed > final.pressed && (isAway(it) || isBack(it))) can.add(it.value);
      // Nobody heard what became of these.
      for (const it of [...mine, ...choices.filter(({ used, answered }) => used && answered === Infinity)]) if (it.answered === Infinity) {
        if (it.slot === slot) can.add(it.value);
        if (it.used && slot !== 'skin' && !slot.startsWith('does:')) { can.add(null); for (const { kind, id, text } of changes) if (it.as === slot && kind === 'made' && inPlay(text) === it.used) can.add(id); }
      }
      // (Used for another moment and deleted elsewhere right then: it was taken out of this one first, and went on as one of its own.)
      if (choices.some(other => other.used && other.slot !== slot && other.from !== other.id && can.has(other.from))) can.add(null);
      const isSure = can.size === 1 && !isCrossed && !replaced.flat().some(id => final.value === id || switchOf(id) === slot);
      if (isCrossed) for (const it of [{ value: usual }, { value: slot.startsWith('does:') ? false : null }, ...choices.filter(it => it.slot === slot)]) can.add(it.value);
      // (One in the place of another counts as it, also when that other one is for another moment by then.)
      if (replaced.flat().includes(final.value)) can.add(final.value);
      if (slot.startsWith('does:') ? replaced.flat().some(id => switchOf(id) === slot) : slot !== 'skin') for (let size = 0; size !== can.size;) {
        size = can.size;
        if (slot.startsWith('does:')) can.add(false).add(true);
        else for (const pair of replaced) if (pair.some(id => can.has(id))) for (const id of pair) can.add(id);
      }
      assert.ok(can.has(valueIn(its, slot)), `${slot} has ${valueIn(its, slot)}, and ${[...can]} was chosen last`);
      if (isSure && done.length) { seen.sure++; if (isMoved) seen.moments++; }
    }
    if (most === 1) assert.equal(isCrossed, false);

    // After another start each draft that says something else than its animation is in the list, once.
    for (const window of still()) window.close();
    start();
    await calmDown();
    check();
    const { animations: ours, drafts } = windows.at(-1).animations.list(BIT);
    assert.equal(ours.filter(({ draft }) => draft).length + drafts.length, files.drafts.size, 'a draft is hidden');
    assert.equal(new Set([...ours, ...drafts].map(({ id }) => id)).size, ours.length + drafts.length);
    for (const text of files.drafts.values()) assert.equal(writeDraft(readDraft(text)), text);
  } catch (e) {
    const short = value => (typeof value === 'string' ? value.slice(-4) : value);
    throw new Error(`sequence ${seed} (PLAY_START=${seed} PLAY_RUNS=1${WINDOWS ? ` PLAY_WINDOWS=${WINDOWS}` : ''}): ${e.message}\nafter ${trail.slice(-40).join(', ')}
files: ${changes.map(({ kind, id, before, text }) => `${kind} ${short(id)} ${[before, text].map(inFile[kind]).join('>')}`).join(', ')}
painted on: ${[...parent].map(([n, on]) => `${n}<${on}`).join(' ')}; thrown away: ${[...thrown]}
choices: ${choices.map(it => `${it.window}:${it.pressed}-${it.answered} ${short(it.slot)}=${short(it.value)} ${it.isRefused ? 'refused' : it.isIt}`).join(', ')}; replaced: ${replaced.map(pair => pair.map(short).join('>'))}
${Object.entries({ placed, restored, removed }).map(([what, list]) => `${what}: ${list.map(it => `${it.window}:${it.pressed}-${it.answered} ${short(it.old ?? it.id)}${it.by ? `>${short(it.by)} ${it.as}` : ''}${it.rev ? ` of ${it.rev}` : ''} ${it.answer?.refused?.code ?? 'done'}${it.answer?.rev ? ` ${it.answer.rev}` : ''}`).join(', ')}`).join('; ')}
saved: ${saved.map(({ window, at, before, after }) => `${window}:${at} ${[...MOMENTS, 'skin', ...Object.keys(after.does ?? {}).map(what => `does:${what}`)].filter(slot => valueIn(before, slot) !== valueIn(after, slot)).map(slot => `${short(slot)}=${short(valueIn(after, slot))}`).join(' ')}`).join(', ')}
windows: ${sat.map(({ opened, closed, left }, n) => `${n}:${opened}-${closed}${left ? ` left ${JSON.stringify(left.plays)}` : ''}`).join(', ')}; the app has ${JSON.stringify(world.settings.get(BIT) ?? null)}`, { cause: e });
  } finally {
    console.error = error;
    for (const window of still()) window.close();
  }
  return { kept: confirmed.size, files: changes.filter(({ kind, text }) => kind === 'made' && inPlay(text) !== null).length, chosen: choices.filter(({ isIt }) => isIt).length, refused: choices.filter(({ isRefused }) => isRefused).length, thrown: thrown.size, ...seen };
}
test(`${RUNS} sequences by chance, from number ${START}${WINDOWS ? `, with ${WINDOWS === 1 ? 'one window' : 'two windows'}` : ''}: nothing somebody made is gone without an Undo, and what plays is what was chosen last, for each moment by itself`, { timeout: 540000 }, async () => {
  const seen = {}, red = [];                                   // (it goes on after a red one, and says all of them at the end)
  for (let seed = START; seed < START + RUNS && red.length < 20; seed++) {
    try { for (const [what, n] of Object.entries(await byChance(seed))) seen[what] = (seen[what] ?? 0) + n; } catch (error) { red.push([seed, error]); }
  }
  if (process.env.PLAY_SEEN) console.log(JSON.stringify(seen));
  if (red.length) throw new Error(`${red.length} of ${red.length < 20 ? RUNS : red.at(-1)[0] - START + 1} sequences are red: ${red.map(([seed]) => seed).join(', ')}\n\n${red.map(([, { message }]) => message).join('\n\n')}`, { cause: red[0][1] });
  if (RUNS >= 20) assert.ok(seen.kept > RUNS * 3 && seen.files > RUNS && seen.chosen > RUNS * 3 && seen.refused > RUNS / 4 && seen.thrown > RUNS / 4 && seen.sure > RUNS * 2 && seen.alone > RUNS && seen.moments > RUNS / 50, JSON.stringify(seen));   // (it does what it says)
});
