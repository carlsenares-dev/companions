// A person's own animations for a companion of ours, on its tab Moves (pages/moves-own.js, with the host's `drawing.animations`): the way to
// a new one, the ones there are, which of them it does, and what becomes of one that is made, changed, renamed, deleted or brought back. The
// host brings this file, the animations (maker/own-animations.js) and the editor (maker/editor/play-editor.js); nothing here imports from maker/.
//
// Which animations there are is asked of `animations.list` each time something is drawn: here is only what was just done to one of them, or
// what went wrong. The editor's place, and what holds from opening it until it's left, is in ../visits.js, together with that of a companion
// and of a skin.
//
// An animation is one of a companion: { for, id, name, as }. Its keys (data-focus) have its id, which no other animation has.
//
// Known limits:
//   - A new one always begins empty: not with a move the companion has, and not with another one of one's own.
//   - A name that is being typed when the window closes isn't kept.
//   - When unfinished changes that were discarded earlier are brought back elsewhere, the Undo for newer ones goes from here.
import { airborne } from '../../engine/catalog.js';
import { hasMoment } from '../../engine/beginnings.js';
import { isSwitched } from '../../engine/play-moments.js';
import { playName } from '../../engine/play-pictures.js';
import { settingsOf } from '../../engine/settings.js';
import { companionName, skinName } from '../content.js';
import { t } from '../strings.js';
import { groupWith } from './pages/moves-list.js';

// The Show me that plays the one of each moment (runtime/showme.js). Those with a switch have their own.
const SHOW = { walk: 'near', fly: 'near', sleep: 'nap', attack: 'pests:bug' };
// Why one can't play, in words that say what helps. (`rests` in maker/own-animations.js)
const WHY = { redrawn: 'moves.own.no.redrawn', size: 'editor.own.no.size', empty: 'editor.own.no.empty', room: 'editor.own.no.room', wrong: 'moves.own.no.wrong' };

