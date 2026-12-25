// A person's own skins for a companion, on its page (looks.js and menu/pages/looks-yours.js, with the host's `drawing.skins`): the way to a
// new one, the ones there are, which one is worn, and what becomes of one that is colored, changed, deleted or brought back. The host brings this file, the
// skins (maker/own-skins.js) and the editor (maker/editor/skin-editor.js); nothing here imports from maker/, and nothing else in the
// menu imports this.
//
// Which skins there are is asked of `skins.list` each time something is drawn: here is only what was just done to one of them, or what
// went wrong. The editor's place, and what holds from opening it until it's left, is in visits.js, together with that of a companion.
//
// A skin is one of a companion: { for, id }, as everywhere in maker/. The keys of its buttons (data-focus) have both: "bit:my-…". Its
// tile has only its id (own:my-…), as those of the design's own skins on that page do.
//
// Known limits:
//   - A new skin can't be started from one of one's own: it begins with the plain colors then. (From one of the design's own it can.)
//   - There can be 50 unfinished ones, over all companions and their skins. The page shows only those of its companion.
//   - Which poses want a look, because the companion was drawn anew, says only the editor.
//   - "Not kept" can stand in the editor's bar though it's kept by then, until the next step or until somebody leaves: when "Use it"
//     kept only the draft of a companion that was deleted and brought back in another window. The other way round, over 64 colors in
//     such a companion, it can go from the bar; leaving and closing still say it.
//   - "Continue" does nothing while something from "Recently deleted" is still being brought back.
//   - When unfinished changes that were discarded earlier are brought back from "Recently deleted", the Undo for newer ones goes from the
//     line. Those can be brought back from there, too.
import { SKINS, lookFor } from '../engine/skins.js';
import { isOwnSkin, wornOf } from '../engine/settings.js';
import { effective } from '../runtime/own.js';
import { t } from './strings.js';
import { companionName } from './content.js';
import { buttonOf, h, icon, oneStop } from './dom.js';
import { fitScale, lazyPicture, picture, sprites } from './portrait.js';

const LINE = { w: 48, h: 44 };                                 // a picture in a line

