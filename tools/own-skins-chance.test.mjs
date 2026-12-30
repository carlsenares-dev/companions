// Skins somebody makes for a companion (maker/own-skins.js), by chance: two windows color, use, wear, rename, replace, discard,
// delete and bring back the same few skins, while requests are refused or answered late and in another order, and changes are
// told late and twice. Any window can be closed at any moment.
//   node --test tools/own-skins-chance.test.mjs                         some sequences: seconds
//   SKIN_RUNS=500 node --test tools/own-skins-chance.test.mjs           so many (SKIN_START: the first one's number)
import { colored, inDraft, inSkin, settle, skinWindows, which } from './lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readDraft, writeDraft } from '../engine/made-file.js';
import { writeSkin } from '../engine/own-file.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const RUNS = Number(process.env.SKIN_RUNS) || 100, START = Number(process.env.SKIN_START) || 0;
mock.timers.enable({ apis: ['setTimeout'] });
// (The ids are by chance too, and in the order of the lists: the same ones each time a sequence is played.)
let byId = Math.random;
mock.method(globalThis.crypto, 'getRandomValues', bytes => bytes.map(() => Math.floor(byId() * 256)));
const BIT = 'bit', refusal = () => Object.assign(new Error('write-failed'), { code: 'write-failed' });

// Every color is painted on the one its window had. At each step whatever was confirmed as kept has to be on the disk, itself
// or what was painted on it, unless a person threw it away; and at the end each of those can still be brought back. No file
// gets a color that isn't painted on the one it had. And what is worn at the end is what was chosen last.
async function byChance(seed) {
  byId = randomFrom(seedOf(`ids ${seed}`));
  const random = randomFrom(seedOf(`skins ${seed}`)), chance = p => random() < p, one = list => list[Math.floor(random() * list.length)];
  const trail = [], waiting = [];                              // waiting: { key, go }, what can happen next; those with the same key in order
  let calm = false, clock = 0;
  const sometime = (key = null) => (calm && !waiting.length ? Promise.resolve() : new Promise(go => waiting.push({ key, go })));
  const next = () => {
    const it = one(waiting.filter(({ key }, i) => key === null || waiting.findIndex(other => other.key === key) === i));
    waiting.splice(waiting.indexOf(it), 1);
    it.go();
  };
  const thrownIds = new Map();                                 // "drafts my-…" -> how many deletions a person has asked for
  const world = skinWindows({
    async hook(go, what, [id], window) {
      const [kind, name] = what.split('.');
      // (The app takes choices in the order they are made. Only its answer is late.)
      if (kind === 'settings') {
        if (window.closed) return new Promise(() => {});
        if (!calm && chance(0.15)) { await sometime(); throw refusal(); }
        await go();
        return sometime();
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
  let colors = 0;
  const paint = on => { parent.set(++colors, on); return colors; };
  const isOn = (n, of) => { for (; n != null; n = parent.get(n)) if (n === of) return true; return false; };
  for (const kind of ['made', 'drafts']) (kind === 'made' ? disk : disk.drafts).subscribe(({ id }) => {
    const { before, text } = changes.at(-1), [was, now] = [before, text].map(kind === 'made' ? inSkin : inDraft);
    if (now === null) { if (thrownIds.has(`${kind} ${id}`)) thrown.add(was); } else if (was !== null && !isOn(now, was)) wrong.push(`${kind} ${id}: ${now} was written over ${was}, which it isn't painted on`);
    if (kind === 'made' && now !== null && was !== null && now !== was && !using.get(now)) wrong.push(`the skin ${id} changed to ${now}, which nobody uses`);
  });
  const there = () => [...[...files.drafts.values()].map(inDraft), ...[...files.made.values()].map(inSkin)];
  function check() {
    assert.deepEqual(wrong, []);
    const all = [...there(), ...thrown];
    for (const color of confirmed) assert.ok(all.some(n => isOn(n, color)), `${color} was kept, and is gone`);
  }

  // A person at a window: what the editor has open, and what they do next.
  function sit(window) {
    const { skins } = window;
    let has = null;                                            // { id, color, name }
    const follow = (mine, answer) => { if (answer?.became === 'as-new') mine.id = answer.id; };
    // (`asking` lasts as long as it's asked for: what is taken away meanwhile was thrown away by somebody.)
    const asking = promise => { window.asking = (window.asking ?? 0) + 1; return promise.finally(() => { window.asking--; }); };
    // A choice: when it was pressed, and what came of it: the skin, or null when it was refused.
    const chooses = (skin, promise, used = null) => {
      const it = { window: window.n, pressed: ++clock, answered: Infinity, skin, used, worn: null };
      choices.push(it);
      return promise.then(answer => { Object.assign(it, { answered: ++clock, skin: answer.refused ? null : answer.id, worn: !!answer.worn }); return answer; });
    };
    const color = () => {
      const mine = has, painted = mine.color = paint(mine.color);
      skins.keep(BIT, mine.id, colored(painted, mine.id), mine.name).then(answer => { follow(mine, answer); if (['kept', 'as-new'].includes(answer.became)) confirmed.add(painted); });
    };
    const kept = () => one([...skins.list(BIT).skins.map(({ id }) => id), null]);
    return {
      fresh() { skins.open(BIT).then(({ id }) => { if (id && !window.closed) { has = { id, color: null, name: one(['', 'Dusk', 'Moss']) }; color(); } }); },
      color() { if (has) color(); },
      open() {
        const { skins: ours, drafts } = skins.list(BIT), id = one([...ours, ...drafts, { id: null }]).id;
        if (id) { has = null; skins.open(BIT, { skin: id }).then(({ id: its, editor }) => { if (editor) has = { id: its, color: which(editor.skin), name: editor.name }; }); }
      },
      use() {
        if (!has) return;
        const mine = has, used = mine.color;
        using.set(used, (using.get(used) ?? 0) + 1);
        chooses(mine.id, skins.use(BIT, mine.id, { skin: colored(used, mine.id), name: mine.name }), used).then(answer => {
          follow(mine, answer);
          if (['kept', 'as-new'].includes(answer.became)) confirmed.add(used);
          using.set(used, using.get(used) - 1);
        });
      },
      wear() { const id = kept(); chooses(id ?? 'original', skins.wear(BIT, id)); },
      rename() { const id = kept(); if (id) skins.rename(BIT, id, one(['Dusk', 'Moss', 'Dawn'])); },
      remove() { const id = kept(); if (id) asking(skins.remove(BIT, id)).then(({ rev }) => { if (rev) gone.push([id, rev]); }); },
      restore() { const it = one([...gone, null]); if (it) skins.restore(BIT, ...it); },
      replace() {
        const old = kept();
        if (!old) return;
        const n = paint(null);
        window.made.takeIn(writeSkin({ for: BIT, skin: colored(n, old, 'From somebody') }), { how: 'both' }).then(({ id }) => {
          if (!id || window.closed) return;
          confirmed.add(n);
          replaced.push([old, id]);
          asking(skins.replace(BIT, old, id)).then(({ rev }) => { if (rev) gone.push([old, rev]); });
        });
      },
      discard() { const { skins: ours, drafts } = skins.list(BIT), id = one([...ours.filter(({ draft }) => draft), ...drafts, { id: null }]).id; if (!id) return; if (has?.id === id) has = null; discarded.push(id); asking(skins.discard(BIT, id)); },
      undoDiscard() { const id = one([...discarded, null]); if (id) skins.undoDiscard(BIT, id); },
      flush() { skins.flush(); },
    };
  }
  const gone = [], discarded = [], people = new Map(), start = () => { const window = world.open(); people.set(window, sit(window)); };
  const still = () => windows.filter(window => !window.closed);
  const { error } = console;
  console.error = () => {};                                    // (what fails is said there)
  try {
    start();
    for (let step = 0; step < 160; step++) {
      const here = still(), luck = random();
      if (waiting.length && luck < 0.58) { trail.push('next'); next(); } else if (luck < 0.66) { trail.push('time'); mock.timers.tick(one([100, 800, 5000])); }
      else if (luck < 0.668 && here.length) { const window = one(here); trail.push(`close ${window.n}`); window.close(); }
      else if (here.length < 2 && (luck < 0.7 || !here.length)) { trail.push('start'); start(); } else {
        const window = one(here), does = one(['fresh', 'open', 'open', 'color', 'color', 'color', 'color', 'use', 'use', 'wear', 'wear', 'rename', 'remove', 'restore', 'replace', 'discard', 'undoDiscard', 'flush']);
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
    for (const { skins } of still()) assert.deepEqual(skins.unsent(), []);

    // Whatever was kept is there, or among what can be brought back.
    const back = [...(await disk.deleted()).all.map(({ text }) => inSkin(text)), ...(await disk.drafts.deleted()).all.map(({ text }) => inDraft(text))], all = [...there(), ...back];
    for (const color of confirmed) assert.ok(all.some(n => isOn(n, color)), `${color} is gone, and nobody can bring it back`);

    // What is worn: every window has what the app has, and that is the last choice that was carried out. Of two that were under way
    // in two windows at the same time it can be either, and one of the two windows can show the other one until the next choice. A
    // skin that took the place of a chosen one, and that one back by its Undo, counts as it.
    for (const window of still()) if (!window.crossed.has(BIT)) assert.equal(window.chosen(BIT), world.chosen(BIT), `window ${window.n} wears something else than the app says`);
    // (One that says it isn't worn, because something else was chosen meanwhile, has to have one of those. Also a refused one in the
    // other window, which puts back what was there.)
    for (const it of choices) if (it.skin && it.worn === false && !replaced.length) assert.ok(choices.some(other => (other.window === it.window ? other.skin && other.pressed > it.pressed : other.answered > it.pressed)), `nothing was chosen after ${it.pressed}, and it isn't worn`);
    const [last, before] = choices.filter(({ worn }) => worn).reverse(), of = last ? choices.filter(it => it === last || (it.skin && (it.pressed > last.pressed || (it.window !== last.window && it.answered > last.pressed)))) : [];
    // (One that was refused in the other window at that moment has put back what was worn before.)
    if (before && choices.some(it => !it.skin && it.window !== last.window && it.pressed < last.answered && it.answered > last.pressed)) of.push(before);
    // (When a window was closed before the answer to a use, nobody has heard yet that it went on as a skin of its own.)
    const skinsOf = ({ skin, used, answered }) => [skin, ...changes.filter(({ kind, text }) => answered === Infinity && used && kind === 'made' && inSkin(text) === used).map(({ id }) => id)];
    const can = new Set(last ? of.flatMap(skinsOf) : ['original', ...choices.filter(({ answered, skin }) => answered === Infinity && skin).flatMap(skinsOf)]);
    for (let size = 0; size !== can.size;) { size = can.size; for (const pair of replaced) if (pair.some(id => can.has(id))) for (const id of pair) can.add(id); }
    assert.ok(can.has(world.chosen(BIT)), `${world.chosen(BIT)} is worn, and ${[...can]} was chosen last`);

    // After another start each draft that says something else than its skin is in the list, once.
    for (const window of still()) window.close();
    start();
    await calmDown();
    check();
    const { skins: ours, drafts } = windows.at(-1).skins.list(BIT);
    assert.equal(ours.filter(({ draft }) => draft).length + drafts.length, files.drafts.size, 'a draft is hidden');
    assert.equal(new Set([...ours, ...drafts].map(({ id }) => id)).size, ours.length + drafts.length);
    for (const text of files.drafts.values()) assert.equal(writeDraft(readDraft(text)), text);
  } catch (e) {
    throw new Error(`sequence ${seed} (SKIN_START=${seed} SKIN_RUNS=1): ${e.message}\nafter ${trail.slice(-40).join(', ')}
files: ${changes.map(({ kind, id, before, text }) => `${kind} ${id.slice(-3)} ${[before, text].map(kind === 'made' ? inSkin : inDraft).join('>')}`).join(', ')}
painted on: ${[...parent].map(([n, on]) => `${n}<${on}`).join(' ')}; thrown away: ${[...thrown]}
choices: ${choices.map(it => `${it.window}:${it.pressed}-${it.answered} ${it.skin?.slice(-3)} ${it.worn}`).join(', ')}; replaced: ${replaced.map(pair => pair.map(id => id.slice(-3)).join('>'))}`, { cause: e });
  } finally {
    console.error = error;
    for (const window of still()) window.close();
  }
  return { kept: confirmed.size, skins: changes.filter(({ kind, text }) => kind === 'made' && text).length, worn: choices.filter(({ worn }) => worn).length, thrown: thrown.size };
}
test(`${RUNS} sequences by chance, from number ${START}: nothing somebody made is gone without an Undo, and what is worn is what was chosen last`, { timeout: 540000 }, async () => {
  const seen = { kept: 0, skins: 0, worn: 0, thrown: 0 };
  for (let seed = START; seed < START + RUNS; seed++) for (const [what, n] of Object.entries(await byChance(seed))) seen[what] += n;
  if (RUNS >= 20) assert.ok(seen.kept > RUNS * 3 && seen.skins > RUNS && seen.worn > RUNS * 2 && seen.thrown > RUNS / 2, JSON.stringify(seen));   // (it does what it says)
});
