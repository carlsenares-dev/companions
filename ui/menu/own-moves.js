// A person's own animations for a companion, on its tab Moves (pages/moves-own.js, with the host's `drawing.animations`): the way to
// a new one, the ones there are, which of them it does, and what becomes of one that is made, changed, renamed, deleted or brought back. The
// host brings this file, the animations (maker/own-animations.js) and the editor (maker/editor/play-editor.js); nothing here imports from maker/.
//
// Which animations there are is asked of `animations.list` each time something is drawn: here is only what was just done to one of them, or
// what went wrong. The editor's place, and what holds from opening it until it's left, is in ../visits.js, together with that of a companion
// and of a skin; what holds for one that is deleted or discarded until it's back, in ../taken-away.js, together with that of a skin.
//
// An animation is one of a companion: { for, id, name, as }. In a drawing its id is unique only within that file.
// One with things in it (isScene) is among them, by an id of its own kind (maker/own-animations.js). It's switched, renamed, deleted and brought back as they are, also
// of a companion somebody made, whose file has nothing of it. There is no editor for it here, and no copy.
//
// Known limits:
//   - A new one always begins empty: not with a move the companion has, and not with another one of one's own.
//   - A name that is being typed when the window closes isn't kept.
//   - When unfinished changes that were discarded earlier are brought back elsewhere, the Undo for newer ones goes from here.
import { isMadeId } from '../../engine/made-name.js';
import { airborne, can, eventOf } from '../../engine/catalog.js';
import { hasMoment } from '../../engine/beginnings.js';
import { isSwitched } from '../../engine/play-moments.js';
import { goesWith, isLeftOut, playName, sceneId } from '../../engine/play-pictures.js';
import { asChosen, wornOf } from '../../engine/settings.js';
import { lookFor } from '../../engine/skins.js';
import { companionName, skinName } from '../content.js';
import { createOwnName } from '../own-name.js';
import { lazyPicture } from '../portrait.js';
import { sentences, t } from '../strings.js';
import { createTakenAway } from '../taken-away.js';
import { groupWith, movesOf } from './pages/moves-list.js';

// The Show me that plays the one of each moment (runtime/showme.js). Those with a switch have their own.
const local = one => isMadeId(one.for) ? `${one.for}:${one.id}` : one.id;
const SHOW = { walk: 'near', fly: 'near', sleep: 'nap', attack: 'pests:bug', hop: 'hop', pointer: 'pointer', win: 'win', lose: 'lose' };
// Why one can't play, in words that say what helps. (`rests` in maker/own-animations.js)
const WHY = { redrawn: 'moves.own.no.redrawn', size: 'editor.own.no.size', empty: 'editor.own.no.empty', room: 'editor.own.no.room', wrong: 'moves.own.no.wrong' };

// How a companion does what it does by itself, for the editor to show: with what it wears, and without any animation somebody made for it. Null
// where nothing alive can be shown. All else is asked when it's needed, for it can change while the editor is open.
//   id, scene (createScene), isReady(), ready()      whether its moves are known, and the promise that they are
//   moves()       its groups of moves, as on its tab
//   wants()       what is to be seen in the picture, as scene.show takes it, or null when it's gone
export function itselfOf({ scene, asWorn, animations, runtime }, id) {
  const { all } = runtime.inspect, bare = () => (all[id] && animations.byItself(id, null).design) || null;
  if (!scene || !asWorn || !bare()) return null;
  return { id, scene, isReady: () => runtime.isReady(id), ready: () => runtime.ready([id]),
    moves() { const design = bare(); return design ? movesOf(runtime, { design, chosen: all[id].chosen }) : []; },
    wants() { const design = bare(); return design && asWorn(id, design); } };
}

