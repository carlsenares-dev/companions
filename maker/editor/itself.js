// How the companion does by itself what somebody is making an animation of: Ares' own spear thrust, beside the paper. A button opens its
// moves as still pictures, a few first and all of them with one more click. A click on one plays it in the same place, as it is on the
// screen: at its own speed, with what it wears and whoever it needs for it. Nothing moves before that, and only that one does.
//
//   const itself = createItself({ t, its, moment, element })
//   itself.at(place)         puts the button there. Pressed, the list lies in that place until it's closed. Gives { close }. place:
//       under     where the button stands
//       into      what the list is laid into, over what is there or in its place
//       key       the name of the button (data-focus)
//       back      what the way back is called. Without it there is no button for that here: another one does it, with close(true)
//       covers(on)      what is there is covered now, or seen again: it rests and can't be reached meanwhile
//   itself.isOpen, itself.close(isAsked), itself.destroy()      isAsked: by a button of the editor's own, so the keyboard goes back to the button here
//
// its: from the host, which has the companion and what can show it alive (ui/menu/own-moves.js); nothing here imports either:
//   id, scene (createScene in ../scene-link.js), isReady(), ready()      whether its moves are known, and the promise that they are
//   moves()    [{ title, moments, rows: [{ id, key, label }] }], as movesOf gives them (ui/menu/pages/moves-list.js)
//   wants()    what is to be seen, as scene.show takes it, or null when it's gone
// moment(): what the animation is for, or null as long as nobody has said it: moves of that kind come first.
// element: the editor. While something is open here, Escape in it closes that and does nothing else.
//
// There is one frame, made with the first click on a move and gone when the list is closed. The first move waits until the companion stands
// there. Whatever is pressed meanwhile counts instead, and an answer about an earlier one, or after the end, does nothing. The keyboard only
// goes along when it was in here. Nothing is kept: neither what was looked at nor how.
//
// While all of them are seen the element has the class ed-all: it may be larger then (styles.js), and is as before with a move in it.
import { oneStop } from '../../ui/dom.js';
import { createPicture } from '../../ui/menu/picture.js';
import { stillsOf } from '../../ui/menu/stills.js';
import { t as menu } from '../../ui/strings.js';
import { showsHere } from '../scene-keys.js';
import { button, h, redraw } from './kit.js';

const FEW = 6, ACROSS = 3;                                    // how many are seen first, and side by side
const SLOW = 700, PATIENCE = 12000;                            // ms until it says that the companion is still on its way, and until it gives up
const WHY = { partner: 'moves.needsOther', elsewhere: 'moves.noPreview' };   // what keeps a move from being played, in the menu's words. (Everything else: showFailed)

// What the moment is about comes first, then the others in their order.
export function inOrder(groups, moment) {
  const isFirst = ({ moments }) => moments.includes(moment);
  return [...groups.filter(isFirst), ...groups.filter(group => !isFirst(group))];
}
export const fewOf = (groups, moment) => inOrder(groups, moment).flatMap(({ rows }) => rows).slice(0, FEW);

