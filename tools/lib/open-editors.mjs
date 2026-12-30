// Editors of what somebody makes, all asked in the same way: an animation of a companion they drew (the one of actions-outside.mjs), one of ours, a skin and a
// hat, for Bit. In the windows of skin-hosts.mjs, with a companion from `start` (w).
//
//   KINDS[name]                              { call, whose, open(window, id), inIt(w), left(w), at(w), … }: see below
//   const it = await edit(name, w, window, id)      an editor, of a new one or of that one. it.id is the id that was answered last, it.n the number that is on
//                                            its screen, it.mine all numbers it had, it.began the one it was opened with
//   it.step()                                one more stroke, on the screen only. keep(): it's sent. stepped(): both, and answered
//   it.use(), it.back()                      “Use it”, and every step undone
//   it.discard(), it.remove(), it.putBack(answer)     as the page does, by the id
//   byId (w.byId)                            each call has the id, and not the visit that `open` gave
import assert from 'node:assert/strict';
import { animate, ID, listIn, numberOf, sourceOf, starIn, unfinishedAnimations, until } from './actions-outside.mjs';
import { inPlay, inPlayDraft, moved, whichPlay } from './play-windows.mjs';
import { colored, inDraft, inSkin, which } from './skin-windows.mjs';
import { EVERYONE, readDraft, readKept } from '../../engine/made-file.js';

const BIT = 'bit', hex = n => n.toString(16).padStart(6, '0'), HAT = { for: EVERYONE, name: 'Straw hat', rows: ['aaaaaaaa', '..bbbb..'], over: BIT, start: 'cap', mirror: true };
const inHat = hat => (hat ? parseInt(hat.colors.a.slice(1), 16) : null), numbers = (files, of) => [...files.values()].map(of).filter(n => n !== null && n !== undefined);

// ---------- the four kinds, asked in the same way ----------
// open(window, id): the editor of a new one, or of that one. value(n, id): what is on its screen with the number n. nothing: why there is nothing more to
// keep of a new one once every step is undone. inIt(w), left(w): the numbers of those that are in use, and of the unfinished ones. at(w): both, [{ id, name, n, where }].
// seen(editor): the number in what `open` gave for the editor, null for a new one.
const ours = ({ seen, of, call, options, value, nothing, inFile, inWork, given = value => value }) => ({
  value, nothing, of, call, given, seen,
  open: (window, id) => until(window[call].open(BIT, id ? { [of]: id } : options)), whose: call === 'hats' ? EVERYONE : BIT,
  inIt: w => numbers(w.made(), inFile), left: w => numbers(w.drafts(), inWork),
  at: w => [...[...w.made().values()].map(text => { const kept = readKept(text), { id } = kept.skin ?? kept.hat ?? kept.play ?? kept; return { id, name: kept.name ?? kept.skin?.name ?? kept.hat?.name ?? kept.play?.name, n: inFile(text), where: 'in use' }; }),
    ...[...w.drafts().values()].map(text => { const { source, name } = readDraft(text); return { id: source?.id, name: name ?? source?.name, n: inWork(text), where: 'unfinished' }; })].filter(({ n }) => n !== null && n !== undefined),
});
export const KINDS = {
  'an animation of one that was drawn': {
    call: 'animations', whose: ID, nothing: 'none', open: (window, id) => until(window.animations.open(ID, id ? { animation: id } : { as: 'idle' })),
    inIt: w => sourceOf(w).plays.map(play => starIn({ play, colors: sourceOf(w).colors })), left: w => numbers(w.drafts(), numberOf),
    at: w => { const { plays, colors } = sourceOf(w); return [...plays.map(play => ({ id: play.id, name: play.name, n: starIn({ play, colors }), where: 'in use' })), ...unfinishedAnimations(w).map(({ of, name, number }) => ({ id: of, name, n: number, where: 'unfinished' }))]; },
  },
  'an animation of ours': ours({ call: 'animations', of: 'animation', options: { as: 'idle' }, value: (n, id) => moved(n, id, 'idle', 'Dance'), nothing: 'none', seen: editor => (editor.play ? whichPlay(editor) : null), inFile: inPlay, inWork: inPlayDraft }),
  'a skin': ours({ call: 'skins', of: 'skin', options: {}, value: (n, id) => colored(n, id), nothing: 'unchanged', seen: ({ skin }) => which(skin), inFile: inSkin, inWork: inDraft, given: value => ({ skin: value }) }),
  'a hat': ours({ call: 'hats', of: 'hat', options: {}, value: (n, id) => ({ ...HAT, id, colors: { a: `#${hex(n)}`, b: '#2a9d8f' } }), nothing: 'unchanged', seen: ({ hat }) => inHat(hat), inFile: text => inHat(readKept(text).hat), inWork: text => inHat(readDraft(text).source?.hat), given: value => ({ hat: value }) }),
};

// ---------- somebody at an editor ----------
export const NAME = 'Fresh';
export async function edit(name, w, window, id = null, byId = !!w.byId) {
  const { call, whose, open, value, given, nothing } = KINDS[name], opened = await open(window, id);
  assert.ok(opened, 'open answers'); assert.equal(opened.refused?.text, undefined, 'it opens');
  const api = window[call], drawn = whose === ID ? await animate(window, { opened, w, name: NAME }) : null, it = { window, id: opened.id, n: null, mine: [], began: drawn ? drawn.n : KINDS[name].seen(opened.editor) };
  const its = () => (byId ? it.id : opened.visit);
  assert.ok(opened.visit, 'open gives a visit');
  const follow = answer => { if (['kept', 'as-new'].includes(answer?.became)) it.id = answer.id ?? it.id; return answer; };
  const shows = () => (drawn ? drawn.out() : value(it.n, it.id)), isFirst = !opened.editor.play && !opened.editor.skin && !opened.editor.hat;
  if (drawn) drawn.stop();
  api.on?.((_, answer, visit) => { if (answer?.became === 'as-new' && (byId ? answer.from === it.id : visit === opened.visit) && answer.id) it.id = answer.id; });
  it.step = () => { it.n = w.next++; it.mine.push(it.n); drawn?.press(it.n); };
  it.keep = () => { const asked = Promise.resolve(api.keep(whose, its(), shows(), NAME)).then(follow); return asked; };
  it.use = () => Promise.resolve(api.use(whose, its(), { ...(given ? given(shows()) : shows()), name: NAME }, BIT)).then(follow);
  // Every step undone. (A hat that isn't in use yet is handed over as it was when it was opened.)
  it.back = () => Promise.resolve(call === 'hats' && !isFirst && !opened.editor.isKept ? api.keep(whose, its(), opened.editor.hat, NAME) : api.keep(whose, its(), null, NAME, isFirst ? nothing : 'opening')).then(follow);
  it.discard = () => api.discard(whose, it.id);
  it.remove = () => api.remove(whose, it.id, whose === ID ? listIn(window) : undefined);
  it.putBack = ({ id: its, rev, undo }) => until(whose === ID ? api.restore(whose, undo) : api.restore(whose, its, rev));
  it.stepped = async () => { it.step(); return until(it.keep()); };
  return it;
}
