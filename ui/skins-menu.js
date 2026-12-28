// A person's own skins for a companion, on its page (looks.js and menu/pages/looks-yours.js, with the host's `drawing.skins`): the way to a
// new one, the ones there are, which one is worn, and what becomes of one that is colored, changed, deleted or brought back. The host brings this file, the
// skins (maker/own-skins.js) and the editor (maker/editor/skin-editor.js); nothing here imports from maker/, and nothing else in the
// menu imports this.
//
// Which skins there are is asked of `skins.list` each time something is drawn: here is only what was just done to one of them, or what
// went wrong. The editor's place, and what holds from opening it until it's left, is in visits.js, together with that of a companion;
// what holds for one that is deleted or discarded until it's back, in taken-away.js, together with that of an animation.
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
import { createOwnName } from './own-name.js';
import { fitScale, lazyPicture, picture, sprites } from './portrait.js';
import { createTakenAway } from './taken-away.js';

const LINE = { w: 48, h: 44 };                                 // a picture in a line

// ctx: { skins (maker/own-skins.js), open(root, options) (maker/editor/skin-editor.js: createSkinEditor), check (maker/stage-check.js),
//   visits (the menu's one, from drawing.js), made, runtime, undo (undo.js), redraw(), focus(key, …) and deletedChanged() as in
//   drawing.js, show(id, 'skin') opens a companion's page at its skins, sees(id) whether those can be seen now, did(change) as in made.js,
//   download(text, file) gives a file away where the host saves none }.
export function createSkinsMenu(ctx) {
  const { skins, visits, made, runtime, undo, redraw } = ctx, { during, tell } = visits, { all } = runtime.inspect;
  const keyOf = one => `${one.for}:${one.id}`;
  const failed = new Map();                  // key -> what didn't work, said in its line
  const asked = new Map();                   // key -> { was, why }: whether it may be deleted for good. was: what there was of it then (asItIs). why: said before the question, or null
  const places = new Map();                  // key -> its place among the lines: the order they came in
  const names = new Map();                   // a companion's id -> its name, also when it isn't there any more

  // ---------- which ones there are ----------
  const itsName = id => { if (all[id]) names.set(id, companionName(all[id].design)); return names.get(id) ?? t('made.myDrawing'); };
  function find(one) {
    const { skins: kept, drafts, missing } = skins.list(one.for), is = kept.find(({ id }) => id === one.id) ?? drafts.find(({ id }) => id === one.id) ?? (!hasPage(one.for) && skins.draftsOf?.(one.for).find(({ id }) => id === one.id));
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
      ctx.show(v.for, 'skin');
      undo.say(t(v.isWorn ? 'made.skin.wears' : 'made.skin.saved', { name: itsName(v.for), skin: find(v)?.name ?? nameOf(v) }));
      focusOn(v);
    },
    back(v) { redraw(); focusOn(v, v.from); },
    lost(v, { why, refused }) {
      if (refused?.code === 'gone') return t('made.skin.lost', { name: itsName(v.for), skin: nameOf(v) });
      if (why === 'colors') return t('made.skin.lostColors', { skin: nameOf(v) });
      return refused ? `${nameOf(v)}: ${refused.text}` : null;
    },
  });
  // To its tile, or to its line when it has none.
  const waysTo = one => [`own:${one.id}`, ...['continue', 'change', 'delete'].map(what => `skin:${what}:${keyOf(one)}`), 'skins:make'];
  const focusOn = (one, ...first) => ctx.focus(...first, ...waysTo(one));

  let opening = null;                        // { key, turn }: a second press on the same button asks for nothing
  // key: of what opened it. how: as `skins.open` has it.
  async function open(one, key, ...how) {
    if (opening?.key === key && opening.turn === visits.turn) return;
    const asking = mine.find(one, () => during(skins.open(one.for, ...how))), now = opening = { key, turn: visits.turn };
    const found = await asking;
    if (opening === now) opening = null;
    if (!found) return;
    const { editor, id } = found, its = { for: one.for, id }, whose = itsName(one.for);   // (from here on it's known, also when the companion goes)
    if (one.id) away.opened(its);
    forget(its);
    mine.begin({ ...its, from: key, opensWith: editor, isWorn: false,
      label: one.id ? t('made.coloring', { name: editor.name || t('made.mySkin') }) : t('editor.skin.title', { name: whose }) });
  }
  // A new one asks nothing: it begins with the design's own skin that is on, or with the plain colors.
  // key: of what opened it.
  function make(me, key = 'skins:make') {
    const { design } = me, { skin } = wornOf(me), isItsOwn = !!design.skins?.[skin] && !SKINS[skin] && !isOwnSkin(skin);
    return open({ for: design.id, id: null, name: itsName(design.id) }, key, ...isItsOwn ? [{ from: skin }] : []);
  }

  // ---------- what is done to one ----------
  // Of two that are clicked one after the other the last one counts, so only the same one twice is one click.
  const wearing = new Map();                 // a companion's id -> { id, was }: the skin that was clicked last, and the one before, until that is saved or something else is chosen
  const isIn = one => wearing.get(one.for)?.id === one.id, chosenFor = id => runtime.getCompanion(id).skin;
  async function wear(one) {
    if (isIn(one)) return;
    const was = wearing.get(one.for)?.was ?? chosenFor(one.for);
    const wasOff = !fits(one.for, was);      // (it was chosen, and its file isn't there: chosen again is all it can be)
    wearing.set(one.for, { id: one.id, was });
    left();
    const saving = during(skins.wear(one.for, one.id));
    ctx.did?.(saving.then(({ refused, worn }) => !refused && worn && was !== one.id && {
      name: t('frame.of', { name: itsName(one.for), what: nameOf(one) }), back: () => (wasOff ? runtime.setCompanion(one.for, { skin: was }) : putOn(one.for, was)), again: () => putOn(one.for, one.id),
      keys: [`${one.for} skin`], matches: isBack => chosenFor(one.for) === (isBack ? was : one.id),
      untouched: isBack => hasPage(one.for) && (isBack ? isThere(one.for, one.id) : wasOff || isThere(one.for, was)) }));
    const { refused } = await saving;
    if (isIn(one)) wearing.delete(one.for);
    if (refused) tell(`${nameOf(one)}: ${refused.text}`);
  }
  // Any skin, theirs or one of its design's.
  const isThere = (id, skin) => !isOwnSkin(skin) || !!find({ for: id, id: skin });
  const fits = (id, skin) => !isOwnSkin(skin) || skins.list(id).skins.some(one => one.id === skin && one.look?.what !== 'another');
  const putOn = (id, skin) => (isOwnSkin(skin) ? during(skins.wear(id, skin)) : runtime.setCompanion(id, { skin }));
  // Why something didn't work stands in its line, or above the menu when nobody sees that: another one was put on meanwhile, or another
  // page is open.
  const hasLine = one => ctx.sees(one.for) && lineOf(all[one.for], one.id);
  function forget(one) { failed.delete(keyOf(one)); asked.delete(keyOf(one)); }
  // text: what its line says, null for nothing new. says: all of it, for whoever doesn't see the line.
  function fail(one, text, says = text) {
    if (hasLine(one)) { if (text !== null) failed.set(keyOf(one), text); undo.say(says); } else tell(`${one.name}: ${says}`);
    redraw();
  }
  const away = createTakenAway({ button: 'skin', key: keyOf, things: skins, visits, undo, redraw, focus: ctx.focus, deletedChanged: () => ctx.deletedChanged?.(), sees: ctx.sees, did: ctx.did, find, hasPage, forget, fail,
    isKept: one => skins.list(one.for).skins.some(({ id }) => id === one.id),
    wayTo: one => waysTo(one), afterIt: () => ['skins:make'],
    // (Above the menu, whatever is seen: its line has the button that tries it again.)
    notBack: one => tell(`${one.name}: ${t('made.draft.notBack')}`),
    // There is no room for one more among the deleted ones: its line asks whether it may go for good.
    asks: (one, { refused }) => refused.code === 'no-undo' && ask(one), asksAgain: (one, why) => ask(one, why) });
  // The question is about what is there now. Gives whether there is a line that can ask it.
  function ask(one, why = null) {
    if (!hasLine(one)) return false;
    const key = keyOf(one), was = skins.asItIs(one.for, one.id);
    failed.delete(key);
    asked.set(key, { was, why });
    undo.say(askedAbout(key, nameOf({ for: one.for, id: one.id })));
    redraw();
    ctx.focus(`skin:cancel:${key}`);
    return true;
  }
  const askedAbout = (key, name) => [asked.get(key).why, t('made.skin.forGood.ask', { name })].filter(Boolean).join(' ');
  const { remove, discard, draftBack } = away;
  const { rename, save } = createOwnName({ things: skins, during, once: away.once, find, hasPage, forget, fail, did: ctx.did, redraw, download: ctx.download });
  const removeForGood = away.once(async one => {
    const key = keyOf(one), its = asked.get(key), isGone = await away.removeForGood(one, its?.was);
    if (asked.has(key) && asked.get(key) !== its) return;      // (it has changed, and that asks again)
    asked.delete(key);
    if (!isGone) focusOn(one, `skin:delete:${key}`);
  });
  function cancel(one) {
    asked.delete(keyOf(one));
    redraw();
    ctx.focus(`skin:delete:${keyOf(one)}`);
  }

  // ---------- what its page shows ----------
  // The lines there are now: of the one that is on, of those that can't be put on, of those that aren't back as they were, and of those
  // that were just deleted or discarded. kind: "on", "another", "half", "new" or "gone".
  function linesOf(me) {
    const whose = me.design.id, { skin: worn } = wornOf(me), { skins: kept, drafts, missing } = skins.list(whose);
    const of = (kind, one) => ({ ...one, kind, for: whose, name: nameIn(one, missing) });
    const kindOf = one => (one.look?.what === 'another' ? 'another' : one.id === worn ? 'on' : away.half({ for: whose, id: one.id }) ? 'half' : null);
    const lines = [...kept.flatMap(one => (kindOf(one) ? [of(kindOf(one), one)] : [])), ...drafts.map(one => of('new', one))];
    for (const { one, from, undo: back } of away.away(whose)) lines.push({ ...one, was: one.kind, kind: 'gone', from, back });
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
  //   key, name       its own, and the name of the one it is about
  //   text            all that it says, for one that is gone (from: whose Undo that is, undo.js) or that asks something (asks)
  //   says            else what stands under its name, a list of texts
  //   isNew, picture  one that was never used has no tile, so its picture is here (an element, or null when it doesn't fit)
  //   buttons         as in dom.js: buttonOf
  function lineAbout(me, one, isOff) {
    const key = keyOf(one), { name } = one, line = { key, name, says: [], buttons: [] };
    if (one.kind === 'gone') return { ...line, key: `gone ${key}`, from: one.from, text: one.text, buttons: one.back ? [{ ...one.back, text: t('undo'), sign: 'undo', kind: 'undo' }] : [] };
    if (asked.has(key)) return { ...line, asks: true, text: askedAbout(key, name), buttons: [button(one, 'forgood', 'made.skin.forGood.yes', null, () => removeForGood(one)), button(one, 'cancel', 'made.take.cancel', null, () => cancel(one), 'quiet')] };
    const isNew = one.kind === 'new', half = isNew ? null : away.half(one), says = [], does = [half ? button(one, 'again', 'tryAgain', null, () => draftBack(one)) : null];
    const no = [failed.get(key), half && (half.why ?? t('made.draft.notBack'))].filter(Boolean).join(' ');
    if (isNew) {
      says.push(one.locked ? t('made.draft.no.locked') : t('made.unfinished'));
      if (!one.locked) does.push(isOff ? null : goOn(one), letGo(one));
    } else {
      if (one.kind === 'another') says.push(t(made.isMade(one.for) ? 'made.skin.no.anotherOfTheirs' : 'made.skin.no.another', { name: itsName(one.for) }));
      if (one.locked && !isOff) says.push(t('made.draft.no.locked')); else if (one.draft) says.push(t('made.unfinishedChanges'));
      if (!isOff) does.push(one.locked ? null : change(one), one.draft && !one.locked ? letGo(one) : null, drop(one));
    }
    if (no) says.push(no);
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
      lines: lines.filter(one => !(isOff && one.kind === 'on' && !failed.has(keyOf(one)) && !away.half(one))).map(one => lineAbout(me, one, isOff)) };   // (nothing can be done there to the one that is on)
  }

  // Everything there is, for the page that has it all in one list (menu/pages/make-yours.js), companion by companion: [{ for, rows, lines }].
  //   lines    as `lines` in taken-away.js
  //   rows     { kind, id, for, name, isNew, isUnfinished, focus, locked, look, picture, does }. isNew: it was never used. locked: why it can't be opened
  //            here, or null. look, picture: how the companion looks in it, by its key or as an element
  //            does: { open(key), rename(text), save(say), discard(byKey), remove(byKey) }: those that aren't there it doesn't have
  //            and in the place of one that is gone { kind, id, for, name, gone: { text, undo } }, undo: { focus, does } or null
  function theirs() {
    const unfinished = (skins.unfinished?.() ?? []).filter(one => one.kind === 'companion-skin' && one.for).map(one => one.for);
    return [...new Set([...skins.whose(), ...away.whose(), ...unfinished])].map(whose => {
      const here = hasPage(whose), isOff = isLocked(whose), design = all[whose]?.design;
      const { skins: kept, drafts, missing } = here ? skins.list(whose) : { skins: [], drafts: skins.draftsOf?.(whose) ?? [] };
      function row(is, isNew) {
        const one = { ...is, for: whose, name: nameIn(is, missing) }, isFixed = isOff || is.locked;
        if (!here) {
          const why = t(is.locked ? 'made.draft.no.locked' : 'made.no.companion');
          return { ...one, kind: 'skin', isNew, isUnfinished: true, noPage: true, locked: why, says: why, focus: `skin:missing:${keyOf(one)}`,
            does: is.locked ? {} : { discard: byKey => discard(one, true, byKey) } };
        }
        return { kind: 'skin', id: is.id, for: whose, name: one.name, isNew, isUnfinished: isNew || !!is.draft, locked: isOff ? t('made.no.newer') : is.locked ? t('made.draft.no.locked') : null,
          canSave: !isNew && skins.canSave(whose, is.id), focus: `skin:${isNew ? 'continue' : 'change'}:${keyOf(one)}`, look: isNew ? null : is.id, picture: isNew ? size => drawn(design, is.skin, size) : null,
          does: { open: key => open(one, key, { skin: is.id }), ...(!isFixed && { rename: text => rename(one, text) }), ...((isNew || is.draft) && !isFixed && { discard: byKey => discard(one, isNew, byKey) }),
            ...(!isNew && { save: say => save(one, say), ...(!isOff && { remove: byKey => remove(one, byKey) }) }) } };
      }
      return { for: whose, lines: away.lines(whose), rows: [...kept.map(one => row(one, false)), ...drafts.map(one => row(one, true)),
        ...away.away(whose).filter(({ isThere }) => !isThere).map(({ one, undo: back }) => ({ kind: 'skin', id: one.id, for: whose, name: one.name, gone: { text: one.text, undo: back } }))] };
    }).filter(one => one.rows.length || one.lines.length);
  }
  // A new one for a companion, from elsewhere: { full, make(key) } as in `about`, or null for one that can have none.
  const begins = id => (hasPage(id) ? { full: isLocked(id) ? t('made.no.newer') : skins.noMore(id)?.text ?? null, make: key => make(all[id], key) } : null);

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
    if (!answer && visits.isOpen) return;                      // (nothing behind an editor needs drawing)
    if (!mine.heard({ ...answer, for: whose })) redraw();
  });
  // Another page is open now, or another skin was clicked: what was said is over. (Unfinished changes that aren't back still aren't.)
  function left() {
    failed.clear();
    asked.clear();
  }
  let isHere = true;
  skins.ready.then(() => { if (isHere) redraw(); });
  return {
    row, about, theirs, begins,
    // Whether one of its skins isn't finished, or was never used: the file of a companion somebody made has them as they were used last (maker/skins-in-drawing.js).
    hasUnfinished(id) { const { skins: kept, drafts } = skins.list(id); return !!drafts.length || kept.some(one => one.draft); },
    // For "Recently deleted" (made-deleted.js). Whether this one could be seen again: its companion can be deleted itself.
    canShow: row => hasPage(row.for),
    pictureOf: (row, size) => drawn(all[row.for]?.design, row.source && skins.counts(row.for, row.source.skin), size),
    // One of its rows is back: on to its companion's page, or only the words when somebody is elsewhere by now.
    isBack(row, back, isHere = true) {
      const one = { for: row.for, id: back.id ?? row.id, name: row.name || t('made.mySkin') }, isThere = hasPage(row.for);
      if (isHere && isThere) ctx.show(row.for, 'skin');
      const isSaid = away.returned(row, one, back);
      if (!isThere) return isSaid;
      if (!isSaid) (isHere ? undo.say : tell)(t('made.isBack', { name: one.name }));
      if (isHere) focusOn(one);
      return true;
    },
    left,
    destroy() { isHere = false; off(); },
  };
}
