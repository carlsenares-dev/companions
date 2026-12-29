// What somebody presses to delete an animation of a companion they drew and to get it back, and what has to hold after each press, for tests that know only
// what is promised. In the windows of skin-hosts.mjs, with the companion of actions-outside.mjs (five animations, the numbers FIRST).
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { animate, BOW, HOP, ID, isOn, listIn, ok, rowsOf, says, settle, SLEEP, sourceOf, starIn, unfinishedAnimations, until, WALK } from './actions-outside.mjs';
import { readDraft } from '../../engine/made-file.js';

export const FIRST = [1, 2, 3, 4, 5], OF = { [WALK]: 1, [SLEEP]: 2, [HOP]: 3, [BOW]: 4 };
export const later = async () => { for (let i = 0; i < 3; i++) { await settle(); mock.timers.tick(6000); } await settle(); };

// ---------- what somebody presses ----------
export const remove = (window, of) => window.animations.remove(ID, of, listIn(window));
export const bring = (window, { row }) => window.drafts.restoreDeleted(row);
export const undo = (window, gone) => window.animations.restore(ID, structuredClone(gone));
export const whole = rows => rows.filter(({ isWhole }) => isWhole), half = rows => rows.filter(({ isWhole }) => !isWhole);
export async function removed(window, of) { const answer = ok(await until(remove(window, of))); assert.ok(answer.undo, 'it can be undone'); return answer.undo; }
// It was drawn on, and that is kept.
export async function begun(window, w, of) { const it = await animate(window, { of, w }); assert.equal((await it.keeps()).refused, undefined); return it; }

// ---------- what is there ----------
const inUse = w => { const source = sourceOf(w); return (source?.plays ?? []).map(play => starIn({ play, colors: source.colors })); };
export const isMarked = text => !!readDraft(text).source?.deleted;
// The numbers in the companion, of what is unfinished and in the list: { used, open, whole, half }.
export async function now(w, window) {
  const rows = await rowsOf(window);
  return { rows, used: inUse(w).toSorted(), open: unfinishedAnimations(w).filter(({ source }) => !source.deleted).map(({ number }) => number).toSorted(), whole: whole(rows).map(({ number }) => number).toSorted(), half: half(rows).map(({ number }) => number).toSorted() };
}
// What holds in every state. all: the numbers of what was drawn. Gives what `now` gives.
export async function holds(w, window, all, what) {
  const { rows, ...it } = await now(w, window), seen = [...it.used, ...it.open, ...it.whole, ...it.half];
  // (A stroke takes the place of the one before it, and what is used that of the animation it was made of.)
  const madeOf = (one, n) => { for (let is = one; is !== undefined && is !== null; is = w.book.get(is)?.from) if (is === n) return true; return false; };
  assert.deepEqual(all.filter(n => !seen.includes(n) && !(n < 100 ? [...it.used, ...it.whole] : seen).some(one => madeOf(one, n))), [], `${what}: is nowhere (${JSON.stringify(it)})`);
  // (The same picture under another name is a copy, or it was called something else since.)
  const source = sourceOf(w), names = (source?.plays ?? []).map(play => `${starIn({ play, colors: source.colors })} ${play.name}`);
  assert.deepEqual(names.filter((one, i) => names.indexOf(one) !== i), [], `${what}: is there twice`);
  assert.deepEqual(whole(rows).map(({ number, row: { name } }) => `${number} ${name}`).filter(one => names.includes(one)), [], `${what}: is in the list, and in the companion just the same`);
  // (What a deletion saves is no unfinished work, for nobody.)
  const open = window.animations.list(ID)?.drafts ?? [];
  assert.ok(open.length <= it.open.length, `${what}: the page says ${open.map(({ name }) => name)} is unfinished`);
  return it;
}
// The next days: nothing goes or comes by itself.
export async function days(w, all, what) {
  const window = await w.restart(), first = await holds(w, window, all, `${what}, the next day`), texts = () => [...w.made(), ...w.drafts()].map(([, text]) => text).toSorted(), was = texts();
  assert.deepEqual([...w.drafts().values()].filter(isMarked), [], `${what}: nothing of a deletion is left over`);
  const next = await w.restart();
  assert.deepEqual([await holds(w, next, all, `${what}, the day after`), texts()], [first, was], `${what}: another start changes nothing`);
  return { window: next, ...first };
}
// Everything in the list is pressed, one after the other. Each brings back what it says, and then its row is gone.
export async function emptied(w, window, all, what) {
  for (let i = 0; i < 12; i++) {
    const rows = await rowsOf(window);
    if (!rows.length) break;
    const [one] = rows, before = await now(w, window), answer = await until(bring(window, one));
    assert.equal(answer.refused?.text, undefined, `${what}: ${one.number} from the list`);
    const after = await holds(w, window, all, `${what}, ${one.number} brought back`);
    assert.ok((one.isWhole ? after.used : after.open).includes(one.number), `${what}: ${one.number} is back, as ${one.isWhole ? 'an animation' : 'an unfinished one'}`);
    assert.equal((await rowsOf(window)).length, rows.length - 1, `${what}: its row is used up`);
    if (one.isWhole) { const source = sourceOf(w), play = source.plays.find(play => starIn({ play, colors: source.colors }) === one.number); if (!before.used.includes(one.number)) assert.equal(isOn(source, play), false, `${what}: it's off`); }
  }
  assert.deepEqual(await rowsOf(window), [], `${what}: the list is empty in the end`);
}