export function createItself({ t, its, moment, element }) {
  let open = null;                                             // the list and its picture, while they are there: { close, draw }
  const key = event => { if (!open || event.key !== 'Escape' || event.isComposing) return; event.preventDefault(); event.stopPropagation(); open.close(); };
  element.addEventListener('keydown', key, true);
  const groups = () => inOrder(its.moves().filter(({ rows }) => rows.length), moment()), hear = () => open?.draw(), stills = () => stillsOf(its.id, hear);
  stills();                                                    // (so that they are there when somebody asks)

  function at(place) {
    if (its.isReady() && !groups().length) return { close() {} };
    const way = button({ label: t('itself'), text: t('itself'), cls: 'btn ed-itself-way', focus: place.key, press: () => { open?.close(); open = show(place, way); } });
    place.under.append(way);
    return { close() { if (open?.place === place) open.close(); } };
  }

  function show(place, way) {
    const tiles = h('div', { class: 'ed-itself-moves' }), list = h('div', { class: 'ed-itself-list' }, h('h2', {}, t('itself')), tiles);
    const spot = h('div', { class: 'ed-itself-spot' }), instead = h('div', { class: 'ed-itself-instead', hidden: true }), stage = h('div', { class: 'ed-itself-stage' }, spot, instead);
    const name = h('b', {}), words = h('p', { class: 'ed-hint', role: 'status' }), again = button({ label: t('itself.again'), text: t('itself.again'), focus: 'itself:again', press: () => { if (!again.hasAttribute('aria-disabled')) play(now.row); } });
    const move = h('div', { class: 'ed-itself-move' }, stage, h('div', { class: 'ed-itself-line' }, h('div', {}, name, words), again));
    const all = button({ label: '', text: ' ', focus: 'itself:all', press: () => { const had = has(); isAll = true; draw(); tiles.scrollTop = 0; if (had) toFirst(); } });
    const other = button({ name: 'back', label: t('itself.other'), text: t('itself.other'), focus: 'itself:other', press: toList });
    const foot = h('div', { class: 'ed-itself-foot' }, all, other, h('span', { class: 'ed-grow' }), place.back && button({ label: place.back, text: place.back, focus: 'itself:back', press: () => close() }));
    const el = h('section', { class: 'ed-itself', tabindex: '-1', 'aria-label': t('itself') }, h('div', { class: 'ed-itself-views' }, list, move), foot);
    let isAll = false, isGone = false, now = null;             // now: the move that was asked for last, { row, waits }, or null while the list is seen. waits: for the companion
    let picture = null, isThere = false, slow = 0, late = 0;   // isThere: the companion stands in the frame

    const active = () => el.getRootNode().activeElement, has = () => el.contains(active());
    const toFirst = () => (tiles.querySelector('.ed-tile') ?? el.querySelector('[data-focus="itself:back"]') ?? el).focus({ preventScroll: true });
    // One of the two is seen. The other one stays as it is, out of reach.
    function turn(toMove) { for (const [view, on] of [[list, !toMove], [move, toMove]]) view.inert = !on; other.hidden = !toMove; all.hidden = toMove || !hasMore; foot.hidden = !place.back && all.hidden && other.hidden; el.classList.toggle('ed-all', isAll && !toMove); }

    // ---------- its moves ----------
    let hasMore = false, hasFailed = false, isEmpty = false;   // isEmpty: now it's known that there is nothing to see
    const film = (its, row) => { const n = its?.at(row.key) ?? null; return n === null ? null : h('span', { class: 'ed-still', style: { 'background-image': `url("${its.src}")`, '--at': n } }); };
    function draw() {
      if (!its.isReady()) {
        redraw(tiles, h('p', { class: 'ed-hint', role: 'status' }, menu(hasFailed ? 'moves.failed' : 'loading')));
        return;
      }
      const those = groups(), every = those.flatMap(({ rows }) => rows), few = every.slice(0, FEW), pictures = stills();
      const tile = row => {
        const still = film(pictures, row);
        return h('button', { type: 'button', class: 'ed-tile', 'data-focus': `itself:${row.id}:${row.key}`, onclick: () => play(row) }, still && h('span', { class: 'ed-film' }, still),
          h('span', { class: 'ed-called' }, h('b', {}, row.label), !showsHere(its.id, row.key) && h('small', {}, menu('moves.noPreview'))));
      };
      const some = rows => h('div', { class: 'ed-tiles' }, rows.map(tile));
      hasMore = !isAll && every.length > few.length;
      isEmpty = !every.length;
      const text = t('itself.all', { n: every.length });
      all.querySelector('span').textContent = text; all.title = text;
      redraw(tiles, oneStop(h('div', { class: isAll ? 'ed-itself-all' : null }, isAll ? those.map(({ title, rows }) => h('section', { style: { '--n': Math.min(rows.length, ACROSS) } }, h('h3', {}, title), some(rows))) : some(few)), '.ed-tile'));
      turn(!!now);
    }
    function toList() {
      const had = has(), from = now?.row;
      stop(); now = null;
      picture?.halt();
      rest(); turn(false);
      if (had) ([...tiles.querySelectorAll('.ed-tile')].find(one => one.dataset.focus === `itself:${from.id}:${from.key}`) ?? el.querySelector('.ed-tile')).focus({ preventScroll: true });
    }

    // ---------- the one that plays ----------
    function stop() { clearTimeout(slow); clearTimeout(late); }
    const says = text => { words.textContent = text ?? ''; };
    // (While it's still on its way it isn't told to rest, so it's there sooner for the next one.)
    function rest() { picture?.rest(isThere && !now); }
    function play(row) {
      const had = has(), isNew = now?.row !== row, mine = now = { row, waits: false };
      stop(); says(null);
      if (isNew) name.textContent = row.label;
      again.removeAttribute('aria-disabled'); again.title = t('itself.again');
      instead.hidden = true;
      turn(true);
      if (had && isNew) again.focus({ preventScroll: true });
      if (!showsHere(its.id, row.key)) { refuse('elsewhere'); return; }
      const wants = its.wants();
      if (!wants) { refuse(); return; }
      picture ??= createPicture(stage, { scene: its.scene, label: t('itself'), onState: heard });
      picture.put(spot, wants);
      rest();
      if (isThere) { go(mine); return; }
      mine.waits = true;
      picture.retry();                                         // (one that couldn't be shown before)
      slow = setTimeout(() => says(menu('loading')), SLOW);
      late = setTimeout(giveUp, PATIENCE);
    }
    // (Nothing comes while the window can't be seen.)
    function giveUp() { if (document.hidden) late = setTimeout(giveUp, PATIENCE); else { now.waits = false; refuse(); } }
    function heard({ state, missing = [] }) {
      if (isGone) return;
      isThere = state === 'shown' && !missing.includes(its.id);
      if (now?.waits && isThere) go(now);
      else if (now?.waits && state === 'shown') { now.waits = false; refuse(); }
      rest();
    }
    async function go(mine) {
      mine.waits = false;
      stop(); says(null);
      picture.halt();                                          // (or the same one would go on)
      const { played, reason } = await picture.play(its.id, mine.row.key);
      // (A pause is no refusal: the window was put away, and "Again" is there. Only when the frame was lost there is nothing to see.)
      if (isGone || now !== mine || played || reason === 'replaced' || (reason === 'paused' && isThere)) return;
      refuse(reason);
    }
    // Its still picture stands there then, or its name, and why.
    function refuse(reason) {
      stop();
      const why = menu(WHY[reason] ?? 'showFailed');
      says(why);
      instead.replaceChildren(film(stills(), now.row) ?? h('b', {}, now.row.label));
      instead.hidden = false;
      if (reason === 'elsewhere') { again.setAttribute('aria-disabled', 'true'); again.title = why; }
    }

    function close(isAsked = false) {
      if (isGone) return;
      const had = isAsked || has();
      isGone = true; open = now = null;
      stop();
      picture?.destroy();
      el.remove();
      place.covers(false);
      if (isEmpty) way.remove();
      if (had) (way.isConnected ? way : element).focus({ preventScroll: true });
    }

    const had = place.into.contains(way.getRootNode().activeElement);
    place.into.append(el);
    draw(); turn(false);
    if (had) toFirst();
    place.covers(true);
    if (!its.isReady()) its.ready().catch(error => { console.error(error); hasFailed = true; }).then(() => { if (isGone) return; const waited = active() === el; draw(); if (waited) toFirst(); });
    return { place, close, draw };
  }

  return {
    at,
    get isOpen() { return !!open; },
    close(isAsked) { open?.close(isAsked); },
    destroy() { open?.close(); element.removeEventListener('keydown', key, true); },
  };
}
