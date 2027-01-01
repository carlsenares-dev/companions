// A person's own animations for a companion, for a menu: made, kept, played, renamed, switched off, deleted and brought back. No page
// in here. Everything that keeps and plays one is there already (below); this is where a menu asks for it, as own-skins.js is for skins.
//
//   const animations = createAnimations({ runtime, made, drafts, host });       // as for createSkins. For the same runtime it's the same one again
//   const { id, editor } = await animations.open('bit', { as: 'walk' });        // createPlayEditor(root, { ...editor, … })
//   const answer = await animations.keep('bit', id, out, name, why);            // after every step (onChange): the draft
//   const answer = await animations.use('bit', id, { ...out, name });           // "Use it" (onDone): it's kept, and played from now on
//
// An animation is named by its companion and its id, in every call. What the answers say, and what holds whatever happens:
// kept-things.js, which does all of this for skins and animations alike. In here is what only an animation has.
//
// For a drawn companion use the same open, keep and use. Its saved drawing holds the animations and choices. Pass
// what list gave as the last argument to each change so it can check what the person saw (animations-in-drawing.js).
//   pick(id, moment, value, shown)     null means the default and [] means an empty list
//   turn(id, one, on, shown)           for a ready move pass { ...shown, as: moment }
//   canEdit(id)                      can this companion take changes in its file?
//   list(id).moments                 ready tiles by moment, with their name keys, marks and Show me keys
//   showReady(id, tile, shown)        a temporary design for Show me
//   readyMove(id, moment, move, on, shown)  press the mark, checked again on the kept drawing
//   order(id, moment, ids, shown)      "plays" for the drawings themselves
//   pointer(id, on, shown, move)       the wish and the local switch, optionally picking move (null for plain)
//   rename(id, one, name, shown)       copy(id, one, name, shown) makes another one, off
//   remove(id, one, shown)             gives undo for restore(id, undo). A no-undo refusal offers forGood()
//   removeForGood(id, one, shown)      also accepts asItIs(id, one) as for skins
// A change on the page gives undo. Pass it to restore(id, undo) while what it changed is still as it left it.
// The deleted animation has a row of its own in drafts.deleted() with source.deleted.
// drafts.restoreDeleted(row) puts it back switched off. Other rows bring back unfinished changes.
//
// ---------- when it plays on a companion of ours ----------
// In engine/play-moments.js each moment in PICKED has one animation (null for what the companion does by itself).
// In SWITCHED each animation has its own switch, on at the start. All are choices (choices.js): what somebody chose last counts, for each moment by itself, and a choice that couldn't be saved is taken back.
// The moment of an animation can change in the editor. "Use it" picks it for the new one then, and where it was picked before the companion does
// what it does by itself again. All of that is one choice.
// One that is picked and deleted stays picked, so it plays again as soon as it's back. The same with a switch that is off. Only a trip whose
// place among the twelve is taken by then comes back switched off, and the answer says "twelve", as that of `use`.
//
// Being picked isn't yet playing. The runtime lets one rest that can't play now, and says why (runtime/own.js): "redrawn" (we have drawn the companion
// anew), "kind", "size", "empty", "room" (there is only room for so many pictures) or "wrong" (it threw). One that rests is kept, picked,
// opened, changed and deleted like any other. What a menu has to say of that is in these three, wherever something is chosen:
//   on       whether it's picked for its moment, or switched on. (It comes from the settings: a new one with a switch is on as soon as it's there.)
//   why      why it couldn't play even so, or null
//   pushed   [{ id, name }], the others that have no room beside it any more. (Which of those with a switch rests goes by their ids, so a new one
//            can push out another one, or rest itself. A dance goes after all those for now and then that are on.)
//
// One that rests because we have drawn the companion anew isn't lost: opened, looked at, changed where it must be, and used, it's one for the
// companion as it is today (onToday in engine/own-play.js), and plays. Only `use` does that. Its draft and its name say nothing about it.
//
// ---------- where they are ----------
// For a companion of ours each is a file (ourPlace in kept-things.js, writeAnimation in engine/own-file.js), and the runtime gets them from there by itself
// (runtime/made.js). There can be 50 in all.
// Not every page has all designs from the start. One that isn't loaded yet is loaded when somebody opens or chooses something for it.
// As a file one goes out with saveFile(companion, animation), when canSave says so, just as a skin (own-skins.js).
//
// ---------- those with things in them ----------
// They are in the same list (own-scenes.js keeps them), each a file of its own, also for a companion that somebody made. That one's drawing can have an
// animation with the same id as such a file. So in here one of them goes by `sceneId` of its file's id wherever an id is given or taken: in
// every call and answer, in the rows, the visits and the Undo of one that is gone. A row says `isScene`, whose it is (`for`), its file's id (`file`) and its
// `scene`. What only the others have (pick, order, pointer, copy, replace) is "gone" for one of these. `unsent` is about the others alone: a page asks both parts.
//
// Known limits, besides those in kept-things.js and choices.js:
//   - The editor's preview plays what somebody works on also when the companion lets it rest ("redrawn", or no room beside the others).
//   - `pushed` is worked out from what was there when it was asked for. What another window does in that very moment isn't in it.
//   - While "Use it" moves one from walking to sleeping it can still be picked for walking: it stays picked there, too, and the companion walks as by
//     itself. `missing` says so ("moment"), and any other choice for walking clears it.
//   - An app from before there were animations lists the draft of one among its unfinished drawings, locked. It changes and deletes nothing of it.
import { mainOf } from '../engine/at-rest.js';
import { asDrawing } from '../engine/block.js';
import { animationWork, cleanName, isMadeId, saidIn } from '../engine/made-file.js';
import { canByDefault, readyTravel } from '../engine/catalog.js';
import { MOST, same } from '../engine/made-source.js';
import { writeAnimation } from '../engine/own-file.js';
import { onToday, restsIn } from '../engine/own-play.js';
import { PICKED, isSwitched } from '../engine/play-moments.js';
import { sceneId } from '../engine/play-pictures.js';
import { bindMade } from '../runtime/made.js';
import { effective, pushedOut } from '../runtime/own.js';
import { skinName } from '../ui/content.js';
import { t } from '../ui/strings.js';
import { animationsInDrawing } from './animations-in-drawing.js';
import { actionPictures, loadActionNames } from './ready-actions.js';
import { animationStill, tileFrame } from './animation-still.js';
import { switchOf } from './choices.js';
import { keepThings, ourPlace, refuseWith, say } from './kept-things.js';
import { createScenes } from './own-scenes.js';
import { withScenes } from './scenes-in-list.js';

