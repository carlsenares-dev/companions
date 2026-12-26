// What a person made for a companion, deleted, or its unfinished changes discarded, and how it comes back: the same for a skin
// (skins-menu.js) and for an animation (menu/own-moves.js). In its place stands an Undo for a while, the menu's own Undo has it for longer
// (ctx.did), and what couldn't come back is said until it has.
//
// `one` is a thing as those two have it: { for, id, name, … }. Its buttons are called (data-focus) `${ctx.button}:undo:…`, `:again:…`,
// `:delete:…` and `:discard:…`, and behind that what ctx.key(one) says.
import { same } from '../engine/made-source.js';
import { t } from './strings.js';

// A step of the menu's own Undo (menu/history.js) for something that is taken away: here, and for a whole companion (made.js) or what is
// unfinished of one (drawing.js). Undo brings it back. Redo takes it away again only just as it came back: once somebody has made something newer
// of it (used, unfinished, renamed), that stays, and the step falls out.
//   isAway()   whether it's gone and can come back
//   looks()    what there is of it now, kept and unfinished, with its names: anything that can be compared, or null
//   back()     brings it back. "beside": but something of it came back as another one, so what is in its place now isn't only what this step took
export function takenStep({ name, isAway, looks, back, again }) {
  let came = null;                           // what there was of it when it came back
  return { name, again,
    async back() { const how = await back(); came = how && how !== 'beside' ? looks() : null; return how; },
    untouched: isBack => (isBack ? came !== null && !isAway() && same(looks(), came) : isAway()) };
}

