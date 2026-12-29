// A person's own hats in the menu (menu/pages/looks.js, with the host's `drawing.hats`): the way to a new one, the ones there are, and what
// becomes of one that is drawn, changed, copied, deleted or brought back. As skins-menu.js for skins: the host brings this file, the hats
// (maker/own-hats.js) and the editor (maker/editor/hat-editor.js), the editor's place is in visits.js, and what holds for one that is deleted or
// discarded until it's back in taken-away.js.
//
// There is one list of them, for everybody. So `one` is { for: EVERYONE, id, name } here, whoever wears it, and who can wear it is `whose`. Putting one on is
// a choice like any other hat (menu/changes.js): nothing of that is here. The keys of its buttons (data-focus) are "hats:change:my-…", that of its tile is
// "hat:my-…", as those of our hats.
//
// A known limit: where there is no room for one more under "Recently deleted", a hat isn't deleted, and can't be deleted for good.
import { placeOf } from '../engine/hat-place.js';
import { EVERYONE } from '../engine/made-name.js';
import { OUTFITS, showHat } from '../engine/outfits.js';
import { settingsOf } from '../engine/settings.js';
import { lookFor } from '../engine/skins.js';
import { companionName, hatName } from './content.js';
import { createOwnName } from './own-name.js';
import { lazyPicture } from './portrait.js';
import { t } from './strings.js';
import { createTakenAway } from './taken-away.js';

const LINE = { w: 48, h: 44 };                                 // a picture in a line
// Over whose heads one is seen besides: the one it was for alone, whoever is on the screen, and then these, as many as there is room for.
const OTHERS = ['clawd', 'bit', 'cat', 'ghost', 'robot'], MOST = 5;
const MIRROR = 'panel.hatMirror';                              // whether both halves are colored at once, for the next hat: "true" or "false"