// ctx: { animations (maker/own-animations.js), open(root, options) (maker/editor/play-editor.js: createPlayEditor), check (maker/stage-check.js),
//   visits (the menu's one, from ../drawing.js), made, runtime, undo (../undo.js), redraw(), focus(key, …) and deletedChanged() as in
//   ../drawing.js, show(id) opens a companion's tab Moves, sees(id) whether that can be seen now, did(change) as in ../made.js,
//   download(text, file) gives a file away where the host saves none }.
export function createOwnMoves(ctx) {
  const { animations, visits, made, runtime, undo, redraw } = ctx, { during, tell } = visits, { all } = runtime.inspect;
  const keyOf = one => `${one.for}:${one.id}`;
  const failed = new Map();                  // key -> { for, id, name, as, text }: what didn't work
  const halves = new Map();                  // key -> { for, id, name, as, revs }: it's here, and its unfinished changes still aren't. revs: the numbers of the deletions with
                                             // which they went, undefined for one that failed then
  const gone = new Map();                    // key -> { for, id, name, as, from, text, isAway() }: deleted or discarded, while there is an Undo or something to say. isAway: whether
                                             // what went still is (when all of it was to come back, it can be that only its unfinished changes did)
  const pushed = new Map();                  // a companion's id -> { id, name, as, names }: the one that was turned on last, and those that have no room beside it any more
  const places = new Map();                  // key -> its place among the others: the order they came in
  const names = new Map();                   // a companion's id -> its name, also when it isn't there any more

  // ---------- which ones there are ----------
  const itsName = id => { if (all[id]) names.set(id, companionName(all[id].design)); return names.get(id) ?? t('made.myDrawing'); };
  function find(one) {
    const { animations: kept, drafts } = animations.list(one.for), is = kept.find(({ id }) => id === one.id) ?? drafts.find(({ id }) => id === one.id);
    return is ? { ...is, for: one.for, name: is.name || t('made.myAnimation') } : null;
  }
  const isKept = one => animations.list(one.for).animations.some(({ id }) => id === one.id);
  const nameOf = one => one.name || one.last?.name || find(one)?.name || t('made.myAnimation');
  const hasPage = id => !!all[id] && !!animations.canHave(id);
  const chosen = (id, moment) => runtime.getCompanion(id).plays?.[moment] ?? null;
  // Its tile, or where it was: the head of its group, where the page has them closed, and the way to a new one.
  const wayTo = one => [`own:${one.id}`, ...afterIt(find(one) ?? one)];
  const afterIt = ({ as }) => { const group = groupWith(as) ?? 'free'; return [`moves:new:${group}`, `moves:${group}`]; };

  // ---------- the visit ----------
  // Its own: for, the companion; as, the moment it was opened for; opensWith, what the editor gets from `animations.open`; answer, what "Use it" gave last.
  const mine = visits.add({
    what: 'out',
    // (The editor gives what "Use it" is about as an object of its own. Here it's the one it told last, when it's still that.)
    open(v, { others, onChange, onDone, ...on }) {
      let told = null;
      return ctx.open(v.el, { ...v.opensWith, check: ctx.check, atHand: others, ...on, onChange(out, ...more) { told = out; return onChange(out, ...more); },
        onDone: ({ name, ...out }) => onDone({ out: told && told.play === out.play ? told : out, name }) });
    },
    keep: (v, ...step) => animations.keep(v.for, v.id, ...step),
    use: (v, { out, name }) => animations.use(v.for, v.id, { ...out, name }),
    unsent: () => animations.unsent(),
    isAbout: (v, one) => v.for === one.for && v.id === one.id,
    nameOf,
    companion: v => v.for,
    through(v, answer) { v.answer = answer; pushes({ for: v.for, id: v.id, name: nameOf(v) }, answer); },
    since: v => t(v.answer.on ? 'moves.own.sinceOn' : 'moves.own.sinceOff'),
    used(v) {
      if (!ctx.sees(v.for)) ctx.show(v.for);
      undo.say(t(v.answer.on ? 'moves.own.plays' : 'made.skin.saved', { name: itsName(v.for), animation: nameOf(v), skin: nameOf(v) }));
      ctx.focus(...wayTo(v));
    },
    back(v) { redraw(); ctx.focus(v.from, ...wayTo(v)); },
    // (Without its companion nothing at all is kept. "none": nobody has begun it.)
    lost(v, { why, refused }) {
      if (refused?.code === 'gone') return t('moves.own.lost', { name: itsName(v.for), animation: nameOf(v) });
      if (refused) return `${nameOf(v)}: ${refused.text}`;
      return why && why !== 'none' ? t('moves.own.lostStep', { animation: nameOf(v) }) : null;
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
    mine.begin({ ...its, as: one.as, from: key, opensWith: editor, answer: null, label: one.id ? t('made.coloring', { name: nameOf({ ...its, name: editor.name }) }) : t('editor.play.title', { name: whose }) });
  }
  const change = (one, key) => open(one, key, { animation: one.id });

  // ---------- which one it does ----------
  // One choice at a time for each group and for each switch: a second click on the same asks for nothing, and of two that come one after
  // the other only the last one counts. { to, was }: until that is saved. was: what there was before the first of them.
  const choosing = new Map();
  async function choose(key, to, before, ask, end) {
    const last = choosing.get(key);
    if (last && last.to === to) return;
    const now = { to, was: last ? last.was : before };
    choosing.set(key, now);
    left();
    const answer = await during(ask());
    if (choosing.get(key) !== now) return;
    choosing.delete(key);
    end(answer, now.was);
    redraw();
  }
  // Undo and Redo of a choice (ctx.did): only while it's still as this one left it, and can be put back. is(): what is chosen now.
  const didChoose = (id, what, was, to, is, put, canBe = () => true) => ctx.did?.({ name: t('frame.of', { name: itsName(id), what }), back: () => put(was), again: () => put(to), untouched: isBack => hasPage(id) && is(isBack ? was : to) && canBe(isBack ? to : was) });

  // One each: `one`, or null for what the companion does by itself. moments: those of the group (one for flying stands beside those for walking):
  // only one of all these is chosen. usual: what the companion does by itself, in words.
  function pick(id, moments, one, usual) {
    const pickAll = async (set, how) => {
      const answers = await Promise.all(moments.map(as => animations.pick(id, as, set[as], how)));
      return answers.find(({ refused }) => refused) ?? answers[Math.max(0, moments.indexOf(one?.as))];
    };
    const now = () => Object.fromEntries(moments.map(as => [as, chosen(id, as)])), to = Object.fromEntries(moments.map(as => [as, one?.as === as ? one.id : null]));
    const same = set => moments.every(as => chosen(id, as) === set[as]);
    return choose(`${id} ${moments[0]}`, one?.id ?? null, now(), () => pickAll(to), (answer, was) => {
      if (answer.refused) { if (one) fail(one, answer.refused.text); else tell(`${itsName(id)}: ${answer.refused.text}`); return; }
      if (one) pushes(one, answer);
      // (What was picked before can be gone. It's picked again all the same, as it was, and plays as soon as it's back.)
      if (!same(was) && same(to)) didChoose(id, one?.name ?? usual, was, to, same, set => during(pickAll(set, { evenGone: true })), set => moments.every(as => (find({ for: id, id: set[as] })?.as ?? as) === as));
    });
  }
  function turn(one, on) {
    const isOn = () => find(one)?.on ?? null, put = to => during(animations.turn(one.for, one.id, to));
    return choose(keyOf(one), on, isOn(), () => animations.turn(one.for, one.id, on), (answer, was) => {
      if (answer.refused) { fail(one, answer.refused.text); return; }
      pushes(one, answer);
      if (was !== on && isOn() === on) didChoose(one.for, one.name, was, on, is => isOn() === is, put);
    });
  }
  function pushes(one, { pushed: others = [] }) {
    if (others.length) pushed.set(one.for, { ...one, as: find(one)?.as ?? one.as, others: others.map(({ id }) => id), names: others.map(({ name }) => name) }); else pushed.delete(one.for);
  }

  // ---------- what is done to one ----------
  const busy = new Set();                    // keys: a second press meanwhile asks for nothing
  const once = does => async (one, ...how) => {
    const key = keyOf(one);
    if (busy.has(key)) return;
    busy.add(key);
    try { await does(one, ...how); } finally { busy.delete(key); }
  };
  // Why something didn't work stands over its group, or above the menu when nobody sees that.
  const isSeen = one => ctx.sees(one.for) && !!find(one);
  const says = (one, text) => { if (isSeen(one)) undo.say(`${one.name}: ${text}`); else tell(`${one.name}: ${text}`); };
  function fail(one, text) {
    if (isSeen(one)) failed.set(keyOf(one), { ...one, text });
    says(one, text);
    redraw();
  }
  // Its unfinished changes, which went with that deletion, couldn't be brought back: that is said over its group until they are, whatever else is done with it.
  function isHalf(one, rev) {
    const key = keyOf(one);
    if (!halves.has(key)) halves.set(key, { ...one, revs: new Set() });
    halves.get(key).revs.add(rev);
    says(one, t('made.draft.notBack'));
    redraw();
  }
  function isWhole(one, rev) {
    const key = keyOf(one), its = halves.get(key);
    if (its?.revs.delete(rev) && !its.revs.size) halves.delete(key);
  }

  // Another name. The one that is typed last counts.
  async function rename(one, name) {
    const was = one.name, give = to => during(animations.rename(one.for, one.id, to));
    if (!name.trim() || name.trim() === was) return;
    const { refused } = await give(name), now = find(one)?.name;
    if (refused) { fail(one, refused.text); return; }
    failed.delete(keyOf(one));
    if (now !== was) ctx.did?.({ name: t('moves.own.rename'), back: () => give(was), again: () => give(now), untouched: isBack => hasPage(one.for) && find(one)?.name === (isBack ? was : now) });
    redraw();
  }

  // Its file goes where somebody says, or it's a download. Gives what to say of that, null when there is nothing. (Nothing waits for it:
  // the window in which somebody chooses the place can stay open for long.)
  const save = once(async (one, say) => {
    const { refused, saved, text, file } = await animations.saveFile(one.for, one.id);
    if (refused) { fail(one, refused.text); return; }
    if (saved === false) return;
    if (text !== undefined) ctx.download(text, file);
    say(t(saved ? 'made.fileSaved' : 'made.fileSent'));
  });

  // What stands in the place of one that is gone: with an Undo, or only the words.
  function leaves(one, from, text, back, isAway) {
    const key = keyOf(one);
    failed.delete(key);
    gone.set(key, { ...one, from, text, isAway });
    undo.offer(from, text, back && (async () => (await bringBack(one, from, back, isAway)) === 'back'), { key: `own:undo:${one.id}` });
  }
  // false: it isn't back, and can be asked for again; 'lost': not even that. 'said': it is, and there was something to say about it.
  async function bringBack(one, from, back, isAway) {
    const key = keyOf(one), answer = await during(back());
    if (answer.refused && !answer.id) {
      const { code, text } = answer.refused;
      if (code === 'gone') { gone.delete(key); tell(`${one.name}: ${text}`); ctx.focus(...afterIt(one)); return 'lost'; }
      leaves(one, from, text, back, isAway);
      if (!ctx.sees(one.for)) tell(`${one.name}: ${text}`);
      ctx.focus(`own:undo:${one.id}`);
      return false;
    }
    gone.delete(key);
    ctx.deletedChanged?.();
    const is = { ...one, id: answer.id }, isSaid = tellRest(one, answer) || !!answer.draft;
    pushes(is, answer);
    redraw();
    ctx.focus(...wayTo(is));
    return isSaid ? 'said' : 'back';
  }
  // One that is gone can be brought back from the menu's own Undo, too (did), for as long as nobody brought it back or lost it since:
  // isAway() as above. again(): takes it away once more. (Each step knows that of itself: of one animation the
  // unfinished changes can have been discarded, and then all of it deleted.)
  function did(one, name, isAway, back, again) {
    let isLost = false;
    ctx.did?.({ name, again, async back() { const how = await back(); isLost = how === 'lost'; return !isLost && how; }, untouched: isBack => hasPage(one.for) && !isLost && (isBack ? !!find(one) && !isAway() : isAway()) });
  }
  // What didn't come back as it was (`draft`, that its unfinished changes didn't, is for isHalf). Gives whether there was something of that to say.
  function tellRest(one, { beside, became, text, refused }) {
    const words = [beside?.text, became === 'as-new' && text, refused?.text].filter(Boolean);
    for (const said of words) tell(`${one.name}: ${said}`);
    return words.length > 0;
  }
  const afterwards = (one, byKey) => ctx.focus(...(byKey ? [`own:undo:${one.id}`] : []), ...afterIt(one));
  // It was gone already, so there is no Undo.
  function goes(one, does, why) {
    const words = `${one.name}: ${why}`;
    leaves(one, `own:${does}:${one.id}`, words, null, () => !find(one));
    if (!ctx.sees(one.for)) tell(words);
    redraw();
    ctx.focus(...afterIt(one));
  }

  // Takes it away, with the Undo in its place. The answer has `back`, which brings back just that one. (What it's picked for it stays
  // picked for, so it plays again as soon as it's back.)
  async function takeAway(one) {
    const answer = await during(animations.remove(one.for, one.id)), { rev } = answer, from = `own:delete:${one.id}`, isAway = () => !isKept(one);
    const back = async () => { const is = await animations.restore(one.for, one.id, rev); if (is.draft) isHalf(one, rev); return is; };
    // (Its unfinished changes go first, so when the rest can't be deleted it can be here without them. Those go with the next deletion.)
    if (answer.refused) { if (answer.draft) isHalf(one); return answer; }
    isWhole(one);
    ctx.deletedChanged?.();
    leaves(one, from, t('made.deleted', { name: one.name }), back, isAway);
    return { ...answer, back: () => bringBack(one, from, back, isAway) };
  }
  const remove = once(async (one, byKey) => {
    const answer = await takeAway(one), { refused } = answer;
    if (refused?.code === 'gone') { goes(one, 'delete', refused.text); return; }
    if (refused) { fail(one, refused.text); return; }
    let { back } = answer;
    did(one, t('frame.delete', { name: one.name }), () => !isKept(one), () => back(), async () => { const next = await takeAway(one); if (next.back) ({ back } = next); return next; });
    afterwards(one, byKey);
  });
  // Only the unfinished changes that aren't back yet.
  const draftBack = once(async one => {
    let isSaid = false;
    for (const rev of [...halves.get(keyOf(one))?.revs ?? []]) {
      const answer = await during(animations.restore(one.for, one.id, rev));
      if (answer.refused || answer.draft) continue;
      isWhole(one, rev);
      isSaid = tellRest(one, answer) || isSaid;
    }
    const isStill = halves.has(keyOf(one));
    ctx.deletedChanged?.();
    if (isStill) says(one, t('made.draft.notBack')); else if (!isSaid) undo.say(t('undone'));
    redraw();
    ctx.focus(...(isStill ? [`own:again:${one.id}`] : []), ...wayTo(one));
  });
  const discard = once(async (one, isNew, byKey) => {
    const from = `own:discard:${one.id}`, back = () => animations.undoDiscard(one.for, one.id), isAway = () => { const is = find(one); return isNew ? !is : !!is && !is.draft; };
    async function letGo() {
      const answer = await during(animations.discard(one.for, one.id));
      if (answer.refused) return answer;
      ctx.deletedChanged?.();
      leaves(one, from, isNew ? t('made.discarded', { name: one.name }) : t('made.changesDiscarded'), back, isAway);
      return answer;
    }
    const { refused } = await letGo();
    if (refused?.code === 'gone' && isNew) { goes(one, 'discard', refused.text); return; }
    if (refused) { fail(one, refused.text); return; }
    did(one, t('made.discardOne', { name: one.name }), isAway, () => bringBack(one, from, back, isAway), letGo);
    afterwards(one, byKey);
  });

  // ---------- what its page shows ----------
  const button = (one, does, words, press) => ({ focus: `own:${does}:${one.id}`, text: t(words), does: press });
  const reason = (one, why) => (why === 'kind' ? t(one.as === 'fly' ? 'editor.own.no.fly' : 'editor.own.no.walk') : t(WHY[why] ?? 'moves.own.no.wrong', { name: itsName(one.for) }));

  // One of them as its page needs it, as plain data and with what can be done there:
  //   id, label, as, isNew     isNew: it was never used, so it isn't among those the companion can do
  //   key, how, show()         its Show me, and the design in which it plays in a picture: { design, text }, text: why it can't there either
  //   isDone                   its companion does it by now, so it can be seen on the screen, too
  //   on, words                whether it does it by itself, or would; and what else there is to say, in a few words
  //   locked                   why it can't be opened with this version of the app, or null
  //   does                     { turn(on) of one with a switch, change(key), discard(byKey), rename(text), save(say), remove(byKey) }: those that aren't there it doesn't have
  function rowOf(me, one, isNew) {
    const { id: whose } = me.design, { id, as, on = false, rests = null, locked } = one, its = { for: whose, id, name: one.name || t('made.myAnimation'), as };
    const moment = as ?? 'idle', worn = settingsOf(me).skin, skin = one.notIn?.includes(skinName(me.design, worn)) ? skinName(me.design, worn) : null;
    const words = locked ? t('moves.own.newer') : isNew ? t('made.unfinished') : rests ? t('moves.own.cannot') : skin ? t('moves.own.notIn', { skin }) : one.draft ? t('made.unfinishedChanges') : null;
    return { id, label: its.name, as, isNew, on, words, locked: locked ? t('made.draft.no.locked') : null, isDone: on && !rests,
      key: isSwitched(moment) ? playName(me.design, { id }) : SHOW[moment], how: { own: id },
      show() {
        if (isNew && !one.animation) return { design: null, text: t('made.draft.no.locked') };
        const { design, why } = animations.byItself(whose, one.animation ?? id);
        return { design, text: why && (why === 'gone' ? t('made.no.gone') : reason(its, why)) };
      },
      does: {
        ...(!isNew && isSwitched(as) && { turn: next => turn(its, next) }),
        change: key => change(its, key), rename: text => rename(its, text),
        ...((isNew || one.draft) && !locked && { discard: byKey => discard(its, isNew, byKey) }),
        ...(!isNew && { save: say => save(its, say), remove: byKey => remove(its, byKey) }),
      } };
  }
  // What there is to say over a group, as `note` in parts.js takes it. away: those that are gone, or something of them.
  function linesOf(id, moments, { kept, missing, away }, forget) {
    const isIts = one => one.for === id && moments.includes(one.as ?? 'idle'), lines = [];
    // (Something of it is there, so its tile is, too. The others have the Undo in its place.)
    for (const { one, undo: back, isThere } of away) if (isIts(one) && isThere) lines.push({ key: `away ${one.id}`, bold: one.text.includes(one.name) ? null : one.name, text: one.text, buttons: back ? [{ ...back, text: t('undo'), sign: 'undo', kind: 'undo' }] : [] });
    for (const one of failed.values()) if (isIts(one)) lines.push({ key: `failed ${one.id}`, bold: one.name, text: one.text });
    for (const one of halves.values()) if (isIts(one) && isKept(one)) lines.push({ key: `half ${one.id}`, bold: find(one).name, text: t('made.draft.notBack'), buttons: [button(one, 'again', 'tryAgain', () => draftBack(one))] });
    // (Whoever was pushed out is named beside whom it made room for, for as long as it has none.)
    const push = pushed.get(id), out = push ? push.others.filter(other => kept.some(one => one.id === other && one.on && one.rests === 'room')) : [];
    if (out.length && moments.includes(push.as)) lines.push({ key: 'pushed', bold: push.name, text: t('moves.own.pushed', { n: out.length, names: out.map(other => push.names[push.others.indexOf(other)]).join(', ') }) });
    const rest = new Map();
    for (const one of kept) if (one.on && one.rests && moments.includes(one.as) && !(out.includes(one.id) && moments.includes(push.as))) { const text = reason({ ...one, for: id }, one.rests); rest.set(text, [...rest.get(text) ?? [], one.name]); }
    for (const [text, those] of rest) lines.push({ key: `rests ${text}`, bold: those.join(', '), text });
    for (const one of missing) {
      if (!moments.includes(one.moment) || away.some(other => other.one.id === one.id)) continue;
      const name = one.name ?? t('made.myAnimation'), text = one.why === 'moment' ? { text: t('made.play.no.moment', { name }) } : { bold: name, text: t('moves.own.missing', { name: itsName(id) }) };
      lines.push({ key: `missing ${one.id}`, ...text, buttons: [button(one, 'forget', 'moves.own.forget', forget)] });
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
  function about(me) {
    const { design } = me, { id } = design;
    if (!animations.canHave(id)) return null;
    const { animations: listed, drafts, missing } = animations.list(id), full = animations.noMore(id)?.text ?? null, hovers = airborne(design);
    const kept = listed.map(one => ({ ...one, name: one.name || t('made.myAnimation') })), there = one => kept.find(other => other.id === one.id) ?? drafts.find(other => other.id === one.id);
    const away = [...gone.values()].flatMap(one => {
      const offer = one.for === id ? undo.offered(one.from) : null;
      return offer && one.isAway() ? [{ one, undo: offer.does ? { focus: offer.key, does: offer.does } : null, isThere: !!there(one) }] : [];      // (else it came back some other way)
    });
    const rows = [...kept.map(one => rowOf(me, one, false)), ...drafts.map(one => rowOf(me, one, true)),
      ...away.filter(({ isThere }) => !isThere).map(({ one, undo: back }) => ({ id: one.id, label: one.name, as: one.as, gone: { text: one.text, undo: back } }))];
    const spot = row => { const key = keyOf({ for: id, id: row.id }); if (!places.has(key)) places.set(key, places.size); return places.get(key); };
    for (const row of rows) spot(row);
    rows.sort((a, b) => spot(a) - spot(b));
    return {
      unreadable: animations.unreadable(id).map(({ id: one, name, problem }) => ({ key: `unreadable ${one}`, bold: name ?? t('made.myAnimation'), text: t(problem === 'newer' ? 'made.problemNewer' : 'made.problemRead') })),
      // usual: what the companion does here by itself, in words.
      of(moments, usual) {
        const its = moments.filter(as => !isSwitched(as)), as = moments.find(one => hasMoment(one, design, hovers));
        const choice = row => pick(id, its, row && { for: id, id: row.id, name: row.label, as: row.as }, usual);
        return { rows: rows.filter(row => moments.includes(row.as ?? 'idle')), lines: linesOf(id, moments, { kept, missing, away }, () => choice(null)),
          isChoice: kept.some(one => its.includes(one.as)), isPicked: its.some(one => chosen(id, one) !== null), pick: choice, show: () => animations.byItself(id, null),
          full, make: as ? key => open({ for: id, id: null, name: itsName(id), as }, key, { as }) : null };
      },
    };
  }

  const off = animations.on((whose, answer) => {
    if (!answer && (visits.isOpen || !all[whose])) return;     // (nothing behind an editor needs drawing, and not every id is a companion's)
    if (!mine.heard({ ...answer, for: whose })) redraw();
  });
  // Another page is open now, or something else was chosen: what was said is over. (Unfinished changes that aren't back still aren't.)
  function left() {
    failed.clear();
    pushed.clear();
  }
  let isHere = true;
  animations.ready.then(() => { if (isHere) redraw(); });
  return { about, left, destroy() { isHere = false; off(); } };
}