// ctx: { skins (maker/own-skins.js), open(root, options) (maker/editor/skin-editor.js: createSkinEditor), check (maker/stage-check.js),
//   visits (the menu's one, from drawing.js), made, runtime, undo (undo.js), redraw(), focus(key, …) and deletedChanged() as in
//   drawing.js, show(id) opens a companion's page, sees(id) whether that page can be seen now, did(change) as in made.js }.
export function createSkinsMenu(ctx) {
  const { skins, visits, made, runtime, undo, redraw } = ctx, { during, tell } = visits, { all } = runtime.inspect;
  const keyOf = one => `${one.for}:${one.id}`;
  const failed = new Map();                  // key -> { text, isHalf }: what didn't work, said in its line. isHalf: it's still here, and its unfinished changes aren't
  const asked = new Set();                   // keys: whether it may be deleted for good
  const gone = new Map();                    // key -> { for, id, name, from, text, was, isWhole }: deleted or discarded, while there is an Undo or something to say. was: the kind of
                                             // its line. isWhole: all of it went, not only the unfinished changes
  const places = new Map();                  // key -> its place among the lines: the order they came in
  const names = new Map();                   // a companion's id -> its name, also when it isn't there any more

  // ---------- which ones there are ----------
  const itsName = id => { if (all[id]) names.set(id, companionName(all[id].design)); return names.get(id) ?? t('made.myDrawing'); };
  function find(one) {
    const { skins: kept, drafts, missing } = skins.list(one.for), is = kept.find(({ id }) => id === one.id) ?? drafts.find(({ id }) => id === one.id);
    return is ? { ...is, name: nameIn(is, missing) } : null;
  }
  // (One that was deleted elsewhere while somebody colored it has no name in its draft.)
  const nameIn = ({ id, name }, missing) => name || (missing?.id === id && missing.name) || t('made.mySkin');
  const nameOf = one => one.name || one.last?.name || find(one)?.name || t('made.mySkin');
  // A made companion from a newer version of the app takes no other skin, and none can be taken away from it.
  const isLocked = id => !!made.get?.(id)?.locked;
  const hasPage = id => !!all[id] && skins.canHave(id);

  // ---------- the visit ----------
  // Its own: for, the companion; opensWith, what the editor gets from `skins.open`; isWorn, what "Use it" said last.
  const mine = visits.add({
    what: 'skin',
    open: (v, on) => ctx.open(v.el, { ...v.opensWith, check: ctx.check, ...on }),
    keep: (v, ...step) => skins.keep(v.for, v.id, ...step),
    use: (v, about) => skins.use(v.for, v.id, about),
    unsent: () => skins.unsent(),
    isAbout: (v, one) => v.for === one.for && v.id === one.id,
    nameOf,
    companion: v => v.for,
    through: (v, { worn }) => { v.isWorn = worn; },
    since: v => t(v.isWorn && runtime.getOptions().companions.includes(v.for) ? 'made.sinceOn' : 'made.sinceOff'),
    used(v) {
      ctx.show(v.for);
      undo.say(t(v.isWorn ? 'made.skin.wears' : 'made.skin.saved', { name: itsName(v.for), skin: find(v)?.name ?? nameOf(v) }));
      focusOn(v);
    },
    back(v) { redraw(); focusOn(v, v.from); },
    // (Without its companion nothing at all is kept, however many colors there are.)
    lost(v, { why, refused }) {
      if (refused?.code === 'gone') return t('made.skin.lost', { name: itsName(v.for), skin: nameOf(v) });
      if (why === 'colors') return t('made.skin.lostColors', { skin: nameOf(v) });
      return refused ? `${nameOf(v)}: ${refused.text}` : null;
    },
  });
  // To its tile, or to its line when it has none.
  const focusOn = (one, ...first) => ctx.focus(...first, `own:${one.id}`, ...['continue', 'change', 'delete'].map(what => `skin:${what}:${keyOf(one)}`), 'skins:make');

  let opening = null;                        // { key, turn }: a second press on the same button asks for nothing
  // key: of what opened it. how: as `skins.open` has it.
  async function open(one, key, ...how) {
    if (opening?.key === key && opening.turn === visits.turn) return;
    const asking = mine.find(one, () => during(skins.open(one.for, ...how))), now = opening = { key, turn: visits.turn };
    const found = await asking;
    if (opening === now) opening = null;
    if (!found) return;
    const { editor, id } = found, its = { for: one.for, id }, whose = itsName(one.for);   // (from here on it's known, also when the companion goes)
    if (one.id) for (const does of ['discard', 'delete']) undo.drop(`skin:${does}:${keyOf(its)}`);
    failed.delete(keyOf(its));
    asked.delete(keyOf(its));
    mine.begin({ ...its, from: key, opensWith: editor, isWorn: false,
      label: one.id ? t('made.coloring', { name: editor.name || t('made.mySkin') }) : t('editor.skin.title', { name: whose }) });
  }
  // A new one asks nothing: it begins with the design's own skin that is on, or with the plain colors.
  function make(me) {
    const { design } = me, { skin } = wornOf(me), isItsOwn = !!design.skins?.[skin] && !SKINS[skin] && !isOwnSkin(skin);
    return open({ for: design.id, id: null, name: itsName(design.id) }, 'skins:make', ...isItsOwn ? [{ from: skin }] : []);
  }

  // ---------- what is done to one ----------
  const busy = new Set();                    // keys: a second press meanwhile asks for nothing
  const once = does => async (one, ...how) => {
    const key = keyOf(one);
    if (busy.has(key)) return;
    busy.add(key);
    try { await does(one, ...how); } finally { busy.delete(key); }
  };
  // Of two that are clicked one after the other the last one counts, so only the same one twice is one click.
  const wearing = new Map();                 // a companion's id -> { id, was }: the skin that was clicked last, and the one before, until that is saved or something else is chosen
  const isIn = one => wearing.get(one.for)?.id === one.id, chosenFor = id => runtime.getCompanion(id).skin;
  async function wear(one) {
    if (isIn(one)) return;
    const was = wearing.get(one.for)?.was ?? chosenFor(one.for);
    wearing.set(one.for, { id: one.id, was });
    left();
    const { refused, worn } = await during(skins.wear(one.for, one.id));
    if (isIn(one)) wearing.delete(one.for);
    if (refused) tell(`${nameOf(one)}: ${refused.text}`);
    else if (worn && was !== one.id) ctx.did?.({ name: t('frame.of', { name: itsName(one.for), what: nameOf(one) }), back: () => putOn(one.for, was), again: () => putOn(one.for, one.id),
      untouched: isBack => hasPage(one.for) && chosenFor(one.for) === (isBack ? was : one.id) && isThere(one.for, isBack ? one.id : was) });
  }
  // Any skin, theirs or one of its design's.
  const isThere = (id, skin) => !isOwnSkin(skin) || !!find({ for: id, id: skin });
  const putOn = (id, skin) => (isOwnSkin(skin) ? during(skins.wear(id, skin)) : runtime.setCompanion(id, { skin }));
  // Why something didn't work stands in its line, or above the menu when nobody sees that: another one was put on meanwhile, or another
  // page is open.
  const hasLine = one => ctx.sees(one.for) && lineOf(all[one.for], one.id);
  function fail(one, text, isHalf = false) {
    const has = hasLine(one);
    if (has || isHalf) { failed.set(keyOf(one), { text, isHalf }); undo.say(text); }
    if (!has) tell(`${one.name}: ${text}`);
    redraw();
  }
  // What stands in the place of one that is gone: with an Undo, or only the words.
  function leaves(one, from, text, back) {
    const key = keyOf(one);
    failed.delete(key);
    asked.delete(key);
    gone.set(key, { ...one, from, text, was: one.kind, isWhole: one.kind === 'new' || from.startsWith('skin:delete') });
    undo.offer(from, text, back && (async () => (await bringBack(one, from, back)) === 'back'), { key: `skin:undo:${key}` });
  }
  // false: it isn't back. 'said': it is, and there was something to say about it.
  async function bringBack(one, from, back) {
    const key = keyOf(one), answer = await during(back());
    if (answer.refused && !answer.id) {
      const { code, text } = answer.refused;
      if (code === 'gone') { gone.delete(key); tell(`${one.name}: ${text}`); ctx.focus('skins:make'); } else {
        leaves(one, from, text, back);
        if (!ctx.sees(one.for)) tell(`${one.name}: ${text}`);
        ctx.focus(`skin:undo:${key}`);
      }
      return false;
    }
    gone.delete(key);
    ctx.deletedChanged?.();
    const isSaid = tellRest(one, answer);
    redraw();
    focusOn({ for: one.for, id: answer.id });
    return isSaid ? 'said' : 'back';
  }
  // One that is gone can be brought back from the menu's own Undo, too (did), for as long as nobody brought it back or lost it since:
  // isAway() says whether what was taken away still is. again(): takes it away once more.
  function did(one, name, isAway, back, again) {
    ctx.did?.({ name, back, again, untouched: isBack => hasPage(one.for) && (isBack ? !!find(one) && !isAway() : gone.has(keyOf(one)) && isAway()) });
  }
  // What didn't come back as it was. Gives whether there was something of that to say.
  function tellRest(one, { draft, beside, became, text, refused }) {
    const words = [draft && t('made.draft.notBack'), beside?.text, became === 'as-new' && text, refused?.text].filter(Boolean);
    for (const said of words) tell(`${one.name}: ${said}`);
    return words.length > 0;
  }
  const afterwards = (one, byKey) => { if (byKey) ctx.focus(`skin:undo:${keyOf(one)}`, 'skins:make'); else ctx.focus('skins:make'); };
  // It's gone, and there is no Undo. why: it was gone already.
  function goes(one, does, why = null) {
    const words = why ? `${one.name}: ${why}` : t('made.deleted', { name: one.name });
    leaves(one, `skin:${does}:${keyOf(one)}`, words, null);
    if (why && !ctx.sees(one.for)) tell(words);
    redraw();
    ctx.focus('skins:make');
  }

  // Why it couldn't be deleted. Its unfinished changes go first, so it can be here without them then (draft). The next answer says
  // nothing of those any more, and they're missing all the same.
  function whyNot(one, { refused, draft }) {
    const isHalf = !!draft || !!failed.get(keyOf(one))?.isHalf;
    return { isHalf, text: isHalf ? `${refused.text} ${t('made.draft.notBack')}` : refused.text };
  }
  // Takes it away, with the Undo in its place. The answer has `back`, which brings back just that one.
  async function takeAway(one) {
    const answer = await during(skins.remove(one.for, one.id)), key = keyOf(one), from = `skin:delete:${key}`, back = () => skins.restore(one.for, one.id, answer.rev);
    if (answer.refused) return answer;
    undo.drop(`skin:discard:${key}`);        // (what comes back with this one is what it had last)
    ctx.deletedChanged?.();
    leaves(one, from, t('made.deleted', { name: one.name }), back);
    return { ...answer, back: () => bringBack(one, from, back) };
  }
  const remove = once(async (one, byKey) => {
    const key = keyOf(one), answer = await takeAway(one), { refused } = answer, no = refused && whyNot(one, answer);
    if (refused?.code === 'no-undo' && hasLine(one)) {
      asked.add(key);
      if (no.isHalf) failed.set(key, { text: t('made.draft.notBack'), isHalf: true }); else failed.delete(key);
      undo.say(t('made.skin.forGood.ask', { name: one.name }));
      redraw();
      ctx.focus(`skin:cancel:${key}`);
      return;
    }
    if (refused?.code === 'gone') { goes(one, 'delete', no.text); return; }
    if (refused) { fail(one, no.text, no.isHalf); return; }
    let { back } = answer;
    did(one, t('frame.delete', { name: one.name }), () => !find(one), () => back(), async () => { const next = await takeAway(one); if (next.back) ({ back } = next); return next; });
    afterwards(one, byKey);
  });
  const removeForGood = once(async one => {
    const answer = await during(skins.removeForGood(one.for, one.id)), { refused } = answer, no = refused && whyNot(one, answer);
    asked.delete(keyOf(one));
    if (refused && refused.code !== 'gone') { fail(one, no.text, no.isHalf); focusOn(one, `skin:delete:${keyOf(one)}`); return; }
    ctx.deletedChanged?.();                  // (what was unfinished of it is there all the same)
    goes(one, 'delete', no?.text);
  });
  function cancel(one) {
    asked.delete(keyOf(one));
    redraw();
    ctx.focus(`skin:delete:${keyOf(one)}`);
  }
  // One that couldn't be deleted has lost its unfinished changes: only those are asked for.
  const draftBack = once(async one => {
    const answer = await during(skins.restore(one.for, one.id)), text = answer.refused?.text ?? (answer.draft ? t('made.draft.notBack') : null);
    if (text) { fail(one, text, true); ctx.focus(`skin:again:${keyOf(one)}`); return; }
    failed.delete(keyOf(one));
    ctx.deletedChanged?.();
    if (!tellRest(one, answer)) undo.say(t('undone'));
    redraw();
    focusOn(one, `skin:change:${keyOf(one)}`);
  });
  const discard = once(async (one, isNew, byKey) => {
    const from = `skin:discard:${keyOf(one)}`, back = () => skins.undoDiscard(one.for, one.id);
    async function letGo() {
      const answer = await during(skins.discard(one.for, one.id));
      if (answer.refused) return answer;
      ctx.deletedChanged?.();
      leaves(one, from, isNew ? t('made.discarded', { name: one.name }) : t('made.changesDiscarded'), back);
      return answer;
    }
    const { refused } = await letGo();
    if (refused?.code === 'gone' && isNew) { goes(one, 'discard', refused.text); return; }
    if (refused) { fail(one, refused.text); return; }
    did(one, t('made.discardOne', { name: one.name }), () => { const is = find(one); return isNew ? !is : !!is && !is.draft; }, () => bringBack(one, from, back), letGo);
    afterwards(one, byKey);
  });

  // ---------- what its page shows ----------
  // The lines there are now: of the one that is on, of those that can't be put on, and of those that were just deleted or discarded.
  // kind: "on", "another", "new" or "gone".
  function linesOf(me) {
    const whose = me.design.id, { skin: worn } = wornOf(me), { skins: kept, drafts, missing } = skins.list(whose);
    const of = (kind, one) => ({ ...one, kind, for: whose, name: nameIn(one, missing) });
    const lines = [...kept.flatMap(one => (one.look?.what === 'another' ? [of('another', one)] : one.id === worn ? [of('on', one)] : [])), ...drafts.map(one => of('new', one))];
    for (const one of gone.values()) {
      const offered = one.for === whose ? undo.offered(one.from) : null, is = kept.find(({ id }) => id === one.id) ?? drafts.find(({ id }) => id === one.id);
      if (offered && !(is && (one.isWhole || is.draft))) lines.push({ ...one, kind: 'gone', offered });   // (else it came back some other way)
    }
    for (const line of lines) if (!places.has(keyOf(line))) places.set(keyOf(line), places.size);
    const rank = line => ((line.was ?? line.kind) === 'on' ? 0 : 1);
    return { kept: kept.filter(one => one.look?.what !== 'another'), worn, lines: lines.sort((a, b) => rank(a) - rank(b) || places.get(keyOf(a)) - places.get(keyOf(b))) };
  }
  const lineOf = (me, id) => !!me && linesOf(me).lines.some(line => line.id === id && line.kind !== 'gone');

  const button = (one, does, words, label, press, kind = '') => ({ focus: `skin:${does}:${keyOf(one)}`, text: t(words), label: label && t(label, { name: one.name }), sign: ['change', 'continue'].includes(does) ? 'change' : null, kind, does: press });
  const change = one => button(one, 'change', 'editor.own.change', 'editor.own.changeOne', () => open(one, `skin:change:${keyOf(one)}`, { skin: one.id }));
  const goOn = one => button(one, 'continue', 'made.continue', 'made.continueWith', () => open(one, `skin:continue:${keyOf(one)}`, { skin: one.id }));
  const drop = one => button(one, 'delete', 'editor.own.delete', 'editor.own.deleteOne', byKey => remove(one, byKey), 'quiet');
  const letGo = one => button(one, 'discard', 'made.discard', 'made.discardOne', byKey => discard(one, one.kind === 'new', byKey), 'quiet');

  // What a line says and what can be done there, as plain data:
  //   key, name       of the one it is about
  //   text            all that it says, for one that is gone (from: whose Undo that is, undo.js) or that asks something (asks)
  //   says            else what stands under its name, a list of texts
  //   isNew, picture  one that was never used has no tile, so its picture is here (an element, or null when it doesn't fit)
  //   buttons         as in dom.js: buttonOf
  function lineAbout(me, one, isOff) {
    const key = keyOf(one), { name } = one, line = { key, name, says: [], buttons: [] };
    if (one.kind === 'gone') {
      const { key: focus, does } = one.offered;
      return { ...line, from: one.from, text: one.text, buttons: does ? [{ focus, text: t('undo'), sign: 'undo', kind: 'undo', does }] : [] };
    }
    if (asked.has(key)) return { ...line, asks: true, text: t('made.skin.forGood.ask', { name }), buttons: [button(one, 'forgood', 'made.skin.forGood.yes', null, () => removeForGood(one)), button(one, 'cancel', 'made.take.cancel', null, () => cancel(one), 'quiet')] };
    const no = failed.get(key), again = no?.isHalf ? button(one, 'again', 'tryAgain', null, () => draftBack(one)) : null, says = [], does = [again], isNew = one.kind === 'new';
    if (isNew) {
      says.push(one.locked ? t('made.draft.no.locked') : t('made.unfinished'));
      if (!one.locked) does.push(isOff ? null : goOn(one), letGo(one));
    } else {
      if (one.kind === 'another') says.push(t(made.isMade(one.for) ? 'made.skin.no.anotherOfTheirs' : 'made.skin.no.another', { name: itsName(one.for) }));
      if (one.locked && !isOff) says.push(t('made.draft.no.locked')); else if (one.draft) says.push(t('made.unfinishedChanges'));
      if (!isOff) does.push(one.locked ? null : change(one), one.draft && !one.locked ? letGo(one) : null, drop(one));
    }
    if (no) says.push(no.text);
    return { ...line, isNew, picture: isNew ? drawn(me.design, one.skin, LINE) : null, says, buttons: does.filter(Boolean) };
  }
  // All of it for a page that draws itself (menu/pages/looks-yours.js), or null for a companion that can have none:
  //   skins    [{ id, name, isOn, mark, wear() }]. mark: it has unfinished changes, in words
  //   lines    see above
  //   make()   opens a new one. full: why there can't be one more, or null
  function about(me) {
    const { id } = me.design;
    if (!skins.canHave(id)) return null;
    const { kept, worn, lines } = linesOf(me), isOff = isLocked(id), full = isOff ? t('made.no.newer') : skins.noMore(id)?.text ?? null;
    return { full, make: () => { if (full) undo.say(full); else make(me); },
      skins: kept.map(one => ({ id: one.id, name: one.name, isOn: one.id === worn, mark: one.draft ? t('made.unfinishedChanges') : null, wear: () => wear({ ...one, for: id }) })),
      lines: lines.filter(one => !(isOff && one.kind === 'on' && !failed.has(keyOf(one)))).map(one => lineAbout(me, one, isOff)) };   // (nothing can be done there to the one that is on)
  }

  // ---------- the same as elements, for looks.js ----------
  function line({ name, from, asks, text, says, isNew, picture: its, buttons }) {
    const does = buttons.length ? h('div', { class: 'draft-does' }, buttons.map(buttonOf)) : null;
    if (from) return h('div', { class: 'draft' }, h('p', { class: 'draft-name' }, text), undo.beside(from));
    if (asks) return h('div', { class: 'draft', role: 'group', 'aria-label': name }, h('p', { class: 'draft-name' }, text), does);
    return h('div', { class: 'draft' }, isNew ? h('span', { class: 'draft-pic' }, its) : null, h('div', { class: 'draft-name' }, h('b', { dir: 'auto' }, name), says.map(one => h('small', {}, one))), does);
  }
  function tile({ id, name, isOn, mark, wear: put }, sp, k) {
    return h('button', { type: 'button', class: 'chute' + (isOn ? ' on' : ''), 'aria-pressed': String(isOn), 'data-focus': `own:${id}`, onclick: put }, picture(sp, k),
      h('span', { dir: 'auto' }, name, mark ? h('span', { class: 'stillmark', role: 'img', 'aria-label': mark, title: mark }, icon('change')) : null));
  }
  // The last of what stands in its row "Skin": null for one that can have none.
  function row(me) {
    const { design } = me, its = about(me);
    if (!its) return null;
    const { skins: theirs, lines, full } = its, pictures = sprites(theirs.map(one => [design, lookFor(design, one.id)])), k = theirs.length ? fitScale(pictures, 56, 56, 3) : 1;
    return [
      theirs.length ? oneStop(h('div', { class: 'strip', role: 'group', 'aria-label': t('made.skin.list') }, theirs.map((one, i) => tile(one, pictures[i], k))), '.chute') : null,
      lines.length ? h('div', {}, lines.map(line)) : null,
      h('button', { type: 'button', class: 'btn', 'data-focus': 'skins:make', 'aria-disabled': full ? 'true' : null, title: full, onclick: its.make }, icon('change'), t('made.skin.make')),
      full ? h('p', { class: 'hint' }, full) : null,
    ].filter(Boolean);
  }

  // ---------- pictures ----------
  // The companion in a skin that isn't in its design: one that was never used, or was deleted. None when it doesn't fit any more.
  // (skin -> { design, …size: its canvas }: as long as both are the same its picture is the same element.)
  const drawings = new WeakMap();
  function drawn(design, skin, size) {
    if (!design || !skin) return null;
    if (drawings.get(skin)?.design !== design) drawings.set(skin, { design });
    const its = drawings.get(skin);
    return (its[`${size.w}x${size.h}`] ??= lazyPicture(() => {
      its.worn ??= effective(design, { skins: [skin] }, error => console.error(error));
      return its.worn.gone.length ? { canvas: document.createElement('canvas'), w: 1, h: 1 } : [its.worn.design, lookFor(its.worn.design, skin.id)];
    }, size));
  }

  const off = skins.on((whose, answer) => {
    if (wearing.has(whose) && runtime.getCompanion(whose)?.skin !== wearing.get(whose).id) wearing.delete(whose);
    if (!answer && (visits.isOpen || !all[whose])) return;     // (nothing behind an editor needs drawing, and not every id is a companion's)
    if (!mine.heard({ ...answer, for: whose })) redraw();
  });
  // Another page is open now, or another skin was clicked: what was said is over. (Unfinished changes that aren't back still aren't.)
  function left() {
    for (const [key, { isHalf }] of failed) if (!isHalf) failed.delete(key);
    asked.clear();
  }
  let isHere = true;
  skins.ready.then(() => { if (isHere) redraw(); });
  return {
    row, about,
    // For "Recently deleted" (made-deleted.js). Whether this one could be seen again: its companion can be deleted itself.
    canShow: row => hasPage(row.for),
    pictureOf: (row, size) => drawn(all[row.for]?.design, row.source && skins.counts(row.for, row.source.skin), size),
    // One of its rows is back: on to its companion's page, or only the words when somebody is elsewhere by now.
    isBack(row, back, isHere = true) {
      const one = { for: row.for, id: back.id ?? row.id, name: row.name || t('made.mySkin') }, key = keyOf(row);
      undo.drop(`skin:${row.rev === null ? 'discard' : 'delete'}:${key}`);
      if (!back.draft) failed.delete(key);     // (its unfinished changes couldn't be brought back: now they are)
      if (!hasPage(row.for)) return false;
      if (isHere) ctx.show(row.for);
      if (!tellRest(one, back)) (isHere ? undo.say : tell)(t('made.isBack', { name: one.name }));
      if (isHere) focusOn(one);
      return true;
    },
    left,
    destroy() { isHere = false; off(); },
  };
}
