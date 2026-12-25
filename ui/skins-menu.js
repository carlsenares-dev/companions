// A person's own skins for a companion, on its page (looks.js, with the host's `drawing.skins`): the way to a new one, the ones there
// are, which one is worn, and what becomes of one that is colored, changed, deleted or brought back. The host brings this file, the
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
import { h, icon, oneStop } from './dom.js';
import { fitScale, lazyPicture, picture, sprites } from './portrait.js';

const LINE = { w: 48, h: 44 };                                 // a picture in a line

// ctx: { skins (maker/own-skins.js), open(root, options) (maker/editor/skin-editor.js: createSkinEditor), check (maker/stage-check.js),
//   visits (the menu's one, from drawing.js), made, runtime, undo (undo.js), redraw(), focus(key, …) and deletedChanged() as in
//   drawing.js, show(id) opens a companion's page, sees(id) whether that page can be seen now }.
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
  const wearing = new Map();                 // a companion's id -> the skin that was clicked last, until that is saved or something else is chosen
  async function wear(one) {
    if (wearing.get(one.for) === one.id) return;
    wearing.set(one.for, one.id);
    left();
    const { refused } = await during(skins.wear(one.for, one.id));
    if (wearing.get(one.for) === one.id) wearing.delete(one.for);
    if (refused) tell(`${nameOf(one)}: ${refused.text}`);
  }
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
    undo.offer(from, text, back && (() => bringBack(one, from, back)), { key: `skin:undo:${key}` });
  }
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
    return !isSaid;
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
  const remove = once(async (one, byKey) => {
    const key = keyOf(one), answer = await during(skins.remove(one.for, one.id)), { refused, rev } = answer, no = refused && whyNot(one, answer);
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
    undo.drop(`skin:discard:${key}`);        // (what comes back with this one is what it had last)
    ctx.deletedChanged?.();
    leaves(one, `skin:delete:${key}`, t('made.deleted', { name: one.name }), () => skins.restore(one.for, one.id, rev));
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
    const { refused } = await during(skins.discard(one.for, one.id)), from = `skin:discard:${keyOf(one)}`;
    if (refused?.code === 'gone' && isNew) { goes(one, 'discard', refused.text); return; }
    if (refused) { fail(one, refused.text); return; }
    ctx.deletedChanged?.();
    leaves(one, from, isNew ? t('made.discarded', { name: one.name }) : t('made.changesDiscarded'), () => skins.undoDiscard(one.for, one.id));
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
      const button = one.for === whose ? undo.beside(one.from) : null, is = kept.find(({ id }) => id === one.id) ?? drafts.find(({ id }) => id === one.id);
      if (button && !(is && (one.isWhole || is.draft))) lines.push({ ...one, kind: 'gone', button });   // (else it came back some other way)
    }
    for (const line of lines) if (!places.has(keyOf(line))) places.set(keyOf(line), places.size);
    const rank = line => ((line.was ?? line.kind) === 'on' ? 0 : 1);
    return { kept: kept.filter(one => one.look?.what !== 'another'), worn, lines: lines.sort((a, b) => rank(a) - rank(b) || places.get(keyOf(a)) - places.get(keyOf(b))) };
  }
  const lineOf = (me, id) => !!me && linesOf(me).lines.some(line => line.id === id && line.kind !== 'gone');

  const button = (one, does, words, label, onclick, cls = '') => h('button', { type: 'button', class: `btn${cls}`, 'data-focus': `skin:${does}:${keyOf(one)}`, 'aria-label': label && t(label, { name: one.name }), onclick },
    ['change', 'continue'].includes(does) ? icon('change') : null, t(words));
  const change = one => button(one, 'change', 'editor.own.change', 'editor.own.changeOne', () => open(one, `skin:change:${keyOf(one)}`, { skin: one.id }));
  const goOn = one => button(one, 'continue', 'made.continue', 'made.continueWith', () => open(one, `skin:continue:${keyOf(one)}`, { skin: one.id }));
  const drop = one => button(one, 'delete', 'editor.own.delete', 'editor.own.deleteOne', e => remove(one, e.detail === 0), ' quiet');
  const letGo = one => button(one, 'discard', 'made.discard', 'made.discardOne', e => discard(one, one.kind === 'new', e.detail === 0), ' quiet');

  function line(me, one, isOff) {
    if (one.kind === 'gone') return h('div', { class: 'draft' }, h('p', { class: 'draft-name' }, one.text), one.button);
    const key = keyOf(one), no = failed.get(key), again = no?.isHalf ? button(one, 'again', 'tryAgain', null, () => draftBack(one)) : null;
    if (asked.has(key)) return h('div', { class: 'draft', role: 'group', 'aria-label': one.name }, h('p', { class: 'draft-name' }, t('made.skin.forGood.ask', { name: one.name })),
      h('div', { class: 'draft-does' }, button(one, 'forgood', 'made.skin.forGood.yes', null, () => removeForGood(one)), button(one, 'cancel', 'made.take.cancel', null, () => cancel(one), ' quiet')));
    const says = [], does = [again];
    if (one.kind === 'new') {
      says.push(one.locked ? t('made.draft.no.locked') : t('made.unfinished'));
      if (!one.locked) does.push(isOff ? null : goOn(one), letGo(one));
    } else {
      if (one.kind === 'another') says.push(t(made.isMade(one.for) ? 'made.skin.no.anotherOfTheirs' : 'made.skin.no.another', { name: itsName(one.for) }));
      if (one.locked && !isOff) says.push(t('made.draft.no.locked')); else if (one.draft) says.push(t('made.unfinishedChanges'));
      if (!isOff) does.push(one.locked ? null : change(one), one.draft && !one.locked ? letGo(one) : null, drop(one));
    }
    if (no) says.push(no.text);
    const buttons = does.filter(Boolean);
    return h('div', { class: 'draft' }, one.kind === 'new' ? h('span', { class: 'draft-pic' }, drawn(me.design, one.skin, LINE)) : null,
      h('div', { class: 'draft-name' }, h('b', { dir: 'auto' }, one.name), says.map(text => h('small', {}, text))),
      buttons.length ? h('div', { class: 'draft-does' }, buttons) : null);
  }
  function tile(one, sp, k, isOn) {
    const mark = t('made.unfinishedChanges');
    return h('button', { type: 'button', class: 'chute' + (isOn ? ' on' : ''), 'aria-pressed': String(isOn), 'data-focus': `own:${one.id}`, onclick: () => wear(one) }, picture(sp, k),
      h('span', { dir: 'auto' }, one.name, one.draft ? h('span', { class: 'stillmark', role: 'img', 'aria-label': mark, title: mark }, icon('change')) : null));
  }
  // The last of what stands in its row "Skin": null for one that can have none.
  function row(me) {
    const { design } = me, { id } = design;
    if (!skins.canHave(id)) return null;
    const { kept, worn, lines } = linesOf(me), isOff = isLocked(id), full = isOff ? t('made.no.newer') : skins.noMore(id)?.text ?? null;
    const pictures = sprites(kept.map(one => [design, lookFor(design, one.id)])), k = kept.length ? fitScale(pictures, 56, 56, 3) : 1;
    const shown = lines.filter(one => !(isOff && one.kind === 'on' && !failed.has(keyOf(one))));   // (nothing can be done to it there)
    return [
      kept.length ? oneStop(h('div', { class: 'strip', role: 'group', 'aria-label': t('made.skin.list') }, kept.map((one, i) => tile({ ...one, for: id }, pictures[i], k, one.id === worn))), '.chute') : null,
      shown.length ? h('div', {}, shown.map(one => line(me, one, isOff))) : null,
      h('button', { type: 'button', class: 'btn', 'data-focus': 'skins:make', 'aria-disabled': full ? 'true' : null, title: full, onclick: () => { if (full) undo.say(full); else make(me); } }, icon('change'), t('made.skin.make')),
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
    if (wearing.has(whose) && runtime.getCompanion(whose)?.skin !== wearing.get(whose)) wearing.delete(whose);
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
    row,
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