// ctx: { hats (maker/own-hats.js), open(root, options) (maker/editor/hat-editor.js: createHatEditor), check, visits, made, runtime, undo, redraw(),
//   focus(key, …), deletedChanged(), show(id, 'hat'), did(change) and download(text, file) as in skins-menu.js, sees(): whether somebody sees a
//   companion's hats now }.
export function createHatsMenu(ctx) {
  const { hats, visits, runtime, undo, redraw } = ctx, { during, tell } = visits, { all } = runtime.inspect;
  const failed = new Map();                  // id -> what didn't work, said in its line
  const copied = new Set();                  // ids of those that were just copied here: there is a line about them, too
  const places = new Map();                  // id -> its place among the lines: the order they came in

  // ---------- which ones there are ----------
  const canWear = id => !!all[id] && hats.wears(id);
  // Whose head it's shown on: that of the one it's for, else of whoever is there.
  const headFor = (...ids) => [...ids, ...runtime.getOptions().companions, ...OTHERS, ...Object.keys(all)].find(canWear) ?? null;
  const nameIn = ({ id, name }, missing) => name || (missing?.id === id && missing.name) || t('made.myHat');
  function find({ id }) {
    const { hats: kept, drafts, missing } = hats.list(EVERYONE), is = kept.find(one => one.id === id) ?? drafts.find(one => one.id === id);
    return is ? { ...is, for: EVERYONE, whose: is.for, name: nameIn(is, missing) } : null;
  }
  const nameOf = one => one.name || one.last?.name || find(one)?.name || t('made.myHat');
  const people = whose => [...new Set([whose, ...runtime.getOptions().companions, ...OTHERS])].filter(canWear).slice(0, MOST + 1).map(id => all[id].design);

  // ---------- the visit ----------
  // Its own: opensWith, what the editor gets; on, the companion over whose head it was opened; isWorn, what the button at the end said last.
  const headOf = v => v.last?.hat?.over ?? v.on;
  const mine = visits.add({
    what: 'hat',
    open: (v, on) => ctx.open(v.el, { ...v.opensWith, check: ctx.check, people: () => people(v.opensWith.keptFor), ...on, onChange(hat, ...more) { remember(hat); return on.onChange(hat, ...more); } }),
    keep: (v, ...step) => hats.keep(EVERYONE, v.id, ...step),
    use: (v, about) => hats.use(EVERYONE, v.id, about, about.hat?.over ?? v.on),
    unsent: () => hats.unsent(),
    isAbout: (v, one) => v.id === one.id,
    nameOf,
    companion: headOf,
    through: (v, { worn }) => { v.isWorn = worn; },
    since: v => t(v.isWorn && runtime.getOptions().companions.includes(headOf(v)) ? 'made.sinceOn' : 'made.sinceOff'),
    used(v) {
      const whom = headOf(v), name = find(v)?.name ?? nameOf(v);
      if (canWear(whom)) ctx.show(whom, 'hat');
      undo.say(v.isWorn ? t('made.skin.wears', { name: companionName(all[whom].design), skin: name }) : t('made.skin.saved', { skin: name }));
      focusOn(v);
    },
    back(v) { redraw(); focusOn(v, v.from); },
    lost: (v, { refused }) => (refused ? `${nameOf(v)}: ${refused.text}` : null),
  });
  const waysTo = ({ id }) => [`hat:${id}`, ...['continue', 'change', 'delete'].map(what => `hats:${what}:${id}`), 'hats:make'];
  const focusOn = (one, ...first) => ctx.focus(...first, ...waysTo(one));
  const remembered = () => ({ true: true, false: false })[runtime.getPreference(MIRROR)];
  function remember(hat) { if (hat?.mirror !== undefined && hat.mirror !== remembered()) runtime.setPreference(MIRROR, String(hat.mirror)); }

  let opening = null;                        // { key, turn }: a second press on the same button asks for nothing
  // id: of the one to go on with, null for a new one. whom: the companion on whose page that was, or null. key: of what opened it.
  async function open(id, whom, key) {
    if (opening?.key === key && opening.turn === visits.turn) return;
    const one = { for: EVERYONE, id, name: id ? nameOf({ id }) : t('hat') }, asking = mine.find(one, () => during(hats.open(whom, { hat: id }))), now = opening = { key, turn: visits.turn };
    const found = await asking;
    if (opening === now) opening = null;
    if (!found) return;
    const { on, ...given } = found.editor, its = { for: EVERYONE, id: found.id };
    if (id) away.opened(its);
    forget(its);
    mine.begin({ ...its, from: key, on, isWorn: false, opensWith: { ...given, design: all[on].design, mirror: given.hat?.mirror ?? remembered() },
      label: id ? t('made.coloring', { name: given.name || t('made.myHat') }) : t('editor.hat.title') });
  }
  const make = (whom, key = 'hats:make') => open(null, whom, key);

  // ---------- what is done to one ----------
  const hasLine = one => ctx.sees() && linesNow.has(one.id);
  function forget({ id }) { failed.delete(id); copied.delete(id); }
  function fail(one, text, says = text) {
    if (hasLine(one)) { if (text !== null) failed.set(one.id, text); undo.say(says); } else tell(`${one.name}: ${says}`);
    redraw();
  }
  const away = createTakenAway({ button: 'hats', key: one => one.id, things: hats, visits, undo, redraw, focus: ctx.focus, deletedChanged: () => ctx.deletedChanged?.(), sees: ctx.sees, did: ctx.did, find, hasPage: () => true, forget, fail,
    isKept: ({ id }) => !!hats.get(id), wayTo: waysTo, afterIt: () => ['hats:make'], notBack: one => tell(`${one.name}: ${t('made.draft.notBack')}`) });
  const { remove, discard, draftBack } = away;
  const { rename, save } = createOwnName({ things: hats, during, once: away.once, find, hasPage: () => true, forget, fail, did: ctx.did, redraw, download: ctx.download });
  // Another one like it, which nobody wears yet: of one of theirs by its id, or of one of ours by its key.
  const copy = away.once(async one => {
    const answer = await during(hats.copy(EVERYONE, one.id, one.name));
    if (answer.refused) { fail(one, answer.refused.text); return; }
    copied.add(answer.id);
    undo.say(t('made.skin.saved', { skin: answer.name }));
    redraw();
    ctx.focus(`hats:change:${answer.id}`, `hat:${answer.id}`);
  });

  // ---------- what a companion's page shows ----------
  const button = (one, does, words, label, press, kind = '') => ({ focus: `hats:${does}:${one.id}`, text: t(words), label: label && t(label, { name: one.name }), sign: ['change', 'continue'].includes(does) ? 'change' : null, kind, does: press });
  let linesNow = new Set();                  // the ids of those that have a line on the page that is there
  // How many others wear it, in words: whoever changes or deletes it does that for them, too. (They are counted once for all that is shown.)
  let wearers = null;
  function others(id, but) {
    const n = ((wearers ??= hats.wearers()).get(id) ?? []).filter(one => one !== but).length;
    return n ? t(but === null ? 'made.hat.wornBy' : 'made.hat.others', { n }) : null;
  }
  // As lineAbout in skins-menu.js, for: the one that is on ("on"), those that were just copied, those whose unfinished changes aren't back ("half"), those that
  // were never used ("new") and those that went ("gone"); and one of ours that is on ("ours").
  function lineAbout(me, one) {
    const { id, name, kind } = one, line = { key: `${kind === 'gone' ? 'gone ' : ''}${id}`, name, says: [], buttons: [] };
    if (kind === 'gone') return { ...line, from: one.from, text: one.text, buttons: one.back ? [{ ...one.back, text: t('undo'), sign: 'undo', kind: 'undo' }] : [] };
    const itsCopy = button(one, 'copy', kind === 'ours' ? 'made.copyThis' : 'editor.copy', kind === 'ours' ? null : 'made.hat.copyOne', () => copy(one));
    if (kind === 'ours') return { ...line, says: [failed.get(id)].filter(Boolean), buttons: [itsCopy] };
    const isNew = kind === 'new', half = isNew ? null : away.half(one), isDraft = isNew || one.draft, whom = me.design.id;
    const no = [failed.get(id), half && (half.why ?? t('made.draft.notBack'))].filter(Boolean).join(' ');
    const opens = isNew ? button(one, 'continue', 'made.continue', 'made.continueWith', () => open(id, whom, `hats:continue:${id}`)) : button(one, 'change', 'editor.own.change', 'editor.own.changeOne', () => open(id, whom, `hats:change:${id}`));
    return { ...line, isNew, picture: isNew ? drawn(one.hat, whom, LINE) : null,
      says: [one.locked ? t('made.draft.no.locked') : isDraft ? t(isNew ? 'made.unfinished' : 'made.unfinishedChanges') : null, isNew ? null : others(id, whom), no || null].filter(Boolean),
      buttons: [half && button(one, 'again', 'tryAgain', null, () => draftBack(one)), !one.locked && opens, !one.locked && !isNew && itsCopy,
        isDraft && !one.locked && button(one, 'discard', 'made.discard', 'made.discardOne', byKey => discard(one, isNew, byKey), 'quiet'),
        !isNew && button(one, 'delete', 'editor.own.delete', 'editor.own.deleteOne', byKey => remove(one, byKey), 'quiet')].filter(Boolean) };
  }
  // All of it for the page of one that can wear hats, or null:
  //   hats     [{ id, name, mark }]. mark: it has unfinished changes, in words
  //   lines    as `about` in skins-menu.js. room: the first place is empty, which is for the one that is on, or was until it was deleted
  //   make()   opens a new one. full: why there can't be one more, or null
  function about(me) {
    const { id: whom } = me.design;
    if (!hats.wears(whom)) return null;
    wearers = null;
    const { hats: kept, drafts, missing } = hats.list(whom), chosen = settingsOf(me).outfit.head, full = hats.noMore()?.text ?? null;
    const of = (kind, one) => ({ ...one, kind, for: EVERYONE, whose: one.for, name: nameIn(one, missing) });
    // (One that has a line already keeps that one when it's put on, or all below would move up.)
    const kindOf = one => (copied.has(one.id) ? 'copied' : away.half({ for: EVERYONE, id: one.id }) ? 'half' : one.id === chosen ? 'on' : null);
    const lines = [...kept.flatMap(one => (kindOf(one) ? [of(kindOf(one), one)] : [])), ...drafts.map(one => of('new', one))];
    if (chosen !== 'none' && Object.hasOwn(OUTFITS.head, chosen)) lines.push({ kind: 'ours', id: chosen, for: EVERYONE, name: hatName(chosen) });
    for (const { one, from, undo: back } of away.away(EVERYONE)) if ([EVERYONE, whom, null].includes(one.whose)) lines.push({ ...one, was: one.kind, kind: 'gone', from, back });
    for (const { id } of lines) if (!places.has(id)) places.set(id, places.size);
    linesNow = new Set(lines.filter(({ kind }) => kind !== 'gone').map(({ id }) => id));
    const rank = ({ was, kind }) => (['on', 'ours'].includes(was ?? kind) ? 0 : 1);
    return { full, make: () => { if (full) undo.say(full); else make(whom); }, hats: kept.map(one => ({ id: one.id, name: nameIn(one, missing), mark: one.draft ? t('made.unfinishedChanges') : null })), room: lines.every(one => rank(one)),
      lines: lines.sort((a, b) => rank(a) - rank(b) || places.get(a.id) - places.get(b.id)).map(one => lineAbout(me, one)) };
  }

  // Everything there is, as `theirs` in skins-menu.js: one group, since there is one list. Besides, home: the companion on whose page it can be seen, or null.
  function theirs() {
    const { hats: kept, drafts, missing } = hats.list(EVERYONE);
    wearers = null;
    function row(is, isNew) {
      const one = { ...is, for: EVERYONE, whose: is.for, name: nameIn(is, missing) }, whose = is.for ?? EVERYONE, home = whose === EVERYONE ? headFor() : canWear(whose) ? whose : null, hat = isNew ? is.hat : hats.get(is.id), key = `hats:${isNew ? 'continue' : 'change'}:${is.id}`;
      return { kind: 'hat', id: is.id, for: EVERYONE, home, name: one.name, isNew, isUnfinished: isNew || is.draft, locked: is.locked ? t('made.draft.no.locked') : null, canSave: !isNew && hats.canSave(EVERYONE, is.id), focus: key,
        says: whose !== EVERYONE ? home ? t('made.hat.only', { name: companionName(all[home].design) }) : t('made.no.companion') : isNew ? null : others(is.id, null), picture: size => drawn(hat, home, size),
        does: { open: from => open(is.id, null, from), ...(!is.locked && { rename: text => rename(one, text) }), ...((isNew || is.draft) && !is.locked && { discard: byKey => discard(one, isNew, byKey) }),
          ...(!isNew && !is.locked && { copy: () => copy(one) }), ...(!isNew && { save: say => save(one, say), remove: byKey => remove(one, byKey) }) } };
    }
    const rows = [...kept.map(one => row(one, false)), ...drafts.map(one => row(one, true)),
      ...away.away(EVERYONE).filter(({ isThere }) => !isThere).map(({ one, undo: back }) => ({ kind: 'hat', id: one.id, for: EVERYONE, name: one.name, gone: { text: one.text, undo: back } }))], lines = away.lines(EVERYONE);
    return rows.length || lines.length ? [{ for: EVERYONE, rows, lines }] : [];
  }
  // A new one, over this companion's head: { full, make(key) }, or null for one that wears no hats.
  const begins = id => (canWear(id) ? { full: hats.noMore()?.text ?? null, make: key => make(id, key) } : null);

  // ---------- pictures ----------
  // A hat on somebody's head, or null when there is none. (As long as hat and head are the same it's the same element.)
  const drawings = new WeakMap();
  function drawn(hat, whom, size) {
    const id = headFor(whom, hat?.over, hat?.for);
    if (!hat || !id) return null;
    const { design } = all[id], key = `${size.w}x${size.h}`;
    if (drawings.get(hat)?.design !== design) drawings.set(hat, { design });
    return (drawings.get(hat)[key] ??= lazyPicture(() => [design, lookFor(design, 'original'), { body: 'none', head: hat.rows.length ? showHat(hat, placeOf, `picture-${hat.id}`) : 'none' }], size));
  }

  const off = hats.on((_, answer) => {
    if (!answer && visits.isOpen) return;                      // (nothing behind an editor needs drawing)
    if (!mine.heard({ ...answer, for: EVERYONE })) redraw();
  });
  let isHere = true;
  hats.ready.then(() => { if (isHere) redraw(); });
  return {
    about, theirs, begins,
    // One of them by its id, for the big picture (scene-link.js), or null.
    hatOf: id => hats.get(id),
    // For "Recently deleted" (made-deleted.js), as in skins-menu.js.
    canShow: () => true,
    pictureOf: (row, size) => drawn(row.source?.hat, row.source?.over ?? row.source?.for, size),
    isBack(row, back, isThere = true) {
      const one = { for: EVERYONE, id: back.id ?? row.id, name: row.name || t('made.myHat') }, whose = hats.get(one.id)?.for, whom = whose === EVERYONE || !whose ? headFor() : canWear(whose) ? whose : null;
      if (isThere && whom) ctx.show(whom, 'hat');
      if (!away.returned(row, one, back)) (isThere ? undo.say : tell)(t('made.isBack', { name: one.name }));
      if (isThere) focusOn(one);
      return true;
    },
    left() { failed.clear(); copied.clear(); },
    destroy() { isHere = false; off(); },
  };
}