const partsOf = file => {
  const { colors, follows, on, play } = file;
  return file.by === 2 ? file : { colors, follows, on, play };
};
// The one in a file, or in a draft's source: the same object each time, since what is worked out for one is kept with it.
const parts = new WeakMap();
function thingIn(file) {
  if (!parts.has(file)) parts.set(file, partsOf(file));
  return parts.get(file);
}
const nameOf = ({ play }) => play.name;

const WORDS = { 'too-many': 'made.take.no.no-room', 'too-much': 'made.take.no.no-room', 'too-big': 'made.draft.no.too-big', 'not-picked': 'made.play.no.not-picked' };
const refuse = refuseWith(WORDS);
const ANIMATION = {
  format: 'companion-animation', draft: 'animation', words: WORDS, texts: 'made.play.', notChosen: 'not-picked', unnamed: 'made.myAnimation', nothing: 'none', onlyBegun: true, hears: ['companion', 'own', 'loaded'],
  idOf: ({ play }) => play.id,
  nameOf,
  called: ({ play, ...its }, as) => ({ ...its, play: { ...play, ...as } }),
  work: (companion, its) => isMadeId(companion) ? its : animationWork({ for: companion, ...its }),
  inWork: thingIn,
  // (The name inside an unnamed one is an editor's, in English. What it's called is what is beside it.)
  given: (its, name) => ({ thing: { ...partsOf(its), play: { ...its.play, name: cleanName(name ?? '') || t('made.myAnimation') } }, name: name ?? null }),
  // (createPlayEditor. Never with the companion's other animations: whatever has no room beside them is kept all the same.)
  editor(companion, design, { id, thing, name }, { as, from } = {}) {
    const its = thing ?? from, play = its && { ...its.play, id, name };
    return { design, ...(its ? { ...its, play } : { ...(as && { as }) }), id, name };
  },
};
const FILES = { format: ANIMATION.format, idOf: ANIMATION.idOf, thingIn, write: (companion, its) => writeAnimation({ for: companion, ...its }) };

