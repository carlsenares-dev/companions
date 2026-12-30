// Editors that are open while anything happens, by chance: an animation of a companion somebody drew, one of ours, a skin or a hat. In two windows somebody opens
// one, new or by its id, draws, uses it, undoes every step, leaves, and on the page calls one something else, discards, deletes and puts back, while the host
// holds what it's asked to write, or refuses it. One rule, when all has been written, and again after a start:
//   - what an editor showed last is there exactly once, in use or unfinished, under an id that was answered to that editor. (Or somebody drew on from there:
//     then that state is there. Or it was undone, or discarded or deleted by a press for that id.)
//   - on one page a work has one editor: opened again there, the new editor has it, and what the earlier one still sends goes on as one of its own
//   - a spare one is counted, and no fault: a copy with another name, when that was given in the other window just between two writes; and the unfinished one of
//     what is in use, when the write that takes it away was refused; and a hat as it was when it was opened, when every step was undone in the other window
//   - so nothing that is asked for by another id, and nothing another editor sends, changes it
//
//   node --test tools/open-editors-chance-outside.test.mjs               some sequences
//   EDITOR_RUNS=1000 …                                               so many (EDITOR_START: the first one's number, EDITOR_TRACE=1: what happened)
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { quietly, refusal } from './lib/skin-hosts.mjs';                   // (first: it brings what the engine needs of a page while it loads)
import { done, HOSTS, ID, listIn, settle, start, until } from './lib/actions-outside.mjs';
import { edit, KINDS } from './lib/open-editors.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const RUNS = Number(process.env.EDITOR_RUNS) || 80, START = Number(process.env.EDITOR_START) || 0, TRACE = !!process.env.EDITOR_TRACE, MOST = 14;
let byId = Math.random;
Object.defineProperty(globalThis.crypto, 'getRandomValues', { value: bytes => bytes.map(() => Math.floor(byId() * 256)) });