// ctx: { button, key(one), things (maker/own-skins.js or maker/own-animations.js), visits (the menu's one, from drawing.js), undo (undo.js),
//   redraw(), focus(key, …), deletedChanged(), sees(id) and did(change) as those two have them,
//   find(one) gives it as it is now, kept or only begun, or null; isKept(one) whether it is kept; hasPage(id) whether that companion can have some,
//   wayTo(one) and afterIt(one): the keys of where it is, and of what is there when it has gone,
//   forget(one): what was said of it is over; fail(one, text): that it didn't work, in its place or above the menu,
//   notBack(one): says that its unfinished changes didn't come back,
//   asks(one, answer) takes over what a deletion was refused for, if it does (true), or nothing; asksAgain(one, why) the same when what it asked
//   about has changed since; isBack(one, answer): it's here again, or nothing }.
export function createTakenAway(ctx) {
  const { button, things, visits: { during, tell }, undo, redraw } = ctx;
  const keyOf = one => `${one.for}:${one.id}`, called = (one, does) => `${button}:${does}:${ctx.key(one)}`;
  const gone = new Map();                    // key -> { …one, from, text, isAway() }: deleted or discarded, while there is an Undo or something to say. isAway: whether what
                                             // went still is (when all of it was to come back, it can be that only its unfinished changes did)
  const halves = new Map();                  // key -> { …one, revs, why }: it's here, and its unfinished changes still aren't. revs: the numbers of the deletions with which
                                             // they went, undefined for one that failed then. why: what the last try to get them said, or null
  const busy = new Set();                    // keys: a second press meanwhile asks for nothing
  const once = does => async (one, ...how) => {
    const key = keyOf(one);
    if (busy.has(key)) return;
    busy.add(key);
    try { await does(one, ...how); } finally { busy.delete(key); }
  };

  // ---------- its unfinished changes ----------
  function isHalf(one, rev) {
    const key = keyOf(one), revs = halves.get(key)?.revs ?? new Set();
    halves.set(key, { ...one, revs: revs.add(rev), why: null });
  }
  function isWhole(one, rev) {
    const key = keyOf(one), its = halves.get(key);
    if (its?.revs.delete(rev) && !its.revs.size) halves.delete(key);
  }
  // Why it couldn't be deleted. Its unfinished changes go first, so it can be here without them then (draft). The next answer says
  // nothing of those any more, and they're missing all the same.
  function whyNot(one, { refused, draft }) {
    if (draft) isHalf(one);
    const its = halves.get(keyOf(one));
    if (its) its.why = null;
    return its ? `${refused.text} ${t('made.draft.notBack')}` : refused.text;
  }

  // ---------- gone, and back ----------
  // What stands in the place of one that is gone: with an Undo, or only the words.
  function leaves(one, from, text, back, isAway) {
    ctx.forget(one);
    gone.set(keyOf(one), { ...one, from, text, isAway });
    undo.offer(from, text, back && (async () => (await bringBack(one, from, back, isAway)) === 'back'), { key: called(one, 'undo') });
  }
  // false: it isn't back, and can be asked for again; 'lost': not even that. 'said': it is, and there was something to say about it; 'beside':
  // that, and something of it is another one now (takenStep).
  async function bringBack(one, from, back, isAway) {
    const key = keyOf(one), answer = await during(back());
    if (answer.refused && !answer.id) {
      const { code, text } = answer.refused;
      if (code === 'gone') { gone.delete(key); tell(`${one.name}: ${text}`); ctx.focus(...ctx.afterIt(one)); return 'lost'; }
      leaves(one, from, text, back, isAway);
      if (!ctx.sees(one.for)) tell(`${one.name}: ${text}`);
      ctx.focus(called(one, 'undo'));
      return false;
    }
    gone.delete(key);
    ctx.deletedChanged?.();
    const is = { ...one, id: answer.id }, isSaid = tellRest(one, answer) || !!answer.draft;
    ctx.isBack?.(is, answer);
    redraw();
    ctx.focus(...ctx.wayTo(is));
    return answer.beside || is.id !== one.id ? 'beside' : isSaid ? 'said' : 'back';
  }
  // One that is gone can be brought back from the menu's own Undo, too (did), for as long as nobody brought it back or lost it since:
  // isAway() as above. again(): takes it away once more. (Each step knows that of itself: of one thing the unfinished changes can
  // have been discarded, and then all of it deleted.)
  function did(one, name, isAway, back, again) {
    let isLost = false;
    ctx.did?.(takenStep({ name, again, isAway: () => ctx.hasPage(one.for) && !isLost && isAway(), looks: () => (ctx.hasPage(one.for) ? things.asItIs(one.for, one.id) : null),
      async back() { const how = await back(); isLost = how === 'lost'; return !isLost && how; } }));
  }
  // What didn't come back as it was (`draft`, that its unfinished changes didn't, is for isHalf). Gives whether there was something of that to say.
  function tellRest(one, { beside, became, text, refused }) {
    const words = [beside?.text, became === 'as-new' && text, refused?.text].filter(Boolean);
    for (const said of words) tell(`${one.name}: ${said}`);
    return words.length > 0;
  }
  const afterwards = (one, byKey) => ctx.focus(...(byKey ? [called(one, 'undo')] : []), ...ctx.afterIt(one));
  // It's gone, and there is no Undo. why: it was gone already.
  function goes(one, does, why = null) {
    const words = why ? `${one.name}: ${why}` : t('made.deleted', { name: one.name });
    leaves(one, called(one, does), words, null, () => !ctx.find(one));
    if (why && !ctx.sees(one.for)) tell(words);
    redraw();
    ctx.focus(...ctx.afterIt(one));
  }

  // ---------- deleting ----------
  const restore = (one, rev) => (rev === undefined ? things.restore(one.for, one.id) : things.restore(one.for, one.id, rev));
  // Takes it away, with the Undo in its place. The answer has `back`, which brings back just that one. (What it's chosen for stays as it
  // is, so it's there again as soon as it's back.)
  async function takeAway(one) {
    const answer = await during(things.remove(one.for, one.id)), { rev } = answer, from = called(one, 'delete'), isAway = () => !ctx.isKept(one);
    const back = async () => { const is = await restore(one, rev); if (is.draft) { isHalf(one, rev); ctx.notBack(one); } return is; };
    if (answer.refused) return answer;
    isWhole(one);                            // (what a deletion that failed has cost it goes with this one)
    undo.drop(called(one, 'discard'));       // (what comes back with this one is what it had last)
    ctx.deletedChanged?.();
    leaves(one, from, t('made.deleted', { name: one.name }), back, isAway);
    return { ...answer, back: () => bringBack(one, from, back, isAway) };
  }
  const remove = once(async (one, byKey) => {
    const answer = await takeAway(one), { refused } = answer, no = refused && whyNot(one, answer);
    if (refused && ctx.asks?.(one, answer)) return;
    if (refused?.code === 'gone') { goes(one, 'delete', no); return; }
    if (refused) { ctx.fail(one, refused.text, no); return; }
    let { back } = answer;
    did(one, t('frame.delete', { name: one.name }), () => !ctx.isKept(one), () => back(), async () => {
      const next = await takeAway(one);
      if (next.back) ({ back } = next);
      if (next.draft) { isHalf(one); ctx.notBack(one); redraw(); }
      return next;
    });
    afterwards(one, byKey);
  });
  // Where there is no room for one more among the deleted ones: without an Undo. was: what there was of it when somebody was asked (asItIs of
  // the things): when that has changed since, nothing is deleted. Gives whether it's gone.
  async function removeForGood(one, was) {
    const answer = await during(things.removeForGood(one.for, one.id, was)), { refused } = answer, no = refused && whyNot(one, answer);
    if (refused?.code === 'changed' && ctx.asksAgain(one, no)) return false;
    if (refused && refused.code !== 'gone') { ctx.fail(one, refused.text, no); return false; }
    ctx.deletedChanged?.();                  // (what was unfinished of it is there all the same)
    goes(one, 'delete', no);
    return true;
  }
  // Only the unfinished changes that aren't back yet.
  const draftBack = once(async one => {
    const key = keyOf(one);
    let isSaid = false, why = null;
    for (const rev of [...halves.get(key)?.revs ?? []]) {
      const answer = await during(restore(one, rev));
      if (answer.refused || answer.draft) { why ??= answer.refused?.text ?? t('made.draft.notBack'); continue; }
      isWhole(one, rev);
      isSaid = tellRest(one, answer) || isSaid;
    }
    const its = halves.get(key);
    ctx.forget(one);
    ctx.deletedChanged?.();
    if (its) { its.why = why; ctx.fail(one, null, why); } else if (!isSaid) undo.say(t('undone'));
    redraw();
    ctx.focus(...(its ? [called(one, 'again')] : []), ...ctx.wayTo(one));
  });

  // ---------- discarding ----------
  // isNew: it was never used, so with its unfinished changes all of it goes.
  const discard = once(async (one, isNew, byKey) => {
    const from = called(one, 'discard'), back = () => things.undoDiscard(one.for, one.id), isAway = () => { const is = ctx.find(one); return isNew ? !is : !!is && !is.draft; };
    async function letGo() {
      const answer = await during(things.discard(one.for, one.id));
      if (answer.refused) return answer;
      ctx.deletedChanged?.();
      leaves(one, from, isNew ? t('made.discarded', { name: one.name }) : t('made.changesDiscarded'), back, isAway);
      return answer;
    }
    const { refused } = await letGo();
    if (refused?.code === 'gone' && isNew) { goes(one, 'discard', refused.text); return; }
    if (refused) { ctx.fail(one, refused.text, refused.text); return; }
    did(one, t('made.discardOne', { name: one.name }), isAway, () => bringBack(one, from, back, isAway), letGo);
    afterwards(one, byKey);
  });

  const awayOf = id => [...gone.values()].flatMap(one => {
    const offer = one.for === id ? undo.offered(one.from) : null;
    return offer && one.isAway() ? [{ one, from: one.from, undo: offer.does ? { focus: offer.key, does: offer.does } : null, isThere: !!ctx.find(one) }] : [];   // (else it came back some other way)
  });
  const halvesOf = id => [...halves.values()].filter(one => one.for === id && ctx.isKept(one));

  return {
    once, remove, removeForGood, draftBack, discard,
    // Those of a companion that are gone, for as long as there is an Undo or something to say: [{ one, from, undo: { focus, does } or null, isThere }].
    // isThere: something of it is here all the same.
    away: id => awayOf(id),
    // Of one that is here without its unfinished changes: { why }, else null. halves(id): those of a companion.
    half: one => halves.get(keyOf(one)) ?? null,
    halves: id => halvesOf(id),
    // The companions with something in one of these.
    whose: () => [...gone.values(), ...halves.values()].map(one => one.for),
    // The same for a page that has a place for each of them, as lines (note in menu/parts.js), each with its `one`: what is said of those that
    // are here, though something of them is gone or didn't come back.
    lines: id => [...awayOf(id).filter(({ isThere }) => isThere).map(({ one, undo: back }) => ({ one, key: `away ${keyOf(one)}`, bold: one.text.includes(one.name) ? null : one.name, text: one.text, buttons: back ? [{ ...back, text: t('undo'), sign: 'undo', kind: 'undo' }] : [] })),
      ...halvesOf(id).map(one => ({ one, key: `half ${keyOf(one)}`, bold: ctx.find(one).name, text: one.why ?? t('made.draft.notBack'), buttons: [{ focus: called(one, 'again'), text: t('tryAgain'), does: () => draftBack(one) }] }))],
    // It's opened: there is no Undo for what it was before.
    opened(one) { for (const does of ['discard', 'delete']) undo.drop(called(one, does)); },
    // It came back by its row in "Recently deleted" (made-deleted.js), with that answer. one: under the id it has now. Gives whether there
    // was something to say about it.
    returned(row, one, answer) {
      undo.drop(called(row, row.rev === null ? 'discard' : 'delete'));
      if (answer.draft) {
        if (row.rev !== null) isHalf(one, row.rev);
        ctx.notBack(one);
      } else {
        ctx.forget(row);
        if (row.rev === null) halves.delete(keyOf(row)); else for (const rev of [undefined, row.rev]) isWhole(row, rev);
      }
      return tellRest(one, answer) || !!answer.draft;
    },
  };
}