// ctx: { animations (maker/own-animations.js), open(root, options) (maker/editor/play-editor.js: createPlayEditor), check (maker/stage-check.js),
//   scene and asWorn(id, design) (../around.js), visits (the menu's one, from ../drawing.js), made, runtime, undo (../undo.js), redraw(), focus(key, …) and deletedChanged() as in
//   ../drawing.js, show(id) opens a companion's tab Moves, sees(id) whether that can be seen now, did(change) as in ../made.js,
//   download(text, file) gives a file away where the host saves none }.
export function createOwnMoves(ctx) {
  const { animations, visits, made, runtime, undo, redraw } = ctx, { during, tell } = visits, { all } = runtime.inspect;
  const keyOf = one => `${one.for}:${one.id}`;
  const failed = new Map();                  // key -> { for, id, name, as, text }: what didn't work
  const pushed = new Map();                  // a companion's id -> { id, name, as, names }: the one that was turned on last, and those that have no room beside it any more
  const places = new Map();                  // key -> its place among the others: the order they came in
  const names = new Map();                   // a companion's id -> its name, also when it isn't there any more

  // ---------- which ones there are ----------
  const itsName = id => { if (all[id]) names.set(id, companionName(all[id].design)); return names.get(id) ?? t('made.myDrawing'); };
  // One of our companions that isn't here: gone from the app, or only in a newer version. (One that isn't loaded yet is here. What somebody began
  // for a companion of their own that isn't here is in ../drawing.js.)
  const isAbsent = id => !isMadeId(id) && !all[id] && !runtime.getCompanions().includes(id);
  const begunFor = id => (isAbsent(id) ? animations.draftsOf?.(id) ?? [] : []);
  function find(one) {
    const { animations: kept, drafts } = animations.list(one.for), is = [...kept, ...drafts, ...begunFor(one.for)].find(({ id }) => id === one.id);
    return is ? { ...is, for: one.for, name: is.name || t('made.myAnimation') } : null;
  }
  const isKept = one => animations.list(one.for).animations.some(({ id }) => id === one.id);
  const nameOf = one => one.name || one.last?.name || find(one)?.name || t('made.myAnimation');
  const hasPage = id => !!all[id] && !!(animations.canHave(id) || animations.canEdit?.(id));
  const chosen = (id, moment) => runtime.getCompanion(id).plays?.[moment] ?? null;
  // Its tile, or where it was: the head of its group, where the page has them closed, and the way to a new one.
  const wayTo = one => [`own:${local(one)}`, ...afterIt(find(one) ?? one)];
  const afterIt = ({ as }) => { const group = groupWith(as) ?? 'free'; return [`moves:new:${group}`, `moves:${group}`]; };

  // ---------- the visit ----------
  // Its own: for, the companion; as, the moment it was opened for; opensWith, what the editor gets from `animations.open`; answer, what "Use it" gave last.
  const mine = visits.add({
    what: 'out',
    // (The editor gives what "Use it" is about as an object of its own. Here it's the one it told last, when it's still that.)
    open(v, { others, onChange, onDone, ...on }) {
      let told = null;
      return ctx.open(v.el, { ...v.opensWith, check: ctx.check, itself: itselfOf(ctx, v.for), atHand: others, ...on, onChange(out, ...more) { told = out; return onChange(out, ...more); },
        onDone: ({ name, ...out }, isCurrent) => onDone({ out: told && told.play === out.play ? told : out, name }, isCurrent) });
    },
    keep: (v, ...step) => animations.keep(v.for, v.visit ?? v.id, ...step),
    use(v, { out, name }) {
      const before = !isMadeId(v.for) && out.play?.as === 'pointer' && selection(v.for, 'pointer');
      const saving = animations.use(v.for, v.visit ?? v.id, { ...out, name });
      v.pointer = !!before;
      if (before) ctx.did?.(saving.then(answer => {
        if (!answer.refused) return picked(v.for, 'pointer', name || nameOf(v), before, answer.id);
      }));
      return saving;
    },
    unsent: () => animations.unsent(),
    isAbout: (v, one) => v.for === one.for && v.id === one.id,
    nameOf,
    companion: v => v.for,
    through(v, answer) { v.answer = answer; pushes({ for: v.for, id: v.id, name: nameOf(v) }, answer); },
    since: v => t(v.answer.on && !v.answer.why ? 'moves.own.sinceOn' : 'moves.own.sinceOff'),
    used(v) {
      if (!ctx.sees(v.for)) ctx.show(v.for);
      if (v.answer.says === 'twelve') undo.say(t('editor.twelve'));
      else if (v.answer.why) undo.say(sentences(t('made.skin.saved', { skin: nameOf(v) }), reason(find(v) ?? v, v.answer.why)));
      else if (v.pointer && runtime.getOptions().events?.pointer === false) undo.say(t('moves.offForAll'));
      else undo.say(t(v.answer.on && !noFights(all[v.for], find(v)?.as) ? 'moves.own.plays' : 'made.skin.saved', { name: itsName(v.for), animation: nameOf(v), skin: nameOf(v) }));
      ctx.focus(...wayTo(v));
    },
    back(v) { redraw(); ctx.focus(v.from, ...wayTo(v)); },
    // (Without its companion nothing at all is kept. "none": nobody has begun it.)
    lost(v, { why, refused }) {
      if (refused?.code === 'gone') return t('moves.own.lost', { name: itsName(v.for), animation: nameOf(v) });
      if (refused) return `${nameOf(v)}: ${refused.text}`;
      return why && why !== 'none' && why !== 'opening' ? t('moves.own.lostStep', { animation: nameOf(v) }) : null;
    },
  });

  let opening = null;                        // { key, turn }: a second press on the same button asks for nothing
  // key: of what opened it. how: as `animations.open` has it.
  async function open(one, key, how) {
    if (opening?.key === key && opening.turn === visits.turn) return;
    const asking = mine.find(one, () => during(animations.open(one.for, how))), now = opening = { key, turn: visits.turn };
    const found = await asking;
    if (opening === now) opening = null;
    if (!found) return;
    const { editor, id } = found, its = { for: one.for, id }, whose = itsName(one.for);   // (from here on it's known, also when the companion goes)
    mine.begin({ ...its, visit: found.visit, as: one.as, from: key, opensWith: editor, answer: null, label: one.id ? t('made.coloring', { name: nameOf({ ...its, name: editor.name }) }) : t('editor.play.title', { name: whose }) });
  }
  const change = (one, key) => open(one, key, { animation: one.id });

  // ---------- which one it does ----------
  // One choice at a time for each moment and for each switch: a second click on the same asks for nothing, and of two that come one after
  // the other only the last one that took counts. was: what there was before the first of them.
  const choosing = new Map();
  function choose(key, to, before, ask, end) {
    const last = choosing.get(key);
    if (last && last.to === to) return;
    const now = { to, was: last ? last.was : before };
    if (last) last.next = now;
    choosing.set(key, now);
    left();
    now.saving = during(ask());
    const step = now.saving.then(async answer => {
      if (!now.next) choosing.delete(key);
      else if (answer.refused) return;
      // If the later clicks were all refused, this one still has its Undo.
      for (let later = now.next; later; later = later.next) if (!(await later.saving).refused) return;
      const change = end(answer, now.was);
      redraw();
      return change;
    });
    ctx.did?.(step);
    return step;
  }
  // The same keys as a switch or a pick in changes.js.
  const choice = (id, keys, what, was, to, is, put) => ({ keys, name: t('frame.of', { name: itsName(id), what }),
    back: () => put(was), again: () => put(to), matches: isBack => is(isBack ? was : to), untouched: () => hasPage(id) });

  // A pick and its pointer switch are one history step, including an inherited switch.
  function selection(id, as) {
    return { value: chosen(id, as), pointerSwitch: as === 'pointer' ? runtime.getCompanion(id).does.pointer ?? null : undefined };
  }
  function picked(id, as, name, was, value) {
    const keys = [`${id} plays ${as}`], to = { value, pointerSwitch: was.pointerSwitch };
    if (as === 'pointer') {
      keys.push(`${id} does pointer`);
      if (value) to.pointerSwitch = true;
    }
    const same = state => {
      const now = selection(id, as);
      return now.value === state.value && now.pointerSwitch === state.pointerSwitch;
    };
    if (!same(was) && same(to)) return choice(id, keys, name, was, to, same,
      set => during(animations.pick(id, as, set.value, { evenGone: true, pointerSwitch: set.pointerSwitch })));
  }
  function pick(id, as, one, usual) {
    const before = selection(id, as), value = one?.id ?? null;
    return choose(`${id} ${as}`, value, before, () => animations.pick(id, as, value), (answer, was) => {
      if (answer.refused) { if (one) fail(one, answer.refused.text); else tell(`${itsName(id)}: ${answer.refused.text}`); return; }
      if (one) pushes(one, answer);
      return picked(id, as, one?.name ?? usual, was, value);
    });
  }
  function turn(one, on) {
    const put = to => during(animations.turn(one.for, one.id, to));
    const same = state => { const now = find(one); return now?.on == null ? undefined : now.as === one.as && now.on === state; };   // (deleted for now)
    return choose(keyOf(one), on, find(one)?.on, () => animations.turn(one.for, one.id, on), (answer, was) => {
      if (answer.refused) { fail(one, answer.refused.text); return; }
      pushes(one, answer);
      const key = playName({ id: one.for }, one);
      if (was !== on && same(on)) return choice(one.for, [`${one.for} does ${key}`], one.name, was, on, same, put);
    });
  }
  function pushes(one, { pushed: others = [] }) {
    if (others.length) pushed.set(one.for, { ...one, as: find(one)?.as ?? one.as, others: others.map(({ id }) => id), names: others.map(({ name }) => name) }); else pushed.delete(one.for);
  }

  // ---------- what is done to one ----------
  // Why something didn't work stands over its group, or above the menu when nobody sees that.
  const isSeen = one => ctx.sees(one.for) && !!find(one);
  const says = (one, text) => { if (isSeen(one)) undo.say(`${one.name}: ${text}`); else tell(`${one.name}: ${text}`); };
  // text: what its group says, null for nothing new. all: what is told.
  function fail(one, text, all = text) {
    if (text !== null && isSeen(one)) failed.set(keyOf(one), { ...one, text });
    says(one, all);
    redraw();
  }
  const forget = one => { failed.delete(keyOf(one)); };
  // Gives whether there was something to say about it: another trip has its place among the twelve by now, so it's off.
  function cameBack(one, answer) {
    pushes(one, answer);
    if (answer.says !== 'twelve') return false;
    fail(one, t('editor.twelve'));
    return true;
  }
  const away = createTakenAway({ button: 'own', key: local, things: animations, visits, undo, redraw, focus: ctx.focus, deletedChanged: () => ctx.deletedChanged?.(), sees: ctx.sees, did: ctx.did, find, isKept, hasPage, wayTo, afterIt, forget, fail,
    notBack: one => says(one, t('made.draft.notBack')), isBack: cameBack });
  const { remove, discard } = away;
  const { rename, save } = createOwnName({ things: animations, during, restoreStep, once: away.once, find, hasPage, forget, fail, did: ctx.did, redraw, download: ctx.download });

  // The host checks and reverses a press against the file as it is
  // then. No settings history or second copy of the choices here.
  function restoreStep(one, name, token, copiedFrom = null) {
    async function back() {
      const answer = await during(animations.restore(one.for, token));
      if (answer.undo) token = answer.undo;
      if (answer.refused) tell(answer.refused.text);
      else if (copiedFrom) ctx.focus(...wayTo(copiedFrom));
      redraw();
      return answer;
    }
    return { name, back, ...(!copiedFrom && { again: back }), untouched: () => hasPage(one.for) };
  }
  function press(id, name, request, copiedFrom = null) {
    const work = during(request).then(answer => {
      if (answer.refused) tell(answer.refused.text);
      else if (copiedFrom) ctx.focus(...wayTo({ for: id, id: answer.id }));
      redraw();
      if (answer.undo) return restoreStep({ for: id }, t('frame.of', { name: itsName(id), what: name }), answer.undo, copiedFrom);
    });
    ctx.did?.(work);
    return work;
  }
  // ---------- what is ticked in a mode ----------
  // mode-ticks.js asks by the names of engine/mode-names.js: 'play:my-000000000001', 'idle:topple'. In the file of a companion somebody made only what
  // is picked there is done at all, so that comes before any tick. { isPicked, ask() }, or null where there is no such thing. (For one of ours
  // every animation that is kept counts as picked.)
  function inFile(id, name) {
    const at = name.indexOf(':'), kind = name.slice(0, at), what = name.slice(at + 1);
    if (!hasPage(id)) return null;
    const list = animations.list(id), { moments } = list;
    if (kind === 'play') {
      const one = list.animations.find(one => one.id === what);
      return one && isSwitched(one.as) ? { ...one, for: id, isPicked: !moments || one.isScene || one.on, ask: () => animations.turn(id, what, true, list) } : null;
    }
    const tile = isSwitched(kind) && moments?.find(({ as }) => as === kind)?.tiles.find(tile => tile.id === what);
    return tile ? { as: kind, for: id, isPicked: tile.on, ask: () => animations.readyMove(id, kind, what, true, list) } : null;
  }
  // Picks it as its own mark does, but the step is for somebody else to keep. null when it was refused, or can't play there even so: then that has been said.
  async function pickIn(id, name) {
    const one = inFile(id, name), answer = one ? await during(one.ask()) : { refused: { text: t('made.no.failed') } };
    if (answer.refused) { tell(answer.refused.text); return null; }
    const step = restoreStep({ for: id }, name, answer.undo);
    if (!answer.why) return step;
    await step.back();
    tell(reason(one, answer.why));
    return null;
  }

  function switchedOff(me, as, key) {
    const slot = { attack: 'pests', dance: 'party.join', sleep: key === 'bed' ? 'bed' : null }[as] ?? (isSwitched(as) ? key : null);
    if (slot && runtime.getOptions().events?.[eventOf(slot)] === false) return t('moves.offForAll');
    const { does } = asChosen(me);
    if ((slot && does[slot] === false) || (isSwitched(as) && does[key] === false)) return t('everyone.off');
    return noFights(me, as);
  }

  // ---------- what its page shows ----------
  const button = (one, does, words, press) => ({ focus: `own:${does}:${one.id}`, text: t(words), does: press });
  const reason = (one, why) => (why === 'kind' ? t(['walk', 'fly'].includes(one.as) ? `editor.own.no.${one.as}` : 'moves.own.cannot') : t(WHY[why] ?? 'moves.own.no.wrong', { name: itsName(one.for) }));

  // Why one for a fight never plays now, whatever is picked, or null: its companion neither fights nor turns evil.
  function noFights(me, as) {
    if (!['fight', 'win', 'lose'].includes(as) || ['fight.duel', 'fight.evil'].some(id => can(asChosen(me), id))) return null;
    return t(runtime.getOptions().events?.fights === false ? 'moves.offForAll' : 'moves.own.onlyFights');
  }

  // One of them as its page needs it, as plain data and with what can be done there:
  //   id, label, as, isNew     isNew: it was never used, so it isn't among those the companion can do
  //   isChanged                it was used, and has changes that aren't finished: a file of it is without those
  //   key, how, show()         its Show me, and the design in which it plays in a picture: { design, text }, text: why it can't there either
  //   isDone                   its companion does it by now, so it can be seen on the screen, too
  //   on, words, when          whether it does it by itself, its state, and the moment it plays
  //   locked                   why it can't be opened with this version of the app, or null
  //   shut                     why its mark can't be pressed now, or null
  //   does                     { turn(on) of one with a switch, change(key), discard(byKey), rename(text), save(say), remove(byKey) }: those that aren't there it doesn't have
  function rowOf(me, one, isNew, { worn = null, shown = null, byMode = false } = {}) {
    if (one.isScene) shown = null;           // (what a drawing's list was is nothing to it)
    const { id: whose } = me.design, { id, as, on: picked = false, rests = null, locked } = one, its = { for: whose, id, name: one.name || t('made.myAnimation'), as, shown };
    const moment = as ?? 'idle', alone = () => animations.byItself(whose, one.isScene && isNew ? one : one.animation ?? id);
    // A pick that isn't in the design yet can still be shown by itself.
    function excluded(design, play = design?.plays?.find(one => one.id === id)) {
      if (!play) return null;
      return !goesWith({ design, look: lookFor(design, worn) }, play) ? t('moves.own.notIn', { skin: skinName(design, worn) }) : isLeftOut(design, play) ? t('moves.own.leftOut') : null;
    }
    const laid = me.design.plays?.find(play => play.id === id);
    const skin = !worn || rests || locked ? null : laid ? excluded(me.design, laid) : worn !== 'original' ? excluded(alone().design) : null;
    const off = !byMode && as === 'pointer' && runtime.getOptions().events?.pointer === false;
    const key = isSwitched(moment) ? playName(me.design, { id }) : shown && as === 'fly' ? 'far' : SHOW[moment];
    const absent = shown && (!shown.moments.some(moment => moment.as === as) || (as === 'travel' && airborne(me.design)));
    const shut = !shown ? (byMode ? null : noFights(me, as)) : absent && !picked ? reason(its, 'kind') : null;
    const on = shown || byMode ? picked : picked && !shut && (as !== 'pointer' || (!off && can(asChosen(me), 'pointer')));
    const blocked = shown && picked && !byMode && switchedOff(me, as, key);
    const words = blocked || (off ? t('moves.offForAll') : locked ? t('moves.own.newer') : skin ? skin : isNew ? t('made.unfinished') : rests ? t('moves.own.cannot') : shut ?? (one.draft ? t('made.unfinishedChanges') : null));
    const when = ['hop', 'travel', 'pointer', 'fight', 'win', 'lose'].includes(as) ? t(`editor.when.${as}`) : null;
    return { id, label: its.name, as, isNew, isChanged: !isNew && !!one.draft, on, words, when, locked: locked ? t('made.draft.no.locked') : one.isScene ? t('made.no.editor') : null, shut, isDone: (shut ? picked : on) && !rests && !skin,
      local: local(its), canSave: !shown && !isNew && animations.canSave(whose, id), key, how: { own: id },
      still: () => animations.still(whose, one, worn, me.paint),
      show() {
        if (isNew && !one.animation && !one.isScene) return { design: null, text: t('made.draft.no.locked') };
        const { design, why } = alone();
        return { design, text: why ? (why === 'gone' ? t('made.no.gone') : reason(its, why)) : excluded(design) };
      },
      does: {
        ...(!isNew && shown ? {
          turn: next => press(whose, its.name, as === 'pointer' ? animations.pointer(whose, next, shown, id) : isSwitched(as) ? animations.turn(whose, id, next, shown) : animations.pick(whose, as, next ? id : null, shown)),
          ...(!locked && { copy: () => press(whose, t('editor.copy'), animations.copy(whose, id, t('editor.myCopy', { name: its.name }), shown), { for: whose, id, as }) }),
        } : !isNew && isSwitched(as) && { turn: next => turn(its, next) }),
        change: key => change(its, key), ...(!locked && { rename: text => rename(its, text) }),
        ...((isNew || one.draft) && (!locked || one.canDiscard) && { discard: byKey => discard(its, isNew, byKey) }),
        ...(!shown && !isNew && (!one.isScene || animations.canSave(whose, id)) && { save: say => save(its, say) }),
        ...(!isNew && { remove: byKey => remove(its, byKey) }),
      } };
  }
  // What there is to say over a group, as `note` in parts.js takes it. taken: those that are gone, or something of them.
  function linesOf(id, moments, { kept, missing, taken }, letGo) {
    const isIts = one => one.for === id && moments.includes(one.as ?? 'idle'), lines = [];
    for (const one of failed.values()) if (isIts(one)) lines.push({ key: `failed ${one.id}`, bold: one.name, text: one.text });
    lines.push(...away.lines(id).filter(({ one }) => isIts(one)));
    // (Whoever was pushed out is named beside whom it made room for, for as long as it has none.)
    const push = pushed.get(id), out = push ? push.others.filter(other => kept.some(one => one.id === other && one.on && one.rests === 'room')) : [];
    if (out.length && moments.includes(push.as)) lines.push({ key: 'pushed', bold: push.name, text: t('moves.own.pushed', { n: out.length, names: out.map(other => push.names[push.others.indexOf(other)]).join(', ') }) });
    const rest = new Map();
    for (const one of kept) if (one.on && one.rests && moments.includes(one.as) && !(out.includes(one.id) && moments.includes(push.as))) { const text = reason({ ...one, for: id }, one.rests); rest.set(text, [...rest.get(text) ?? [], one.name]); }
    for (const [text, those] of rest) lines.push({ key: `rests ${text}`, bold: those.join(', '), text });
    for (const one of missing) {
      if (!moments.includes(one.moment) || taken.some(other => other.one.id === one.id)) continue;
      const name = one.name ?? t('made.myAnimation'), text = one.why === 'moment' ? { text: t('made.play.no.moment', { name }) } : { bold: name, text: t('moves.own.missing', { name: itsName(id) }) };
      lines.push({ key: `missing ${one.id}`, ...text, buttons: [button(one, 'forget', 'moves.own.forget', () => letGo(one.moment))] });
    }
    return lines;
  }

  // All of it for the page, or null for a companion that can have none:
  //   unreadable       lines about those whose files can't be read
  //   of(moments)      what belongs in a group, by the moments it has (moves-list.js):
  //     rows           rowOf, and in the place of one that is gone { id, label, gone: { text, undo } }, undo: { focus, does } or null
  //     lines          linesOf
  //     isChoice       whether one of theirs can be chosen here, in the place of what the companion does by itself
  //     isPicked       whether one is, also one that is missing
  //     pick(row)      one of them, or null for what the companion does by itself
  //     show()         as in a row: the companion as it is without any of them
  //     make(key), full     opens a new one, null when it hasn't got such a moment. full: why there can't be one more, or null
  // byMode: for a page that shows the switches of a mode (pages/moves-modes.js). What the switches from before the modes say counts for nothing there,
  // and is in no row: `on` is only whether it's picked.
  function about(me, { byMode = false } = {}) {
    const { design } = me, { id } = design;
    if (!hasPage(id)) return null;
    const list = animations.list(id), shown = list.moments ? list : null;
    const { animations: listed, drafts, missing } = list, full = animations.noMore(id)?.text ?? null, hovers = airborne(design);
    // (For one of ours every one with a switch counts as picked then: the mode says whether it comes.)
    const isPicked = one => (byMode && !shown && isSwitched(one.as) ? one.on !== null : one.on);
    const kept = listed.map(one => ({ ...one, on: isPicked(one), name: one.name || t('made.myAnimation') })), taken = away.away(id);
    const { skin } = wornOf(me);
    const now = { worn: skin, shown, byMode }, rows = [...kept.map(one => rowOf(me, one, false, now)), ...drafts.map(one => rowOf(me, one, true, now)),
      ...taken.filter(({ isThere }) => !isThere).map(({ one, undo: back }) => ({ id: one.id, label: one.name, as: one.as, gone: { text: one.text, undo: back } }))];
    const spot = row => { const key = keyOf({ for: id, id: row.id }); if (!places.has(key)) places.set(key, places.size); return places.get(key); };
    for (const row of rows) spot(row);
    if (!shown) rows.sort((a, b) => spot(a) - spot(b));
    else {
      if (!loadingNames) loadingNames = animations.loadActionNames().then(redraw, console.error);
      for (const row of rows.filter(row => row.gone)) {
        const at = rows.findIndex(next => spot(next) > spot(row));
        if (at >= 0) { rows.splice(rows.indexOf(row), 1); rows.splice(at, 0, row); }
      }
    }
    return {
      moments: shown?.moments,
      pointerOn: shown && can(asChosen(me), 'pointer'),
      pointerOff: runtime.getOptions().events?.pointer === false ? t('moves.offForAll') : null,
      ready(tile, label) {
        const { as, key, id: move } = tile;
        return { show: () => animations.showReady(id, tile, shown),
          blocked: tile.on && !byMode && switchedOff(me, as, key),
          toggle: on => press(id, label, as === 'pointer' ? animations.pointer(id, on, shown, move) : animations.readyMove(id, as, move, on, shown)) };
      },
      unreadable: animations.unreadable(id).map(({ id: one, name, problem }) => ({ key: `unreadable ${one}`, bold: name ?? t('made.myAnimation'), text: t(problem === 'newer' ? 'made.problemNewer' : 'made.problemRead') })),
      // usual: what the companion does here by itself, in words.
      of(moments, usual) {
        const available = moments.filter(as => hasMoment(as, design, hovers));
        const choice = (as, row) => pick(id, as, row && { for: id, id: row.id, name: row.label, as }, usual);
        const tripsFull = moments.includes('travel') && kept.some(one => one.as === 'travel' && one.on) && animations.fullTrip(id);
        return { tripsFull, rows: rows.filter(row => moments.includes(row.as ?? 'idle')), lines: linesOf(id, moments, { kept, missing, taken }, as => choice(as, null)),
          isChoice: as => kept.some(one => one.as === as), isPicked: as => chosen(id, as) !== null, pick: choice, show: () => animations.byItself(id, null),
          full, available, make: available.length ? (key, as) => open({ for: id, id: null, name: itsName(id), as }, key, { as }) : null };
      },
    };
  }

  // For the page with everything somebody made (pages/make-yours.js), as in ../skins-menu.js.
  function theirs() {
    // (Until everything is read nobody can say that a companion isn't here.)
    const absent = isRead ? (animations.unfinished?.() ?? []).filter(one => ['companion-animation', 'companion-scene'].includes(one.kind) && one.for && isAbsent(one.for)).map(one => one.for) : [];
    return [...new Set([...animations.whose(), ...away.whose(), ...absent])].filter(id => hasPage(id) || isAbsent(id)).map(whose => {
      const isShown = hasPage(whose), list = isShown ? animations.list(whose) : { animations: [], drafts: isRead ? begunFor(whose) : [] }, { animations: kept, drafts } = list, me = all[whose];
      function without({ id, name, as, locked }) {
        const one = { for: whose, id, name: name || t('made.myAnimation'), as }, why = t(locked ? 'made.draft.no.locked' : 'made.no.companion');
        return { kind: 'animation', id, for: whose, name: one.name, isNew: true, isUnfinished: true, noPage: true, locked: why, says: why, focus: `own:${local(one)}`, does: locked ? {} : { discard: byKey => discard(one, true, byKey) } };
      }
      // (Its own animations are in the file of a companion somebody made, which has a row of its own. Those with things in them are files beside it.)
      const isOther = one => isMadeId(one.id), hides = isMadeId(whose) && ![...away.away(whose).map(({ one }) => one), ...away.halves(whose)].some(isOther), shows = one => !hides || !isOther(one);
      const of = isNew => one => { const { id, label: name, isChanged, locked, canSave, does: { change: open, ...does } } = rowOf(me, one, isNew, { shown: list.moments ? list : null }); return { kind: 'animation', id, for: whose, name, isNew, isUnfinished: isNew || isChanged, locked, canSave, focus: `own:${local({ for: whose, id })}`, does: { ...does, open } }; };
      return { for: whose, lines: away.lines(whose), rows: [...kept.filter(shows).map(of(false)), ...drafts.filter(shows).map(isShown ? of(true) : without),
        ...away.away(whose).filter(({ isThere }) => !isThere).map(({ one, undo: back }) => ({ kind: 'animation', id: one.id, for: whose, name: one.name, gone: { text: one.text, undo: back } }))] };
    });
  }

  const off = animations.on((whose, answer, visit) => {
    if (!answer && (visits.isOpen || !(all[whose] || isAbsent(whose)))) return;     // (nothing behind an editor needs drawing, and not every id is a companion's)
    if (!mine.heard({ ...answer, visit, for: whose })) redraw();
  });
  // Another page is open now, or something else was chosen: what was said is over. (Unfinished changes that aren't back still aren't.)
  let pictures, loadingNames;
  function left() {
    pictures?.destroy();
    pictures = null;
    failed.clear();
    pushed.clear();
  }
  let isHere = true, isRead = false;
  animations.ready.then(() => { isRead = true; if (isHere) redraw(); });
  // The companion it's for, in its own colors. (As long as that is the same its picture is the same element.)
  const drawings = new WeakMap();
  // theirs: as in ../skins-menu.js.
  function pictureOf(row, size, theirs) {
    const { design } = theirs ?? all[row.for] ?? {};
    if (!design) return null;
    if (drawings.get(row)?.design !== design) drawings.set(row, { design });
    return (drawings.get(row)[`${size.w}x${size.h}`] ??= lazyPicture([design, lookFor(design, 'original')], size));
  }
  return {
    about, theirs, left,
    // What somebody called that one of a companion's. (Its design doesn't say.)
    nameOf: (id, play) => find({ for: id, id: play })?.name || t('made.myAnimation'),
    isPicked: (id, name) => inFile(id, name)?.isPicked ?? null, pickIn,
    // Whether "Less flashing" leaves that one of a companion's out now.
    isLeftOut: (me, id) => !!me.design.plays?.some(play => play.id === id && isLeftOut(me.design, play)),
    pictures(me, rows) {
      pictures ??= animations.actionPictures();
      return pictures.show(me.design.id, rows);
    },
    // A new one for a companion, from elsewhere: { full, make(key, as) } as in `about`, or null for one that can have none.
    begins: id => (hasPage(id) ? { full: animations.noMore(id)?.text ?? null, make: (key, as) => open({ for: id, id: null, name: itsName(id), as: as ?? 'idle' }, key, { as }) } : null),
    // For "Recently deleted" (../made-deleted.js), as in ../skins-menu.js: whether this one could be seen again, its picture, and that it's back.
    canShow: row => hasPage(row.for), pictureOf,
    isBack(row, back, isHere = true) {
      if (row.kind === 'companion-scene') [row, back] = [row, back].map(one => ({ ...one, ...(one.id && { id: sceneId(one.id) }) }));
      const id = back.id ?? row.id, one = { for: row.for, id, name: row.name || t('made.myAnimation'), as: find({ for: row.for, id })?.as ?? null }, isThere = hasPage(row.for);
      if (isHere && isThere) ctx.show(row.for);
      const isSaid = away.returned(row, one, back);
      if (!isThere) return isSaid;
      if (!cameBack(one, back) && !isSaid) (isHere ? undo.say : tell)(t('made.isBack', { name: one.name }));
      if (isHere) ctx.focus(...wayTo(one));
      return true;
    },
    destroy() { isHere = false; left(); off(); },
  };
}