async function sequence(host, name, seed, counts) {
  mock.timers.reset(); mock.timers.enable({ apis: ['setTimeout'] });        // (nothing of the sequence before this one goes on)
  byId = randomFrom(seedOf(`ids ${seed}`));
  const random = randomFrom(seedOf(`editors ${seed}`)), chance = p => random() < p, one = list => list[Math.floor(random() * list.length)], count = what => { counts[what] = (counts[what] ?? 0) + 1; };
  const faults = [], says = text => { if (TRACE) console.log(text); }, fault = text => { if (!faults.includes(text)) { faults.push(text); says(`  !! ${text}`); } };
  const { w, one: first } = await start(host), windows = [first, await w.open()], { call, whose, at } = KINDS[name], editors = [], held = [], pending = new Set(), names = new Map(), hands = [], renamed = new Set(), returned = new Set();
  let isLeft = false;                                              // (a write that takes an unfinished one away was refused)
  says(`--- ${seed}`);
  w.byId = seed % 4 === 3;                                         // (some of them by id: then a page has one editor, as the menu has)
  let isCalm = false;
  const short = id => { if (!names.has(id)) names.set(id, 'KLMNOPQRSTUVWXYZ'[names.size] ?? id); return names.get(id); }, who = it => `${'AB'[windows.indexOf(it.window)]}${editors.indexOf(it)}`;
  const written = async (window, go, what, args) => { const answer = await go(); if (TRACE) says(`  ${'AB'[windows.indexOf(window)]}: ${what} ${args?.[0]}: ${at(w).filter(({ n }) => n > 99).map(({ id, n, where }) => `${n} ${where} as ${short(id)}`)}`); return answer; };
  for (const window of windows) window.hook = async (ask, what, args) => {
    if (!/\.(save|remove|restore)$/.test(what)) return ask();
    const go = () => written(window, ask, what, args);
    if (isCalm) return go();
    const dice = random();
    if (dice < 0.2) { count('writes held'); await new Promise(release => held.push(release)); } else if (dice < 0.28) { count('writes refused'); isLeft ||= what === 'drafts.remove'; says(`  ${'AB'[windows.indexOf(window)]}: ${what} refused`); throw refusal('write-failed'); }
    return go();
  };
  const press = (what, asked, then) => {
    count('presses'); says(what);
    const its = Promise.resolve(asked).then(answer => { pending.delete(its); if (answer?.refused) count(`refused: ${answer.refused.code}`); if (answer?.became === 'as-new') count('gone apart'); says(`  ${what} -> ${answer?.refused?.code ?? answer?.became ?? 'done'} ${answer?.id ? short(answer.id) : ''}`); then?.(answer); return answer; }, error => { pending.delete(its); fault(`${what} threw ${error?.stack ?? error}`); });
    pending.add(its); return its;
  };
  // made: number -> the one it was made of.
  const made = new Map(), madeOf = (n, from) => { for (let is = n; is !== undefined && is !== null; is = made.get(is)) if (is === from) return true; return false; };
  // state: "shown", or why what it shows needn't be there: "opened" (nothing was drawn in it), "undone", "away" (somebody discarded or deleted it).
  // isOver: opened again on the same page: what it had is the new editor's by then, whatever id that gets. isTaken: and it wasn't left.
  async function opens(window, id) {
    const taken = editors.filter(other => id && other.window === window && other.isOpen && (other.id === id || other.ids?.has(id)));
    const it = await edit(name, w, window, id).catch(error => { if (error.code !== 'ERR_ASSERTION') throw error; return null; });
    if (!it) { for (const other of taken) other.isTaken = true; says(`  ${short(id)} doesn't open`); return; }
    const left = editors.filter(other => other.window === window && other.isOpen);
    if (w.byId || chance(0.8)) for (const other of left) other.isOpen = false;
    for (const other of taken) { other.isOver = true; if (other.isOpen) other.isTaken = true; }
    Object.assign(it, { isOpen: true, state: 'opened' });
    it.n = it.began;
    editors.push(it); count('editors opened');
    says(`${who(it)} opens ${short(it.id)}, ${it.n}`);
  }
  const ids = window => { const list = window[call].list(whose); return [...new Set([...(list?.[{ animations: 'animations', skins: 'skins', hats: 'hats' }[call]] ?? list?.seen?.plays ?? []), ...(list?.drafts ?? [])].map(({ id }) => id))].filter(id => !/^my-0{9}/.test(id)); };
  // Somebody's press on the page for one id. What an editor showed under that id, or is about to have there, may go with it.
  const away = id => { for (const it of editors) if (it.id === id || it.ids?.has(id)) { if (it.state === 'shown') it.state = 'away'; } };
  const page = {
    renames(window, id) { renamed.add(id); const called = `Name ${w.next++}`; press(`${'AB'[windows.indexOf(window)]} calls ${short(id)} ${called}`, window[call].rename(whose, id, called, whose === ID ? listIn(window) : undefined)); },
    // (Both windows can have begun changes of the same one. Then a list shows the other window's as a row of its own, with an id no file has yet.)
    discards(window, id) {
      away(id);
      const open = () => at(w).filter(({ where }) => where === 'unfinished'), before = open(), isOther = !before.some(one => one.id === id);
      const gone = () => { const after = open(); return n => before.some(one => one.n === n) && !after.some(one => one.n === n); };
      press(`${'AB'[windows.indexOf(window)]} discards ${short(id)}`, window[call].discard(whose, id), answer => {
        away(id);
        if (answer?.refused) return;
        hands.push({ window, id, rev: answer.rev, back: 'undoDiscard' });
        const isGone = gone(); if (isOther) for (const it of editors) if (it.state === 'shown' && isGone(it.n)) { it.state = 'away'; count('the other window’s discarded'); }
      });
    },
    removes(window, id) { away(id); press(`${'AB'[windows.indexOf(window)]} deletes ${short(id)}`, window[call].remove(whose, id, whose === ID ? listIn(window) : undefined), answer => { away(id); if (!answer?.refused) hands.push({ window, id, rev: answer.rev, undo: answer.undo, back: 'restore' }); }); },
    putsBack() { const hand = hands.splice(Math.floor(random() * hands.length), 1)[0], { window, id, rev, undo, back } = hand; returned.add(id); press(`${'AB'[windows.indexOf(window)]} puts back ${short(id)}`, back === 'restore' && whose === ID ? window[call].restore(whose, undo) : window[call][back](whose, id, rev)); },
  };
  const steps = it => { const from = it.n; it.step(); made.set(it.n, from); it.state = 'shown'; (it.ids ??= new Set()).add(it.id); press(`${who(it)} draws ${it.n} on ${short(it.id)}`, it.keep(), answer => { if (answer?.id) it.ids.add(answer.id); }); };
  const does = {
    draws: steps,
    // (The button waits for the press before, and what was used isn't used again before something is drawn: the editor closes.)
    uses(it) { const { n } = it; if (it.isUsing || it.used === n || it.state !== 'shown') { steps(it); return; } it.isUsing = true; press(`${who(it)} uses ${n} as ${short(it.id)}`, it.use(), answer => { it.isUsing = false; if (answer && !answer.refused) it.used = n; if (answer?.id) it.ids.add(answer.id); }); },
    undoes(it) { if (it.isUsing || it.used !== undefined || !it.mine.length) return; it.state = 'undone'; it.n = it.began; press(`${who(it)} undoes all of ${short(it.id)}`, it.back()); },
    leaves(it) { it.isOpen = false; says(`${who(it)} leaves ${short(it.id)}`); },
  };
  for (let i = 0; i < MOST; i++) {
    const window = one(windows), open = editors.filter(it => it.isOpen && it.window === window), there = ids(window), dice = random();
    if (!open.length || dice < 0.15) await opens(window, there.length && chance(0.75) ? one(there) : null);
    else if (dice < 0.75) does[one(['draws', 'draws', 'draws', 'uses', 'uses', 'undoes', 'leaves'])](one(open));
    else if (hands.length && chance(0.3)) page.putsBack();
    else if (there.length) page[one(['renames', 'renames', 'discards', 'removes'])](window, one(there));
    if (held.length) count('presses while something is held');
    if (chance(0.65)) await settle(chance(0.5) ? 3 : 14);
    if (chance(0.3)) { mock.timers.tick(900); await settle(6); }
    while (held.length && chance(0.4)) held.splice(Math.floor(random() * held.length), 1)[0]();
  }

  // ---------- the evening ----------
  isCalm = true;
  while (held.length) { held.shift()(); await settle(); }
  for (let i = 0; i < 4; i++) { await settle(); mock.timers.tick(6000); }
  await settle();
  if (pending.size) fault('something was never answered');
  for (const when of ['in the evening', 'the next day']) {
    const all = at(w);
    for (const it of editors) {
      if (it.state !== 'shown') continue;
      const its = all.filter(({ n }) => n === it.n), later = all.filter(({ n }) => n !== it.n && madeOf(n, it.n));
      if (!its.length && !later.length) fault(`${when}, ${who(it)}: ${it.n} is on the screen and nowhere (${short(it.id)}; there are ${all.filter(({ n }) => n > 99).map(({ id, n, where }) => `${n} ${where} as ${short(id)}`)})`);
      // (What was used and says nothing new can still be unfinished as well until the next start. Called something else in the list, it does say something.)
      const isBoth = its.length === 2 && its[0].id === its[1].id && its[0].where !== its[1].where;
      const isSpare = its.length === 2 && its.some(({ where, name }) => where === 'unfinished' && (/^Name /.test(name ?? '') || editors.some(other => other.state === 'undone' && other.began === it.n) || (isLeft && its.some(one => one.where === 'in use'))));
      if (its.length > 1 && !it.isTaken && !(isBoth && (when === 'in the evening' || renamed.has(its[0].id)))) (isSpare ? () => count(`spare ones ${when}`) : fault)(`${when}, ${who(it)}: ${it.n} is there ${its.length} times: ${its.map(({ id, where }) => `${where} as ${short(id)}`)}`);
      if (its.length && !its.some(({ id }) => id === it.id || it.ids.has(id) || renamed.has(id)) && !it.isTaken && !it.isOver && it.isOpen) fault(`${when}, ${who(it)}: ${it.n} is there as ${short(its[0].id)}, and the answer was ${short(it.id)}`);
      count('editors looked at');
    }
    // What was undone isn't unfinished, unless somebody else has opened that, put it back or called it something else.
    for (const it of editors) if (it.state === 'undone') for (const { id, name, n, where } of all) if (where === 'unfinished' && it.mine.includes(n) && !returned.has(id) && !renamed.has(id) && !/^Name /.test(name ?? '') && !editors.some(other => other !== it && other.began === n)) fault(`${when}, ${who(it)}: ${n} was undone, and is unfinished`);
    if (when === 'in the evening') { const window = await w.restart(); void window[call]; await settle(); }
  }
  done(w);
  return faults;
}

for (const host of HOSTS) for (const name of Object.keys(KINDS)) test(`Two windows with editors of ${name}, ${MOST} presses, by chance (${host})`, { timeout: 600000 }, t => quietly(async () => {
  const counts = {}, red = [], runs = Math.ceil(RUNS / HOSTS.length / Object.keys(KINDS).length);
  for (let i = 0; i < runs; i++) { const seed = START + i, faults = await sequence(host, name, seed, counts); if (faults.length) red.push(`${seed}: ${faults.slice(0, 3).join(' | ')}`); }
  t.diagnostic(`${host}, ${name}: ${runs} sequences, ${Object.entries(counts).toSorted(([, a], [, b]) => b - a).map(([what, n]) => `${n} ${what}`).join(', ')}`);
  assert.deepEqual(red, [], `${red.length} of ${runs}`);
}));