const known = new WeakMap();                                   // runtime -> { host, animations }: asked again, the same one

export function createAnimations({ runtime, made, drafts, host }) {
  const before = known.get(runtime);
  if (before?.host === host) return before.animations;
  const { all } = runtime.inspect, files = bindMade(runtime, host), place = ourPlace(runtime, files, FILES);

  const drawn = animationsInDrawing({ made, files, runtime, host });
  // canHave is for separate files. A drawing keeps its animations in its own file.
  const available = id => isMadeId(id) ? drawn.canHave(id) : canHave(id);
  const missing = id => drafts.all().some(one => one.id === id && one.new) ? say('first', 'made.play.no.first') : refuse('gone');

  // Its design as a drawing, which every animation is laid into, without what somebody made for it. Null as `bare`: it isn't loaded.
  const drawingOf = id => { const design = place.bare(id); return design && asDrawing(design); };

  // Whether that one can have any: not one that somebody made, and none of which there is no drawing. (Of Clawd, a block, there is one: engine/block.js.) Null: its design isn't loaded, so nobody can say yet.
  function canHave(id) {
    if (isMadeId(id)) return false;
    if (!all[id]) return runtime.getCompanions().includes(id) ? null : false;
    return ['front', 'side'].some(view => mainOf(drawingOf(id), view));
  }

  // One as "Use it" keeps it (onToday), worked out once for each.
  const used = new WeakMap();                                  // an animation -> { base, its }
  function today(id, its) {
    const base = all[id] ? drawingOf(id) : null;
    if (!base) return its;
    if (used.get(its)?.base !== base) used.set(its, { base, its: onToday(its, base) });
    return used.get(its).its;
  }

  // ---------- which ones are on ----------
  const slotOf = (id, { play }) => (isSwitched(play.as) ? switchOf(id, play.id) : play.as);
  const isOn = (id, its) => choices.valueOf(id, slotOf(id, its)) === (isSwitched(its.play.as) ? true : its.play.id);
  // A travel choice shares its twelve places with the ready ways. Count saved
  // choices even when their pictures have no room in the current design.
  function fullTrip(id, one) {
    if (isMadeId(id)) return drawn.fullTrip(id, one);
    if (!all[id]) return false;
    const design = place.bare(id), { does } = runtime.getCompanion(id);
    const ready = readyTravel(design).filter(name => does[name] ?? canByDefault(design, name));
    const own = place.all(id).filter(({ thing }) => thing.play.as === 'travel' && thing.play.id !== one && isOn(id, thing));
    return ready.length + own.length >= MOST.idle;
  }
  // One that was deleted has its switch as it was, and another trip can have its place by now: it comes back switched off then.
  async function whenBack(id, one) {
    if (get(id, one)?.thing.play.as !== 'travel') return null;
    await place.prepare(id);
    const its = all[id] && get(id, one)?.thing, slot = switchOf(id, one);
    if (!its || !isOn(id, its) || !fullTrip(id, one)) return null;
    const how = await choices.choose(id, choices.press(id), [[slot, false]]);
    return how?.[slot] === 'refused' ? null : { says: 'twelve' };
  }
  // What turns this one on: picked for its moment and for no other one, or switched on.
  function turnsOn(id, { play }, one) {
    const slot = slotOf(id, { play: { ...play, id: one } });
    return [[slot, isSwitched(play.as) ? play.as !== 'travel' || !fullTrip(id, one) : one], ...PICKED.filter(as => as !== slot && choices.valueOf(id, as) === one).map(as => [as, null, true])];
  }

  const kept = keepThings({ runtime, made, drafts, host, places: [place, drawn], kind: {
    ...ANIMATION, canHave: available,
    editor: (id, ...args) => (isMadeId(id) ? drawn : ANIMATION).editor(id, ...args), whenUsed: turnsOn, whenBack,
    asUsed: today,
    refuses(id, by, old) {
      if (by.play.as !== old.play.as) return say('moment', 'made.play.no.otherMoment', { name: nameOf(old) });
      const now = stateOf(id), { why } = besideThem(id, by, { ...now, them: isOn(id, old) ? now.them.filter(({ play }) => play.id !== old.play.id) : [] });
      return why ? { refused: { ...say('cannot', 'made.play.no.cannot', { name: nameOf(old) }).refused, why } } : null;
    },
    inPlaceOf(id, old, by, since) {
      const as = get(id, by)?.thing.play.as, switches = [old, by].map(one => switchOf(id, one));
      if (!isSwitched(as)) return as && choices.valueOf(id, as) === old ? [[as, by]] : [];
      // Its switch is as the old one's. What somebody clicks for either of them meanwhile counts, the last click of all.
      const [was, is] = switches.map(slot => choices.valueOf(id, slot)), [its, mine] = switches.map(slot => choices.numberOf(id, slot));
      return was === is || mine > Math.max(its, since) ? [] : [[switches[1], was]];
    },
  } }), { ready, get, answering, choices } = kept;

  const changeDrawing = answering(drawn.change);

  // ---------- whether one can play, and whom it pushes out ----------
  // All there are for a companion, how it's set, and which of them rest, at this moment: those that threw (they are no question of room: the runtime
  // leaves them out), and those that have no room already, so nobody pushes them out.
  function stateOf(id) {
    const { plays, does } = runtime.getCompanion(id), { rests } = runtime.getOwn(id), those = which => rests.filter(({ why }) => why === which).map(one => one.id);
    return { plays, does, wrong: those('wrong'), roomless: those('room'), them: place.all(id).map(({ thing }) => thing) };
  }
  // This one as if it were on, beside those of a state: { why, pushed }. It counts as switched on, and as picked for its own moment only.
  function besideThem(id, its, { plays, does, wrong, roomless, them }) {
    const { id: one, as } = its.play, was = them.find(({ play }) => play.id === one), others = them.filter(({ play }) => play.id !== one && !wrong.includes(play.id));
    const { [switchOf(id, one).slice('does:'.length)]: off, ...on } = does, picked = Object.fromEntries(Object.entries(plays).filter(([, other]) => other !== one)), set = { animations: others, plays: picked, does: on };
    if (was && wrong.includes(one) && same(was, its)) return { why: 'wrong', pushed: [] };   // (changed or renamed it gets another try)
    const { why, out } = pushedOut(drawingOf(id), set, its);
    return { why, pushed: others.filter(({ play }) => out.includes(play.id) && !roomless.includes(play.id)).map(({ play }) => ({ id: play.id, name: play.name })) };
  }
  // The same for one that is kept, after something was chosen. before: the state from before that, since by now those it pushed out rest already.
  // Null when the design wasn't loaded then: nobody was playing, so whoever has no room beside it is named. One that isn't on pushes out nobody.
  function nowOn(id, one, before) {
    const its = all[id] && get(id, one)?.thing;
    if (!its) return { on: false, why: null, pushed: [] };
    const on = isOn(id, its), { why, pushed } = besideThem(id, its, before ?? { ...stateOf(id), roomless: [] });
    return { on, why, pushed: on ? pushed : [] };
  }
  const stateNow = id => (all[id] ? stateOf(id) : null);

  // ---------- making one ----------
  // What an editor needs (createPlayEditor), { id, from, editor }: the design as we made it, and with one to go on with its play, colors, follows and on.
  // animation: the one to go on with; without it a new one begins. as: the moment a new one is for. from: another one of this companion that is
  // kept, to begin the new one with a copy of.
  const open = answering(async (id, { animation = null, as, from } = {}) => {
    await ready;
    const copied = animation === null && from !== undefined ? get(id, from) : null;
    if (animation === null && from !== undefined && !copied) return refuse('gone');
    if (isMadeId(id) && !available(id)) return missing(id);
    const opened = await kept.open(id, animation, { as, from: copied?.thing });
    return opened.editor === null ? refuse('too-big') : opened;
  });
  // out: as an editor gives it, null while there is none. name: "" as long as it has none. why: what the editor says with null. "none": there is
  // nothing any more, so what was kept of this visit's work goes again. (A draft that was there already when it was opened stays.) Any other:
  // the last good state stays the draft. (With an animation it can say why that one waits, "kind" or "size": it's kept like any other.)
  const { keep } = kept;
  const use = answering(async (id, one, { name, draft, ...its } = {}) => {
    if (available(id) === false) return missing(id);
    if (!its.play) return say('none', 'editor.play.no.none');
    if (isMadeId(id)) return (await kept.use(id, one, its, name ?? its.play.name, id)).answer;
    const was = stateNow(id), { answer, how } = await kept.use(id, one, its, name, id, draft);
    if (answer.refused && !how) return answer;
    await place.prepare(id);
    const now = nowOn(id, answer.id, was);
    const full = its.play.as === 'travel' && !now.on && fullTrip(id, answer.id);
    return { ...answer, ...now, ...(full && { says: 'twelve' }) };
  });
  // What `use` would answer about it, without doing anything: { id, why, pushed }. animation: what an editor gave.
  const beforeUse = answering(async (id, one, animation) => {
    if (available(id) === false) return missing(id);
    if (animation === undefined) { animation = one; one = animation?.play?.id; }
    if (!animation?.play) return say('none', 'editor.play.no.none');
    const current = kept.currentId(id, one);
    if (isMadeId(id)) return drawn.before(id, animation, kept.visitOf(id, one), current);
    if (current !== animation.play.id) animation = ANIMATION.called(animation, { id: current });
    await ready;
    await place.prepare(id);
    return { id: animation.play.id, ...besideThem(id, today(id, ANIMATION.given(animation, animation.name).thing), stateOf(id)) };
  });

  // ---------- choosing ----------
  // Why this one can't be chosen, or null.
  const cannot = (id, one, fits) => {
    const its = get(id, one)?.thing;
    if (its) return fits(its) ? null : say('moment', 'made.play.no.moment', { name: nameOf(its) });
    const draft = kept.unfinishedOf(id).get(one);
    return draft ? say('unfinished', 'made.play.no.unfinished', { name: draft.name ?? t('made.myAnimation') }) : refuse('gone');
  };
  // moment: a picked moment. animation: its id, or null for what the companion does by itself. Refused, nothing has changed.
  // on: false when something else was chosen while this was being saved. evenGone: it was picked before, and is picked again as it was, also when it
  // was deleted meanwhile (missing, below), or only its unfinished changes came back.
  // pointerSwitch: the saved pointer switch (true, false or null) when restoring a choice for Undo or Redo.
  const pick = answering(async (id, moment, animation, options = {}) => {
    if (isMadeId(id)) return changeDrawing(id, { action: 'pick', as: moment, value: animation }, options);
    const { evenGone = false, pointerSwitch } = options;
    if (canHave(id) === false || (animation === null && !PICKED.includes(moment))) return refuse('gone');
    const number = choices.press(id);
    await ready;
    await place.prepare(id);
    if (!all[id]) return refuse('gone');
    const no = animation === null ? null : cannot(id, animation, ({ play }) => play.as === moment && PICKED.includes(moment));
    if (no && !(evenGone && ['gone', 'unfinished'].includes(no.refused.code))) return no;
    const entries = [[moment, animation]];
    if (moment === 'pointer' && (pointerSwitch === null || typeof pointerSwitch === 'boolean')) entries.push(['does:pointer', pointerSwitch]);
    const was = stateOf(id), how = await choices.choose(id, number, entries);
    if (how?.[moment] === 'refused') return refuse('not-saved');
    return { id: animation, ...(animation === null ? { on: choices.valueOf(id, moment) === null, why: null, pushed: [] } : nowOn(id, animation, was)) };
  });
  // The switch of one for now and then, or of a dance.
  const turn = answering(async (id, animation, on, options) => {
    if (isMadeId(id)) return changeDrawing(id, { action: 'turn', one: animation, value: on, as: options?.as }, options);
    if (canHave(id) === false) return refuse('gone');
    const number = choices.press(id);
    await ready;
    await place.prepare(id);
    if (!all[id]) return refuse('gone');
    const no = cannot(id, animation, ({ play }) => isSwitched(play.as));
    if (no) return no;
    const slot = switchOf(id, animation), was = stateOf(id);
    const how = await choices.choose(id, number, () => {
      if (on && get(id, animation)?.thing.play.as === 'travel' && fullTrip(id, animation)) return [];
      return [[slot, !!on]];
    });
    if (!how) return say('twelve', 'editor.twelve');
    return how?.[slot] === 'refused' ? refuse('not-saved') : { id: animation, ...nowOn(id, animation, was) };
  });

  // ---------- coming back, and in another one's place ----------
  // Both say, too, what `use` says of one that is on now.
  const restore = answering(async (id, one, rev) => {
    if (isMadeId(id)) {
      const draft = draftSteps.get(one);
      if (!draft) return kept.restore(id, one, rev);
      if (one.for !== id || !draft.current()) return refuse('changed');
      const result = await draft.restore();
      if (!result.refused) draftSteps.delete(one);
      return result;
    }
    await ready;
    await place.prepare(id);
    const was = stateNow(id), back = await kept.restore(id, one, rev);
    return back.id ? { ...back, ...nowOn(id, back.id, was) } : back;
  });
  // Only for the same moment, and only by one that can play there. It's picked, or on or off, as the old one was.
  const replace = answering(async (id, old, by) => {
    if (canHave(id) === false) return refuse('gone');
    const since = choices.press(id);
    await ready;
    await place.prepare(id);
    const was = stateNow(id), its = was && get(id, old)?.thing, without = one => was.them.filter(({ play }) => play.id !== one);
    // (The new one is there already, and one with a switch takes room as soon as it is. Before: that's how it was without it.)
    const roomless = its && isOn(id, its) ? besideThem(id, its, { ...was, them: without(by), roomless: [] }).pushed.map(one => one.id) : [];
    const answer = await kept.replace(id, old, by, since);
    return answer.refused ? answer : { ...answer, ...nowOn(id, by, was && { ...was, them: without(old), roomless }) };
  });

  // ---------- for the list ----------
  // Why one that isn't on couldn't play if it were, by itself. (Of one that is on the runtime says it, with all that is on besides.)
  const alone = new WeakMap();                                 // an animation -> { base, why }
  function whyAlone(id, its) {
    const base = drawingOf(id);
    if (alone.get(its)?.base !== base) alone.set(its, { base, why: pushedOut(base, {}, its).why });
    return alone.get(its).why;
  }
  // What somebody made for this companion to do:
  //   animations  [{ id, name, as, on, rests, notIn, draft, locked }] in the order of their ids. on: picked for its moment, or switched on. rests: null, or why it
  //               doesn't play now, or couldn't if it were on. notIn: the names of our skins it rests in, as long as one of them is worn.
  //               draft: there are unfinished changes. locked: a newer version wrote it or its draft, so it can't be opened here
  //   drafts      [{ id, name, as, locked, animation }], those that were never used, or whose animation is gone. name null: none yet. animation: for a picture, null (as `as` is) when a
  //               locked one can't be shown
  //   missing     [{ moment, id, name, why }], what is picked and can't be played. name null: not known. why: "gone", or "moment" (it's there, and for another one now)
  // As long as the design isn't loaded, on, rests and notIn are null: nobody can say yet. It's told when that is there.
  function list(id) {
    if (isMadeId(id) && available(id)) return drawn.list(id, kept.unfinishedOf(id));
    if (canHave(id) === false) return { animations: [], drafts: [], missing: [] };
    const isHere = !!all[id], its = kept.unfinishedOf(id), rests = new Map(isHere ? runtime.getOwn(id).rests.map(one => [one.id, one.why]) : []), design = isHere ? drawingOf(id) : null;
    const animations = place.all(id).map(({ thing, locked }) => {
      const { id: one, name, as, view } = thing.play, draft = its.get(one), on = isHere ? isOn(id, thing) : null;
      its.delete(one);
      return { id: one, name, as, on, rests: isHere ? rests.get(one) ?? (on ? null : whyAlone(id, thing)) : null, notIn: isHere ? restsIn(design, view).map(key => skinName(design, key)) : null, draft: !!draft, locked: locked || !!draft?.locked };
    });
    const unused = [...its].map(([one, { name, locked, source }]) => ({ id: one, name: name ?? kept.nameOf(id, one), as: source?.play.as ?? null, locked, animation: source && partsOf(source) }));
    const picked = isHere ? PICKED.map(moment => [moment, choices.valueOf(id, moment)]).filter(([, one]) => one) : [];
    const missing = picked.flatMap(([moment, one]) => {
      const there = animations.find(other => other.id === one);
      return there?.as === moment ? [] : [{ moment, id: one, name: there?.name ?? its.get(one)?.name ?? kept.nameOf(id, one), why: there ? 'moment' : 'gone' }];
    });
    return { animations, drafts: unused.sort((a, b) => (a.id < b.id ? -1 : 1)), missing };
  }

  // Those whose files can't be read, as far as they say that they are for this companion: [{ id, name, problem }], with the words of readKept
  // (engine/made-file.js). name null: it says none. Nothing can be done with one here; its file stays.
  const unreadable = id => files.problems().filter(({ kind }) => kind === ANIMATION.format).map(({ id: one, problem }) => ({ id: one, problem, ...saidIn(files.now(one)?.text) }))
    .filter(one => one.for === id).map(({ id: one, name, problem }) => ({ id: one, name, problem }));

  // ---------- for a picture ----------
  // The companion as it is when only this one plays, whether it's on or not and has room beside the others or not: { design, why }. its: the id of
  // one that is kept, one that isn't kept yet (`animation` in `drafts`), or null for what the companion does by itself. why: why it can't play there
  // either (as `rests`), "gone" when it isn't here.
  // (Laid into a copy: what is laid into the design itself goes on in the middle as long as the same is laid in there, runtime/own.js.)
  const copies = new WeakMap();                                // a design as it was loaded -> its copy
  function byItself(id, its) {
    if (isMadeId(id)) {
      const data = typeof its === 'string' ? get(id, its)?.thing : its;
      if (!available(id) || (data !== null && !data?.play?.pictures)) return { design: null, why: 'gone' };
      return drawn.byItself(id, data);
    }
    const base = all[id] && canHave(id) ? place.bare(id) : null, thing = typeof its === 'string' ? get(id, its)?.thing : its;
    if (!base || thing === undefined) return { design: null, why: 'gone' };
    if (!copies.has(base)) copies.set(base, { ...base });
    const { design, rests } = effective(copies.get(base), { skins: files.of(id).skins.map(({ skin }) => skin), animations: thing ? [thing] : [], plays: thing ? { [thing.play.as]: thing.play.id } : {} }, error => console.error(error));
    return { design, why: rests[0]?.why ?? null };
  }

  // The tile shows unfinished changes too. Picking another move leaves this picture alone.
  const pictures = new WeakMap();
  function still(id, one, skin, paint) {
    if (!one || !available(id)) return null;
    const base = kept.placeOf(id).bare(id), source = one.draft || one.animation ? kept.asItIs(id, one.id)?.unfinished?.source : get(id, one.id)?.thing;
    if (!base || !source || one.locked) return null;
    const worn = files.file(skin)?.skin, colors = JSON.stringify(paint), was = pictures.get(source);
    const frame = isMadeId(id) ? tileFrame(base) : undefined;
    if (was?.base === base && was.frame === frame && was.skin === skin && was.worn === worn && was.colors === colors) return was.canvas;
    const canvas = animationStill(base, () => byItself(id, source), skin, paint, frame);
    pictures.set(source, { base, frame, skin, worn, colors, canvas });
    return canvas;
  }

  // For a drawing pass { seen } from list to each press. remove returns
  // { undo } for restore(id, undo). A copy starts switched off.
  const order = (id, as, value, options) => changeDrawing(id, { action: 'order', as, value }, options);
  const pointer = (id, value, options, one) => changeDrawing(id, { action: 'pointer', value, one }, options);
  const copy = (id, one, value, options) => changeDrawing(id, { action: 'copy', one, value }, options);
  const readyMove = (id, as, one, value, shown) => changeDrawing(id, { action: 'ready', as, one, value }, shown);
  const draftSteps = new WeakMap();
  const draftStep = (id, answer, current, restore) => {
    const undo = { for: id };
    draftSteps.set(undo, { current, restore });
    return { ...answer, undo };
  };
  const stillThere = (id, one, shown) => !shown?.unfinished || same(shown.unfinished[one], kept.unfinishedOf(id).get(one));
  const rename = answering(async (id, one, value, options) => {
    if (!isMadeId(id)) return kept.rename(id, one, value, options);
    if (!options?.unfinished?.[one] || options.seen.plays?.some(play => play.id === one)) return changeDrawing(id, { action: 'rename', one, value }, options);
    if (!stillThere(id, one, options) || get(id, one)) return refuse('changed');
    async function give(text, undo) {
      const { reverse, ...result } = await kept.rename(id, one, text, { history: true, undo });
      return reverse ? draftStep(id, result, () => !get(id, one) && reverse.untouched(), () => give('', reverse.undo)) : result;
    }
    return give(value);
  });
  const discard = answering(async (id, one, shown) => {
    if (!isMadeId(id)) return kept.discard(id, one);
    if (!stillThere(id, one, shown)) return refuse('changed');
    const result = await kept.discard(id, one);
    if (result.refused || result.permanent) return result;
    const was = kept.discarded(id, one);
    return draftStep(id, result, () => was && kept.discarded(id, one) === was && !kept.unfinishedOf(id).has(one), () => kept.undoDiscard(id, one));
  });
  const remove = (id, one, shown) => isMadeId(id) && !stillThere(id, one, shown) ? Promise.resolve(refuse('changed')) : kept.remove(id, one, shown);
  const { removeForGood, undoDiscard, unfinished, unsent, flush, on, canSave, saveFile, asItIs } = kept;
  const animations = withScenes(createScenes({ runtime, made, drafts, host }), {
    ready, canHave, canEdit: drawn.canEdit, readyMove, showReady: drawn.showReady, actionPictures: () => actionPictures(drawn.bare), loadActionNames, fullTrip,
    // A companion can be gone while its unfinished animations are still here: those, for one that `list` knows nothing of.
    draftsOf: id => [...kept.unfinishedOf(id)].map(([one, { name, locked, source }]) => ({ id: one, name: name ?? kept.nameOf(id, one), as: source?.play.as ?? null, locked })),
    // Both as for skins. (noMore: also of a companion whose design isn't loaded yet. One that can't have any has no such reason.)
    whose: () => kept.whose(id => isMadeId(id) ? {} : list(id), id => PICKED.some(as => choices.valueOf(id, as))),
    noMore: id => (available(id) === false ? null : kept.placeOf(id).noMore(id)),
    list, unreadable, byItself, still, open, keep, use, beforeUse, pick, turn, order, pointer, copy, rename, remove, removeForGood, restore, replace, discard, undoDiscard, unfinished, unsent, flush, on, canSave, saveFile, asItIs,
  }, { rests: id => (all[id] ? runtime.getOwn(id).rests : null), bare: id => (all[id] ? drawn.bare(id) ?? runtime.baseOf(id) : null),
    skins: id => files.of(id).skins.map(({ skin }) => skin), refuse });
  known.set(runtime, { host, animations });
  return animations;
}
